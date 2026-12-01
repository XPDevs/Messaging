/* voice.js
   The ntfy based voice call path, ringtone, ringback and call telemetry.
   Part of the ntfy Chat front end. */
  /* =====================================================================
     VOICE CALLS , 100% ntfy.sh, no WebRTC, no ICE/STUN/TURN, no media server
     ---------------------------------------------------------------------
     Web Audio captures the microphone, resamples it to 8 kHz telephony
       rate, compresses every sample to 8 bit µ-law and cuts the stream into
       20 ms frames.
     Frames are packed into one ntfy message holding 160-300 ms of audio and
       POSTed to the same ntfy topic the chat already uses. A call packet is an
       ordinary ntfy message, nothing else. There is no RTCPeerConnection, no
       ICE, no SDP, no peer-to-peer media path.
     When ntfy answers 429/413/5xx or the network stalls, the sender backs
       off and grows its packet size, so a rate limited connection degrades to
       slightly delayed audio instead of a broken call.
     The receiver keeps a small jitter buffer and schedules every packet on
       the Web Audio clock. Late packets are dropped, long gaps are trimmed and
       packet edges are faded so speech does not click.
     Encryption is optional: arm the lock before calling and every packet is
       AES-GCM with a key derived once per call (SHA-256 of call id + passcode),
       never PBKDF2 per packet. Without a passcode frames use an ephemeral key
       carried in the offer, which is obfuscation rather than secrecy: anyone
       who can read the topic can read the offer. Use a passcode for privacy.
     ===================================================================== */
  const CALL_SAMPLE_RATE = 8000;                       // µ-law telephony rate
  const CALL_FRAME_MS = 20;                            // capture frame
  const CALL_FRAME_BYTES = Math.round(CALL_SAMPLE_RATE * CALL_FRAME_MS / 1000);
  const CALL_PACKET_MS_MIN = 160;
  const CALL_PACKET_MS_DEFAULT = 240;
  const CALL_PACKET_MS_MAX = 300;
  const CALL_MAX_RAW_BYTES = 2500;                     // body stays under ~3.5 kB
  const CALL_QUEUE_MAX = 6;
  const MAX_CALL_SECONDS = 1800;                       // 30 minutes
  const CALL_HEARTBEAT_MS = 12000;
  const CALL_SILENCE_TIMEOUT_MS = 30000;
  const CALL_RING_TIMEOUT_MS = 45000;

  let callCaptureSource = null, callProcessor = null, callSinkGain = null;
  let callCaptureStarting = false;
  let callActive = false, callConnected = false, callDirection = 'out';
  let callChatCode = null, callMsg = null, callCid = null;
  let callPasscode = null, callIncomingEncrypted = false;
  let callKey = null, callKeyKind = 'none';
  let callTimerInterval = null, callSeconds = 0, callTimeout = null;
  let callStats = freshCallStats();
  let callMicMuted = false, callRemoteMuted = false, callListenOnly = false;
  let callTxAcc = [], callTxAccBytes = 0, callTxQueue = [], callTxSeq = 0;
  let callTxSending = false, callTxPacketMs = CALL_PACKET_MS_DEFAULT;
  let callTxBackoff = 0, callTxLastRtt = 0, callTxBusyNote = 0;
  let callRxExpected = null, callRxBuffer = new Map();
  let callRxPlayHead = 0, callRxPrefilled = false, callRxGain = null;
  let callRxLastPacketAt = 0, callRxWatch = null, callHeartbeat = null, callRxGapTimer = null;
  let callLastErrorToast = 0, callPeerMuted = false;

  function freshCallStats(){
    return { sentBytes:0, recvBytes:0, sentChunks:0, recvChunks:0, errors:0, dropped:0,
      startedAt:0, lastRtt:0, peakQueue:0 };
  }
  const callSleep = (ms) => new Promise(res => setTimeout(res, ms));

  /* ---------- packet encryption (one key per call, not per packet) ---------- */
  async function callImportRawKey(b64){
    const raw = b64ToBytes(b64 || '');
    if (!raw.length) throw new Error('empty key');
    return crypto.subtle.importKey('raw', raw, { name:'AES-GCM' }, false, ['encrypt','decrypt']);
  }
  async function callDeriveKey(pass, cid){
    const data = new TextEncoder().encode('ntfychat-call|' + cid + '|' + pass);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return crypto.subtle.importKey('raw', digest, { name:'AES-GCM' }, false, ['encrypt','decrypt']);
  }
  async function callFrameEncrypt(key, bytes){
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name:'AES-GCM', iv }, key, bytes);
    return bufToB64(iv) + '.' + bufToB64(new Uint8Array(ct));
  }
  async function callFrameDecrypt(key, payload){
    const parts = String(payload || '').split('.');
    if (parts.length !== 2) throw new Error('bad frame');
    const iv = b64ToBytes(parts[0]);
    const ct = b64ToBytes(parts[1]);
    const pt = await crypto.subtle.decrypt({ name:'AES-GCM', iv }, key, ct);
    return new Uint8Array(pt);
  }

  /* ---------- ringtone, ringback and DTMF (all optional via Settings) ---------- */
  let ringTimer = null;
  function ringSilent(){ return state.ring === false; }

  function ringBeepOnce(){
    if (ringSilent()) return;
    const ctx = unlockAudio();
    if (!ctx || ctx.state !== 'running'){ vibrate([0,240,140,240]); return; }
    const t0 = ctx.currentTime;
    [0, 0.5].forEach(function(off){
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t0 + off);
      g.gain.exponentialRampToValueAtTime(0.12, t0 + off + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + off + 0.38);
      o.connect(g); g.connect(ctx.destination);
      o.start(t0 + off); o.stop(t0 + off + 0.42);
    });
    vibrate([0,240,140,240]);
  }
  function ringFallbackStart(){
    if (ringSilent()) return;
    if (ringTimer) return;
    ringBeepOnce();
    ringTimer = setInterval(ringBeepOnce, 2200);
  }
  function ringFallbackStop(){
    if (ringTimer){ clearInterval(ringTimer); ringTimer = null; }
  }
  function playRingtone(){
    stopRingtone();
    if (ringSilent()){
      if (callActive) logCallData('note', 'silent call, ringtone is off in Settings');
      return;
    }
    unlockAudio();
    const el = $('ringtoneAudio');
    if (el){
      try {
        el.currentTime = 0;
        const p = el.play();
        if (p && p.catch) p.catch(function(){ ringFallbackStart(); });
        return;
      } catch(_){}
    }
    ringFallbackStart();
  }
  function stopRingtone(){
    const el = $('ringtoneAudio');
    if (el){ try { el.pause(); el.currentTime = 0; } catch(_){} }
    ringFallbackStop();
  }
  function playDtmfTone(a, b){
    const ctx = unlockAudio();
    if (!ctx) return;
    const t0 = ctx.currentTime;
    [[a, 0.16], [b, 0.16]].forEach(function(pair){
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = pair[0];
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.07, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);
      o.connect(g); g.connect(ctx.destination);
      o.start(t0); o.stop(t0 + 0.16);
    });
  }

  /* ---------- call UI ---------- */
  function prepareCallUI(isRinging){
    const cs = $('callScreen');
    if (!cs) return;
    if (state.experimental){
      cs.classList.add('exp-call-ui');
      const g = $('expGridActions'); if (g) g.style.display = 'grid';
    } else {
      cs.classList.remove('exp-call-ui');
      const g = $('expGridActions'); if (g) g.style.display = 'none';
    }
    cs.classList.toggle('ringing', !!isRinging);
  }

  function updateCallDataUI(){
    const sent = $('callSentStat'), recv = $('callRecvStat'), packets = $('callPacketStat');
    if (sent) sent.textContent = humanSize(callStats.sentBytes) || '0 B';
    if (recv) recv.textContent = humanSize(callStats.recvBytes) || '0 B';
    if (packets){
      const total = callStats.sentChunks + callStats.recvChunks;
      packets.textContent = total + (total === 1 ? ' packet' : ' packets');
    }
    const dot = $('callDataDot');
    if (dot) dot.className = 'cds-dot' + (callConnected ? (callStats.errors ? ' err' : '') : ' idle');
    const codec = $('callCodecInfo');
    if (codec) codec.textContent = 'µ-law 8 kHz, ' + callTxPacketMs + ' ms packets';
    const enc = $('callEncInfo');
    if (enc) enc.textContent = callKeyKind === 'pass' ? 'AES-GCM, passcode'
      : callKeyKind === 'e2e' ? 'AES-GCM, end-to-end'
      : callKeyKind === 'session' ? 'AES-GCM, ephemeral key' : 'Off, public topic';
    const errs = $('callErrInfo');
    if (errs) errs.textContent = String(callStats.errors) + (callStats.dropped ? ', ' + callStats.dropped + ' late' : '');
    const noteEl = $('callStateNote');
    if (noteEl){
      const bits = [];
      if (callTxQueue.length) bits.push(callTxQueue.length + ' queued');
      if (callTxLastRtt) bits.push(Math.round(callTxLastRtt) + ' ms');
      if (callTxBackoff) bits.push('backing off');
      noteEl.textContent = bits.join(', ');
    }
  }

  function logCallData(kind, text){
    const log = $('callDataLog');
    if (!log) return;
    const line = document.createElement('div');
    line.className = 'log-' + kind;
    line.textContent = text;
    log.appendChild(line);
    while (log.children.length > 80) log.removeChild(log.firstChild);
    log.scrollTop = log.scrollHeight;
  }

  function callError(msg){
    callStats.errors++;
    logCallData('err', '! ' + msg);
    updateCallDataUI();
    if (Date.now() - callLastErrorToast > 6000){
      callLastErrorToast = Date.now();
      toast('Call: ' + msg, 4000);
    }
  }

  function resetCallDataUI(){
    callStats = freshCallStats();
    const log = $('callDataLog');
    if (log) log.innerHTML = '';
    updateCallDataUI();
  }

  function updateCallMessage(patch){
    if (!callMsg) return;
    callMsg.call = callMsg.call || {};
    Object.assign(callMsg.call, patch);
    callMsg.status = 'sent';
    saveChats();
    renderChatList();
    if (callChatCode && state.activeCode === callChatCode) renderMessages();
  }

  function addCallMessage(dir){
    const chat = state.chats.find(c => c.code === callChatCode);
    if (!chat) return null;
    const msg = {
      id:newId(), kind:'call', sender:dir === 'out' ? state.name : 'Remote',
      mine: dir === 'out', time:Date.now(), status:'sending',
      call:{ dir, status:'ringing', startedAt:Date.now(), duration:0,
        sentBytes:0, recvBytes:0, sentChunks:0, recvChunks:0, encrypted:!!callPasscode }
    };
    chat.messages.push(msg);
    callMsg = msg;
    saveChats();
    renderChatList();
    if (state.activeCode === chat.code) renderMessages();
    return msg;
  }

  function finalizeCallMessage(status){
    if (!callMsg) return;
    const duration = callStats.startedAt ? Math.max(0, Math.round((Date.now() - callStats.startedAt) / 1000)) : 0;
    const chatCode = callChatCode;
    Object.assign(callMsg.call, {
      status, duration,
      sentBytes: callStats.sentBytes,
      recvBytes: callStats.recvBytes,
      sentChunks: callStats.sentChunks,
      recvChunks: callStats.recvChunks,
      errors: callStats.errors,
      encrypted: !!callPasscode || !!(callMsg.call && callMsg.call.encrypted),
      endedAt: Date.now()
    });
    callMsg.status = 'sent';
    callMsg = null;
    saveChats();
    renderChatList();
    if (chatCode && state.activeCode === chatCode) renderMessages();
  }

  /* ---------- microphone capture: 48 kHz in, 8 kHz µ-law out ---------- */
  async function startCallCapture(){
    if (callProcessor || callCaptureStarting) return;
    callCaptureStarting = true;
    try {
      const ctx = unlockAudio();
      if (!ctx) throw new Error('Web Audio is not supported on this browser');
      if (ctx.state === 'suspended'){ try { await ctx.resume(); } catch(_){} }
      if (ctx.state !== 'running') throw new Error('Audio is blocked by the browser , tap the call screen, then try again.');
      const stream = await acquireMic();
      const source = ctx.createMediaStreamSource(stream);
      const proc = ctx.createScriptProcessor
        ? ctx.createScriptProcessor(2048, 1, 1)
        : (ctx.createJavaScriptNode ? ctx.createJavaScriptNode(2048, 1, 1) : null);
      if (!proc) throw new Error('Audio capture is not supported on this browser');
      const sink = ctx.createGain();
      sink.gain.value = 0;

      const ratio = ctx.sampleRate / CALL_SAMPLE_RATE;
      let phase = 0, prevSample = 0;
      let frame = new Uint8Array(CALL_FRAME_BYTES), fill = 0;
      let sampledForNotice = 0, noticeSent = false;

      proc.onaudioprocess = (ev) => {
        if (!callActive) return;
        const input = ev.inputBuffer.getChannelData(0);
        const n = input.length;
        if (!n) return;
        let idx = phase;
        while (idx < n){
          const i0 = Math.floor(idx);
          const frac = idx - i0;
          let v = 0;
          if (!callMicMuted){
            const s0 = (i0 >= 0 && i0 < n) ? input[i0] : prevSample;
            const s1 = (i0 + 1 >= 0 && i0 + 1 < n) ? input[i0 + 1] : s0;
            v = s0 + (s1 - s0) * frac;
          }
          frame[fill++] = linearToUlaw(Math.max(-32768, Math.min(32767, Math.round(v * 32767))));
          if (fill >= frame.length){
            pushCallFrame(frame);
            frame = new Uint8Array(CALL_FRAME_BYTES);
            fill = 0;
          }
          idx += ratio;
        }
        phase = idx - n;
        prevSample = input[n - 1] || 0;
        sampledForNotice += n / ctx.sampleRate;
        if (!noticeSent && sampledForNotice > 1.5){
          noticeSent = true;
          logCallData('note', 'microphone capture active, 8 kHz µ-law');
        }
      };

      source.connect(proc);
      proc.connect(sink);
      sink.connect(ctx.destination);
      callCaptureSource = source;
      callProcessor = proc;
      callSinkGain = sink;
    } finally {
      callCaptureStarting = false;
    }
  }

  function stopCallCapture(){
    if (callProcessor){
      try { callProcessor.onaudioprocess = null; callProcessor.disconnect(); } catch(_){}
      callProcessor = null;
    }
    if (callCaptureSource){ try { callCaptureSource.disconnect(); } catch(_){} callCaptureSource = null; }
    if (callSinkGain){ try { callSinkGain.disconnect(); } catch(_){} callSinkGain = null; }
    callTxAcc = []; callTxAccBytes = 0; callTxQueue = [];
    releaseMic();
  }

  /* ---------- packetiser + paced sender ---------- */
  function pushCallFrame(frame){
    callTxAcc.push(frame);
    callTxAccBytes += frame.length;
    const target = Math.min(CALL_MAX_RAW_BYTES, Math.round(CALL_SAMPLE_RATE * callTxPacketMs / 1000));
    if (callTxAccBytes >= target) flushCallPacket();
    if (callTxAccBytes > CALL_MAX_RAW_BYTES * 2) flushCallPacket();
  }

  function flushCallPacket(){
    if (!callTxAccBytes) return;
    const total = new Uint8Array(callTxAccBytes);
    let off = 0;
    for (let i = 0; i < callTxAcc.length; i++){ total.set(callTxAcc[i], off); off += callTxAcc[i].length; }
    callTxAcc = []; callTxAccBytes = 0;

    // Never build a packet the ntfy body limit would reject (413).
    let start = 0;
    while (start < total.length){
      const slice = total.subarray(start, Math.min(total.length, start + CALL_MAX_RAW_BYTES));
      callTxQueue.push(slice.slice(0));
      start += CALL_MAX_RAW_BYTES;
    }
    if (callTxQueue.length > CALL_QUEUE_MAX){
      const dropped = callTxQueue.length - CALL_QUEUE_MAX;
      callTxQueue.splice(0, dropped);
      callStats.dropped += dropped;
      if (Date.now() - callTxBusyNote > 8000){
        callTxBusyNote = Date.now();
        logCallData('err', '! link too slow, dropped ' + dropped + ' older packet(s)');
      }
    }
    callStats.peakQueue = Math.max(callStats.peakQueue, callTxQueue.length);
    callPumpSend();
  }

  function callAdaptPacket(load){
    // load > 0 means the network is behind, load < 0 means we have headroom.
    if (load > 0){
      callTxPacketMs = Math.min(CALL_PACKET_MS_MAX, callTxPacketMs + 20);
    } else {
      callTxPacketMs = Math.max(CALL_PACKET_MS_MIN, callTxPacketMs - 10);
    }
    updateCallDataUI();
  }

  async function callPumpSend(){
    if (callTxSending) return;
    callTxSending = true;
    try {
      while (callTxQueue.length && callActive && callConnected){
        const bytes = callTxQueue.shift();
        const seq = ++callTxSeq;
        const ms = Math.max(1, Math.round(bytes.length / CALL_SAMPLE_RATE * 1000));
        let obj;
        try {
          if (callKey){
            obj = { t:'v_audio', seq, ms, e:1, d: await callFrameEncrypt(callKey, bytes) };
          } else {
            obj = { t:'v_audio', seq, ms, d: bufToB64(bytes) };
          }
        } catch(err){
          callError('could not encrypt an audio packet');
          continue;
        }
        const t0 = (window.performance && performance.now) ? performance.now() : Date.now();
        const r = await sendControlEx(callChatCode, obj, { ephemeral:true, raw:true, timeout:15000 });
        callTxLastRtt = ((window.performance && performance.now) ? performance.now() : Date.now()) - t0;
        if (r.id){
          callStats.sentBytes += bytes.length;
          callStats.sentChunks++;
          callTxBackoff = 0;
          callAdaptPacket(callTxQueue.length >= 2 || callTxLastRtt > 1400 ? 1 : -1);
          if (callStats.sentChunks % 12 === 1){
            logCallData('out', '↑ #' + seq + ', ' + humanSize(bytes.length) + ', ' + Math.round(callTxLastRtt) + ' ms');
          }
        } else if (callActive && callConnected){
          const st = r.status;
          const retryable = !st || st === 413 || st === 429 || st >= 500;
          callStats.errors++;
          if (retryable){
            callTxBackoff = callTxBackoff ? Math.min(4000, callTxBackoff * 2) : 250;
            callAdaptPacket(1);
            logCallData('err', 'send failed (' + (r.error || 'network') + '), backoff ' + callTxBackoff + ' ms, ' + callTxPacketMs + ' ms packets');
            callTxQueue.unshift(bytes);
            if (callTxQueue.length > CALL_QUEUE_MAX) callTxQueue.splice(0, callTxQueue.length - CALL_QUEUE_MAX);
            updateCallDataUI();
            await callSleep(callTxBackoff);
            break;
          }
          callError(r.error || 'send failed');
        }
        updateCallDataUI();
      }
    } finally {
      callTxSending = false;
    }
    if (callTxQueue.length && callActive && callConnected) setTimeout(callPumpSend, callTxBackoff ? callTxBackoff : 12);
  }

  /* ---------- jitter buffer + playout ---------- */
  function callEnsureRxGain(ctx){
    if (!ctx) return null;
    if (!callRxGain){
      try {
        callRxGain = ctx.createGain();
        callRxGain.gain.value = callRemoteMuted ? 0 : 1;
        callRxGain.connect(ctx.destination);
      } catch(_){ callRxGain = null; }
    }
    return callRxGain;
  }

  function callPlayPacket(bytes){
    const ctx = unlockAudio();
    if (!ctx || !bytes || !bytes.length) return;
    const samples = ulawToFloat(bytes);
    // 6 ms fade at each edge removes the click when packets do not line up exactly.
    const fade = Math.min(Math.floor(CALL_SAMPLE_RATE * 0.006), Math.floor(samples.length / 2));
    for (let i = 0; i < fade; i++){
      const g = i / fade;
      samples[i] *= g;
      samples[samples.length - 1 - i] *= g;
    }
    let buffer;
    try {
      buffer = ctx.createBuffer(1, samples.length, CALL_SAMPLE_RATE);
      buffer.copyToChannel(samples, 0);
    } catch(_){ return; }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = callEnsureRxGain(ctx);
    try { src.connect(gain || ctx.destination); } catch(_){ return; }
    const now = ctx.currentTime;
    if (callRxPlayHead < now + 0.02){
      // Underrun: start again slightly ahead so playback stays continuous.
      callRxPlayHead = now + (callRxPrefilled ? 0.07 : 0.22);
      if (callRxPrefilled) logCallData('note', '… buffer reset (network hiccup)');
      callRxPrefilled = true;
    }
    if (callRxPlayHead > now + 1.4){
      callRxPlayHead = now + 0.25;
      logCallData('note', '… latency trimmed');
    }
    try { src.start(callRxPlayHead); } catch(_){ return; }
    callRxPlayHead += buffer.duration;
  }

  /* A single lost packet must not stall the call: if the expected sequence
     number has not arrived after ~320 ms, jump to the next packet we do have
     and log how many were lost. */
  function callScheduleGapSkip(){
    if (callRxGapTimer) return;
    callRxGapTimer = setTimeout(() => {
      callRxGapTimer = null;
      if (!callActive || !callConnected || !callRxBuffer.size) return;
      let lowest = Infinity;
      callRxBuffer.forEach((_, k) => { if (k < lowest) lowest = k; });
      if (lowest !== Infinity && lowest > callRxExpected){
        const lost = lowest - callRxExpected;
        callStats.dropped += lost;
        logCallData('note', '… skipped ' + lost + ' lost packet(s) #' + callRxExpected + '-' + (lowest - 1));
        callRxExpected = lowest;
        callDrainRx();
      }
      if (callRxBuffer.size) callScheduleGapSkip();
    }, 320);
  }

  function callDrainRx(){
    while (callRxBuffer.has(callRxExpected)){
      const data = callRxBuffer.get(callRxExpected);
      callRxBuffer.delete(callRxExpected);
      callRxExpected++;
      callPlayPacket(data);
    }
    updateCallDataUI();
  }

  async function receiveCallAudio(chat, from, c){
    if (!callActive || !callConnected || from === state.name || !c) return;
    let bytes = null;
    try {
      if (c.e){
        if (!callKey){
          if (!vaultAvailable()){ callError('this call is encrypted and cannot be unlocked here'); return; }
          const pass = await askPasscode({ title:'Encrypted call', desc:'Enter the passcode for this call.', ok:'Unlock audio' });
          if (pass === null) return;
          callPasscode = pass;
          callKey = await callDeriveKey(pass, callCid || 'call');
          callKeyKind = 'pass';
          updateCallDataUI();
        }
        bytes = await callFrameDecrypt(callKey, c.d || '');
      } else {
        bytes = b64ToBytes(c.d || '');
      }
    } catch(err){
      callError('could not read an audio packet');
      return;
    }
    if (!bytes || !bytes.length) return;

    callRxLastPacketAt = Date.now();
    callStats.recvBytes += bytes.length;
    callStats.recvChunks++;

    const seq = Number(c.seq) || 0;
    if (!seq){ callPlayPacket(bytes); updateCallDataUI(); return; }

    if (callRxExpected === null) callRxExpected = seq;
    if (seq < callRxExpected){ callStats.dropped++; updateCallDataUI(); return; }

    callRxBuffer.set(seq, bytes);

    if (seq > callRxExpected) callScheduleGapSkip();
    callDrainRx();
  }

  /* ---------- in-call controls ---------- */
  function callToggleMute(){
    if (callListenOnly){
      uiAlert('This call is listen only because no microphone is available, so there is nothing to mute. ' +
        'You can still hear the other side normally.', { title:'No microphone on this call' });
      return;
    }
    callMicMuted = !callMicMuted;
    const btn = $('expMuteBtn');
    if (btn) btn.classList.toggle('active', callMicMuted);
    logCallData('note', callMicMuted ? 'microphone muted (silence is still sent)' : 'microphone live');
    if (callActive && callConnected) sendControl(callChatCode, { t:'v_mute', on: callMicMuted ? 1 : 0 }, true);
    toast(callMicMuted ? 'Microphone muted' : 'Microphone live');
  }

  function callToggleRemote(){
    callRemoteMuted = !callRemoteMuted;
    if (callRxGain) callRxGain.gain.value = callRemoteMuted ? 0 : 1;
    const btn = $('expSpeakerBtn');
    if (btn) btn.classList.toggle('active', callRemoteMuted);
    logCallData('note', callRemoteMuted ? 'incoming audio muted' : 'incoming audio on');
    toast(callRemoteMuted ? 'Incoming audio muted' : 'Incoming audio on');
  }

  function handleCallMute(chat, from, c){
    if (!callActive || from === state.name) return;
    callPeerMuted = !!(c && c.on);
    const noMic = !!(c && c.nom);
    logCallData('note', noMic ? 'the other side has no microphone (listen only)'
      : callPeerMuted ? 'the other side muted their microphone' : 'the other side unmuted');
    if (!callConnected) return;
    $('callStateText').textContent = noMic ? 'Connected, they have no microphone'
      : callPeerMuted ? 'Connected, they are muted' : 'Connected';
  }

  async function callSendMuteState(){
    if (!callActive || !callConnected) return;
    await sendControl(callChatCode,
      { t:'v_mute', on: callMicMuted ? 1 : 0, nom: callListenOnly ? 1 : 0 }, true);
  }

  /* ---------- call timer + watchdogs ---------- */
  function startCallTimer(){
    clearInterval(callTimerInterval);
    callSeconds = 0;
    updateCallTimerUI();
    callTimerInterval = setInterval(() => {
      callSeconds++;
      updateCallTimerUI();
      if (callSeconds === MAX_CALL_SECONDS - 60) toast('One minute of call time left', 4000);
      if (callSeconds >= MAX_CALL_SECONDS){
        toast('Call limit reached (' + Math.round(MAX_CALL_SECONDS / 60) + ' min)');
        terminateCall(true, 'ended');
      }
    }, 1000);
  }

  function updateCallTimerUI(){
    const left = Math.max(0, MAX_CALL_SECONDS - callSeconds);
    const m = String(Math.floor(left / 60)).padStart(2, '0');
    const s = String(left % 60).padStart(2, '0');
    const el = $('callTimerDisplay');
    if (el) el.textContent = m + ':' + s + ' left';
  }

  function startCallWatchdogs(){
    clearInterval(callHeartbeat);
    callHeartbeat = setInterval(() => {
      if (!callActive || !callConnected) return;
      sendControlEx(callChatCode, { t:'v_keep' }, { ephemeral:true, raw:true, timeout:8000 });
      callSendMuteState();
    }, CALL_HEARTBEAT_MS);

    clearInterval(callRxWatch);
    callRxWatch = setInterval(() => {
      if (!callActive || !callConnected) return;
      const idle = Date.now() - callRxLastPacketAt;
      if (idle > CALL_SILENCE_TIMEOUT_MS && idle <= CALL_SILENCE_TIMEOUT_MS * 2){
        const st = $('callStateText');
        if (st) st.textContent = 'Connection looks quiet…';
      } else if (idle > CALL_SILENCE_TIMEOUT_MS * 2){
        toast('Call ended: nothing arrived from the other side');
        terminateCall(true, 'ended');
      }
    }, 5000);
  }

  async function callMarkConnected(){
    if (!callActive || callConnected) return;
    callConnected = true;
    callStats.startedAt = Date.now();
    callRxExpected = 1;
    callRxBuffer.clear();
    callRxPlayHead = 0;
    callRxPrefilled = false;
    callRxLastPacketAt = Date.now();
    stopRingtone();
    clearTimeout(callTimeout); callTimeout = null;
    prepareCallUI(false);
    const acc = $('callAcceptBtn'); if (acc) acc.style.display = 'none';
    $('callStateText').textContent = callListenOnly
      ? 'Connected, listen only'
      : (callPasscode ? 'Connected, encrypted' : 'Connected');
    $('callTimerDisplay').style.display = 'block';
    updateCallMessage({ status:'connected', encrypted: !!callPasscode });
    startCallTimer();
    startCallWatchdogs();
    updateCallDataUI();
    logCallData('note', 'connected, audio flows over ntfy');
    callSendMuteState();
    if (callListenOnly){
      logCallData('note', 'listen-only call, no microphone in use');
      toast('Listen only: they cannot hear you', 4000);
      return;
    }
    try {
      await startCallCapture();
    } catch(err){
      callListenOnly = true;
      callMicMuted = true;
      callError(micErrorText(err));
      logCallData('err', 'microphone failed , switched to listen only');
      $('callStateText').textContent = 'Connected, listen only';
      callSendMuteState();
      uiAlert(micErrorText(err) + '\n\nThe call stays connected: you can hear them, but they cannot hear you.',
        { title:'Listen-only call' });
    }
  }

  /* ---------- outgoing call ---------- */
  async function initiateCall(){
    if (callActive){ toast('You are already in a call'); return; }
    if (mediaRecorder && mediaRecorder.state === 'recording'){ toast('Finish the voice note first'); return; }
    const chat = activeChat();
    if (!chat){ toast('Open a conversation first'); return; }
    if (chat.group){ toast('Calls work in one to one chats only'); return; }
    if (!getAudioCtx()){ toast('Voice calls are not supported on this browser'); return; }
    if (!secureOriginOk()){ toast(micBlockedReason(), 6000); return; }

    unlockAudio();
    let micOk = false;
    try { await acquireMic(); micOk = true; }
    catch(err){
      const go = await uiConfirm(
        (micErrorText(err) || 'No microphone was found on this device.') +
        '\n\nThe call can still go ahead: you will hear the other side clearly, but they will not hear you, ' +
        'and both screens will say the call is listen only. You can hang up at any time.',
        { title:'Call without a microphone', ok:'Call anyway', cancel:'Cancel call' });
      if (!go){ releaseMic(); return; }
    }

    let pass = null;
    if (lockArmed && vaultAvailable()){
      pass = await askPasscode({ title:'Encrypted call', desc:'Enter a passcode. The other phone must type the same one.', ok:'Start call' });
      if (pass === null){ releaseMic(); return; }
    }

    callCid = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    callChatCode = chat.code;
    callDirection = 'out';
    callIncomingEncrypted = false;
    callPasscode = pass || null;
    callActive = true;
    callConnected = false;
    callSeconds = 0;
    callStats = freshCallStats();
    callTxSeq = 0; callTxAcc = []; callTxAccBytes = 0; callTxQueue = [];
    callTxPacketMs = CALL_PACKET_MS_DEFAULT; callTxBackoff = 0; callTxSending = false; callTxLastRtt = 0;
    callRxExpected = 1; callRxBuffer.clear(); callRxPlayHead = 0; callRxPrefilled = false;
    callRxLastPacketAt = Date.now();
    callMicMuted = false; callRemoteMuted = false; callPeerMuted = false;
    callMsg = null;
    const muteBtn = $('expMuteBtn'); if (muteBtn) muteBtn.classList.remove('active');
    const spkBtn = $('expSpeakerBtn'); if (spkBtn) spkBtn.classList.remove('active');

    callListenOnly = !micOk;
    if (callListenOnly) callMicMuted = true;

    let offerKey = null;
    callKey = null; callKeyKind = 'none';
    if (pass && vaultAvailable()){
      try { callKey = await callDeriveKey(pass, callCid); callKeyKind = 'pass'; } catch(_){}
    } else {
      const chanKey = await channelKey(chat);
      if (chanKey){
        callKey = chanKey;
        callKeyKind = 'e2e';
      } else if (window.crypto && crypto.subtle){
        try {
          const raw = crypto.getRandomValues(new Uint8Array(32));
          callKey = await crypto.subtle.importKey('raw', raw, { name:'AES-GCM' }, true, ['encrypt','decrypt']);
          offerKey = bufToB64(raw);
          callKeyKind = 'session';
        } catch(_){ callKey = null; callKeyKind = 'none'; }
      }
    }

    resetCallDataUI();
    prepareCallUI(true);
    $('callScreen').classList.add('show');
    $('callPeerName').textContent = chat.title || chat.code;
    $('callAvatar').textContent = avatarText(chat.title || chat.code);
    $('callStateText').textContent = callPasscode ? 'Calling… encrypted' : (state.ring === false ? 'Calling… silent' : 'Calling… ringing');
    $('callAcceptBtn').style.display = 'none';
    $('callTimerDisplay').style.display = 'none';
    updateCallTimerUI();
    addCallMessage('out');
    updateCallDataUI();

    playRingtone();
    logCallData('out', '↑ offer sent over ntfy');
    const r = await sendControlEx(chat.code,
      { t:'v_offer', v:2, cid:callCid, pass: !!callPasscode, k: offerKey, e2e: callKeyKind === 'e2e' ? 1 : 0, nm: state.name },
      { ephemeral:true, raw:true, timeout:15000 });

    if (!r.id){
      callError(r.error || 'could not send the call offer');
      toast('Could not reach the other side');
      terminateCall(false, 'failed');
      return;
    }
    logCallData('out', '↑ offer accepted by ntfy');
    clearTimeout(callTimeout);
    callTimeout = setTimeout(() => {
      if (callActive && !callConnected){
        toast('No answer');
        terminateCall(true, 'missed');
      }
    }, CALL_RING_TIMEOUT_MS);
  }

  /* ---------- incoming call ---------- */
  async function handleIncomingCallOffer(chat, from, opts){
    if (from === state.name) return;
    if (callActive){
      if (callChatCode === chat.code && callDirection === 'in' && !callConnected) return;
      sendControl(chat.code, { t:'v_reject', busy:1 }, true);
      return;
    }
    if (mediaRecorder && mediaRecorder.state === 'recording'){ /* a call wins, recording stops */ stopRecording(false); }

    callCid = (opts && opts.cid) || ('c' + Date.now().toString(36));
    callChatCode = chat.code;
    callDirection = 'in';
    callIncomingEncrypted = !!(opts && opts.pass);
    callPasscode = null;
    callKey = null; callKeyKind = 'none';
    const offeredKey = (!callIncomingEncrypted && opts) ? opts.k : null;
    callActive = true;
    callConnected = false;
    callSeconds = 0;
    callStats = freshCallStats();
    callTxSeq = 0; callTxAcc = []; callTxAccBytes = 0; callTxQueue = [];
    callTxPacketMs = CALL_PACKET_MS_DEFAULT; callTxBackoff = 0; callTxSending = false;
    callRxExpected = 1; callRxBuffer.clear(); callRxPlayHead = 0; callRxPrefilled = false;
    callRxLastPacketAt = Date.now();
    callMicMuted = false; callRemoteMuted = false; callPeerMuted = false;
    callMsg = null;
    const muteBtn = $('expMuteBtn'); if (muteBtn) muteBtn.classList.remove('active');
    const spkBtn = $('expSpeakerBtn'); if (spkBtn) spkBtn.classList.remove('active');

    callListenOnly = false;

    // Bring the ringing chat into focus so the call screen is not hidden behind another chat.
    if (state.activeCode !== chat.code){
      state.activeCode = chat.code;
      renderChatList();
      renderMessages();
    }

    resetCallDataUI();
    prepareCallUI(true);
    $('callScreen').classList.add('show');
    $('callPeerName').textContent = chat.title || chat.code;
    $('callAvatar').textContent = avatarText(chat.title || chat.code);
    $('callStateText').textContent = 'Incoming ' + (callIncomingEncrypted ? 'encrypted ' : '') + 'call from ' + from;
    $('callAcceptBtn').style.display = 'flex';
    $('callTimerDisplay').style.display = 'none';
    updateCallTimerUI();
    addCallMessage('in');
    updateCallDataUI();
    logCallData('in', '↓ offer received from ' + from);
    playRingtone();
    notifyUser('Incoming call', ((opts && opts.nm) ? opts.nm : from) + ' is calling');

    clearTimeout(callTimeout);
    callTimeout = setTimeout(() => {
      if (callActive && !callConnected){
        toast('Missed call from ' + from);
        terminateCall(false, 'missed');
      }
    }, CALL_RING_TIMEOUT_MS);

    /* Deriving the call key can take a few milliseconds; ringing must not wait. */
    (async () => {
      try {
        if (!callActive || callIncomingEncrypted || callKey) return;
        const chanKey = await channelKey(chat);
        if (!callActive || callKey) return;
        if (chanKey){ callKey = chanKey; callKeyKind = 'e2e'; return; }
        if (offeredKey && window.crypto && crypto.subtle){
          callKey = await callImportRawKey(offeredKey);
          callKeyKind = 'session';
        }
      } catch(_){}
    })();
  }

  async function acceptCall(){
    if (!callActive || callConnected || callDirection !== 'in') return;
    unlockAudio();
    let micOk = false;
    try { await acquireMic(); micOk = true; }
    catch(err){
      const go = await uiConfirm(
        (micErrorText(err) || 'No microphone was found on this device.') +
        '\n\nAnswer anyway and you will hear the caller, but they will not hear you. ' +
        'Declining sends a normal "declined" back to them.',
        { title:'Answer without a microphone', ok:'Answer listen only', cancel:'Decline call' });
      if (!go){
        const chat0 = state.chats.find(c => c.code === callChatCode) || activeChat();
        if (chat0) sendControl(chat0.code, { t:'v_reject' }, true);
        terminateCall(false, 'declined');
        return;
      }
    }
    const chat = state.chats.find(c => c.code === callChatCode) || activeChat();
    if (!chat){ terminateCall(false, 'declined'); return; }
    callListenOnly = !micOk;
    if (callListenOnly) callMicMuted = true;

    if (callIncomingEncrypted){
      if (!vaultAvailable()){
        toast('Encrypted calls need an https page');
        sendControl(chat.code, { t:'v_reject' }, true);
        terminateCall(false, 'declined');
        return;
      }
      const pass = await askPasscode({ title:'Encrypted call', desc:'Enter the passcode the caller used.', ok:'Join call' });
      if (pass === null){
        sendControl(chat.code, { t:'v_reject' }, true);
        terminateCall(false, 'declined');
        return;
      }
      callPasscode = pass;
      try { callKey = await callDeriveKey(pass, callCid || 'call'); callKeyKind = 'pass'; }
      catch(_){ callKey = null; callKeyKind = 'none'; }
    } else if (!callKey){
      const chanKey = await channelKey(chat);
      if (chanKey){ callKey = chanKey; callKeyKind = 'e2e'; }
    }

    await sendControl(chat.code, { t:'v_accept' }, true);
    await callMarkConnected();
  }

  async function handleCallAccepted(chat, from){
    if (!callActive || callConnected || callDirection !== 'out') return;
    if (callChatCode && chat.code !== callChatCode) return;
    logCallData('in', '↓ call accepted');
    await callMarkConnected();
  }

  function handleCallRejected(chat, from, c){
    if (!callActive) return;
    if (callConnected){ handleCallEndSignal(chat, from); return; }
    toast((c && c.busy) ? 'The other side is in a call' : ((from || 'The other side') + ' declined the call'));
    logCallData('err', '! call declined');
    terminateCall(false, 'declined');
  }

  function handleCallEndSignal(chat, from){
    if (from === state.name || !callActive) return;
    toast(from + ' ended the call');
    terminateCall(false, callConnected ? 'ended' : (callDirection === 'in' ? 'missed' : 'cancelled'));
  }

  function terminateCall(sendSignal, status){
    const wasActive = callActive;
    const wasConnected = callConnected;
    const chatCode = callChatCode;

    if (sendSignal !== false && wasActive && chatCode){
      const payload = wasConnected ? { t:'v_end' } : { t:'v_reject' };
      sendControl(chatCode, payload, true);
    }

    stopRingtone();
    stopCallCapture();
    clearInterval(callTimerInterval); callTimerInterval = null;
    clearInterval(callHeartbeat); callHeartbeat = null;
    clearInterval(callRxWatch); callRxWatch = null;
    clearTimeout(callRxGapTimer); callRxGapTimer = null;
    clearTimeout(callTimeout); callTimeout = null;
    if (callRxGain){ try { callRxGain.disconnect(); } catch(_){} callRxGain = null; }
    if (callSinkGain){ try { callSinkGain.disconnect(); } catch(_){} callSinkGain = null; }

    if (wasActive){
      finalizeCallMessage(status || (wasConnected ? 'ended' : (callDirection === 'in' ? 'missed' : 'cancelled')));
    }

    callActive = false;
    callConnected = false;
    callSeconds = 0;
    callDirection = 'out';
    callChatCode = null;
    callCid = null;
    callPasscode = null;
    callKey = null; callKeyKind = 'none';
    callIncomingEncrypted = false;
    callMsg = null;
    callStats = freshCallStats();
    callTxQueue = []; callTxAcc = []; callTxAccBytes = 0; callTxSeq = 0;
    callTxSending = false; callTxBackoff = 0; callTxLastRtt = 0; callTxPacketMs = CALL_PACKET_MS_DEFAULT;
    callRxExpected = null; callRxBuffer.clear();
    callRxPlayHead = 0; callRxPrefilled = false; callRxLastPacketAt = 0;
    callMicMuted = false; callRemoteMuted = false; callPeerMuted = false; callListenOnly = false;

    const cs = $('callScreen');
    if (cs) cs.classList.remove('show', 'exp-call-ui', 'ringing');
    const acc = $('callAcceptBtn'); if (acc) acc.style.display = 'none';
    const tm = $('callTimerDisplay'); if (tm) tm.style.display = 'none';
    const muteBtn = $('expMuteBtn'); if (muteBtn) muteBtn.classList.remove('active');
    const spkBtn = $('expSpeakerBtn'); if (spkBtn) spkBtn.classList.remove('active');
    updateCallDataUI();
  }

