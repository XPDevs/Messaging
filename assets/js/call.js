/* call.js
   Standalone call page: join a code, signal and ring.
   Part of the ntfy Chat front end. */

  (() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const RATE = 8000, FRAME = 160, PACKET = 1920, QUEUE_MAX = 6;
    const clientId = 'call-' + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2));
    let room = '', source = null, online = false, phase = 'idle', session = null;
    let scanStream = null, scanTimer = null, scanGeneration = 0;
    let audio = null, mic = null, capture = null, processor = null, sink = null, output = null;
    let muted = false, speakerMuted = false, listenOnly = false, peerMuted = false;
    let pieces = [], pieceBytes = 0, queue = [], sending = false, txSeq = 0;
    let rxSeq = null, rxQueue = new Map(), rxTimer = null, playHead = 0;
    let ringTimeout = null, timer = null, heartbeat = null, watchdog = null, startedAt = 0, lastPeer = 0;
    let savedRingtone = true;
    try { savedRingtone = localStorage.getItem('ntfy_ring') !== '0'; } catch (_) {}
    $('ringToggle').checked = savedRingtone;

    function updateConnection(text, kind){
      $('connectionText').textContent = text;
      $('connectionDot').className = 'dot' + (kind ? ' ' + kind : '');
      $('callBtn').disabled = !online || phase !== 'idle';
    }
    function notice(text){ $('notice').textContent = text || ''; }
    function render(){
      const active = phase !== 'idle';
      $('roomCode').disabled = active;
      $('joinBtn').disabled = active;
      $('generateBtn').disabled = active;
      $('showQrBtn').disabled = active;
      $('scanQrBtn').disabled = active;
      if (active){ stopScan(); $('qrSharePanel').classList.add('hidden'); }
      $('callBtn').classList.toggle('hidden', active);
      $('callBtn').disabled = !online || active;
      $('acceptBtn').classList.toggle('hidden', phase !== 'incoming');
      $('endBtn').classList.toggle('hidden', !active);
      $('endBtn').textContent = phase === 'incoming' ? 'Decline' : 'End call';
      $('muteBtn').disabled = phase !== 'connected' || listenOnly;
      $('speakerBtn').disabled = phase !== 'connected';
      $('muteBtn').setAttribute('aria-pressed', String(muted));
      $('speakerBtn').setAttribute('aria-pressed', String(speakerMuted));
      $('callTitle').textContent = phase === 'incoming' ? 'Incoming call' : phase === 'outgoing' ? 'Calling…' : phase === 'connected' ? 'On a call' : 'Ready when you are';
      $('callState').textContent = phase === 'incoming' ? 'Someone is calling on this code' : phase === 'outgoing' ? 'Waiting for an answer' : phase === 'connected' ? (listenOnly ? 'Listen only · microphone unavailable' : peerMuted ? 'The other person is muted' : 'Connected') : (online ? 'You are ready to call or receive a call' : 'Join a code to make or receive a call');
      if (phase !== 'connected') $('callTimer').textContent = '';
    }
    function stopRing(){ const r = $('ringtone'); r.pause(); r.currentTime = 0; }
    function startRing(){
      stopRing();
      if ($('ringToggle').checked){
        const play = $('ringtone').play();
        if (play && play.catch) play.catch(() => notice('Tap Answer to join; your browser blocked the ringtone.'));
      }
    }
    function url(){ return 'https://ntfy.sh/' + encodeURIComponent(room); }
    async function signal(payload){
      if (!room) return false;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      try {
        const response = await fetch(url() + '?cache=no&title=' + encodeURIComponent(clientId), {
          method:'POST', body:'Caller: @@ntfyJ#' + JSON.stringify(payload), signal:controller.signal
        });
        if (!response.ok) throw new Error('ntfy returned HTTP ' + response.status);
        return true;
      } catch (err){
        if (payload.t !== 'v_audio' && payload.t !== 'v_keep') notice('Could not send call signal: ' + (err.name === 'AbortError' ? 'request timed out' : err.message));
        return false;
      } finally { clearTimeout(timeout); }
    }
    function stopScan(){
      scanGeneration++;
      clearTimeout(scanTimer); scanTimer = null;
      if (scanStream){ scanStream.getTracks().forEach(track => track.stop()); scanStream = null; }
      $('qrVideo').srcObject = null;
      $('qrScanPanel').classList.add('hidden');
    }
    function showQr(){
      if (phase !== 'idle') return;
      const code = $('roomCode').value;
      if (!/^\d{11}$/.test(code)){ notice('Enter or generate an 11-digit code first.'); return; }
      if (typeof qrcode !== 'function'){ notice('QR generator could not load.'); return; }
      try {
        stopScan();
        const qr = qrcode(0, 'M');
        qr.addData(code, 'Numeric'); qr.make();
        const count = qr.getModuleCount(), scale = 8, quiet = 4;
        const canvas = $('qrCanvas'), ctx = canvas.getContext('2d');
        canvas.width = canvas.height = (count + quiet * 2) * scale;
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#000';
        for (let y = 0; y < count; y++) for (let x = 0; x < count; x++){
          if (qr.isDark(y, x)) ctx.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
        }
        $('qrSharePanel').classList.remove('hidden');
        notice('');
      } catch (err){ notice('Could not generate QR code: ' + err.message); }
    }
    function scannedCode(value){
      const text = String(value || '').trim();
      if (/^\d{11}$/.test(text)) return text;
      try {
        const link = new URL(text);
        const code = link.searchParams.get('code');
        if ((link.protocol === 'https:' || link.protocol === 'http:') && /^\d{11}$/.test(code || '')) return code;
      } catch (_) {}
      return null;
    }
    async function startScan(){
      if (phase !== 'idle') return;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ notice('Camera access requires HTTPS or localhost and a supported browser.'); return; }
      if (typeof jsQR !== 'function'){ notice('QR scanner could not load.'); return; }
      stopScan();
      const generation = scanGeneration;
      $('qrSharePanel').classList.add('hidden');
      $('qrScanPanel').classList.remove('hidden');
      notice('Allow camera access to scan a call code.');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
        if (generation !== scanGeneration || phase !== 'idle'){ stream.getTracks().forEach(track => track.stop()); return; }
        scanStream = stream;
        const video = $('qrVideo'); video.srcObject = stream;
        await video.play();
        if (generation !== scanGeneration) return;
        notice('');
        const canvas = $('scanCanvas'), ctx = canvas.getContext('2d', {willReadFrequently:true});
        const scanFrame = () => {
          if (generation !== scanGeneration || !scanStream) return;
          try {
            if (video.readyState >= 2 && video.videoWidth && video.videoHeight){
              const scale = Math.min(1, 640 / video.videoWidth);
              canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
              canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const result = jsQR(pixels.data, pixels.width, pixels.height, {inversionAttempts:'attemptBoth'});
              if (result){
                const code = scannedCode(result.data);
                if (code){ $('roomCode').value = code; stopScan(); notice('Call code scanned. Tap Join to connect.'); return; }
                notice('That QR code does not contain a valid call code.');
              }
            }
            scanTimer = setTimeout(scanFrame, 150);
          } catch (err){ stopScan(); notice('Could not scan QR code: ' + err.message); }
        };
        scanFrame();
      } catch (err){
        if (generation !== scanGeneration) return;
        stopScan();
        notice(err.name === 'NotAllowedError' ? 'Camera permission denied. Allow camera access to scan.' : 'Could not open the camera: ' + err.message);
      }
    }
    function join(){
      if (phase !== 'idle') return;
      const code = $('roomCode').value.replace(/\D/g, '');
      if (!/^\d{11}$/.test(code)){ notice('Enter an 11-digit call code.'); return; }
      if (!/^https?:$/.test(location.protocol)){ notice('Open this app on HTTPS or localhost to use calls.'); return; }
      stopScan();
      if (source) source.close();
      room = code; online = false; notice('');
      updateConnection('Connecting to ' + room + '…');
      render();
      const stream = new EventSource(url() + '/sse');
      source = stream;
      stream.onopen = () => { if (source !== stream) return; online = true; updateConnection('Listening on ' + room, 'online'); render(); };
      stream.onerror = () => { if (source !== stream) return; online = false; updateConnection('Connection lost · reconnecting…', 'error'); render(); };
      stream.onmessage = event => {
        if (source !== stream) return;
        try {
          const data = JSON.parse(event.data);
          if (data.event !== 'message' || data.title === clientId || typeof data.message !== 'string') return;
          const text = data.message.slice(data.message.indexOf(':') + 1).trim();
          let payload;
          if (text.startsWith('@@ntfyJ#')) payload = JSON.parse(text.slice(8));
          else if (text.startsWith('@@ntfy#')) payload = JSON.parse(new TextDecoder().decode(fromB64(text.slice(7))));
          if (payload) handleSignal(payload, data.title || '');
        } catch (_) { /* Ignore unrelated topic events. */ }
      };
    }
    function randomCode(){
      const values = new Uint8Array(11); crypto.getRandomValues(values);
      return Array.from(values, (v, i) => String(i === 0 ? 1 + v % 9 : v % 10)).join('');
    }
    function context(){
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) throw new Error('Web Audio is unavailable in this browser');
      if (!audio || audio.state === 'closed') audio = new Audio();
      return audio;
    }
    async function prepareMic(expected){
      listenOnly = false;
      try {
        const ctx = context();
        if (ctx.state === 'suspended') await ctx.resume();
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Microphone access is unavailable');
        let stream;
        try { stream = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}}); }
        catch (err){ if (err.name !== 'OverconstrainedError') throw err; stream = await navigator.mediaDevices.getUserMedia({audio:true}); }
        if (session !== expected){ stream.getTracks().forEach(track => track.stop()); return false; }
        mic = stream;
      } catch (err){
        if (session !== expected) return false;
        listenOnly = true; muted = true;
        notice('Microphone unavailable. You can listen, but the other person cannot hear you.');
      }
      return session === expected;
    }
    function toB64(bytes){ let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); }
    function fromB64(s){ const bin = atob(s); return Uint8Array.from(bin, c => c.charCodeAt(0)); }
    async function makeKey(){
      if (!window.crypto || !crypto.subtle) throw new Error('Encryption requires HTTPS or localhost');
      const raw = crypto.getRandomValues(new Uint8Array(32));
      return {key:await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt','decrypt']), raw:toB64(raw)};
    }
    async function importKey(raw){ return crypto.subtle.importKey('raw', fromB64(raw), 'AES-GCM', false, ['encrypt','decrypt']); }
    async function encrypt(key, bytes){ const iv = crypto.getRandomValues(new Uint8Array(12)); const encrypted = await crypto.subtle.encrypt({name:'AES-GCM',iv}, key, bytes); return toB64(iv) + '.' + toB64(new Uint8Array(encrypted)); }
    async function decrypt(key, text){ const parts = text.split('.'); if (parts.length !== 2) throw new Error('Invalid audio'); return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:fromB64(parts[0])}, key, fromB64(parts[1]))); }
    async function startCall(){
      if (!online || phase !== 'idle') return;
      notice(''); phase = 'outgoing'; session = {cid: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2,8), key:null, peer:null};
      const current = session; render();
      if (!await prepareMic(current)) return;
      try {
        const result = await makeKey();
        if (session !== current) return;
        current.key = result.key;
        startRing();
        const sent = await signal({t:'v_offer',v:2,cid:current.cid,pass:false,k:result.raw,e2e:0,nm:'Caller'});
        if (session !== current) return;
        if (!sent){ endCall(false); return; }
        ringTimeout = setTimeout(() => { if (session === current && phase === 'outgoing'){ endCall(true); notice('No answer.'); } }, 45000);
      } catch (err){ if (session === current){ endCall(false); notice(err.message); } }
    }
    async function answerCall(){
      if (phase !== 'incoming' || !session) return;
      const current = session; $('acceptBtn').disabled = true;
      try {
        if (!await prepareMic(current)) return;
        if (!current.key) current.key = await importKey(current.rawKey);
        if (session !== current) return;
        if (!await signal({t:'v_accept',cid:current.cid})){ if (session === current) endCall(false); return; }
        if (session === current) connected();
      } catch (err){ if (session === current){ endCall(false); notice('Could not answer: ' + err.message); } }
      finally { $('acceptBtn').disabled = false; }
    }
    function handleSignal(payload, sender){
      if (payload.t === 'v_offer'){
        if (phase !== 'idle'){ signal({t:'v_busy',cid:payload.cid}); return; }
        if (!payload.k || payload.pass || payload.e2e){ notice('This caller uses an unsupported call encryption mode.'); signal({t:'v_reject',cid:payload.cid}); return; }
        session = {cid:payload.cid || '',rawKey:payload.k,key:null,peer:sender}; phase = 'incoming'; notice(''); render(); startRing();
        const current = session;
        ringTimeout = setTimeout(() => { if (session === current && phase === 'incoming'){ endCall(false); notice('Missed call.'); } }, 45000);
        return;
      }
      if (!session || (payload.cid && payload.cid !== session.cid) || (session.peer && sender && sender !== session.peer)) return;
      if (payload.t === 'v_accept' && phase === 'outgoing'){ session.peer = sender; connected(); }
      else if (payload.t === 'v_reject' || payload.t === 'v_busy' || payload.t === 'v_end'){ endCall(false); notice(payload.t === 'v_busy' || payload.busy ? 'The other person is busy.' : 'The call ended.'); }
      else if (phase === 'connected'){
        if (payload.t === 'v_audio') receiveAudio(payload, session);
        else if (payload.t === 'v_keep') lastPeer = Date.now();
        else if (payload.t === 'v_mute'){ lastPeer = Date.now(); peerMuted = !!payload.on; render(); }
      }
    }
    function connected(){
      if (!session || phase === 'connected') return;
      phase = 'connected'; stopRing(); clearTimeout(ringTimeout); ringTimeout = null;
      startedAt = lastPeer = Date.now(); render(); updateTimer();
      timer = setInterval(updateTimer, 1000);
      heartbeat = setInterval(() => { if (session && phase === 'connected') signal({t:'v_keep',cid:session.cid}); }, 12000);
      watchdog = setInterval(() => { if (session && phase === 'connected' && Date.now() - lastPeer > 60000){ endCall(false); notice('Call ended: connection to the other person was lost.'); } }, 5000);
      signal({t:'v_mute',cid:session.cid,on:muted ? 1 : 0,nom:listenOnly ? 1 : 0});
      if (!listenOnly){ try { startCapture(); } catch (err){ listenOnly = true; muted = true; notice('Microphone capture failed. This call is listen only.'); signal({t:'v_mute',cid:session.cid,on:1,nom:1}); render(); } }
    }
    function updateTimer(){ const seconds = Math.floor((Date.now() - startedAt) / 1000); $('callTimer').textContent = String(Math.floor(seconds / 60)).padStart(2,'0') + ':' + String(seconds % 60).padStart(2,'0'); }
    function endCall(send){
      if (!session) return;
      const current = session, oldPhase = phase;
      session = null; phase = 'idle';
      if (send) signal({t:oldPhase === 'connected' ? 'v_end' : 'v_reject',cid:current.cid});
      stopRing(); clearTimeout(ringTimeout); clearTimeout(rxTimer); clearInterval(timer); clearInterval(heartbeat); clearInterval(watchdog);
      ringTimeout = rxTimer = timer = heartbeat = watchdog = null;
      if (processor){ processor.onaudioprocess = null; processor.disconnect(); processor = null; }
      if (capture){ capture.disconnect(); capture = null; }
      if (sink){ sink.disconnect(); sink = null; }
      if (output){ output.disconnect(); output = null; }
      if (mic){ mic.getTracks().forEach(track => track.stop()); mic = null; }
      pieces = []; pieceBytes = 0; queue = []; txSeq = 0; rxSeq = null; rxQueue.clear(); playHead = 0;
      muted = speakerMuted = listenOnly = peerMuted = false; render();
    }
    function encode(sample){
      let sign = 0; if (sample < 0){ sign = 128; sample = -sample; }
      sample = Math.min(32635, sample) + 132;
      let exponent = 7; for (let mask = 0x4000; !(sample & mask) && exponent > 0; exponent--, mask >>= 1) {}
      return (~(sign | (exponent << 4) | ((sample >> (exponent + 3)) & 15))) & 255;
    }
    function decode(byte){ const u = (~byte) & 255; let sample = ((u & 15) << 3) + 132; sample <<= (u & 112) >> 4; return ((u & 128) ? 132 - sample : sample - 132) / 32768; }
    function startCapture(){
      const ctx = context(); capture = ctx.createMediaStreamSource(mic); processor = ctx.createScriptProcessor(2048,1,1); sink = ctx.createGain(); sink.gain.value = 0;
      let phaseOffset = 0, frame = new Uint8Array(FRAME), fill = 0;
      processor.onaudioprocess = event => {
        if (phase !== 'connected' || muted) { fill = 0; return; }
        const input = event.inputBuffer.getChannelData(0), ratio = ctx.sampleRate / RATE;
        let i = phaseOffset;
        while (i < input.length){
          frame[fill++] = encode(Math.round(Math.max(-1,Math.min(1,input[Math.floor(i)])) * 32767));
          if (fill === FRAME){ pieces.push(frame); pieceBytes += frame.length; frame = new Uint8Array(FRAME); fill = 0; if (pieceBytes >= PACKET) flush(); }
          i += ratio;
        }
        phaseOffset = i - input.length;
      };
      capture.connect(processor); processor.connect(sink); sink.connect(ctx.destination);
    }
    function flush(){
      const packet = new Uint8Array(pieceBytes); let offset = 0;
      for (const part of pieces){ packet.set(part,offset); offset += part.length; }
      pieces = []; pieceBytes = 0; queue.push(packet);
      if (queue.length > QUEUE_MAX) queue.shift();
      pump();
    }
    async function pump(){
      if (sending) return;
      sending = true;
      try {
        while (queue.length && session && phase === 'connected' && !muted){
          const current = session, bytes = queue.shift(), seq = ++txSeq;
          try {
            const data = await encrypt(current.key,bytes);
            if (session !== current || phase !== 'connected' || muted) break;
            const ok = await signal({t:'v_audio',cid:current.cid,seq,ms:Math.round(bytes.length/RATE*1000),e:1,d:data});
            if (!ok && session === current){ notice('Call audio is delayed or rate limited by ntfy.'); await new Promise(resolve => setTimeout(resolve,1000)); }
          } catch (err){ if (session === current) notice('Could not send call audio: ' + err.message); }
        }
      } finally { sending = false; if (queue.length && phase === 'connected' && !muted) pump(); }
    }
    async function receiveAudio(payload, current){
      try {
        const bytes = payload.e ? await decrypt(current.key,payload.d) : fromB64(payload.d);
        if (session !== current || phase !== 'connected' || !bytes.length) return;
        lastPeer = Date.now();
        const seq = Number(payload.seq) || 0;
        if (!seq){ play(bytes); return; }
        if (rxSeq === null) rxSeq = seq;
        if (seq < rxSeq) return;
        rxQueue.set(seq,bytes); drain();
        if (rxQueue.size && !rxTimer) rxTimer = setTimeout(skipGap,320);
      } catch (_) { notice('Could not decode incoming audio.'); }
    }
    function drain(){ while (rxQueue.has(rxSeq)){ const bytes = rxQueue.get(rxSeq); rxQueue.delete(rxSeq++); play(bytes); } }
    function skipGap(){ rxTimer = null; if (!rxQueue.size || phase !== 'connected') return; rxSeq = Math.min(...rxQueue.keys()); drain(); if (rxQueue.size) rxTimer = setTimeout(skipGap,320); }
    function play(bytes){
      const ctx = context(); if (!output){ output = ctx.createGain(); output.gain.value = speakerMuted ? 0 : 1; output.connect(ctx.destination); }
      const buffer = ctx.createBuffer(1,bytes.length,RATE), channel = buffer.getChannelData(0), fade = Math.min(48,Math.floor(bytes.length/2));
      for (let i=0;i<bytes.length;i++){ let gain = 1; if (i < fade) gain = i/fade; else if (i >= bytes.length-fade) gain = (bytes.length-1-i)/fade; channel[i] = decode(bytes[i])*gain; }
      const node = ctx.createBufferSource(); node.buffer = buffer; node.connect(output);
      if (playHead < ctx.currentTime + .02) playHead = ctx.currentTime + .12;
      if (playHead > ctx.currentTime + 1.4) playHead = ctx.currentTime + .2;
      node.start(playHead); playHead += buffer.duration;
    }
    $('roomCode').addEventListener('input', event => { event.target.value = event.target.value.replace(/\D/g,'').slice(0,11); $('qrSharePanel').classList.add('hidden'); });
    $('roomCode').addEventListener('keydown', event => { if (event.key === 'Enter') join(); });
    $('generateBtn').addEventListener('click', () => { $('roomCode').value = randomCode(); $('qrSharePanel').classList.add('hidden'); notice('Share this code with the person you want to call.'); });
    $('showQrBtn').addEventListener('click', showQr);
    $('closeQrBtn').addEventListener('click', () => $('qrSharePanel').classList.add('hidden'));
    $('scanQrBtn').addEventListener('click', startScan);
    $('stopScanBtn').addEventListener('click', stopScan);
    $('joinBtn').addEventListener('click', join);
    $('callBtn').addEventListener('click', startCall);
    $('acceptBtn').addEventListener('click', answerCall);
    $('endBtn').addEventListener('click', () => { endCall(true); notice('Call ended.'); });
    $('muteBtn').addEventListener('click', () => {
      if (phase !== 'connected' || listenOnly) return;
      muted = !muted; if (muted){ pieces = []; pieceBytes = 0; queue = []; }
      signal({t:'v_mute',cid:session.cid,on:muted ? 1 : 0,nom:0}); render();
    });
    $('speakerBtn').addEventListener('click', () => { if (phase !== 'connected') return; speakerMuted = !speakerMuted; if (output) output.gain.value = speakerMuted ? 0 : 1; render(); });
    $('ringToggle').addEventListener('change', () => { try { localStorage.setItem('ntfy_ring', $('ringToggle').checked ? '1' : '0'); } catch (_) {} if (!$('ringToggle').checked) stopRing(); else if (phase === 'incoming' || phase === 'outgoing') startRing(); });
    window.addEventListener('beforeunload', () => { stopScan(); if (source) source.close(); if (mic) mic.getTracks().forEach(track => track.stop()); });
    const code = new URLSearchParams(location.search).get('code');
    if (code && /^\d{11}$/.test(code)) $('roomCode').value = code;
    render();
  })();
  