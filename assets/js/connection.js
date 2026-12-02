/* connection.js
   SSE and WebSocket subscriptions, reconnects and incoming dispatch.
   Part of the ntfy Chat front end. */
  /* ================= ROBUST CONNECTION LAYER (SSE + WebSocket fallback) ================= */
  const globalStreams = {};

  function subscribeAll(){ state.chats.forEach(c => subscribe(c.code)); }

  function subscribe(code){
    if (LOCAL_ONLY) return;
    // Close any existing stream for this topic.
    if (globalStreams[code]){
      try { globalStreams[code].close(); } catch(_){}
      delete globalStreams[code];
    }
    const conn = {
      code,
      connected: false,
      connecting: true,
      error: false,
      es: null,
      ws: null,
      retryTimer: null,
      retryCount: 0,
      closedByUser: false
    };
    globalStreams[code] = conn;
    if (code === state.activeCode) streams[code] = conn;

    const setState = (patch) => {
      Object.assign(conn, patch);
      if (code === state.activeCode) updateStatus();
    };

    // A single helper that dispatches messages from either transport.
    const onMessage = (data) => {
      try { handleEvent(code, { data: JSON.stringify(data) }); } catch(_){}
    };

    /* Ask ntfy for everything sent since the last event we stored, so a
       message posted while the app was closed is still delivered. */
    const catchUpParam = () => {
      const chat = state.chats.find(c => c.code === code);
      const since = chat && Number(chat.since);
      return '?since=' + (since > 0 ? since : '24h');
    };

    let sseTried = false;
    let pollTimer = null;
    let pollSince = null;

    const scheduleRetry = () => {
      if (conn.closedByUser) return;
      if (conn.retryTimer) clearTimeout(conn.retryTimer);
      conn.retryCount++;
      const delay = Math.min(30000, 1000 * Math.pow(2, Math.min(conn.retryCount, 5)));
      conn.retryTimer = setTimeout(() => {
        if (conn.closedByUser) return;
        if (conn.es && conn.es.readyState === EventSource.OPEN) return;
        if (conn.ws && conn.ws.readyState === WebSocket.OPEN) return;
        if (conn.retryCount >= 3) { startPoll(); return; }
        startWS();
      }, delay);
    };

    const useSseFallback = () => {
      if (sseTried || conn.closedByUser) return false;
      sseTried = true;
      if (conn.ws) { try { conn.ws.onclose = null; conn.ws.close(); } catch(_) {} conn.ws = null; }
      startSSE();
      return true;
    };

    const startWS = () => {
      if (conn.closedByUser) return;
      setState({ connecting: true, connected: false, error: false });
      try {
        const ws = new WebSocket(ntfyWsUrl(code) + catchUpParam());
        conn.ws = ws;
        ws.onopen = () => {
          if (conn.ws !== ws) return;
          setState({ connected: true, connecting: false, error: false });
          conn.retryCount = 0;
        };
        ws.onmessage = (ev) => {
          if (conn.ws !== ws) return;
          try {
            const data = JSON.parse(ev.data);
            if (data.event === 'message') onMessage(data);
          } catch(_){}
        };
        ws.onerror = () => {
          if (conn.ws !== ws) return;
          setState({ error: true, connected: false, connecting: false });
        };
        ws.onclose = () => {
          if (conn.ws !== ws) return;
          setState({ connected: false, connecting: false, error: true });
          if (useSseFallback()) return;
          scheduleRetry();
        };
      } catch(_) {
        setState({ error: true, connected: false, connecting: false });
        if (useSseFallback()) return;
        scheduleRetry();
      }
    };

    const startSSE = () => {
      if (conn.closedByUser) return;
      setState({ connecting: true, connected: false, error: false });
      try {
        // WebSocket is preferred because it avoids EventSource CORS noise.
        // withCredentials stays false for servers that do not allow credentials.
        const es = new EventSource(ntfySseUrl(code) + catchUpParam(), { withCredentials: false });
        conn.es = es;
        es.onopen = () => {
          if (conn.es !== es) return;
          setState({ connected: true, connecting: false, error: false });
          conn.retryCount = 0;
        };
        es.onmessage = (ev) => {
          if (conn.es !== es) return;
          try {
            const data = JSON.parse(ev.data);
            if (data.event === 'message') onMessage(data);
          } catch(_){}
        };
        es.onerror = () => {
          if (conn.es !== es) return;
          setState({ error: true, connected: false, connecting: false });
          if (es.readyState === EventSource.CLOSED) {
            try { es.close(); } catch(_){}
            conn.es = null;
            scheduleRetry();
          }
        };
      } catch(_) {
        setState({ error: true, connected: false, connecting: false });
        scheduleRetry();
      }
    };

    const startPoll = () => {
      if (conn.closedByUser || conn.polling) return;
      conn.polling = true;
      setState({ connected: false, connecting: true, error: false });
      let delay = 15000;
      const poll = async () => {
        if (conn.closedByUser) return;
        try {
          const chat = state.chats.find(c => c.code === code);
          const since = pollSince || (chat && Number(chat.since)) || '24h';
          const res = await fetch(ntfyBase() + '/' + encodeURIComponent(code) + '/json?since=' + since + '&poll=1', { cache: 'no-store' });
          if (!res.ok) throw new Error('poll ' + res.status);
          const text = await res.text();
          text.split('\n').filter(Boolean).forEach(line => {
            try {
              const data = JSON.parse(line);
              if (data.event === 'message') onMessage(data);
            } catch(_){}
          });
          pollSince = '30s';
          delay = 15000;
          setState({ connected: true, connecting: false, error: false });
        } catch(_) {
          pollSince = '10m';
          delay = Math.min(120000, delay * 2);
          setState({ connected: false, connecting: false, error: true });
        }
        if (!conn.closedByUser) conn.pollTimer = setTimeout(poll, delay);
      };
      poll();
    };

    // Try WebSocket first. If the network blocks it, fall back to SSE once.
    startWS();

    // Swap encryption keys shortly after connecting (and whenever the other
    // side is still unknown), so new chats become encrypted on their own.
    setTimeout(() => {
      const chat = state.chats.find(c => c.code === code);
      if (!chat) return;
      announceKey(chat, false);
      if (!chat.peerPub) requestPeerKey(chat);
    }, 1200);

    // Expose close
    conn.close = () => {
      conn.closedByUser = true;
      if (conn.retryTimer) clearTimeout(conn.retryTimer);
      if (conn.pollTimer) clearTimeout(conn.pollTimer);
      if (conn.es){ try { conn.es.close(); } catch(_){} }
      if (conn.ws){ try { conn.ws.close(); } catch(_){} }
    };
  }

  function deliver(chat, msg){
    chat.messages.push(msg);
    const focused = state.activeCode === chat.code && document.visibilityState === 'visible';
    if (!focused){
      chat.unread = (chat.unread || 0) + 1;
      if (document.visibilityState === 'visible'){
        toast((msg.sender || 'New message') + ': ' + snippet(msg));
      }
    }
    saveChats(); renderChatList();
    if (state.activeCode === chat.code) renderMessages();
    if (focused && msg.eventId) sendControl(chat.code, { t:'s', id: msg.eventId }, true);
  }

  /* A control message that arrived in 'cx' parts is glued back together here
     before the normal control handler sees it. */
  function collectControlPart(chat, from, c, base){
    if (!c.cid) return;
    const total = Math.max(1, Number(c.n) || 1);
    if (total > MAX_PARTS) return;
    const key = from + '|' + c.cid;
    let entry = CTL_PARTS.get(key);
    if (!entry || entry.total !== total){
      entry = { total, got: new Array(total).fill(null), filled: 0, at: Date.now() };
      CTL_PARTS.set(key, entry);
    }
    const i = Math.max(0, Math.min(total - 1, Number(c.i) || 0));
    if (entry.got[i] == null){ entry.got[i] = String(c.m == null ? '' : c.m); entry.filled++; }
    entry.at = Date.now();
    const now = Date.now();
    CTL_PARTS.forEach((v, k) => { if (now - v.at > 120000) CTL_PARTS.delete(k); });
    if (entry.filled < entry.total) return;
    CTL_PARTS.delete(key);
    let obj = null;
    try { obj = JSON.parse(entry.got.join('')); } catch(_){ return; }
    handleControl(chat, from, obj, base);
  }

  function dispatchControl(chat, from, c, base){
    if (!c) return;
    if (c.t === 'cx'){ collectControlPart(chat, from, c, base); return; }
    handleControl(chat, from, c, base);
  }

  function handleControl(chat, from, c, base){
    const find = id => chat.messages.find(m => m.eventId === id);
    let changed = false;
    switch (c.t){
      case 'r': {
        const m = find(c.id); if (!m) break;
        m.reactions = m.reactions || {};
        const arr = m.reactions[c.e] = m.reactions[c.e] || [];
        if (c.off){ const i = arr.indexOf(from); if (i > -1) arr.splice(i, 1); if (!arr.length) delete m.reactions[c.e]; }
        else if (!arr.includes(from)) arr.push(from);
        changed = true; break;
      }
      /* A sealed group edit or poll: open it with the group key, then treat
         the payload exactly as if it had arrived in the clear. */
      case 'ge': {
        if (!chat.group) break;
        openGroupControl(chat, c.d).then(payload => { if (payload) handleControl(chat, from, payload, base); });
        break;
      }
      case 'e': { const m = find(c.id); if (m){ m.text = c.m; m.edited = true; changed = true; } break; }
      case 'd': { const n = chat.messages.length; chat.messages = chat.messages.filter(m => m.eventId !== c.id); changed = chat.messages.length !== n; break; }
      case 't': { setTyping(chat.code, from); return; }
      case 's': { const m = find(c.id); if (m){ m.read = true; changed = true; } break; }
      case 'm': {
        const msg = Object.assign({}, base, { sender: from, text: c.m || '', kind:'text', quote: c.q || null });
        deliver(chat, msg); notifyMsg(msg); return;
      }
      case 'l': {
        const msg = Object.assign({}, base, { sender: from, kind:'location', lat: c.lat, lng: c.lng, acc: c.acc });
        deliver(chat, msg); notifyMsg(msg); return;
      }
      /* ---- voice calls: every signal below is an ordinary ntfy message ---- */
      case 'v_offer': { handleIncomingCallOffer(chat, from, c); return; }
      case 'v_accept': { handleCallAccepted(chat, from); return; }
      case 'v_reject': { handleCallRejected(chat, from, c); return; }
      case 'v_end': { handleCallEndSignal(chat, from); return; }
      case 'v_busy': { handleCallRejected(chat, from, { busy:1 }); return; }
      case 'v_audio': { receiveCallAudio(chat, from, c); return; }
      case 'v_mute': { handleCallMute(chat, from, c); return; }
      case 'v_keep': { if (callActive && callConnected) callRxLastPacketAt = Date.now(); return; }
      /* ---- chunked pieces of a long text message ---- */
      case 'tp': { receiveTextPart(chat, from, c, base); return; }
      /* ---- gap repair: the receiver asks, the sender resends ---- */
      case 'tpr': { if (c.tid) resendTextParts(chat, c.tid, c.i); return; }
      case 'fpr': { if (c.fid) resendFileParts(chat, c.fid, c.i); return; }
      /* ---- encryption key exchange ---- */
      case 'pk': {
        if (from === state.name || chat.group) return;
        if (c.k && c.k !== chat.peerPub){
          chat.peerPub = c.k;
          chat.e2e = 'ready';
          e2eCache.delete(chat.code);
          saveChats();
          renderChatList();
          if (state.activeCode === chat.code) renderMessages();
          updateEncStatus();
        }
        announceKey(chat, false);
        return;
      }
      case 'pkreq': { announceKey(chat, true); return; }
      case 'e2e': { deliverSealed(chat, from, base, c.d); return; }
      case 'v_end': { if (typeof handleCallEndSignal === 'function') handleCallEndSignal(chat, from); return; }
    }
    if (changed){ saveChats(); renderChatList(); if (state.activeCode === chat.code) renderMessages(); }
  }

  function handleEvent(topic, e){
    let ev;
    try { ev = JSON.parse(e.data); } catch(_) { return; }
    if (!ev || (ev.event && ev.event !== 'message')) return;
    if (ev.id && seenIds.has(ev.id)) return;
    if (ev.title && String(ev.title).trim() === ownCode()){ if (ev.id) seenIds.add(ev.id); return; }

    let chat = state.chats.find(c => c.code === topic);
    if (!chat) {
      chat = { code: topic, title: 'Chat ' + topic, messages: [], unread: 0, own: false };
      state.chats.push(chat); saveChats(); renderChatList();
    }
    if (ev.id) seenIds.add(ev.id);

    /* Remember how far this topic has been read so the next subscription can
       ask ntfy for "everything since" instead of only live messages. */
    if (ev.time && Number(ev.time) > (chat.since || 0)){
      chat.since = Number(ev.time);
      scheduleIdbSave();
    }

    const att = ev.attachment || null;
    const base = { id:newId(), eventId:ev.id, mine:false, status:'received', time: ev.time ? ev.time * 1000 : Date.now(), urgent: !!(ev.priority && ev.priority >= 4) };

    if (att){
      const metaChunk = parseAttMeta(ev.message || '');
      if (metaChunk && metaChunk.fid && Number(metaChunk.tp) > 1){
        collectAttachmentPart(chat, base, metaChunk, att);
        return;
      }
      const meta = parseAttMeta(ev.message || '');
      let msg;
      if (meta && meta.l){
        msg = Object.assign(base, { sender: meta.n || 'Remote', kind: meta.k || 'file', locked:true,
          cipher:{ salt:meta.s, iv:meta.i }, mime: meta.m || 'application/octet-stream',
          attachUrl: att.url, fileName: meta.fn || att.name, size: att.size, quote: meta.q || null, text: meta.c || '', duration: meta.du || null });
      } else if (meta){
        msg = Object.assign(base, { sender: meta.n || 'Remote', kind: meta.k || 'file',
          fileName: meta.fn || att.name, size: att.size, attachUrl: att.url, quote: meta.q || null, text: meta.c || '', duration: meta.du || null });
        if (msg.kind === 'image') msg.dataUrl = att.url;
      } else {
        const parsed = parseTextEvent(ev);
        msg = Object.assign(base, { sender: parsed.name, kind: (att.type || '').startsWith('image/') ? 'image' : 'file',
          attachUrl: att.url, fileName: att.name, size: att.size, text: parsed.text });
        if (msg.kind === 'image') msg.dataUrl = att.url;
      }
      if (meta && meta.ce){
        msg.enc = true;
        msg.cipherIv = meta.iv || '';
        if (msg.kind === 'image') delete msg.dataUrl;
      }
      deliver(chat, msg);
      if (msg.enc){ hydrateSealedAttachment(chat, msg); return; }
      if (msg.kind === 'image' || msg.kind === 'audio') cacheMedia(chat, msg);
      notifyMsg(msg);
      return;
    }

    const parsed = parseTextEvent(ev);
    const name = parsed.name, text = parsed.text;

    if (text.indexOf(CTL_RAW) === 0){
      let c = null; try { c = JSON.parse(text.slice(CTL_RAW.length)); } catch(_){}
      if (c) dispatchControl(chat, name, c, base);
      return;
    }
    if (text.indexOf(CTL_MAGIC) === 0){
      let c = null;
      const raw = text.slice(CTL_MAGIC.length);
      try { c = JSON.parse(b64DecodeUtf8(raw)); } catch(_){ try { c = JSON.parse(raw); } catch(__){} }
      if (c) dispatchControl(chat, name, c, base);
      return;
    }
    handleIncomingTextPayload(chat, name, base, text);
  }

  /* One place that knows every way a text payload can arrive: sealed with the
     channel key, Vault-Locked with a passcode, or plain. */
  function handleIncomingTextPayload(chat, from, base, payload){
    const text = String(payload == null ? '' : payload);
    if (text.indexOf(VAULT_PREFIX) === 0){
      const rest = text.slice(VAULT_PREFIX.length).split('|');
      if (rest[0] === 't'){
        const msg = Object.assign({}, base, { sender: from, locked:true, kind:'text', cipher: rest.slice(1).join('|') });
        deliver(chat, msg);
        notifyMsg({ sender: from, locked:true });
        return;
      }
    }
    if (text.indexOf(E2E_PREFIX) === 0){
      deliverSealed(chat, from, base, text.slice(E2E_PREFIX.length));
      return;
    }
    if (!text) return;
    const msg = Object.assign({}, base, { sender: from, text, kind:'text' });
    deliver(chat, msg);
    notifyMsg(msg);
  }

  async function cacheMedia(chat, m){
    if (m.cached || !m.attachUrl) return;
    const src = safeUrl(m.attachUrl);
    if (!src) return;
    try {
      const resp = await fetch(src);
      if (!resp.ok) return;
      const blob = await resp.blob();
      if (m.kind === 'image'){
        const du = await blobToDataUrl(blob);
        const small = await processImageSource(du, 900, 0.72);
        if (small.dataUrl.length < 700000){
          m.dataUrl = small.dataUrl; m.cached = true; saveChats();
          if (state.activeCode === chat.code) renderMessages();
        }
      } else if (m.kind === 'audio' && blob.size < 400000){
        m.dataUrl = await blobToDataUrl(blob); m.cached = true; saveChats();
      }
    } catch(_){}
  }

  function myReactionToggle(m, e){
    if (!m.eventId){ toast('Still sending…'); return; }
    m.reactions = m.reactions || {};
    const arr = m.reactions[e] = m.reactions[e] || [];
    const me = state.name;
    if (arr.includes(me)){
      arr.splice(arr.indexOf(me), 1);
      if (!arr.length) delete m.reactions[e];
      sendControl(null, { t:'r', id:m.eventId, e, off:1 });
    } else {
      arr.push(me);
      sendControl(null, { t:'r', id:m.eventId, e });
    }
    saveChats(); rerender();
  }
  function startReply(m){
    replyTarget = m;
    $('replyWho').textContent = (m.sender || '') + (m.mine ? ' (you)' : '');
    $('replyText').textContent = snippet(m);
    $('replyPreview').classList.add('show');
    $('messageInput').focus();
  }
  function cancelReply(){ replyTarget = null; $('replyPreview').classList.remove('show'); }
  function togglePin(m){ m.pinned = !m.pinned; saveChats(); rerender(); toast(m.pinned ? 'Pinned' : 'Unpinned'); }
  async function startEdit(m){
    const cur = m.text || '';
    const v = await uiPrompt('Editing changes the message for everyone in this chat.', cur,
      { title:'Edit message', ok:'Save changes' });
    if (v === null) return;
    const text = String(v).trim();
    if (!text || text === cur) return;
    m.text = text; m.edited = true; saveChats(); rerender();
    if (m.eventId) sendControl(null, { t:'e', id:m.eventId, m:text });
  }
  async function confirmDelete(m){
    const ok = await uiConfirm(
      m.mine && m.eventId ? 'This removes it from every device that can read this chat.' : 'This removes it from this device only.',
      { title: m.mine && m.eventId ? 'Delete for everyone?' : 'Delete this message?', ok:'Delete', danger:true });
    if (!ok) return;
    const chat = activeChat(); if (!chat) return;
    chat.messages = chat.messages.filter(x => x.id !== m.id);
    if (m.mine && m.eventId) sendControl(null, { t:'d', id:m.eventId });
    saveChats(); rerender();
  }
  function openMsgMenu(m){
    menuTarget = m;
    const row = $('msgReactRow'); row.innerHTML = '';
    QUICK_REACT.forEach(e => {
      const b = el('button', null, e);
      b.addEventListener('click', () => { myReactionToggle(m, e); closeModal('msgMenuModal'); });
      row.appendChild(b);
    });
    const canEdit = m.mine && m.kind === 'text' && !m.locked;
    $('miEdit').style.display = canEdit ? 'flex' : 'none';
    openModal('msgMenuModal');
  }

  async function sendMessage(){
    const input = $('messageInput');
    const text = input.value.trim();
    if (!text) return;
    /* Checked before the composer is cleared, so a slow down notice never costs
       the person what they typed. The experimental relay is not ntfy, so its
       quota does not apply while that transport is on. */
    const relayOn = typeof relayEnabled === 'function' && relayEnabled();
    const gate = relayOn ? { ok:true } : paceCheck();
    if (!gate.ok){ paceBlockedToast(gate); return; }
    const chat = activeChat(); if (!chat) return;
    const name = state.name;
    const quote = replyTarget ? { id: replyTarget.eventId, s: replyTarget.sender, x: snippet(replyTarget) } : null;
    input.value = ''; autoResize(); updateSendHint(); cancelReply();

    if (lockArmed && vaultAvailable() && !quote){
      const pass = await askPasscode({ title:'Lock message', desc:'Set a passcode.', ok:'Lock & send' });
      if (pass === null){ input.value = text; autoResize(); updateSendHint(); return; }
      const payload = await vaultEncryptText(pass, text);
      const msg = { id:newId(), text, sender:name, time:Date.now(), mine:true, status:'sending', locked:true, kind:'text' };
      chat.messages.push(msg); saveChats(); rerender();
      await postText(chat, name + ': ' + VAULT_PREFIX + 't|' + payload, msg, baseHeaders());
      return;
    }

    const msg = { id:newId(), text, sender:name, time:Date.now(), mine:true, status:'sending', kind:'text' };
    if (quote) msg.quote = quote;
    if (await channelKey(chat)) msg.enc = true;
    chat.messages.push(msg); saveChats(); rerender();
    await sendTextPayload(chat, name, text, quote, msg);
  }

