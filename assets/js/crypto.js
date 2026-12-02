/* crypto.js
   ECDH key pairs and AES-GCM sealing for one to one chats, plus the shared
   group key that seals a group's messages.
   Part of the ntfy Chat front end. */
  /* =====================================================================
     END-TO-END ENCRYPTION , on by default, no passcodes to type
     ---------------------------------------------------------------------
     Each device owns an ECDH P-256 key pair. The public half is published on
     the chat's ntfy topic; both sides run ECDH and pass the shared secret
     through HKDF-SHA256 to get the same AES-GCM key. A passive reader of the
     topic sees two public keys and ciphertext, so messages, photos, voice
     notes, locations and call audio are unreadable without either private key.
     The safety number is a fingerprint of both public keys: compare it out
     loud once and you know there is no one in the middle.
     ===================================================================== */
  const E2E_PREFIX = 'E2E1|';
  const e2eCache = new Map();          // chat code -> CryptoKey
  let idKeyPair = null, idKeyLoading = null;

  /* =====================================================================
     GROUP ENCRYPTION , one shared key, handed out with the invite link
     ---------------------------------------------------------------------
     A group has no second device to run ECDH with; every member shares one
     topic. So the group gets a random 256 bit AES-GCM key instead, created on
     the device that turns encryption on. The key rides in the invite link as
     a query parameter (and in the group's QR code), which is the only place it
     is written down. Messages, photos, voice notes, locations, polls and edits
     are sealed with it, so whoever holds the eleven digit number without the
     key sees ciphertext only.
     Anyone with the key can read the group; that is what a group key means.
     Typing indicators, seen receipts, reactions and deletes stay unsealed
     because they carry no message text.
     ===================================================================== */
  const GROUP_KEY_BYTES = 32;
  const groupSealedNoticed = {};

  /* A fresh 256 bit key, base64 so the link and localStorage stay clean. */
  function newGroupKey(){
    return bufToB64(crypto.getRandomValues(new Uint8Array(GROUP_KEY_BYTES)));
  }
  /* Accept a key pasted by hand: base64 or base64url, whitespace ignored.
     Returns '' unless it really is 32 bytes. */
  function normalizeGroupKey(raw){
    const s = String(raw == null ? '' : raw).trim().replace(/\s+/g, '')
      .replace(/-/g, '+').replace(/_/g, '/');
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(s)) return '';
    let bytes = null;
    try { bytes = b64ToBytes(s); } catch(_){ return ''; }
    if (!bytes || bytes.length !== GROUP_KEY_BYTES) return '';
    return bufToB64(bytes);
  }
  function clearGroupKeyCache(code){
    Array.from(e2eCache.keys()).forEach(k => { if (k.indexOf('g:' + code + '|') === 0) e2eCache.delete(k); });
  }
  /* The CryptoKey for a group, or null when it has no usable key. */
  async function groupKeyFor(chat){
    if (!chat || !chat.group) return null;
    const raw = normalizeGroupKey(chat.groupKey);
    if (!raw) return null;
    const id = 'g:' + chat.code + '|' + raw;
    if (e2eCache.has(id)) return e2eCache.get(id);
    try {
      const key = await crypto.subtle.importKey('raw', b64ToBytes(raw), { name:'AES-GCM' }, false, ['encrypt','decrypt']);
      e2eCache.set(id, key);
      return key;
    } catch(_){ return null; }
  }
  /* Sixteen short groups of digits, like the one to one safety number, so two
     members can compare fingerprints instead of the whole key. */
  async function groupFingerprint(chat){
    const raw = chat && chat.group ? normalizeGroupKey(chat.groupKey) : '';
    if (!raw) return null;
    try {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ntfychat-group-v1|' + raw));
      const b = new Uint8Array(digest);
      const groups = [];
      for (let i = 0; i < 8; i++){
        const v = ((b[i * 2] << 8) | b[i * 2 + 1]) % 100000;
        groups.push(String(v).padStart(5, '0'));
      }
      return groups.join(' ');
    } catch(_){ return null; }
  }
  /* Control messages that carry words are sealed in an encrypted group too. */
  const GROUP_CONTENT_CONTROL = { e:1, poll:1, ev:1 };
  async function sealGroupControl(codeOrTopic, obj){
    if (!obj || !GROUP_CONTENT_CONTROL[obj.t]) return obj;
    const chat = state.chats.find(c => c.code === codeOrTopic);
    if (!chat || !chat.group || !chat.groupKey) return obj;
    const key = await channelKey(chat);
    if (!key) return obj;
    try { return { t:'ge', d: await sealValue(key, obj) }; } catch(_){ return obj; }
  }
  async function openGroupControl(chat, sealed){
    const key = await channelKey(chat);
    if (!key){ noteSealedGroup(chat); return null; }
    try {
      const payload = await openValue(key, sealed);
      return payload && payload.t ? payload : null;
    } catch(_){ return null; }
  }
  /* Somebody posted sealed text to a group this device has no key for. Say so
     once per chat instead of dropping it silently. */
  function noteSealedGroup(chat){
    if (!chat) return;
    chat.sealed = true;
    saveChats();
    if (groupSealedNoticed[chat.code]) return;
    groupSealedNoticed[chat.code] = true;
    toast('This group is encrypted. Open its info page and add the group key to read new messages.', 6000);
  }

  function e2eSupported(){ return !!(window.crypto && window.crypto.subtle && window.isSecureContext !== false); }

  async function loadIdKeyPair(){
    if (idKeyPair) return idKeyPair;
    if (idKeyLoading) return idKeyLoading;
    idKeyLoading = (async () => {
      let jwk = null;
      try { jwk = await idbGet('kv', 'idkey'); } catch(_){}
      if (!jwk){ try { jwk = JSON.parse(localStorage.getItem('ntfy_idkey') || 'null'); } catch(_){ jwk = null; } }
      if (jwk && jwk.d && jwk.x && jwk.y){
        try {
          const priv = await crypto.subtle.importKey('jwk', jwk, { name:'ECDH', namedCurve:'P-256' }, true, ['deriveBits']);
          const pub = await crypto.subtle.importKey('jwk', { kty:jwk.kty, crv:jwk.crv, x:jwk.x, y:jwk.y, ext:true },
            { name:'ECDH', namedCurve:'P-256' }, true, []);
          idKeyPair = { privateKey: priv, publicKey: pub, jwk };
          return idKeyPair;
        } catch(_){}
      }
      const kp = await crypto.subtle.generateKey({ name:'ECDH', namedCurve:'P-256' }, true, ['deriveBits']);
      const exported = await crypto.subtle.exportKey('jwk', kp.privateKey);
      idKeyPair = { privateKey: kp.privateKey, publicKey: kp.publicKey, jwk: exported };
      try { await idbPut('kv', 'idkey', exported); } catch(_){}
      try { localStorage.setItem('ntfy_idkey', JSON.stringify(exported)); } catch(_){}
      return idKeyPair;
    })();
    return idKeyLoading;
  }
  async function myPublicKeyB64(){
    const kp = await loadIdKeyPair();
    const spki = await crypto.subtle.exportKey('spki', kp.publicKey);
    return bufToB64(spki);
  }
  async function deriveChannelKey(peerPubB64){
    const kp = await loadIdKeyPair();
    const peerBytes = b64ToBytes(peerPubB64 || '');
    if (!peerBytes.length) throw new Error('no peer key');
    const peer = await crypto.subtle.importKey('spki', peerBytes, { name:'ECDH', namedCurve:'P-256' }, true, []);
    const shared = await crypto.subtle.deriveBits({ name:'ECDH', public: peer }, kp.privateKey, 256);
    const mine = await myPublicKeyB64();
    const info = [mine, peerPubB64].sort().join('|');
    const base = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name:'HKDF', hash:'SHA-256', salt: new TextEncoder().encode('ntfychat-e2e-v1'),
        info: new TextEncoder().encode(info) },
      base, { name:'AES-GCM', length:256 }, true, ['encrypt','decrypt']);
  }
  async function channelKey(chat){
    if (!chat || !e2eSupported()) return null;
    /* A group has one key for everyone; a one to one chat derives a pair. */
    if (chat.group) return groupKeyFor(chat);
    if (!chat.peerPub) return null;
    if (e2eCache.has(chat.code)) return e2eCache.get(chat.code);
    try {
      const key = await deriveChannelKey(chat.peerPub);
      e2eCache.set(chat.code, key);
      return key;
    } catch(_){ return null; }
  }
  async function sealValue(key, value){
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const pt = new TextEncoder().encode(JSON.stringify(value));
    const ct = await crypto.subtle.encrypt({ name:'AES-GCM', iv }, key, pt);
    return bufToB64(iv) + '|' + bufToB64(new Uint8Array(ct));
  }
  async function openValue(key, sealed){
    const parts = String(sealed || '').split('|');
    if (parts.length !== 2) throw new Error('bad envelope');
    const iv = b64ToBytes(parts[0]);
    const ct = b64ToBytes(parts[1]);
    const pt = await crypto.subtle.decrypt({ name:'AES-GCM', iv }, key, ct);
    return JSON.parse(new TextDecoder().decode(pt));
  }
  async function safetyNumber(chat){
    if (!chat || !chat.peerPub) return null;
    try {
      const mine = await myPublicKeyB64();
      const pair = [mine, chat.peerPub].sort().join('|');
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ntfychat-safety|' + pair));
      const b = new Uint8Array(digest);
      const groups = [];
      for (let i = 0; i < 12; i++){
        const v = ((b[i * 2] << 8) | b[i * 2 + 1]) % 100000;
        groups.push(String(v).padStart(5, '0'));
      }
      return groups.join(' ');
    } catch(_){ return null; }
  }

  /* Encrypting one outgoing message: short ones ride a control message, long
     ones go through the normal chunked text path so ntfy never answers 413. */
  async function sendTextPayload(chat, name, text, quote, msg){
    const key = await channelKey(chat);
    if (!key){
      if (quote){
        const id = await sendControl(chat.code, { t:'m', m: text, q: quote });
        msg.eventId = id; msg.status = id ? 'sent' : 'failed';
        saveChats(); rerender();
      } else {
        await postText(chat, name + ': ' + text, msg, baseHeaders());
      }
      return;
    }
    let sealed = null;
    try { sealed = await sealValue(key, { m: text, q: quote || null }); }
    catch(_){ await postText(chat, name + ': ' + text, msg, baseHeaders()); return; }
    msg.enc = true;
    if (sealed.length <= 1800){
      const id = await sendControl(chat.code, { t:'e2e', d: sealed });
      msg.eventId = id; msg.status = id ? 'sent' : 'failed';
      saveChats(); rerender();
    } else {
      await postText(chat, name + ': ' + E2E_PREFIX + sealed, msg, baseHeaders());
    }
  }

  const pkSentAt = {};
  async function announceKey(chat, force){
    if (!chat || chat.group || !e2eSupported()) return;
    const now = Date.now();
    if (!force && pkSentAt[chat.code] && now - pkSentAt[chat.code] < 120000) return;
    pkSentAt[chat.code] = now;
    try {
      const pub = await myPublicKeyB64();
      await sendControlEx(chat.code, { t:'pk', k: pub, n: state.name, v:1 }, { ephemeral:true, raw:true });
    } catch(_){}
  }
  async function requestPeerKey(chat){
    if (!chat || chat.group || !e2eSupported()) return;
    try { await sendControlEx(chat.code, { t:'pkreq' }, { ephemeral:true, raw:true }); } catch(_){}
  }

  /* Decrypt one inbound envelope and hand the result to the normal pipeline. */
  async function deliverSealed(chat, from, base, sealed){
    const key = await channelKey(chat);
    if (!key){
      if (chat.group) noteSealedGroup(chat);
      else requestPeerKey(chat);
      return;
    }
    let payload = null;
    try { payload = await openValue(key, sealed); } catch(_){ return; }
    if (!payload) return;
    if (payload.k === 'loc'){
      const msg = Object.assign({}, base, { sender: from, kind:'location', lat: payload.lat, lng: payload.lng, acc: payload.acc, enc:true });
      deliver(chat, msg);
      notifyMsg(msg);
      return;
    }
    if (typeof payload.m !== 'string') return;
    const msg = Object.assign({}, base, { sender: from, text: payload.m, quote: payload.q || null, kind:'text', enc:true });
    deliver(chat, msg);
    notifyMsg(msg);
  }

  /* Decrypt an attachment blob that arrived sealed. */
  async function openSealedAttachment(chat, msg, blob){
    const key = await channelKey(chat);
    if (!key) throw new Error('no channel key');
    const ct = await blob.arrayBuffer();
    const pt = await crypto.subtle.decrypt({ name:'AES-GCM', iv: b64ToBytes(msg.cipherIv || '') }, key, ct);
    return new Blob([pt], { type: msg.mime || 'application/octet-stream' });
  }

  async function hydrateSealedAttachment(chat, msg){
    try {
      const resp = await fetch(msg.attachUrl);
      if (!resp.ok) throw new Error('expired');
      const plain = await openSealedAttachment(chat, msg, await resp.blob());
      msg.size = plain.size;
      if (msg.kind === 'image'){
        const du = await blobToDataUrl(plain);
        const small = await processImageSource(du, 1200, 0.82);
        msg.dataUrl = small.dataUrl;
        delete msg.attachUrl;
        msg.cached = true;
      } else {
        msg.attachUrl = URL.createObjectURL(plain);
      }
      msg.status = 'received';
      saveChats();
      if (state.activeCode === chat.code) renderMessages();
      notifyMsg(msg);
    } catch(err){
      msg.status = 'failed';
      if (state.activeCode === chat.code) renderMessages();
      toast('A locked attachment could not be opened', 4000);
    }
  }

  function updateEncStatus(){
    const chat = activeChat();
    const el = $('encStatus');
    if (el){
      if (!e2eSupported()) el.textContent = 'Unavailable: this page is not https, so the browser will not hand out encryption keys.';
      else if (!chat) el.textContent = 'Open a conversation to see its encryption state.';
      else if (chat.group && chat.groupKey) el.textContent = 'On. Messages, photos, voice notes, locations, polls and edits in this group are sealed with the group key, so the ntfy server and anyone without the key see ciphertext.';
      else if (chat.group) el.textContent = 'Off. This group posts to its shared topic in the open, so anyone with the number can read it. Turn on encryption in the group info page to seal new messages.';
      else if (chat.peerPub) el.textContent = 'On. Messages, photos, voice notes, locations and calls in this chat are sealed with a key only these two devices can derive.';
      else el.textContent = 'Waiting for the other device. Once it is online, keys swap automatically and everything sent after that is sealed.';
    }
    updateEncBadge();
  }

  function updateEncBadge(){
    const badge = $('encBadge');
    if (!badge) return;
    const chat = activeChat();
    let icon = 'OPEN', tip = 'Not encrypted yet';
    if (!e2eSupported()){ icon = 'N/A'; tip = 'Encryption unavailable on this page'; }
    else if (chat && chat.group && chat.groupKey){ icon = 'E2E'; tip = 'Group, sealed with the group key'; }
    else if (chat && chat.group){ icon = 'GROUP'; tip = 'Group topic, not encrypted'; }
    else if (chat && chat.peerPub){ icon = 'E2E'; tip = 'End to end encrypted'; }
    else if (chat){ icon = 'KEY'; tip = 'Waiting for the other device key'; }
    badge.textContent = icon;
    badge.title = tip;
  }

