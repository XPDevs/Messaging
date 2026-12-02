/* messages.js
   Sending and receiving text, parts, attachments, media and the composer hint.
   Part of the ntfy Chat front end. */
  /* ============== CHUNKED SENDING + RECEIVING (kills HTTP 413) ==============
     ntfy answers 413 when one request is bigger than it accepts. Instead of
     failing, a long message or a big file is now cut into parts, each part is
     posted as its own ntfy message, and the other side glues the parts back
     together in order. If ntfy still says 413 the part size is halved and the
     upload restarts; the size that worked is remembered for next time.

     Parts are sized in UTF-8 bytes, not characters, because emoji, accents and
     line breaks cost more than one byte each. Sender and receiver both keep
     what they sent or received for a while, and a receiver that notices a gap
     asks for exactly the missing parts, so one dropped ntfy message no longer
     costs the whole text or file.

       text  -> control messages { t:'tp', tid, i, n, m, s }  (~2.4 kB each)
       files -> PUT attachments carrying { fid, p, tp } in the Message header
       gap   -> { t:'tpr', tid, i:[...] } and { t:'fpr', fid, i:[...] } resends
     Nothing leaves ntfy.sh: no third-party upload host, no other transport.
     ======================================================================= */
  const TEXT_PART_BYTES    = 2400;  // payload budget for one part of a text
  const TEXT_BODY_LIMIT    = 3800;  // one whole ntfy body must stay under this
  const TEXT_SINGLE_BYTES  = 3200;  // above this a text is split up front
  const CONTROL_PART_BYTES = 2000;  // oversized control messages are split too
  const MAX_PARTS          = 600;   // sanity cap for inbound part counts
  const CHUNK_START_BYTES  = 512 * 1024;   // first guess for a big file
  const CHUNK_MIN_BYTES    = 48 * 1024;    // never go below this
  const CHUNK_MAX_FILE     = 25 * 1024 * 1024;
  const PART_TTL_MS        = 15 * 60 * 1000;  // how long a sender keeps parts to resend
  const PART_RECV_TTL_MS   = 10 * 60 * 1000;  // abandoned half-received files
  const PART_RETRY_MS      = [8000, 20000, 45000, 90000];
  const PARTS = new Map();        // fid -> file being rebuilt from chunks
  const TEXT_PARTS = new Map();   // from|tid -> long text being rebuilt
  const TEXT_SENDS = new Map();   // tid -> text parts the sender can resend
  const FILE_SENDS = new Map();   // fid -> file parts the sender can resend
  const CTL_PARTS = new Map();    // from|cid -> oversized control message being rebuilt

  function textBytes(s){ return new TextEncoder().encode(String(s == null ? '' : s)).length; }

  /* Tiny checksum so a clipped or corrupted part is spotted and asked for
     again instead of being glued into a message that only looks right. */
  function partSig(s){
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++){
      h ^= s.charCodeAt(i);
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return s.length.toString(36) + '.' + (h >>> 0).toString(36);
  }

  /* Split by UTF-8 cost, including the bytes JSON escaping adds, and never cut
     a surrogate pair in half. */
  function splitByBytes(s, budget){
    const out = [];
    let i = 0;
    while (i < s.length){
      let end = i, used = 0;
      while (end < s.length){
        const cp = s.codePointAt(end);
        const width = cp > 0xFFFF ? 2 : 1;
        const ch = s.charCodeAt(end);
        let cost;
        if (ch === 34 || ch === 92 || ch === 9 || ch === 10 || ch === 13 || ch === 8 || ch === 12) cost = 2;
        else if (ch < 0x20) cost = 6;
        else cost = textBytes(s.substr(end, width));
        if (used + cost > budget && end > i) break;
        used += cost;
        end += width;
        if (used >= budget) break;
      }
      if (end === i){ const cp = s.codePointAt(i); end = i + (cp > 0xFFFF ? 2 : 1); }
      out.push(s.slice(i, end));
      i = end;
    }
    return out.length ? out : [''];
  }

  function learnedChunkSize(){
    const v = Number(localStorage.getItem('ntfy_chunk_bytes')) || 0;
    return (v >= CHUNK_MIN_BYTES && v <= 4 * 1024 * 1024) ? v : 0;
  }
  function rememberChunkSize(n){
    if (!n || n < CHUNK_MIN_BYTES) return;
    try { localStorage.setItem('ntfy_chunk_bytes', String(Math.round(n))); } catch(_){}
  }

  async function postText(chat, body, msg, headers){
    if (LOCAL_ONLY){ msg.status = 'failed'; toast('Local file mode. Run a local server to send.'); saveChats(); rerender(); return; }
    if (textBytes(body) <= TEXT_SINGLE_BYTES){
      const r = await postControlBody(chat.code, body, { headers: headers, noQuery: true, timeout: 20000 });
      if (!r.tooLarge){
        if (r.id){
          msg.eventId = r.id;
          msg.status = 'sent';
          saveChats(); rerender();
          return;
        }
        msg.status = 'failed';
        msg.failReason = r.error || 'network error';
        toast('Send failed: ' + msg.failReason);
        saveChats(); rerender();
        return;
      }
    }
    await postTextChunked(chat, body, msg);
  }

  /* Part caches hold real bytes, so they are swept instead of growing for the
     life of the tab. */
  function sweepPartCaches(){
    const now = Date.now();
    TEXT_SENDS.forEach((v, k) => { if (now - v.at > PART_TTL_MS) TEXT_SENDS.delete(k); });
    FILE_SENDS.forEach((v, k) => { if (now - v.at > PART_TTL_MS) FILE_SENDS.delete(k); });
    PARTS.forEach((v, k) => { if (!v.rebuilding && now - v.started > PART_RECV_TTL_MS) PARTS.delete(k); });
    TEXT_PARTS.forEach((v, k) => { if (!v.timer && now - v.at > PART_RECV_TTL_MS) TEXT_PARTS.delete(k); });
    CTL_PARTS.forEach((v, k) => { if (now - v.at > 120000) CTL_PARTS.delete(k); });
  }

  function learnedTextBytes(){
    const v = Number(localStorage.getItem('ntfy_text_bytes')) || 0;
    return (v >= 600 && v <= 3600) ? v : 0;
  }
  function rememberTextBytes(n){
    if (!n || n < 600 || n > 3600) return;
    try { localStorage.setItem('ntfy_text_bytes', String(Math.round(n))); } catch(_){}
  }

  async function sendTextPart(code, entry, tid, i){
    const body = state.name + ': ' + CTL_RAW + JSON.stringify({
      t:'tp', tid, i, n: entry.parts.length, m: entry.parts[i], s: entry.sigs[i]
    });
    return postControlBody(code, body, { timeout: 20000, pace:'wire' });
  }

  /* Resend some, or all, parts of a text that is still in the sender cache.
     Used by the automatic repair loop and by a manual retry. */
  async function resendTextParts(chat, tid, indices){
    const entry = TEXT_SENDS.get(tid);
    if (!entry) return { ok:false, error:'parts expired' };
    if (Date.now() - entry.at > PART_TTL_MS){ TEXT_SENDS.delete(tid); return { ok:false, error:'parts expired' }; }
    const list = (Array.isArray(indices) && indices.length ? indices : entry.parts.map((_, i) => i))
      .map(n => Number(n)).filter(n => Number.isInteger(n) && n >= 0 && n < entry.parts.length);
    for (const i of list){
      const r = await sendTextPart((chat && chat.code) || entry.code, entry, tid, i);
      if (!r.id) return { ok:false, error:r.error || 'network error' };
    }
    entry.at = Date.now();
    return { ok:true };
  }

  async function postTextChunked(chat, body, msg){
    sweepPartCaches();
    const cut = body.indexOf(': ');
    const hasName = cut > 0 && cut <= 40;
    const payload = hasName ? body.slice(cut + 2) : body;
    const tid = 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    let budget = learnedTextBytes() || TEXT_PART_BYTES;
    let parts = splitByBytes(payload, budget);
    if (parts.length > MAX_PARTS){
      msg.status = 'failed';
      msg.failReason = 'message too long to split';
      toast('That message is too long to split safely. Shorten it a little.', 5000);
      saveChats(); rerender();
      return;
    }

    msg.tid = tid;
    msg.status = 'sending';
    delete msg.failReason;

    for (let round = 0; round < 3; round++){
      const entry = { code: chat.code, chat, parts, sigs: parts.map(partSig), at: Date.now() };
      TEXT_SENDS.set(tid, entry);
      msg.upload = { sent: 0, total: parts.length };
      saveChats();
      if (state.activeCode === chat.code) renderMessages();

      let failure = null, sent = 0;
      for (let i = 0; i < parts.length; i++){
        const r = await sendTextPart(chat.code, entry, tid, i);
        if (!r.id){ failure = r; break; }
        if (i === 0 && !msg.eventId){ msg.eventId = r.id; seenIds.add(r.id); }
        sent = i + 1;
        msg.upload.sent = sent;
        saveChats();
        if (state.activeCode === chat.code) renderMessages();
      }

      if (!failure){
        rememberTextBytes(budget);
        msg.status = 'sent';
        delete msg.upload;
        saveChats(); rerender();
        return;
      }

      if (failure.tooLarge && budget > 600){
        budget = Math.max(600, Math.floor(budget / 2));
        parts = splitByBytes(payload, budget);
        if (parts.length > MAX_PARTS) break;
        toast('ntfy refused that size (413), retrying in smaller parts', 3200);
        continue;
      }

      msg.status = 'failed';
      msg.failReason = failure.error || 'network error';
      delete msg.upload;
      saveChats(); rerender();
      toast('Stopped after part ' + sent + ' of ' + parts.length + ': ' + msg.failReason +
        '. The other side can ask for the missing parts, or tap the message to retry.', 6500);
      return;
    }

    msg.status = 'failed';
    msg.failReason = 'could not be cut small enough for ntfy';
    delete msg.upload;
    saveChats(); rerender();
    toast('Send failed: the message could not be cut small enough for ntfy.', 5000);
  }

  /* ---- receiving a long text that was split ---- */
  function receiveTextPart(chat, from, c, base){
    if (!c || !c.tid) return;
    const total = Math.max(1, Number(c.n) || 1);
    if (total > MAX_PARTS) return;
    const key = from + '|' + c.tid;
    let entry = TEXT_PARTS.get(key);
    if (!entry || entry.total !== total){
      entry = { total, tid: c.tid, from, chat, base, got: new Array(total).fill(null),
        filled: 0, at: Date.now(), tries: 0, timer: null };
      TEXT_PARTS.set(key, entry);
    }
    const i = Math.max(0, Math.min(total - 1, Number(c.i) || 0));
    const part = String(c.m == null ? '' : c.m);
    /* a part that does not match its checksum counts as missing */
    if (c.s && partSig(part) !== String(c.s)){ armTextRepair(key, entry); return; }
    if (entry.got[i] == null){ entry.got[i] = part; entry.filled++; }
    entry.at = Date.now();
    if (entry.filled >= entry.total){
      if (entry.timer){ clearTimeout(entry.timer); entry.timer = null; }
      TEXT_PARTS.delete(key);
      /* an earlier placeholder is replaced by the real message, not joined by it */
      if (chat.messages.some(x => x.incomplete && x.tid === entry.tid)){
        chat.messages = chat.messages.filter(x => !(x.incomplete && x.tid === entry.tid));
      }
      handleIncomingTextPayload(chat, from, entry.base || base, entry.got.join(''));
      return;
    }
    armTextRepair(key, entry);
  }

  /* Wait a little, then ask the sender for exactly the parts that are missing.
     That is the redundancy: the sender keeps its parts for fifteen minutes, so
     one dropped ntfy message no longer loses the whole text. */
  function armTextRepair(key, entry){
    if (entry.timer) return;
    if (entry.tries >= PART_RETRY_MS.length){ finishPartialText(key, entry); return; }
    const delay = PART_RETRY_MS[entry.tries];
    entry.timer = setTimeout(async () => {
      entry.timer = null;
      const missing = [];
      for (let i = 0; i < entry.total; i++) if (entry.got[i] == null) missing.push(i);
      if (!missing.length) return;
      entry.tries++;
      await sendControlEx(entry.chat.code, { t:'tpr', tid: entry.tid, i: missing }, { raw:true, ephemeral:true });
      armTextRepair(key, entry);
    }, delay);
  }

  /* Nothing is dropped silently: if parts never arrive, the conversation shows
     what happened and keeps a button that asks for them again. */
  function finishPartialText(key, entry){
    TEXT_PARTS.delete(key);
    if (entry.timer){ clearTimeout(entry.timer); entry.timer = null; }
    const missing = [];
    for (let i = 0; i < entry.total; i++) if (entry.got[i] == null) missing.push(i);
    if (!missing.length) return;
    const chat = entry.chat;
    if (!chat) return;
    if (chat.messages.some(x => x.incomplete && x.tid === entry.tid)) return;
    const msg = Object.assign({}, entry.base || {}, {
      sender: entry.from, kind:'text', text:'', incomplete:true, status:'received',
      tid: entry.tid, missing, total: entry.total,
      note: 'Long message incomplete: ' + missing.length + ' of ' + entry.total +
        ' parts did not arrive. The sender can send them again for fifteen minutes.'
    });
    deliver(chat, msg);
    notifyMsg({ sender: entry.from, text:'A long message could not be received in full' });
  }

  async function requestTextRepair(chat, m){
    if (!chat || !m || !m.tid) return;
    await sendControlEx(chat.code, { t:'tpr', tid: m.tid, i: m.missing || null }, { raw:true, ephemeral:true });
    toast('Asked for the missing parts again');
  }

  async function requestFileRepair(chat, m){
    if (!chat || !m || !m.fid) return;
    await sendControlEx(chat.code, { t:'fpr', fid: m.fid, i: null }, { raw:true, ephemeral:true });
    toast('Asked for the rest of the file');
  }

  /* Retry one of my own failed messages with the parts that are still cached,
     so a retry sends exactly the same bytes and the other side can fill gaps. */
  async function retryOutgoing(m){
    const chat = state.chats.find(c => (c.messages || []).includes(m));
    if (!chat || m.status !== 'failed') return;
    m.status = 'sending';
    delete m.failReason;
    saveChats(); renderMessages();
    try {
      if (m.kind === 'text'){
        const cached = m.tid && TEXT_SENDS.get(m.tid);
        if (cached && Date.now() - cached.at < PART_TTL_MS){
          const r = await resendTextParts(chat, m.tid, null);
          if (r.ok){ m.status = 'sent'; delete m.upload; saveChats(); rerender(); return; }
        }
        await sendTextPayload(chat, state.name, m.text || '', m.quote || null, m);
        if (m.status !== 'sent') m.status = 'failed';
        saveChats(); rerender();
        return;
      }
      if (m.fid && FILE_SENDS.has(m.fid)){
        const r = await resendFileParts(chat, m.fid, null);
        m.status = r.ok ? 'sent' : 'failed';
        if (!r.ok) m.failReason = r.error || 'upload failed';
        if (r.ok) delete m.upload;
        saveChats(); rerender();
        return;
      }
    } catch(err){
      m.status = 'failed';
      m.failReason = (err && err.message) || 'network error';
      saveChats(); rerender();
      return;
    }
    toast('The parts expired. Send the message again.', 4000);
  }

  /* The composer says how a long message will be handled, so nobody wonders
     why one message shows up in pieces. */
  function updateSendHint(){
    const hint = $('sendHint'), input = $('messageInput');
    if (!hint || !input) return;
    const bytes = textBytes(input.value || '');
    const budget = paceHintText();
    if (bytes <= TEXT_SINGLE_BYTES){
      hint.className = budget ? 'send-hint show' : 'send-hint';
      hint.textContent = budget;
      return;
    }
    const parts = Math.max(2, Math.ceil(bytes / TEXT_PART_BYTES));
    hint.className = 'send-hint show';
    hint.textContent = humanSize(bytes) + ' · long message, sent in about ' + parts +
      ' parts with retries and gap repair' + (budget ? ' · ' + budget : '');
  }

  /* ---- uploading a file in parts ---- */
  async function uploadAttachmentPart(chat, blob, meta, partIndex, partTotal, fileName){
    const h = baseHeaders();
    h['Filename'] = fileName;
    h['Message'] = attMeta(Object.assign({}, meta, { p: partIndex, tp: partTotal }));
    const gate = paceSpend('wire');
    if (!gate.ok) return { error: paceSpendError(gate), slowDown:true, waitMs:gate.waitMs };
    let res;
    try {
      res = await fetchWithTimeout(ntfyUrl(chat.code), { method:'PUT', body: blob, headers: h }, 90000);
    } catch(err){
      return { error: (err && err.name === 'AbortError') ? 'request timed out' : ((err && err.message) || 'network error') };
    }
    if (res.status === 413) return { error:'413', tooLarge:true };
    if (!res.ok){
      const extra = await res.text().catch(() => '');
      return { error:'HTTP ' + res.status + (extra ? ': ' + extra.slice(0, 60) : '') };
    }
    const j = await res.json().catch(() => null);
    return {
      id: j && j.id ? j.id : null,
      url: j && j.attachment ? j.attachment.url : null,
      error: (j && j.id) ? null : 'ntfy did not return a message id'
    };
  }

  /* Send some, or all, parts of a file that is still in the sender cache.
     The receiver asks for exactly the parts it is missing. */
  async function resendFileParts(chat, fid, indices){
    const entry = FILE_SENDS.get(fid);
    if (!entry) return { ok:false, error:'parts expired' };
    if (Date.now() - entry.at > PART_TTL_MS){ FILE_SENDS.delete(fid); return { ok:false, error:'parts expired' }; }
    const total = entry.total;
    const list = (Array.isArray(indices) && indices.length ? indices : Array.from({ length: total }, (_, i) => i))
      .map(n => Number(n)).filter(n => Number.isInteger(n) && n >= 0 && n < total);
    for (const i of list){
      const slice = entry.blob.slice(i * entry.chunkSize, Math.min(entry.blob.size, (i + 1) * entry.chunkSize));
      const r = await uploadAttachmentPart(chat, slice, entry.meta, i, total,
        entry.fileName + '.' + String(i + 1).padStart(3, '0') + 'of' + total);
      if (r.error) return { ok:false, error:r.error };
    }
    entry.at = Date.now();
    return { ok:true };
  }

  async function sendAttachment(opts){
    const chat = activeChat(); if (!chat || !opts || !opts.blob) return;
    if (opts.blob.size > CHUNK_MAX_FILE){ toast('File too large (max 25 MB)'); return; }
    const gate = paceCheck();
    if (!gate.ok){ paceBlockedToast(gate); return; }
    sweepPartCaches();

    const name = state.name;
    const quote = replyTarget ? { id: replyTarget.eventId, s: replyTarget.sender, x: snippet(replyTarget) } : null;
    const msg = { id:newId(), text: opts.caption || '', sender:name, time:Date.now(), mine:true, status:'sending',
      kind: opts.kind, fileName: opts.fileName, size: opts.blob.size };
    if (opts.duration) msg.duration = Math.round(opts.duration / 1000);
    if (opts.kind === 'image' && opts.localDataUrl) msg.dataUrl = opts.localDataUrl;
    chat.messages.push(msg); saveChats(); cancelReply(); rerender();

    const meta = { n:name, k:opts.kind, fn:opts.fileName, c:opts.caption || '', sz:opts.blob.size,
      m: opts.mime || opts.blob.type || 'application/octet-stream' };
    if (opts.duration) meta.du = Math.round(opts.duration / 1000);
    if (quote) meta.q = quote;

    let blob = opts.blob;
    let fileName = opts.fileName;

    try {
      if (lockArmed && vaultAvailable()){
        const pass = await askPasscode({ title:'Lock ' + (opts.kind === 'audio' ? 'voice note' : opts.kind),
          desc:'Set a passcode.', ok:'Lock & send' });
        if (pass === null){ chat.messages = chat.messages.filter(x => x !== msg); saveChats(); rerender(); return; }
        const buf = await opts.blob.arrayBuffer();
        const enc = await vaultEncryptBytes(pass, buf);
        meta.l = 1; meta.s = enc.salt; meta.i = enc.iv;
        blob = new Blob([enc.ct], { type:'application/octet-stream' });
        fileName = 'locked.bin';
        msg.locked = true;
      }

      const chanKey = await channelKey(chat);
      if (chanKey && !msg.locked){
        try {
          const iv = crypto.getRandomValues(new Uint8Array(12));
          const ct = await crypto.subtle.encrypt({ name:'AES-GCM', iv }, chanKey, await blob.arrayBuffer());
          blob = new Blob([ct], { type:'application/octet-stream' });
          meta.ce = 1;
          meta.iv = bufToB64(iv);
          msg.enc = true;
          msg.cipherIv = meta.iv;
        } catch(_){}
      }

      let chunkSize = learnedChunkSize() || (blob.size <= 96 * 1024 ? blob.size : CHUNK_START_BYTES);
      chunkSize = Math.max(16 * 1024, Math.min(chunkSize, Math.max(blob.size, 16 * 1024)));
      let attempt = 0, done = false, lastError = null;

      while (!done && attempt < 5){
        const total = Math.max(1, Math.ceil(blob.size / chunkSize));
        const fid = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) + 'a' + attempt;
        meta.fid = fid; meta.tp = total;
        msg.fid = fid;
        /* keep the bytes so a missing part can be sent again on request */
        FILE_SENDS.set(fid, { code: chat.code, chat, blob, chunkSize, total,
          meta: Object.assign({}, meta), fileName, at: Date.now() });
        msg.upload = { sent: 0, total };
        saveChats();
        if (state.activeCode === chat.code) renderMessages();

        let failure = null;
        for (let i = 0; i < total; i++){
          const slice = blob.slice(i * chunkSize, Math.min(blob.size, (i + 1) * chunkSize));
          const r = await uploadAttachmentPart(chat, slice, meta, i, total,
            fileName + '.' + String(i + 1).padStart(3, '0') + 'of' + total);
          if (r.error){ failure = r; break; }
          if (i === 0){
            if (r.id){ msg.eventId = r.id; seenIds.add(r.id); }
            if (r.url && total === 1) msg.attachUrl = r.url;
          }
          msg.upload.sent = i + 1;
          saveChats();
          if (state.activeCode === chat.code) renderMessages();
        }

        if (!failure){ done = true; break; }
        lastError = failure.error || 'upload failed';
        attempt++;
        if (failure.tooLarge && chunkSize > CHUNK_MIN_BYTES){
          chunkSize = Math.max(CHUNK_MIN_BYTES, Math.floor(chunkSize / 2));
          toast('ntfy refused that size (413) , retrying in ' + (humanSize(chunkSize) || 'smaller') + ' chunks', 3200);
          continue;
        }
        await new Promise(res => setTimeout(res, 700 * attempt));
      }

      if (!done) throw new Error(lastError || 'upload failed');
      rememberChunkSize(chunkSize);
      msg.status = 'sent';
      delete msg.upload;
    } catch(err){
      msg.status = 'failed';
      msg.failReason = (err && err.message) || 'unknown error';
      delete msg.upload;
      toast('Send failed: ' + msg.failReason, 5000);
    }
    saveChats(); rerender();
  }

  /* ---- receiving a file that arrived in parts ---- */
  function collectAttachmentPart(chat, base, meta, att){
    if (!meta.fid) return;
    const total = Math.max(1, Number(meta.tp) || 1);
    if (total > MAX_PARTS) return;
    const idx = Math.max(0, Math.min(total - 1, Number(meta.p) || 0));
    let entry = PARTS.get(meta.fid);

    if (!entry){
      /* a part that is delivered twice must not create a second file */
      if (chat.messages.some(x => x.fid === meta.fid && x.status === 'received')) return;
      /* a failed rebuild is reused, so asking for the parts again does not
         leave a second copy of the same file in the conversation */
      let msg = chat.messages.find(x => x.fid === meta.fid && (x.status === 'failed' || x.incomplete));
      if (msg){
        msg.status = 'receiving';
        msg.incomplete = false;
        msg.note = null;
        msg.upload = { sent: 0, total };
      } else {
        msg = Object.assign({}, base, {
          sender: meta.n || 'Remote', kind: meta.k || 'file',
          fileName: meta.fn || (att && att.name) || 'file',
          size: Number(meta.sz) || 0, text: meta.c || '', quote: meta.q || null,
          duration: meta.du || null, mime: meta.m || 'application/octet-stream',
          locked: !!meta.l, status: 'receiving', upload: { sent: 0, total }
        });
        if (meta.l) msg.cipher = { salt: meta.s, iv: meta.i };
        if (meta.ce){ msg.enc = true; msg.cipherIv = meta.iv || ''; }
        deliver(chat, msg);
      }
      msg.fid = meta.fid;
      entry = { msg, fid: meta.fid, chatCode: chat.code, chat, parts: new Map(), total,
        started: Date.now(), tries: 0, timer: null, attempts: 0 };
      PARTS.set(meta.fid, entry);
    }

    if (att && att.url && !entry.parts.has(idx)){
      entry.parts.set(idx, att.url);
      entry.msg.upload = { sent: entry.parts.size, total: entry.total };
      if (state.activeCode === entry.chatCode) renderMessages();
    }

    if (entry.parts.size >= entry.total) finishIncomingAttachment(meta.fid, entry);
    else armFileRepair(meta.fid, entry);

    const now = Date.now();
    PARTS.forEach((v, k) => { if (!v.rebuilding && now - v.started > PART_RECV_TTL_MS) PARTS.delete(k); });
  }

  function armFileRepair(fid, entry){
    if (entry.timer) return;
    if (entry.tries >= PART_RETRY_MS.length){ markFileIncomplete(fid, entry); return; }
    const delay = PART_RETRY_MS[entry.tries];
    entry.timer = setTimeout(async () => {
      entry.timer = null;
      const missing = [];
      for (let i = 0; i < entry.total; i++) if (!entry.parts.has(i)) missing.push(i);
      if (!missing.length) return;
      entry.tries++;
      await sendControlEx(entry.chatCode, { t:'fpr', fid, i: missing }, { raw:true, ephemeral:true });
      armFileRepair(fid, entry);
    }, delay);
  }

  function markFileIncomplete(fid, entry){
    if (entry.timer){ clearTimeout(entry.timer); entry.timer = null; }
    PARTS.delete(fid);
    entry.msg.status = 'failed';
    entry.msg.incomplete = true;
    entry.msg.fid = fid;
    entry.msg.note = 'Some parts of this file never arrived (' + entry.parts.size + ' of ' + entry.total + ').';
    entry.msg.upload = { sent: entry.parts.size, total: entry.total };
    saveChats();
    if (state.activeCode === entry.chatCode) renderMessages();
    toast('A file stopped at part ' + entry.parts.size + ' of ' + entry.total + '. Tap it to ask for the rest.', 5000);
  }

  async function finishIncomingAttachment(fid, entry){
    const msg = entry.msg;
    entry.rebuilding = true;
    try {
      const blobs = [];
      for (let i = 0; i < entry.total; i++){
        const url = entry.parts.get(i);
        if (!url) throw new Error('part ' + (i + 1) + ' never arrived');
        const resp = await fetch(url);
        if (!resp.ok) throw new Error('part ' + (i + 1) + ' expired on ntfy');
        blobs.push(await resp.blob());
      }
      let blob = new Blob(blobs, { type: msg.mime || 'application/octet-stream' });
      if (msg.enc){
        const srcChat = state.chats.find(c => c.code === entry.chatCode);
        blob = await openSealedAttachment(srcChat, msg, blob);
      }
      msg.size = blob.size;
      delete msg.upload;
      msg.status = 'received';
      msg.incomplete = false;
      delete msg.note;
      if (msg.locked){
        // ciphertext only: unlocking decrypts it locally with the passcode
        msg.attachUrl = URL.createObjectURL(blob);
      } else if (msg.kind === 'image'){
        const du = await blobToDataUrl(blob);
        const small = await processImageSource(du, 1200, 0.82);
        msg.dataUrl = small.dataUrl;
        msg.cached = true;
      } else {
        msg.attachUrl = URL.createObjectURL(blob);
      }
      msg.receivedAt = Date.now();
      entry.done = true;
      saveChats();
      if (state.activeCode === entry.chatCode) renderMessages();
      notifyMsg(msg);
    } catch(err){
      entry.attempts = (entry.attempts || 0) + 1;
      /* a download that failed once is tried again before the file is lost */
      if (entry.attempts < 3){
        setTimeout(() => finishIncomingAttachment(fid, entry), 1500 * entry.attempts);
      } else {
        entry.done = true;
        msg.status = 'failed';
        msg.incomplete = true;
        msg.fid = fid;
        delete msg.upload;
        msg.note = 'This file could not be put back together: ' + ((err && err.message) || 'parts expired');
        saveChats();
        if (state.activeCode === entry.chatCode) renderMessages();
        toast('A file could not be rebuilt: ' + ((err && err.message) || 'parts expired'), 5000);
      }
    } finally {
      entry.rebuilding = false;
      if (entry.done) PARTS.delete(fid);
    }
  }

    async function handleFile(file){
    if (!file) return;
    const isImg = (file.type || '').startsWith('image/');
    if (isImg){
      try {
        const du = await fileToDataUrl(file);
        const p = await processImageSource(du, 1600, 0.82);
        const ext = p.mime === 'image/png' ? 'png' : 'jpg';
        await sendAttachment({ blob:p.blob, kind:'image', fileName:'photo-' + Date.now() + '.' + ext, mime:p.mime, localDataUrl:p.dataUrl });
      } catch(_){ toast('Could not read that image'); }
    } else {
      if (file.size > 25 * 1024 * 1024){ toast('File too large (max ~25MB)'); return; }
      const safe = (file.name || 'file').replace(/[^\w.\-]+/g, '_').slice(0, 60) || 'file';
      await sendAttachment({ blob:file, kind:'file', fileName:safe, mime:file.type || 'application/octet-stream' });
    }
  }

  let recSend = true;
  function recClock(ms){ const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function stopRecUI(){
    $('micBtn').classList.remove('recording');
    $('recTimer').classList.remove('show');
    const cancel = $('recCancelBtn');
    if (cancel) cancel.classList.remove('show');
    clearInterval(recTimer);
    $('recTime').textContent = '0:00';
    updateComposerHint();
  }
  async function startRecording(){
    if (callActive){ toast('Finish the call before recording a voice note'); return; }
    if (mediaRecorder && mediaRecorder.state === 'recording') return;
    if (!navigator.mediaDevices || !window.MediaRecorder){
      uiAlert(micBlockedReason() + '\n\nYou can still read messages, listen to voice notes and join calls listen only.',
        { title:'Voice notes need a microphone' });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio:{ echoCancellation:true, noiseSuppression:true, autoGainControl:true } });
      const preferred = ['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/ogg'];
      const mime = preferred.find(t => { try { return MediaRecorder.isTypeSupported(t); } catch(_){ return false; } });
      mediaRecorder = mime ? new MediaRecorder(stream, { mimeType:mime, audioBitsPerSecond:48000 }) : new MediaRecorder(stream);
      recChunks = [];
      mediaRecorder.ondataavailable = e => { if (e.data && e.data.size) recChunks.push(e.data); };
      mediaRecorder.onerror = () => { toast('Recording failed'); stopRecUI(); };
      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        const send = recSend;
        const chunks = recChunks.slice();
        const type = (mediaRecorder && mediaRecorder.mimeType) || 'audio/webm';
        const duration = Date.now() - recStart;
        mediaRecorder = null;
        stopRecUI();
        recChunks = [];
        if (!send) return;
        if (!chunks.length || duration < 550){ toast('Hold the mic a little longer'); return; }
        await sendAudio(new Blob(chunks, { type }), duration);
      };
      recSend = true;
      mediaRecorder.start();
      recStart = Date.now();
      $('micBtn').classList.add('recording');
      $('micBtn').title = 'Stop recording';
      $('recTimer').classList.add('show');
      const cancel = $('recCancelBtn');
      if (cancel) cancel.classList.add('show');
      updateComposerHint();
      recTimer = setInterval(() => { $('recTime').textContent = recClock(Date.now() - recStart); }, 250);
    } catch(err){
      uiAlert(micErrorText(err) + '\n\nVoice notes cannot be recorded without a microphone, but you can still make and answer calls listen only.',
        { title:'No microphone' });
    }
  }
  function stopRecording(send){
    recSend = send;
    if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
    else stopRecUI();
  }
  async function sendAudio(blob, duration){
    const mime = blob.type || 'audio/webm';
    const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
    await sendAttachment({ blob, kind:'audio', fileName:'voice-' + Date.now() + '.' + ext, mime, duration });
  }

  function shareLocation(){
    if (!navigator.geolocation){ toast('Location not supported'); return; }
    toast('Getting your location…');
    navigator.geolocation.getCurrentPosition(async pos => {
      const { latitude:lat, longitude:lng, accuracy:acc } = pos.coords;
      const chat = activeChat(); if (!chat) return;
      const key = await channelKey(chat);
      let id = null;
      if (key){
        try {
          const sealed = await sealValue(key, { k:'loc', lat, lng, acc });
          id = await sendControl(chat.code, { t:'e2e', d: sealed });
        } catch(_){ id = null; }
      }
      if (!id) id = await sendControl(chat.code, { t:'l', lat, lng, acc });
      chat.messages.push({ id:newId(), eventId:id, kind:'location', lat, lng, acc, enc: !!id && !!key, sender:state.name, time:Date.now(), mine:true, status: id ? 'sent' : 'failed' });
      saveChats(); rerender();
    }, () => toast('Location permission denied'), { enableHighAccuracy:true, timeout:10000 });
  }

  async function unlockMessage(m){
    if (!vaultAvailable()){ toast('Encryption unavailable'); return; }
    const pass = await askPasscode({ title:'Unlock', desc:'Enter passcode.', ok:'Unlock' });
    if (pass === null) return;
    try {
      if (m.kind === 'image' || m.kind === 'audio' || m.kind === 'file'){
        if (!m.attachUrl) throw new Error('expired');
        const resp = await fetch(m.attachUrl);
        if (!resp.ok) throw new Error('fetch');
        const ct = await resp.arrayBuffer();
        const pt = await vaultDecryptBytes(pass, m.cipher.salt, m.cipher.iv, ct);
        const blob = new Blob([pt], { type: m.mime || 'application/octet-stream' });
        m.dataUrl = await blobToDataUrl(blob);
        m.size = blob.size;
        m.cached = true;
      } else {
        m.text = await vaultDecryptText(pass, m.cipher);
      }
      m.locked = false; delete m.cipher;
      saveChats(); rerender(); toast('Unlocked');
    } catch(err){ toast('Wrong passcode'); }
  }

  /* ---------- in-app dialog: alert / confirm / prompt without window.* ---------- */
  let uiDialogResolve = null, uiDialogMode = 'confirm';
  function uiDialogOpen(opts){
    return new Promise(resolve => {
      if (uiDialogResolve){ const prev = uiDialogResolve; uiDialogResolve = null; try { prev(uiDialogMode === 'prompt' ? null : false); } catch(_){} }
      uiDialogResolve = resolve;
      uiDialogMode = opts.mode || 'confirm';
      $('uiDialogTitle').textContent = opts.title || 'Are you sure?';
      const desc = $('uiDialogDesc');
      desc.textContent = opts.desc || '';
      desc.style.display = opts.desc ? 'block' : 'none';
      $('uiDialogField').style.display = uiDialogMode === 'prompt' ? 'flex' : 'none';
      $('uiDialogInput').value = opts.value || '';
      $('uiDialogInput').placeholder = opts.placeholder || '';
      const okBtn = $('uiDialogOk');
      okBtn.textContent = opts.ok || 'OK';
      okBtn.classList.toggle('danger', !!opts.danger);
      const cancelBtn = $('uiDialogCancel');
      cancelBtn.style.display = uiDialogMode === 'alert' ? 'none' : 'inline-block';
      cancelBtn.textContent = opts.cancel || 'Cancel';
      openModal('uiDialog');
      if (uiDialogMode === 'prompt') setTimeout(() => { try { $('uiDialogInput').focus(); $('uiDialogInput').select(); } catch(_){} }, 80);
    });
  }
  function uiDialogClose(value){
    closeModal('uiDialog');
    const done = uiDialogResolve;
    uiDialogResolve = null;
    if (done){ try { done(value); } catch(_){} }
  }
  function uiAlert(desc, opts){
    opts = opts || {};
    return uiDialogOpen(Object.assign({}, opts, { mode:'alert', desc, ok: opts.ok || 'Got it' })).then(() => true);
  }
  function uiConfirm(desc, opts){
    opts = opts || {};
    return uiDialogOpen(Object.assign({}, opts, { mode:'confirm', desc })).then(v => v === true);
  }
  function uiPrompt(desc, value, opts){
    opts = opts || {};
    return uiDialogOpen(Object.assign({}, opts, { mode:'prompt', desc, value })).then(v => v === null || v === false ? null : String(v));
  }

  let passResolve = null;
  function askPasscode(opts){
    opts = opts || {};
    return new Promise(resolve => {
      passResolve = resolve;
      $('passTitle').textContent = opts.title || 'Passcode';
      $('passDesc').textContent = opts.desc || '';
      $('passOk').textContent = opts.ok || 'Unlock';
      $('passInput').value = '';
      openModal('passModal');
      setTimeout(() => { try { $('passInput').focus(); } catch(_){} }, 60);
    });
  }
  function resolvePass(val){
    closeModal('passModal');
    const r = passResolve; passResolve = null;
    if (r) r(val);
  }

  function openChat(code){
    state.activeCode = code;
    const c = state.chats.find(x => x.code === code);
    if (c) c.unread = 0;
    saveChats();
    subscribe(code);
    streams[code] = globalStreams[code] || streams[code];
    updateStatus();
    renderChatList();
    opts_forceBottom = true; renderMessages(); opts_forceBottom = false;
    updateEncStatus();
    if (c){ announceKey(c, false); if (!c.peerPub) requestPeerKey(c); }
    $('sidebar').classList.remove('open');
    $('sidebarBackdrop').classList.remove('show');
  }

  function showJoin(){
    $('joinScreen').classList.remove('hidden');
    $('appContainer').classList.add('blurred');
  }
  function hideJoin(){
    $('joinScreen').classList.add('hidden');
    $('appContainer').classList.remove('blurred');
  }
  function buildJoinLink(code){
    const base = (location.href || '').split('#')[0].split('?')[0];
    if (base && /^https?:/i.test(base)) return base + '?code=' + code;
    return '?code=' + code;
  }
  /* The join link for a group. When the group is encrypted the link carries
     its key, so the link is the secret: send the link, not only the number. */
  function groupInviteLink(chat){
    let url = buildJoinLink(chat.code) + '&group=1&name=' + encodeURIComponent((chat && chat.title) || 'Group');
    const key = chat && chat.groupKey && typeof normalizeGroupKey === 'function' ? normalizeGroupKey(chat.groupKey) : '';
    if (key) url += '&key=' + encodeURIComponent(key);
    return url;
  }
  function saveDisplayName(raw){
    const name = String(raw == null ? state.name : raw).trim().replace(/:/g, '').slice(0, 40) || 'Me';
    state.name = name;
    localStorage.setItem('ntfy_name', name);
    if ($('nameInput')) $('nameInput').value = name;
    return name;
  }
  function startOwnChat(){
    const enteredName = $('joinName') ? $('joinName').value.trim() : state.name;
    if (!enteredName){ toast('Enter a display name to continue'); $('joinName').focus(); return; }
    saveDisplayName(enteredName);
    const code = ownCode();
    ensureOwnChat();
    localStorage.setItem('ntfy_joined', '1');
    hideJoin();
    subscribe(code);
    openChat(code);
    try { history.replaceState(null, '', location.href.split('?')[0].split('#')[0]); } catch(_){}
    toast('Your channel is ready');
  }
  function joinCode(raw, name, silent){
    const code = String(raw || '').replace(/\D/g, '').slice(0, 11);
    if (code.length !== 11){ toast('Enter a valid eleven digit number'); if ($('joinCode') && !silent) $('joinCode').focus(); return false; }
    if ($('joinName') && $('joinName').value.trim()) saveDisplayName($('joinName').value);
    let c = state.chats.find(x => x.code === code);
    if (!c){
      c = { code, title: name || (code === ownCode() ? 'My channel' : ('Chat ' + code)), messages:[], unread:0, own: code === ownCode() };
      state.chats.push(c);
      saveChats();
    } else if (name){ c.title = name; saveChats(); }
    localStorage.setItem('ntfy_joined', '1');
    hideJoin();
    subscribe(code);
    openChat(code);
    try { history.replaceState(null, '', location.href.split('?')[0].split('#')[0]); } catch(_){}
    if (!silent) toast(code === ownCode() ? 'Opened your channel' : 'Connected to ' + code);
    return true;
  }

  /* A group invite link carries the group title and, when the group is
     encrypted, its key. Joining from the link therefore opens the group
     without anybody having to type a second secret. */
  function joinGroup(raw, name, key){
    const code = String(raw || '').replace(/\D/g, '').slice(0, 11);
    if (code.length !== 11){ toast('That group link has no eleven digit number'); return false; }
    if ($('joinName') && $('joinName').value.trim()) saveDisplayName($('joinName').value);
    let c = state.chats.find(x => x.code === code);
    if (!c){
      c = { code, title: name || ('Group ' + code), messages:[], unread:0, own:false, group:true, members:[] };
      state.chats.push(c);
    }
    c.group = true;
    if (name) c.title = String(name).slice(0, 40);
    const clean = typeof normalizeGroupKey === 'function' ? normalizeGroupKey(key) : '';
    if (clean && c.groupKey !== clean){
      c.groupKey = clean;
      if (typeof clearGroupKeyCache === 'function') clearGroupKeyCache(code);
    }
    saveChats();
    localStorage.setItem('ntfy_joined', '1');
    hideJoin();
    subscribe(code);
    openChat(code);
    try { history.replaceState(null, '', location.href.split('?')[0].split('#')[0]); } catch(_){}
    toast(c.groupKey ? 'Joined the encrypted group' : 'Joined the group. Ask for the invite link to get its key.', 5000);
    return true;
  }

  /* QR codes and the scanner live in assets/js/qr.js. */

  function updateComposerHint(){
    const parts = [];
    if (lockArmed) parts.push('Vault Lock on');
    if (urgentArmed) parts.push('Urgent');
    const recording = mediaRecorder && mediaRecorder.state === 'recording';
    if (recording) parts.push('Recording, tap send to keep, cancel button to stop');
    $('lockHint').textContent = parts.join(', ');
    $('messageInput').placeholder = recording
      ? 'Recording voice message…'
      : (lockArmed ? 'Locked message...' : 'Message...');
  }
  function insertEmoji(e){
    const t = $('messageInput');
    const s = t.selectionStart == null ? t.value.length : t.selectionStart;
    const en = t.selectionEnd == null ? s : t.selectionEnd;
    t.value = t.value.slice(0, s) + e + t.value.slice(en);
    t.focus();
    try { t.selectionStart = t.selectionEnd = s + e.length; } catch(_){}
    autoResize();
  }

  function saveContacts(){
    localStorage.setItem('ntfy_contacts', JSON.stringify(state.contacts));
  }
  function renderContacts(){
    const box = $('contactsList');
    if (!box) return;
    box.innerHTML = '';
    if (!state.contacts.length){ box.appendChild(el('div','empty-note','No contacts saved yet')); return; }
    state.contacts.forEach((contact, index) => {
      const row = el('div','people-contact');
      const info = el('div');
      info.appendChild(el('strong',null,contact.name));
      info.appendChild(el('small',null,contact.number));
      const actions = el('div');
      const chatBtn = el('button',null,'Message');
      chatBtn.addEventListener('click', () => {
        joinCode(contact.number, contact.name);
        closeModal('peopleModal');
      });
      const removeBtn = el('button',null,'Remove');
      removeBtn.addEventListener('click', () => {
        state.contacts.splice(index,1); saveContacts(); renderContacts();
      });
      actions.append(chatBtn, removeBtn);
      row.append(info, actions);
      box.appendChild(row);
    });
  }
  function renderGroupContacts(){
    const box = $('groupContacts');
    box.innerHTML = '';
    if (!state.contacts.length){ box.appendChild(el('div','empty-note','Add contacts first.')); return; }
    state.contacts.forEach(contact => {
      const label = el('label','field-row');
      const text = el('span',null,contact.name + ' (' + contact.number + ')');
      const check = document.createElement('input');
      check.type = 'checkbox'; check.value = contact.number; check.className = 'group-member';
      label.append(text, check); box.appendChild(label);
    });
  }
  function createGroup(){
    const name = $('groupName').value.trim();
    if (!name){ toast('Enter a group name'); return; }
    const code = $('groupNumber').value;
    const members = Array.from(document.querySelectorAll('.group-member:checked')).map(x => x.value);
    if (!members.length){ toast('Choose at least one contact'); return; }
    if (state.chats.some(c => c.code === code)){ toast('That group number is already in use'); return; }
    const chat = { code, title:name, messages:[], unread:0, own:false, group:true, members };
    /* Encryption is on from the start; its key goes out with the invite. */
    if (e2eSupported()) chat.groupKey = newGroupKey();
    state.chats.push(chat);
    saveChats(); subscribe(code); openChat(code);
    copyText(groupInviteLink(chat), chat.groupKey ? 'Encrypted group created, invite link copied' : 'Group created');
    $('groupName').value = '';
    closeModal('groupModal');
  }

