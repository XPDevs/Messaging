/* relay.js
   Experimental transport: send messages through a small file vault service
   instead of ntfy. Off unless switched on in Settings, Advanced.

   The vault has no screens and no streams, only files:

     POST   /upload        put one file
     GET    /files         list what is there
     GET    /files/{id}    read one file
     DELETE /files/{id}    remove one file
     GET    /health        is the service up

   A message therefore travels as one small JSON file: the same body the ntfy
   path would have posted, wrapped with the chat code and a timestamp. The
   other side lists the vault every few seconds, reads anything new and feeds
   it into the normal inbound handler, so text, replies, edits, receipts and
   the key exchange all work without knowing this transport exists.

   A test, not a replacement: one shared service, no delivery guarantee, files
   stay until someone deletes them, and the vault can read the body unless the
   chat is encrypted. */

  /* The published host answers with CORS open. The matching preview host
     (preview--woodoo-cloud-node-vault.base44.app) is behind base44's preview
     sign in and cannot be called from another origin, so it is not used. */
  const RELAY_DEFAULT_BASE = 'https://woodoo-cloud-node-vault.base44.app';
  const RELAY_POLL_MS   = 5000;
  const RELAY_RETRY_MS  = 30000;
  const RELAY_LIMITED_MS = 20000;
  const RELAY_SEEN_MAX  = 800;
  const RELAY_CATCHUP   = 24 * 60 * 60 * 1000;

  let relaySeen = new Set();
  let relayTimer = null;
  let relayBusy = false;
  let relayNextAt = 0;
  let relayWarned = false;
  let relayLast = { at:0, ok:null, note:'' };

  function relayBase(){
    const raw = String(localStorage.getItem('ntfy_relay_base') || '').trim();
    return (raw || RELAY_DEFAULT_BASE).replace(/\/+$/, '');
  }
  function relayEnabled(){ return localStorage.getItem('ntfy_relay_enabled') === '1'; }
  function relaySetBase(v){
    const b = String(v || '').trim().replace(/\/+$/, '');
    if (b) localStorage.setItem('ntfy_relay_base', b);
    else localStorage.removeItem('ntfy_relay_base');
    relayForget();
  }
  function relaySetEnabled(on){
    try { localStorage.setItem('ntfy_relay_enabled', on ? '1' : '0'); } catch(_){}
    relayWarned = false;
    relayForget();
    if (on) relayStart(); else relayStop();
  }
  /* A different base URL means a different pile of files. Nothing seen on the
     old one counts on the new one. */
  function relayForget(){
    relaySeen = new Set();
    relayNextAt = 0;
    relayLast = { at:0, ok:null, note:'' };
  }

  function relayStatusText(){
    if (!relayLast.at) return relayEnabled()
      ? 'On. Waiting for the first check of the vault.'
      : 'Off. Messages use ntfy.';
    const time = new Date(relayLast.at).toLocaleTimeString();
    if (relayLast.ok) return 'Last check at ' + time + ' succeeded.';
    return 'Last check at ' + time + ' failed, ' + relayLast.note;
  }

  function relayIdOf(j){
    if (!j || typeof j !== 'object') return null;
    return j.id || j.file_id || j.fileId || j.fileID ||
      (j.file && (j.file.id || j.file.file_id)) ||
      (j.data && (j.data.id || j.data.file_id)) || null;
  }
  function relayItemsOf(j){
    if (Array.isArray(j)) return j;
    if (!j || typeof j !== 'object') return [];
    for (const k of ['files', 'items', 'data', 'results']) if (Array.isArray(j[k])) return j[k];
    return [];
  }

  /* One upload. The body is exactly what would have gone to ntfy. */
  async function relayUpload(topic, body, opts){
    opts = opts || {};
    if (LOCAL_ONLY) return { id:null, error:'Local file mode. Use a local server or https.' };
    const t = Date.now();
    const envelope = { v:1, code: topic, title: ownCode(), t, eph: !!opts.ephemeral, body: String(body) };
    const json = JSON.stringify(envelope);
    const name = 'msg-' + topic + '-' + t + '-' + Math.random().toString(36).slice(2, 7) + '.json';
    const fd = new FormData();
    fd.append('file', new Blob([json], { type:'application/json' }), name);
    try {
      const res = await fetchWithTimeout(relayBase() + '/upload', { method:'POST', body: fd }, opts.timeout || 20000);
      const txt = await res.text().catch(() => '');
      if (!res.ok){
        const note = txt ? txt.slice(0, 90) : ('HTTP ' + res.status);
        relayLast = { at:Date.now(), ok:false, note };
        relayNextAt = Date.now() + RELAY_RETRY_MS;
        const reason = res.status === 401
          ? 'The relay refused this device (401)'
          : 'Relay HTTP ' + res.status;
        return { id:null, error: reason + (txt ? ': ' + txt.slice(0, 60) : ''), status: res.status };
      }
      let j = null;
      try { j = JSON.parse(txt); } catch(_){ j = null; }
      const id = relayIdOf(j) || ('v' + t.toString(36) + Math.random().toString(36).slice(2, 6));
      if (relaySeen.size > RELAY_SEEN_MAX) relaySeen = new Set(Array.from(relaySeen).slice(-RELAY_SEEN_MAX));
      relaySeen.add(String(id));
      relayLast = { at:Date.now(), ok:true, note:'' };
      relayNextAt = 0;
      return { id, error:null };
    } catch(err){
      const note = (err && err.message) || 'network error';
      relayLast = { at:Date.now(), ok:false, note };
      relayNextAt = Date.now() + RELAY_RETRY_MS;
      return { id:null, error: err && err.name === 'AbortError'
        ? 'Relay request timed out'
        : 'Relay unreachable, ' + note + ' (base URL, CORS or sign-in)' };
    }
  }

  async function relayList(){
    const res = await fetchWithTimeout(relayBase() + '/files', { headers:{ Accept:'application/json' } }, 15000);
    const txt = await res.text().catch(() => '');
    if (!res.ok){
      const reason = res.status === 401 ? 'The relay refused this device (401)' : 'Relay HTTP ' + res.status;
      const err = new Error(reason + (txt ? ': ' + txt.slice(0, 60) : ''));
      /* The published vault allows 70 list calls a minute; it says so in a 500. */
      if (/rate limit/i.test(txt)) err.rateLimit = true;
      throw err;
    }
    let j = null;
    try { j = JSON.parse(txt); } catch(_){ return []; }
    return relayItemsOf(j).map(item => {
      if (typeof item === 'string') return { id:item, name:'' };
      return {
        id: relayIdOf(item),
        name: (item && (item.name || item.filename)) || '',
        content: (item && (item.content || item.body || item.text)) || null
      };
    }).filter(x => x.id);
  }

  async   /* Our files are named msg-<chat code>-<time>-<random>.json, so a shared
     vault can be filtered by name without downloading anything. */
  function relayCodeFromName(name){
    const m = /^msg-(\d{11})[-.]/.exec(String(name || ''));
    return m ? m[1] : null;
  }

  async function relayReadFile(item){
    if (item.content && typeof item.content === 'string') return item.content;
    const res = await fetchWithTimeout(relayBase() + '/files/' + encodeURIComponent(item.id), {}, 20000);
    if (!res.ok) return null;
    const ct = String(res.headers && res.headers.get && res.headers.get('content-type') || '').toLowerCase();
    const txt = await res.text();
    if (!ct.includes('json')){
      /* A plain body is already the content, unless it is a JSON envelope
         served without the header. */
      try { return JSON.parse(txt); } catch(_){ return txt; }
    }
    let j = null;
    try { j = JSON.parse(txt); } catch(_){ return txt; }
    if (j && typeof j === 'object'){
      /* The file itself: do not mistake its own body field for a wrapper. */
      if (j.v === 1 && j.code && typeof j.body === 'string') return j;
      for (const k of ['content', 'text', 'body']) if (typeof j[k] === 'string') return j[k];
      if (j.file && typeof j.file.content === 'string') return j.file.content;
      if (typeof j.url === 'string'){
        const r2 = await fetchWithTimeout(j.url, {}, 20000);
        return r2.ok ? await r2.text() : null;
      }
    }
    return txt;
  }

  function relayEnvelopeOf(raw){
    if (!raw) return null;
    let j = null;
    if (typeof raw === 'object') j = raw;
    else {
      if (typeof raw !== 'string' || raw.length > 4 * 1024 * 1024) return null;
      try { j = JSON.parse(raw); } catch(_){ return null; }
    }
    if (!j || j.v !== 1 || !j.code || typeof j.body !== 'string') return null;
    return j;
  }

  /* Hand a file to the same inbound path ntfy events take, as an ntfy shaped
     event. The sender's own files are skipped there by the title check. */
  function relayDispatch(env, fileId){
    const chat = state.chats.find(c => c.code === env.code);
    if (!chat) return;
    const t = Number(env.t) || 0;
    if (!t) return;
    if (t < Date.now() - RELAY_CATCHUP) return;
    /* chat.since is kept in seconds by the ntfy path, so compare in seconds. */
    if (Math.floor(t / 1000) < (Number(chat.since) || 0)) return;
    try {
      handleEvent(env.code, { data: JSON.stringify({
        event:'message',
        id: String(fileId),
        time: Math.floor(t / 1000),
        topic: env.code,
        title: env.title || '',
        message: env.body
      }) });
    } catch(_){}
  }

  async function relayPoll(){
    if (!relayEnabled() || relayBusy || LOCAL_ONLY) return;
    if (relayNextAt && Date.now() < relayNextAt) return;
    relayBusy = true;
    try {
      const items = await relayList();
      const known = new Set(state.chats.map(c => c.code));
      for (const item of items){
        const key = String(item.id);
        if (relaySeen.has(key)) continue;
        /* The vault is shared with anyone who has its address. A file is only
           downloaded when its name names a chat on this device; everything
           else is left alone rather than pulled in and thrown away. */
        const named = relayCodeFromName(item.name);
        if (!named || !known.has(named)) continue;
        relaySeen.add(key);
        let raw = null;
        try { raw = await relayReadFile(item); } catch(_){ raw = null; }
        /* A throttled or failed read is retried on the next poll instead of
           being written off as an empty file. */
        if (raw === null){ relaySeen.delete(key); continue; }
        const env = relayEnvelopeOf(raw);
        if (env) relayDispatch(env, item.id);
      }
      relayLast = { at:Date.now(), ok:true, note:'' };
      relayWarned = false;
      relayNextAt = 0;
    } catch(err){
      const note = (err && err.message) || 'network error';
      const limited = !!(err && err.rateLimit);
      relayLast = { at:Date.now(), ok:false, note };
      relayNextAt = Date.now() + (limited ? RELAY_LIMITED_MS : RELAY_RETRY_MS);
      if (!relayWarned){
        relayWarned = true;
        toast(limited
          ? 'Experimental relay is busy, trying again in a few seconds'
          : 'Experimental relay, ' + note, 6000);
      }
    } finally {
      relayBusy = false;
    }
  }

  function relayStart(){
    relayStop();
    if (!relayEnabled() || LOCAL_ONLY) return;
    relayPoll();
    relayTimer = setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      relayPoll();
    }, RELAY_POLL_MS);
  }
  function relayStop(){
    if (relayTimer) clearInterval(relayTimer);
    relayTimer = null;
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && relayEnabled()) relayPoll();
  });

  /* Settings "Test and save": the health endpoint never needs a sign in, so
     it is the honest reachability check. The list is the endpoint that says
     whether this browser may actually keep messages here. */
  async function relayTest(base){
    const b = String(base || relayBase()).trim().replace(/\/+$/, '') || RELAY_DEFAULT_BASE;
    const parts = [];
    try {
      const h = await fetchWithTimeout(b + '/health', {}, 12000);
      parts.push('health HTTP ' + h.status);
      if (!h.ok) return { ok:false, note: parts.join(', ') };
    } catch(err){
      return { ok:false, note: 'health unreachable, ' + ((err && err.message) || 'network error') + '. A browser needs CORS headers from the vault, and a preview URL needs its sign-in.' };
    }
    try {
      const r = await fetchWithTimeout(b + '/files', { headers:{ Accept:'application/json' } }, 12000);
      parts.push('files HTTP ' + r.status);
      return { ok: r.ok, note: parts.join(', ') };
    } catch(err){
      parts.push('files unreachable, ' + ((err && err.message) || 'network error'));
      return { ok:false, note: parts.join(', ') };
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', relayStart);
  else setTimeout(relayStart, 0);
