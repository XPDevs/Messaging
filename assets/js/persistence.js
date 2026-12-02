/* persistence.js
   IndexedDB history that outlives the localStorage quota.
   Part of the ntfy Chat front end. */
  /* =====================================================================
     LOCAL STORAGE THAT OUTLIVES localStorage
     ---------------------------------------------------------------------
     localStorage is capped around 5 MB and dies with "clear site data", so
     the real copy of the history now lives in IndexedDB (usually hundreds of
     MB). localStorage is still written first because it is synchronous and
     lets the app paint instantly; IndexedDB is then flushed a moment later and
     is merged back in on the next start, so a bigger, older history survives.
     ===================================================================== */
  const IDB_NAME = 'ntfy-chat-db', IDB_VERSION = 1;
  let idbPromise = null, idbSaveTimer = null;

  function idbOpen(){
    if (idbPromise) return idbPromise;
    idbPromise = new Promise(resolve => {
      if (!window.indexedDB){ resolve(null); return; }
      let req;
      try { req = indexedDB.open(IDB_NAME, IDB_VERSION); } catch(_){ resolve(null); return; }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
        if (!db.objectStoreNames.contains('chats')) db.createObjectStore('chats');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
      req.onversionchange = () => { try { req.result.close(); } catch(_){} };
    });
    return idbPromise;
  }
  async function idbGet(store, key){
    const db = await idbOpen();
    if (!db) return null;
    return new Promise(resolve => {
      try {
        const tx = db.transaction(store, 'readonly');
        const r = tx.objectStore(store).get(key);
        r.onsuccess = () => resolve(r.result == null ? null : r.result);
        r.onerror = () => resolve(null);
      } catch(_){ resolve(null); }
    });
  }
  async function idbPut(store, key, val){
    const db = await idbOpen();
    if (!db) return false;
    return new Promise(resolve => {
      try {
        const tx = db.transaction(store, 'readwrite');
        tx.objectStore(store).put(val, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch(_){ resolve(false); }
    });
  }
  function scheduleIdbSave(){
    if (idbSaveTimer) clearTimeout(idbSaveTimer);
    idbSaveTimer = setTimeout(() => {
      idbSaveTimer = null;
      idbSaveChats();
    }, 450);
  }
  async function idbSaveChats(){
    try { await idbPut('chats', 'all', { savedAt: Date.now(), chats: state.chats }); } catch(_){}
  }
  async function idbLoadChats(){
    const rec = await idbGet('chats', 'all');
    return (rec && Array.isArray(rec.chats)) ? rec : null;
  }

  /* Shape one chat the way the app expects, wherever it came from. */
  function normalizeChat(c){
    if (!c || !c.code) return null;
    return {
      code: String(c.code),
      title: c.title || ('Chat ' + c.code),
      messages: Array.isArray(c.messages) ? c.messages.filter(m => m && m.id) : [],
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
    };
  }

  /* Union two lists of chats: every message kept once, newest data wins. */
  function mergeChatLists(local, remote){
    const byCode = new Map();
    (local || []).forEach(c => { const n = normalizeChat(c); if (n) byCode.set(n.code, n); });
    (remote || []).forEach(rc => {
      const n = normalizeChat(rc);
      if (!n) return;
      const lc = byCode.get(n.code);
      if (!lc){ byCode.set(n.code, n); return; }
      const ids = new Set((lc.messages || []).map(m => m.id));
      const evIds = new Set((lc.messages || []).map(m => m.eventId).filter(Boolean));
      (n.messages || []).forEach(m => {
        if (ids.has(m.id)) return;
        if (m.eventId && evIds.has(m.eventId)) return;
        lc.messages.push(m);
      });
      lc.messages.sort((a, b) => (a.time || 0) - (b.time || 0));
      if (!lc.title || /^Chat \d+$/.test(lc.title)) lc.title = n.title || lc.title;
      lc.since = Math.max(lc.since || 0, n.since || 0);
      lc.unread = Math.max(lc.unread || 0, n.unread || 0);
      if (!lc.peerPub && n.peerPub) lc.peerPub = n.peerPub;
      if (!lc.groupKey && n.groupKey) lc.groupKey = n.groupKey;
      lc.pinned = lc.pinned || n.pinned;
      lc.own = lc.own || n.own;
      lc.group = lc.group || n.group;
    });
    return Array.from(byCode.values());
  }

  async function restoreFromIdb(){
    let rec = null;
    try { rec = await idbLoadChats(); } catch(_){}
    if (!rec){ idbSaveChats(); return; }
    try {
      const before = state.chats.reduce((n, c) => n + (c.messages || []).length, 0);
      const merged = mergeChatLists(state.chats, rec.chats);
      const after = merged.reduce((n, c) => n + (c.messages || []).length, 0);
      if (after > before){
        state.chats = merged;
        if (!state.activeCode && state.chats[0]) state.activeCode = state.chats[0].code;
        seedSeen();
        saveChats();
        renderChatList();
        renderMessages();
        subscribeAll();
        toast('Restored ' + (after - before) + ' older message(s) from this device', 3200);
      } else {
        idbSaveChats();
      }
    } catch(_){}
  }

  /* ---------------------------- backup / restore ---------------------------- */
  function exportBackup(){
    const data = {
      app: 'ntfy-chat', version: 2, exportedAt: new Date().toISOString(),
      name: state.name, code: ownCode(), contacts: state.contacts, chats: state.chats
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ntfy-chat-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch(_){} }, 5000);
    toast('Backup exported');
  }

  async function importBackup(file){
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data || !Array.isArray(data.chats)) throw new Error('the file has no chat list');
      state.chats = mergeChatLists(state.chats, data.chats);
      if (Array.isArray(data.contacts)){
        data.contacts.forEach(c => {
          if (c && c.number && c.name && !state.contacts.some(x => x.number === c.number)) state.contacts.push({ name: c.name, number: c.number });
        });
        saveContacts();
      }
      if (!state.activeCode && state.chats[0]) state.activeCode = state.chats[0].code;
      seedSeen();
      saveChats();
      renderChatList();
      renderMessages();
      subscribeAll();
      updateEncStatus();
      toast('Imported ' + state.chats.length + ' conversation(s)', 3200);
    } catch(err){
      uiAlert('That file could not be read as an ntfy Chat backup.\n\n' + ((err && err.message) || 'Unknown error'),
        { title: 'Import failed' });
    }
  }

