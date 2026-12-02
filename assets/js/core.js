/* core.js
   Globals, stored state, DOM and formatting helpers, toasts, chat records.
   Part of the ntfy Chat front end. */

  const $ = id => document.getElementById(id);

  const VAULT_PREFIX = 'VLT1|';
  const ATT_PREFIX   = 'ATT1|';
  const CTL_MAGIC    = '@@ntfy#';
  const LOCAL_ONLY   = (location.protocol === 'file:');
  const CTL_RAW      = '@@ntfyJ#';
  const QUICK_REACT  = ['👍','❤️','😂','😮','😢','🙏','🔥','✅'];
  const EMOJIS = ['😀','😁','😂','🤣','😊','😍','😘','😎','🤔','😅','😇','🙃','😉','😌','😜','🤗','🤩','😢','😭','😡','🥺','😴','🤤','🤒','🥳','😱','🤯','🤝','🙏','👍','👎','👏','🙌','💪','🤙','✌️','🫶','❤️','🧡','💛','💚','💙','💜','🖤','💔','💯','🔥','✨','🎉','🎂','☕','🍕','⚽','🚀','🌈','⭐','📍','📷','🎤','📎','🔒','🚨','✅','❌'];

  /* ---------- state ---------- */
  const state = {
    name: localStorage.getItem('ntfy_name') || 'Me',
    chats: loadChats(),
    activeCode: null,
    search: '',
    accent: localStorage.getItem('ntfy_accent') || '#1a73e8',
    sound: localStorage.getItem('ntfy_sound') !== '0',
    contacts: (() => { try { const v = JSON.parse(localStorage.getItem('ntfy_contacts') || '[]'); return Array.isArray(v) ? v : []; } catch (_) { return []; } })(),
    showUiEmoji: localStorage.getItem('ntfy_ui_emoji') === '1',
    experimental: localStorage.getItem('ntfy_experimental') === '1',
    ring: localStorage.getItem('ntfy_ring') !== '0'
  };
  const seenIds = new Set();
  const streams = {};
  const typingState = {};
  let typingTimers = {};
  let lockArmed = false;
  let urgentArmed = false;
  let replyTarget = null;
  let menuTarget = null;
  let scanStream = null, scanTimer = null;
  let mediaRecorder = null, recChunks = [], recTimer = null, recStart = 0;
  let soundCtx = null, lastSound = 0;
  let opts_forceBottom = false;

  function makeCode(){ return String(Math.floor(10000000000 + Math.random() * 90000000000)); }
  function ownCode(){
    let c = localStorage.getItem('ntfy_code');
    if (!c || !/^\d{11}$/.test(c)){ c = makeCode(); localStorage.setItem('ntfy_code', c); }
    return c;
  }
  function loadChats(){
    try {
      const a = JSON.parse(localStorage.getItem('ntfy_chats') || '[]');
      if (!Array.isArray(a)) return [];
      return a.filter(c => c && c.code).map(c => ({
        code: String(c.code),
        title: c.title || ('Chat ' + c.code),
        messages: Array.isArray(c.messages) ? c.messages : [],
        unread: Number(c.unread) || 0,
        own: !!c.own,
        group: !!c.group,
        members: Array.isArray(c.members) ? c.members : [],
        pinned: !!c.pinned,
        since: Number(c.since) || 0,
        peerPub: c.peerPub || null,
        e2e: c.e2e || null,
        groupKey: typeof c.groupKey === 'string' ? c.groupKey : null,
        sealed: !!c.sealed
      }));
    } catch(_) { return []; }
  }

  /* Persist chats without destroying locally cached media unless we really must. */
  function saveChats(){
    const write = () => { localStorage.setItem('ntfy_chats', JSON.stringify(state.chats)); scheduleIdbSave(); };
    try { write(); return; } catch(_){}
    // 1) drop local copies that also have a remote URL
    state.chats.forEach(c => (c.messages || []).forEach(m => { if (m.dataUrl && m.attachUrl) delete m.dataUrl; }));
    try { write(); return; } catch(_){}
    // 2) drop the oldest half of the remaining local media
    const withMedia = [];
    state.chats.forEach(c => (c.messages || []).forEach(m => { if (m.dataUrl) withMedia.push(m); }));
    withMedia.sort((a, b) => a.time - b.time);
    const drop = Math.ceil(withMedia.length / 2);
    for (let i = 0; i < drop; i++) delete withMedia[i].dataUrl;
    try { write(); return; } catch(_){}
    // 3) last resort: strip all local media
    state.chats.forEach(c => (c.messages || []).forEach(m => { delete m.dataUrl; }));
    try { write(); } catch(_){}
  }

  function newId(){ return 'm_' + Math.random().toString(36).slice(2) + Date.now(); }
  function activeChat(){ return state.chats.find(c => c.code === state.activeCode) || state.chats[0]; }
  function avatarText(s){ const t = (s || '?').trim(); return /^\d+$/.test(t) ? t.slice(-2) : t.slice(0,2).toUpperCase(); }
  function safeUrl(u){ const s = String(u == null ? '' : u).trim(); return /^(file|javascript|vbscript):/i.test(s) ? '' : s; }
  function escapeHtml(s){ return (s + '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function formatTime(ts){ return new Date(ts).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}); }
  function formatDate(ts){
    const d = new Date(ts), t = new Date();
    if (d.toDateString() === t.toDateString()) return 'Today';
    const y = new Date(t); y.setDate(t.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return 'Yesterday';
    return d.toLocaleDateString();
  }
  function lastTime(c){ const m = c.messages[c.messages.length - 1]; return m ? m.time : 0; }
  function snippet(m){
    if (!m) return '';
    if (m.locked) return 'Locked message';
    if (m.kind === 'image') return m.text ? 'Photo, ' + m.text : 'Photo';
    if (m.kind === 'audio') return 'Voice message';
    if (m.kind === 'file') return 'File, ' + (m.fileName || 'File');
    if (m.kind === 'location') return 'Location';
    if (m.kind === 'call') return 'Call, ' + callSummary(m);
    if (m.kind === 'poll') return 'Poll, ' + (m.poll ? m.poll.q : 'Poll');
    if (m.kind === 'event') return 'Event, ' + (m.event ? m.event.title : 'Event');
    if (m.kind === 'sticker') return 'Sticker';
    return m.text || '';
  }
  function humanSize(n){
    if (!n && n !== 0) return '';
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n/1024).toFixed(0) + ' KB';
    return (n/1048576).toFixed(1) + ' MB';
  }
  function callClock(sec){
    sec = Math.max(0, Math.round(Number(sec) || 0));
    return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  }
  function callSummary(m){
    const c = m && m.call || {};
    const base = (c.dir === 'in' ? 'Incoming' : 'Outgoing') + ' voice call';
    if (c.status === 'ringing') return base + ', ringing';
    if (c.status === 'connected') return base + ', in progress';
    if (c.status === 'missed') return c.dir === 'in' ? 'Missed voice call' : 'No answer';
    if (c.status === 'declined') return 'Call declined';
    if (c.status === 'cancelled') return 'Call cancelled';
    if (c.status === 'failed') return 'Call failed';
    if (c.status === 'ended') return base + ', ended';
    const dur = c.duration != null ? ', ' + callClock(c.duration) : '';
    const data = (c.sentBytes || c.recvBytes) ? ', ' + humanSize((c.sentBytes || 0) + (c.recvBytes || 0)) + ' of audio' : '';
    return base + dur + data;
  }

  /* ---------- base64 / crypto ---------- */
  function b64EncodeUtf8(s){
    const bytes = new TextEncoder().encode(s);
    let bin = ''; for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function b64DecodeUtf8(b){
    const bin = atob(b);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  function bufToB64(buf){
    const bytes = new Uint8Array(buf);
    let bin = ''; for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function b64ToBytes(s){
    const bin = atob(s);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  /* ---------- G.711 µ-law helpers ---------- */
  const ULAW_DECODE = (() => {
    const t = new Int16Array(256);
    for (let i = 0; i < 256; i++){
      let u = (~i) & 0xFF;
      let sample = ((u & 0x0F) << 3) + 0x84;
      sample <<= (u & 0x70) >> 4;
      t[i] = (u & 0x80) ? (0x84 - sample) : (sample - 0x84);
    }
    return t;
  })();
  function linearToUlaw(sample){
    const BIAS = 0x84, CLIP = 32635;
    let sign = 0;
    if (sample < 0){ sign = 0x80; sample = -sample; }
    if (sample > CLIP) sample = CLIP;
    sample += BIAS;
    let exponent = 7;
    for (let mask = 0x4000; (sample & mask) === 0 && exponent > 0; exponent--, mask >>= 1);
    const mantissa = (sample >> (exponent + 3)) & 0x0F;
    return ((~(sign | (exponent << 4) | mantissa)) & 0xFF);
  }
  function ulawToFloat(bytes){
    const out = new Float32Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) out[i] = ULAW_DECODE[bytes[i]] / 32768;
    return out;
  }

  function vaultAvailable(){ return !!(window.crypto && window.crypto.subtle) && window.isSecureContext !== false; }
  async function vaultKey(pass, salt){
    const enc = new TextEncoder();
    const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name:'PBKDF2', salt, iterations: 150000, hash:'SHA-256' },
      base, { name:'AES-GCM', length:256 }, false, ['encrypt','decrypt']
    );
  }
  async function vaultEncryptText(pass, text){
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await vaultKey(pass, salt);
    const ct = await crypto.subtle.encrypt({ name:'AES-GCM', iv }, key, new TextEncoder().encode(text));
    return bufToB64(salt) + '.' + bufToB64(iv) + '.' + bufToB64(ct);
  }
  async function vaultDecryptText(pass, payload){
    const parts = payload.split('.');
    const salt = b64ToBytes(parts[0]), iv = b64ToBytes(parts[1]), ct = b64ToBytes(parts[2]);
    const key = await vaultKey(pass, salt);
    const pt = await crypto.subtle.decrypt({ name:'AES-GCM', iv }, key, ct);
    return new TextDecoder().decode(pt);
  }
  async function vaultEncryptBytes(pass, buf){
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await vaultKey(pass, salt);
    const ct = await crypto.subtle.encrypt({ name:'AES-GCM', iv }, key, buf);
    return { salt: bufToB64(salt), iv: bufToB64(iv), ct: new Uint8Array(ct) };
  }
  async function vaultDecryptBytes(pass, saltB64, ivB64, ctBuf){
    const salt = b64ToBytes(saltB64), iv = b64ToBytes(ivB64);
    const key = await vaultKey(pass, salt);
    return crypto.subtle.decrypt({ name:'AES-GCM', iv }, key, ctBuf);
  }

  function fileToDataUrl(file){
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
  }
  function blobToDataUrl(blob){
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
  }
  function loadImage(src){
    return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  }
  function dataURLtoBlob(d){
    const parts = d.split(',');
    const mime = (parts[0].match(/:(.*?);/) || [,'image/jpeg'])[1];
    return new Blob([b64ToBytes(parts[1])], { type: mime });
  }
  async function processImageSource(dataUrl, maxDim, quality){
    const img = await loadImage(dataUrl);
    let w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    w = Math.max(1, Math.round(w * scale));
    h = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    canvas.getContext('2d').drawImage(img, 0, 0, w, h);
    const srcMime = (dataUrl.match(/^data:([^;]+)/) || [,'image/jpeg'])[1];
    const usePng = /png|gif|webp/i.test(srcMime);
    const mime = usePng ? 'image/png' : 'image/jpeg';
    const out = usePng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', quality);
    return { dataUrl: out, blob: dataURLtoBlob(out), mime };
  }
  function attMeta(o){ return ATT_PREFIX + b64EncodeUtf8(JSON.stringify(o)); }
  function parseAttMeta(raw){
    if (raw.slice(0, ATT_PREFIX.length) !== ATT_PREFIX) return null;
    try { return JSON.parse(b64DecodeUtf8(raw.slice(ATT_PREFIX.length))); } catch(_) { return null; }
  }

  function ensureOwnChat(){
    const code = ownCode();
    state.chats.forEach(x => { if (x.own && x.code !== code) x.own = false; });
    let c = state.chats.find(x => x.code === code);
    if (!c){
      c = { code, title:'My channel', messages:[], unread:0, own:true };
      state.chats.unshift(c); saveChats();
    } else { c.own = true; }
    return c;
  }
  function seedSeen(){
    state.chats.forEach(c => c.messages.forEach(m => { if (m.eventId) seenIds.add(m.eventId); }));
  }

  const ACCENTS = ['#1a73e8','#28a645','#8e44ad','#e53935','#f39c12','#00bcd4','#e91e63'];
  function applyTheme(){
    if (localStorage.getItem('ntfy_theme') === 'light') document.body.classList.remove('dark');
    else document.body.classList.add('dark');
  }
  function applyAccent(){
    document.documentElement.style.setProperty('--primary', state.accent);
    const hex = state.accent.replace('#','');
    const n = parseInt(hex.length === 3 ? hex.split('').map(x=>x+x).join('') : hex, 16);
    document.documentElement.style.setProperty('--primary-rgb', [(n>>16)&255,(n>>8)&255,n&255].join(','));
  }

  function rerender(){ renderChatList(); renderMessages(); }
  function toggleReaction(m, e){ myReactionToggle(m, e); }

  function el(tag, cls, text){
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }

  function renderChatList(){
    const totalUnread = state.chats.reduce((n, c) => n + (c.code === state.activeCode ? 0 : (c.unread || 0)), 0);
    document.title = (totalUnread ? '(' + totalUnread + ') ' : '') + 'ntfy Chat';
    const list = $('chatList');
    list.innerHTML = '';
    const q = state.search.trim().toLowerCase();

    if (q){
      let hits = 0;
      state.chats.forEach(c => {
        (c.messages || []).forEach(m => {
          const hay = ((m.text || '') + ' ' + (m.sender || '') + ' ' + (m.fileName || '')).toLowerCase();
          if (hay.includes(q)){
            hits++;
            const row = el('li', 'search-result');
            row.appendChild(el('div', 'sr-title', (c.title || c.code) + ', ' + (m.sender || '')));
            row.appendChild(el('div', 'sr-text', snippet(m)));
            row.addEventListener('click', () => { state.search = ''; $('searchInput').value = ''; openChat(c.code); });
            list.appendChild(row);
          }
        });
      });
      if (!hits) list.appendChild(el('div', 'empty-note', 'No matches'));
      return;
    }

    const chats = state.chats.slice().sort((a,b) => (b.pinned?1:0) - (a.pinned?1:0) || lastTime(b) - lastTime(a));
    chats.forEach(c => {
      const last = c.messages[c.messages.length - 1];
      const li = el('li', 'list-item' + (c.code === state.activeCode ? ' active' : ''));

      const avatar = el('div', 'item-avatar', avatarText(c.title || c.code));
      if (c.own){ avatar.appendChild(el('span', 'online-dot')); }

      const main = el('div', 'item-main');
      const title = el('div', 'item-title');
      title.appendChild(document.createTextNode(c.title || c.code));
      if (c.pinned) title.appendChild(el('span', 'pin-ico', 'PIN'));
      const preview = el('div', 'item-preview', last ? ((last.mine ? 'You: ' : '') + snippet(last)) : 'No messages yet');
      main.appendChild(title); main.appendChild(preview);

      const side = el('div', 'item-side');
      side.appendChild(el('span', 'item-time', last ? formatTime(last.time) : ''));
      if (c.unread){ side.appendChild(el('span', 'unread-badge', String(c.unread))); }

      const dots = el('button', 'dots-btn', '⋮');
      dots.title = 'Options';
      li.appendChild(avatar); li.appendChild(main); li.appendChild(side); li.appendChild(dots);

      const dd = el('div', 'dropdown');
      const pinOpt = el('button', null, c.pinned ? 'Unpin' : 'Pin');
      pinOpt.addEventListener('click', e => { e.stopPropagation(); dd.classList.remove('show'); c.pinned = !c.pinned; saveChats(); renderChatList(); });
      dd.appendChild(pinOpt);
      if (c.own){
        const opt = el('button', null, 'Copy code');
        opt.addEventListener('click', e => { e.stopPropagation(); dd.classList.remove('show'); copyText(c.code, 'Code ' + c.code + ' copied'); });
        dd.appendChild(opt);
      } else {
        const ren = el('button', null, 'Rename');
        ren.addEventListener('click', e => {
          e.stopPropagation(); dd.classList.remove('show');
          uiPrompt('Give this conversation a name. Only you see it on this device.', c.title || c.code,
            { title:'Rename chat', ok:'Save', placeholder:'Chat name' }).then(n => {
            if (n === null) return;
            c.title = n.trim() || c.code;
            saveChats(); renderChatList(); renderMessages();
          });
        });
        const del = el('button', 'delete-opt', 'Delete');
        del.addEventListener('click', e => {
          e.stopPropagation(); dd.classList.remove('show');
          uiConfirm('The conversation is removed from this device. Messages already delivered to ntfy.sh are not deleted.',
            { title:'Delete this chat?', ok:'Delete', danger:true }).then(ok => {
            if (!ok) return;
            state.chats = state.chats.filter(x => x.code !== c.code);
            const next = (state.chats[0] || {}).code || null;
            if (state.activeCode === c.code) state.activeCode = next;
            saveChats();
            if (next) openChat(next); else { renderChatList(); renderMessages(); }
          });
        });
        dd.appendChild(ren); dd.appendChild(del);
      }
      li.appendChild(dd);

      dots.addEventListener('click', e => {
        e.stopPropagation();
        const open = dd.classList.contains('show');
        document.querySelectorAll('.dropdown.show').forEach(d => d.classList.remove('show'));
        if (!open) dd.classList.add('show');
      });
      li.addEventListener('click', () => { if (!dd.classList.contains('show')) openChat(c.code); });
      list.appendChild(li);
    });
  }

  function vaultCard(m){
    const card = el('div', 'vault');
    card.appendChild(el('div', 'vault-icon', 'LOCK'));
    const body = el('div', 'vault-body');
    body.appendChild(el('div', 'vault-title', m.kind === 'image' ? 'Locked photo' : m.kind === 'audio' ? 'Locked voice note' : 'Locked message'));
    body.appendChild(el('div', 'vault-sub', 'Passcode required'));
    card.appendChild(body);
    const btn = el('button', 'vault-unlock', 'Unlock');
    btn.addEventListener('click', () => unlockMessage(m));
    card.appendChild(btn);
    return card;
  }

  function buildBubble(m){
    /* a file that is still being cut into chunks (or is being rebuilt) */
    if (m.upload && m.status !== 'failed' && m.upload.total > 1 && m.upload.sent < m.upload.total){
      const pct = Math.max(3, Math.round(m.upload.sent / m.upload.total * 100));
      const card = el('div', 'recv-card');
      card.appendChild(el('div', 'file-icon', m.mine ? 'OUT' : 'IN'));
      const meta = el('div', 'file-meta');
      meta.appendChild(el('div', 'file-name', m.fileName || 'File'));
      meta.appendChild(el('div', 'file-sub',
        (m.mine ? 'Sending part ' : 'Receiving part ') + m.upload.sent + ' of ' + m.upload.total +
        (m.size ? ', ' + humanSize(m.size) : '') + ', ' + pct + '%'));
      const bar = el('div', 'up-bar');
      const inner = document.createElement('i');
      inner.style.width = pct + '%';
      bar.appendChild(inner);
      meta.appendChild(bar);
      card.appendChild(meta);
      return card;
    }
    if (m.locked && !m.text && !m.dataUrl) return vaultCard(m);

    const bubble = el('div', 'bubble' + (m.kind === 'image' ? ' image-bubble' : ''));

    if (m.quote){
      const q = el('div', 'quote');
      q.appendChild(el('b', null, m.quote.s || ''));
      q.appendChild(el('span', null, m.quote.x || ''));
      bubble.appendChild(q);
    }

    if (m.kind === 'image' && (m.dataUrl || m.attachUrl)){
      const img = el('img', 'chat-image');
      img.loading = 'lazy';
      img.alt = m.fileName || 'image';
      img.src = safeUrl(m.dataUrl || m.attachUrl);
      img.addEventListener('click', () => openLightbox(m.dataUrl || m.attachUrl, m.fileName || 'image'));
      img.addEventListener('error', () => {
        img.style.display = 'none';
        bubble.appendChild(el('div', 'file-sub', 'Photo expired on ntfy'));
      }, { once: true });
      bubble.appendChild(img);
      if (m.text) bubble.appendChild(el('div', 'image-caption', m.text));
    } else if (m.kind === 'audio'){
      if (m.dataUrl || m.attachUrl){
        const a = document.createElement('audio');
        a.controls = true; a.preload = 'metadata';
        a.src = safeUrl(m.dataUrl || m.attachUrl);
        bubble.appendChild(a);
        const detail = m.duration ? callClock(m.duration) + ', ' : '';
        bubble.appendChild(el('div', 'file-sub', detail + 'Voice note' + (m.size ? ', ' + humanSize(m.size) : '')));
      } else {
        bubble.appendChild(el('div', 'file-sub', m.status === 'sending' ? 'Sending voice note…' : 'Voice note expired'));
      }
    } else if (m.kind === 'call'){
      const c = m.call || {};
      const card = el('div', 'call-card');
      card.appendChild(el('div', 'file-icon', c.status === 'missed' || c.status === 'declined' ? 'MISS' : 'CALL'));
      const meta = el('div', 'file-meta');
      meta.appendChild(el('div', 'file-name', c.dir === 'in' ? 'Incoming voice call' : 'Outgoing voice call'));
      const bits = [];
      if (c.status === 'ended' && c.duration != null) bits.push(callClock(c.duration));
      if (c.sentBytes) bits.push('↑ ' + humanSize(c.sentBytes));
      if (c.recvBytes) bits.push('↓ ' + humanSize(c.recvBytes));
      if (c.encrypted) bits.push('encrypted');
      if (!bits.length) bits.push(c.status === 'ringing' ? 'Ringing…' : c.status === 'connected' ? 'In progress…' : 'No audio transferred');
      meta.appendChild(el('div', 'file-sub', bits.join(', ')));
      card.appendChild(meta);
      const label = c.status === 'ringing' ? 'Ringing'
        : c.status === 'connected' ? 'Live'
        : c.status === 'missed' ? 'Missed'
        : c.status === 'declined' ? 'Declined'
        : c.status === 'cancelled' ? 'Cancelled'
        : c.status === 'ended' ? 'Ended' : 'Call';
      const cls = c.status === 'ringing' || c.status === 'connected' ? 'active'
        : c.status === 'missed' || c.status === 'declined' ? 'missed' : 'ended';
      card.appendChild(el('span', 'call-status ' + cls, label));
      bubble.appendChild(card);
    } else if (m.kind === 'file'){
      const chip = el('div', 'file-chip');
      chip.appendChild(el('div', 'file-icon', 'FILE'));
      const meta = el('div', 'file-meta');
      meta.appendChild(el('div', 'file-name', m.fileName || 'File'));
      meta.appendChild(el('div', 'file-sub', (humanSize(m.size) || 'Tap to open')));
      chip.appendChild(meta);
      bubble.appendChild(chip);
      const fileSrc = safeUrl(m.attachUrl);
      if (fileSrc){
        bubble.style.cursor = 'pointer';
        bubble.addEventListener('click', () => downloadUrl(fileSrc, m.fileName || 'file'));
      }
    } else if (m.kind === 'location'){
      const card = el('div', 'loc-card');
      const head = el('div', 'file-chip');
      head.appendChild(el('div', 'file-icon', 'LOC'));
      const meta = el('div', 'file-meta');
      meta.appendChild(el('div', 'file-name', 'Shared location'));
      meta.appendChild(el('div', 'file-sub', Number(m.lat).toFixed(5) + ', ' + Number(m.lng).toFixed(5)));
      head.appendChild(meta);
      card.appendChild(head);
      const link = el('a', 'loc-link', 'Open in maps');
      link.href = 'https://www.openstreetmap.org/?mlat=' + m.lat + '&mlon=' + m.lng + '#map=16/' + m.lat + '/' + m.lng;
      link.target = '_blank'; link.rel = 'noopener';
      card.appendChild(link);
      bubble.appendChild(card);
    } else {
      bubble.appendChild(document.createTextNode(m.text || ''));
    }
    if (m.note) bubble.appendChild(el('div', 'file-sub', m.note));
    return bubble;
  }

  function messageEl(m, latest){
    const row = el('div', 'message ' + (m.mine ? 'out' : 'in') + (latest ? ' latest' : '') + (m.urgent ? ' urgent' : ''));
    row.dataset.id = m.id;
    row.appendChild(buildBubble(m));

    const keys = m.reactions ? Object.keys(m.reactions) : [];
    if (keys.length){
      const rowR = el('div', 'reactions');
      keys.forEach(e => {
        const by = m.reactions[e] || [];
        const chip = el('button', 'reaction-chip' + (by.includes(state.name) ? ' mine' : ''));
        chip.appendChild(document.createTextNode(e + ' ' + by.length));
        chip.addEventListener('click', () => toggleReaction(m, e, true));
        rowR.appendChild(chip);
      });
      row.appendChild(rowR);
    }

    const meta = el('div', 'message-meta');
    meta.appendChild(el('span', null, (m.sender || (m.mine ? 'You' : 'Remote')) + ','));
    meta.appendChild(el('span', null, formatTime(m.time)));
    if (m.edited) meta.appendChild(el('span', null, '(edited)'));
    if (m.starred) meta.appendChild(el('span', 'lock-badge', 'STAR'));
    if (m.locked) meta.appendChild(el('span', 'lock-badge', 'LOCK'));
    else if (m.enc) meta.appendChild(el('span', 'lock-badge', 'E2E'));
    if (m.urgent) meta.appendChild(el('span', null, 'URGENT'));
    if (m.pinned) meta.appendChild(el('span', null, 'PIN'));
    if (m.forwarded) meta.appendChild(el('span', null, 'FORWARDED'));
    if (m.mine){
      const label = m.status === 'sending' ? 'Sending' : m.status === 'failed' ? 'Failed' : (m.read ? 'Read' : 'Sent');
      const t = el('span', 'status-tick' + (m.read ? ' read' : ''), label);
      if (m.status === 'failed') t.title = m.failReason || 'Not delivered';
      meta.appendChild(t);
      if (m.status === 'failed'){
        const again = el('button', 'msg-retry', 'Retry');
        again.title = 'Send this message again, reusing the parts that are still cached';
        again.addEventListener('click', ev => { ev.stopPropagation(); retryOutgoing(m); });
        meta.appendChild(again);
      }
    }
    if (!m.mine && m.incomplete){
      const again = el('button', 'msg-retry primary', m.kind === 'text' ? 'Ask again' : 'Get the rest');
      again.title = 'Ask the sender to resend only the missing parts';
      again.addEventListener('click', ev => {
        ev.stopPropagation();
        const chat = activeChat();
        if (m.kind === 'text') requestTextRepair(chat, m); else requestFileRepair(chat, m);
      });
      meta.appendChild(again);
    }
    row.appendChild(meta);

    const actions = el('div', 'message-actions');
    const reactBtn = el('button', 'action-btn');
    reactBtn.title = 'React';
    reactBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><circle cx="9" cy="9.5" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="9.5" r="1" fill="currentColor" stroke="none"/></svg>';
    reactBtn.addEventListener('click', () => openMsgMenu(m));
    const replyBtn = el('button', 'action-btn');
    replyBtn.title = 'Reply';
    replyBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 17l-6-6 6-6"/><path d="M3 11h12a6 6 0 0 1 6 6v2"/></svg>';
    replyBtn.addEventListener('click', () => startReply(m));
    const moreBtn = el('button', 'action-btn');
    moreBtn.title = 'More';
    moreBtn.textContent = '⋯';
    moreBtn.addEventListener('click', () => openMsgMenu(m));
    actions.appendChild(reactBtn); actions.appendChild(replyBtn); actions.appendChild(moreBtn);
    row.appendChild(actions);

    let pressTimer = null, moved = false;
    row.addEventListener('touchstart', () => { moved = false; pressTimer = setTimeout(() => { if (!moved) openMsgMenu(m); }, 480); }, { passive: true });
    row.addEventListener('touchmove', () => { moved = true; if (pressTimer) clearTimeout(pressTimer); }, { passive: true });
    row.addEventListener('touchend', () => { if (pressTimer) clearTimeout(pressTimer); });
    row.addEventListener('contextmenu', e => { e.preventDefault(); openMsgMenu(m); });

    return row;
  }

  function renderMessages(){
    const box = $('contentBox');
    if (!box) return;
    const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 140;
    box.innerHTML = '';
    const chat = activeChat();
    $('chatTitle').textContent = chat ? (chat.title || chat.code) : 'No chat';
    $('chatCode').textContent = chat ? chat.code : '';
    updateStatus();
    updateEncBadge();
    updateTyping();
    if (!chat) return;

    let msgs = (chat.messages || []).slice().sort((a,b) => a.time - b.time);
    if (state.search.trim()){
      const q = state.search.trim().toLowerCase();
      msgs = msgs.filter(m => ((m.text || '') + ' ' + (m.sender || '')).toLowerCase().includes(q));
    }

    if (!msgs.length){
      const g = el('div', 'greeting');
      if (state.search.trim()){
        g.textContent = 'No results';
      } else {
        g.innerHTML = 'No messages yet<span class="greeting-sub">Messages on <b>' + escapeHtml(chat.code) + '</b> appear here. Send a photo, a voice note or a locked message with the buttons below.</span>';
      }
      box.appendChild(g);
      return;
    }

    let lastDate = '';
    msgs.forEach((m, idx) => {
      const d = formatDate(m.time);
      if (d !== lastDate){
        box.appendChild(el('div', 'day-separator', d));
        lastDate = d;
      }
      box.appendChild(messageEl(m, idx === msgs.length - 1));
    });
    if (nearBottom || opts_forceBottom) box.scrollTop = box.scrollHeight;
  }

  function updateStatus(){
    const st = (typeof streams !== 'undefined' && streams[state.activeCode]) ? streams[state.activeCode] : null;
    const sp = $('statusSpinner'), dot = $('dot'), txt = $('statusText');
    const dotS = $('dotSide'), txtS = $('statusTextSide');
    let cls = 'dot', label = 'Offline', showSpinner = false;
    if (st && st.connected){ cls = 'dot on'; label = 'Live'; }
    else if (st && st.connecting){ cls = 'dot'; label = 'Connecting…'; showSpinner = true; }
    else if (st && st.error){ cls = 'dot err'; label = 'Offline'; }
    if (sp) sp.style.display = showSpinner ? 'block' : 'none';
    if (dot){ dot.style.display = showSpinner ? 'none' : 'inline-block'; dot.className = cls; }
    if (txt) txt.textContent = label;
    if (dotS) dotS.className = cls;
    if (txtS) txtS.textContent = label;
  }

  function updateTyping(){
    const elT = $('typingIndicator');
    if (!elT) return;
    const who = typingState[state.activeCode];
    elT.textContent = who ? (who + ' is typing…') : '';
    elT.style.display = who ? 'inline' : 'none';
  }
  function setTyping(code, who){
    typingState[code] = who;
    if (state.activeCode === code) updateTyping();
    clearTimeout(typingTimers[code]);
    typingTimers[code] = setTimeout(() => { delete typingState[code]; if (state.activeCode === code) updateTyping(); }, 3500);
  }

  function openLightbox(src, name){
    const safe = safeUrl(src);
    if (!safe){ toast('This image is no longer available'); return; }
    $('lightboxImg').src = safe;
    $('lightboxDownload').dataset.name = name || 'image';
    $('lightboxDownload').dataset.src = safe;
    $('lightbox').classList.add('show');
  }
  async function downloadLightbox(){
    const src = $('lightboxDownload').dataset.src || $('lightboxImg').src;
    const name = $('lightboxDownload').dataset.name || 'image';
    downloadUrl(src, name);
  }
  async function downloadUrl(src, name){
    src = safeUrl(src);
    if (!src){ toast('This file is no longer available'); return; }
    try {
      const blob = src.startsWith('data:') ? dataURLtoBlob(src) : await (await fetch(src)).blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = name || 'download';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch(_){ toast('Could not save'); }
  }

  function toast(msg, ms){
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('show'), ms || 2800);
  }
  function openModal(id){ $(id).classList.add('show'); }
  function closeModal(id){ $(id).classList.remove('show'); }
  function legacyCopy(text){
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch(_){ return false; }
  }
  function copyText(text, okMsg){
    const done = () => toast(okMsg || 'Copied');
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext !== false){
      navigator.clipboard.writeText(text).then(done).catch(() => {
        if (legacyCopy(text)) done(); else toast('Copy failed');
      });
    } else if (legacyCopy(text)) done();
    else toast('Copy failed');
  }
  function vibrate(pattern){
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch(_){}
  }
  function playSound(){
    if (Date.now() - lastSound < 1200) return;
    lastSound = Date.now();
    try {
      soundCtx = soundCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (soundCtx.state === 'suspended') soundCtx.resume();
      const o = soundCtx.createOscillator(), g = soundCtx.createGain();
      o.type = 'sine'; o.frequency.value = 660;
      g.gain.setValueAtTime(0.001, soundCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.08, soundCtx.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, soundCtx.currentTime + 0.18);
      o.connect(g); g.connect(soundCtx.destination);
      o.start(); o.stop(soundCtx.currentTime + 0.2);
    } catch(_){}
  }
  function notifyUser(title, body){
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    if (document.visibilityState === 'visible') return;
    try { new Notification(title, { body, silent: true }); } catch(_){}
  }
  function notifyMsg(msg){
    if (state.sound){ playSound(); vibrate(msg.urgent ? [130,60,130,60,130] : 35); }
    notifyUser(msg.sender || 'New message', msg.locked ? 'Locked message'
      : msg.kind === 'image' ? 'Photo' : msg.kind === 'audio' ? 'Voice message'
      : msg.kind === 'file' ? 'File' : msg.kind === 'location' ? 'Location' : (msg.text || ''));
  }
  function autoResize(){
    const t = $('messageInput');
    t.style.height = 'auto';
    t.style.height = Math.min(t.scrollHeight, 130) + 'px';
  }

  function ntfyBase(){ return (localStorage.getItem('ntfy_server') || 'https://ntfy.sh').replace(/\/+$/, ''); }
  function ntfyUrl(code){ return ntfyBase() + '/' + encodeURIComponent(code); }
  function ntfyWsUrl(code){ return ntfyBase().replace(/^http/, 'ws') + '/' + encodeURIComponent(code) + '/ws'; }
  function ntfySseUrl(code){ return ntfyBase() + '/' + encodeURIComponent(code) + '/sse'; }
  function baseHeaders(){ const h = { 'Title': ownCode() }; if (urgentArmed) h['Priority'] = 'urgent'; return h; }
  async function fetchWithTimeout(url, options, timeoutMs){
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs || 12000);
    try { return await fetch(url, Object.assign({}, options || {}, { signal: ctl.signal })); }
    finally { clearTimeout(timer); }
  }

