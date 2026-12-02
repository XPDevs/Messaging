/* main.js
   Event wiring, theme, shortcuts and startup.
   Part of the ntfy Chat front end. */
  /* ================= WIRING ================= */
  $('sidebarToggle').addEventListener('click', () => $('sidebar').classList.toggle('collapsed'));
  $('menuBtn').addEventListener('click', () => { $('sidebar').classList.add('open'); $('sidebarBackdrop').classList.add('show'); });
  $('sidebarBackdrop').addEventListener('click', () => { $('sidebar').classList.remove('open'); $('sidebarBackdrop').classList.remove('show'); });

  $('contactsBtn').addEventListener('click', () => { renderContacts(); openModal('peopleModal'); });
  $('peopleClose').addEventListener('click', () => closeModal('peopleModal'));
  $('saveContactBtn').addEventListener('click', () => {
    const name = $('contactName').value.trim();
    const number = $('contactNumber').value.replace(/\D/g,'');
    if (!name || !/^\d{11}$/.test(number)){ toast('Enter a name and an eleven digit number'); return; }
    if (number === ownCode()){ toast('That is your own number'); return; }
    const existing = state.contacts.find(x => x.number === number);
    if (existing) existing.name = name;
    else state.contacts.push({name,number});
    saveContacts(); renderContacts();
    $('contactName').value = ''; $('contactNumber').value = '';
    toast('Contact saved');
  });
  $('newGroupBtn').addEventListener('click', () => {
    $('groupNumber').value = makeCode();
    renderGroupContacts(); openModal('groupModal');
  });
  $('groupCancel').addEventListener('click', () => closeModal('groupModal'));
  $('groupCreate').addEventListener('click', createGroup);

  // Calling
  $('callBtn').addEventListener('click', initiateCall);
  $('callAcceptBtn').addEventListener('click', acceptCall);
  $('callEndBtn').addEventListener('click', () => terminateCall(true));

  // In-call controls , they drive the ntfy audio engine directly (no WebRTC objects here)
  $('expMuteBtn').addEventListener('click', callToggleMute);
  $('expKeypadBtn').addEventListener('click', function(){
    this.classList.toggle('active');
    playDtmfTone(941, 1336);
  });
  $('expSpeakerBtn').addEventListener('click', callToggleRemote);
  const callDataToggleBtn = $('callDataToggle');
  if (callDataToggleBtn) callDataToggleBtn.addEventListener('click', () => $('callDataDetails').classList.toggle('show'));

  // Header & Modals
  const legacySettingsBtn = $('settingsBtn');
  if (legacySettingsBtn) legacySettingsBtn.addEventListener('click', () => { updateEncStatus(); openModal('settingsModal'); });
  const legacySettingsClose = $('settingsClose');
  if (legacySettingsClose) legacySettingsClose.addEventListener('click', () => closeModal('settingsModal'));
  $('copyCodeBtn').addEventListener('click', () => { const c = activeChat(); if (c) copyText(c.code, 'Code ' + c.code + ' copied'); });
  $('qrBtn').addEventListener('click', () => openQr());

  $('newChatBtn').addEventListener('click', () => openModal('newChatModal'));
  $('newChatCancel').addEventListener('click', () => closeModal('newChatModal'));
  $('newChatConfirm').addEventListener('click', () => {
    const ok = joinCode($('newChatCode').value, $('newChatName').value.trim());
    if (ok){ $('newChatCode').value = ''; $('newChatName').value = ''; closeModal('newChatModal'); }
  });

  const cleanDigits = (input, max) => {
    if (!input) return;
    input.addEventListener('input', () => {
      const v = input.value.replace(/\D/g, '').slice(0, max || 11);
      if (input.value !== v) input.value = v;
    });
  };
  ['joinCode','newChatCode','scanManual','contactNumber'].forEach(id => cleanDigits($(id), 11));

  $('joinStartBtn').addEventListener('click', startOwnChat);
  $('joinBtn').addEventListener('click', () => joinCode($('joinCode').value));
  $('joinCode').addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); joinCode($('joinCode').value); } });
  $('joinName').addEventListener('change', () => saveDisplayName($('joinName').value));
  $('joinScanBtn').addEventListener('click', openScanner);
  $('joinShareBtn').addEventListener('click', () => copyText(buildJoinLink(ownCode()), 'Invite link copied'));

  $('qrClose').addEventListener('click', () => closeModal('qrModal'));
  $('qrCopyLink').addEventListener('click', () => copyText(buildJoinLink($('qrImage').dataset.code || ownCode()), 'Link copied'));
  $('qrScan').addEventListener('click', () => { closeModal('qrModal'); openScanner(); });
  $('scanCancel').addEventListener('click', closeScanner);
  $('scanModal').addEventListener('click', e => { if (e.target === $('scanModal')) closeScanner(); });
  $('scanGo').addEventListener('click', () => { const v = $('scanManual').value; if (joinCode(v)){ $('scanManual').value = ''; closeScanner(); } });
  $('scanManual').addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); $('scanGo').click(); } });
  $('scanImageBtn').addEventListener('click', () => $('scanImageInput').click());
  $('scanImageInput').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (f) scanQrImage(f);
  });

  // Settings Toggles
  $('nameInput').addEventListener('change', e => saveDisplayName(e.target.value));
  $('themeToggle').addEventListener('change', () => {
    document.body.classList.toggle('dark', $('themeToggle').checked);
    localStorage.setItem('ntfy_theme', $('themeToggle').checked ? 'dark' : 'light');
  });
  $('soundToggle').addEventListener('change', () => { state.sound = $('soundToggle').checked; localStorage.setItem('ntfy_sound', state.sound ? '1' : '0'); });
  $('ringToggle').checked = state.ring;
  $('ringToggle').addEventListener('change', () => {
    state.ring = $('ringToggle').checked;
    localStorage.setItem('ntfy_ring', state.ring ? '1' : '0');
    if (!state.ring) stopRingtone();
    toast(state.ring ? 'Calls will ring' : 'Calls are silent from now on');
  });
  $('uiEmojiToggle').checked = state.showUiEmoji;
  $('uiEmojiToggle').addEventListener('change', () => { state.showUiEmoji = $('uiEmojiToggle').checked; localStorage.setItem('ntfy_ui_emoji', state.showUiEmoji ? '1' : '0'); document.body.classList.toggle('show-ui-emoji', state.showUiEmoji); });

  // Experimental Features switch
  $('experimentalToggle').checked = state.experimental;
  $('experimentalToggle').addEventListener('change', () => {
    state.experimental = $('experimentalToggle').checked;
    localStorage.setItem('ntfy_experimental', state.experimental ? '1' : '0');
    toast('Experimental features ' + (state.experimental ? 'enabled' : 'disabled'));
  });

  document.body.classList.toggle('show-ui-emoji', state.showUiEmoji);
  $('safetyBtn').addEventListener('click', async () => {
    const chat = activeChat();
    if (!chat){ await uiAlert('Open a conversation first.', { title:'Safety number' }); return; }
    if (chat.group){ await uiAlert('Groups share one ntfy topic, so there is no pairwise safety number.', { title:'Safety number' }); return; }
    if (!chat.peerPub){
      await uiAlert('The other device has not published its key yet. Both devices need to be online in this chat at least once.',
        { title:'Safety number' });
      requestPeerKey(chat);
      return;
    }
    const num = await safetyNumber(chat);
    await uiAlert((num ? num : 'Could not compute a fingerprint.') +
      '\n\nRead these digits to the other person (or compare in person). If they match on both devices, nobody is sitting in the middle of this chat.',
      { title:'Safety number', ok:'Close' });
  });

  $('keyBtn').addEventListener('click', async () => {
    const chat = activeChat();
    if (!chat){ await uiAlert('Open a conversation first.', { title:'Encryption keys' }); return; }
    await announceKey(chat, true);
    await requestPeerKey(chat);
    updateEncStatus();
    toast('Key exchange sent on this topic', 2600);
  });

  $('exportBtn').addEventListener('click', exportBackup);
  $('importBtn').addEventListener('click', () => $('importInput').click());
  $('importInput').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (f) importBackup(f);
  });

  $('notifBtn').addEventListener('click', async () => {
    if (!('Notification' in window)){ toast('Notifications not supported'); return; }
    const r = await Notification.requestPermission();
    toast(r === 'granted' ? 'Notifications enabled' : 'Permission denied');
  });

  // Microphone test
  $('micTestBtn').addEventListener('click', async () => {
    const note = $('micTestNote');
    note.className = 'mic-note';
    note.textContent = 'Requesting microphone… (look for the browser prompt)';
    unlockAudio();
    try {
      await acquireMic();
      note.className = 'mic-note ok';
      note.textContent = 'Microphone works. You can start a call or record a voice note.';
    } catch(err){
      note.className = 'mic-note err';
      note.textContent = micErrorText(err);
      uiAlert(micErrorText(err) + '\n\nCalls can still be made and answered without a microphone: you will hear the other side, they will not hear you.',
        { title:'Microphone test failed' });
    }
  });

  $('regenBtn').addEventListener('click', async () => {
    const proceed = await uiConfirm(
      'Your number is your ntfy topic. With a new one, this device stops listening on the old number and people you have not told will keep writing to the old one.',
      { title:'Generate a new code?', ok:'Generate new code' });
    if (!proceed) return;
    const old = ownCode();
    if (globalStreams[old]){ globalStreams[old].close(); delete globalStreams[old]; }
    const nc = makeCode();
    localStorage.setItem('ntfy_code', nc);
    state.chats = state.chats.filter(c => !c.own);
    state.chats.unshift({ code:nc, title:'My channel', messages:[], unread:0, own:true });
    state.activeCode = nc;
    saveChats(); subscribe(nc); renderChatList(); renderMessages();
    toast('New code: ' + nc);
  });

  $('resetBtn').addEventListener('click', async () => {
    const ok = await uiConfirm(
      'This deletes everything saved on this device:\n' +
      'chats and local copies of messages\n' +
      'contacts and groups\n' +
      'your display name, code and settings\n' +
      'cached photos and voice notes\n' +
      'browser caches and the service worker\n\n' +
      'Messages already delivered to ntfy.sh or other devices cannot be deleted.',
      { title:'Reset this device?', ok:'Reset everything', danger:true }
    );
    if (!ok) return;

    const button = $('resetBtn');
    button.disabled = true;
    button.textContent = 'Resetting…';

    try { terminateCall(false, 'cancelled'); } catch(_){}
    try { stopRecording(false); } catch(_){}
    try { closeScanner(); } catch(_){}
    try { stopRingtone(); } catch(_){}
    try { if (typeof releaseMic === 'function') releaseMic(); } catch(_){}

    try {
      Object.values(globalStreams || {}).forEach(conn => { try { conn.close(); } catch(_){} });
      Object.keys(globalStreams || {}).forEach(k => { try { delete globalStreams[k]; } catch(_){} });
      Object.keys(streams || {}).forEach(k => { try { delete streams[k]; } catch(_){} });
    } catch(_){}

    try { localStorage.clear(); } catch(_){}
    try { sessionStorage.clear(); } catch(_){}

    try {
      if ('caches' in window){
        const names = await caches.keys();
        await Promise.all(names.map(n => caches.delete(n).catch(() => false)));
      }
    } catch(_){}

    try {
      if ('serviceWorker' in navigator){
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.unregister().catch(() => false)));
      }
    } catch(_){}

    try {
      if (window.indexedDB && indexedDB.databases){
        const dbs = await indexedDB.databases();
        await Promise.all(dbs.map(db => new Promise(res => {
          if (!db.name) return res();
          const req = indexedDB.deleteDatabase(db.name);
          req.onsuccess = req.onerror = req.onblocked = () => res();
        })));
      }
    } catch(_){}

    const baseUrl = location.href.split('?')[0].split('#')[0];
    const freshUrl = baseUrl + '?_reset=' + Date.now();
    toast('Reset complete. Reloading…', 1200);

    setTimeout(() => {
      try { location.replace(freshUrl); }
      catch(_) { try { location.href = freshUrl; } catch(__){} }
      setTimeout(() => { try { location.reload(); } catch(_){} }, 900);
    }, 350);
  });

  $('searchInput').addEventListener('input', e => { state.search = e.target.value; renderChatList(); renderMessages(); });

  $('passOk').addEventListener('click', () => { const v = $('passInput').value; if (!v) return; resolvePass(v); });
  $('passCancel').addEventListener('click', () => resolvePass(null));
  $('passInput').addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); $('passOk').click(); } });

  $('uiDialogOk').addEventListener('click', () => {
    if (uiDialogMode === 'prompt') uiDialogClose($('uiDialogInput').value);
    else uiDialogClose(true);
  });
  $('uiDialogCancel').addEventListener('click', () => uiDialogClose(uiDialogMode === 'prompt' ? null : false));
  $('uiDialogInput').addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); $('uiDialogOk').click(); } });
  $('uiDialog').addEventListener('click', e => { if (e.target === $('uiDialog')) uiDialogClose(uiDialogMode === 'prompt' ? null : false); });

  $('miReply').addEventListener('click', () => { if (menuTarget) startReply(menuTarget); closeModal('msgMenuModal'); });
  $('miCopy').addEventListener('click', () => { if (menuTarget) copyText(menuTarget.text || snippet(menuTarget), 'Copied'); closeModal('msgMenuModal'); });
  $('miForward').addEventListener('click', () => { if (menuTarget) copyText(snippet(menuTarget), 'Copied, paste in any chat to forward'); closeModal('msgMenuModal'); });
  $('miEdit').addEventListener('click', () => { if (menuTarget) startEdit(menuTarget); closeModal('msgMenuModal'); });
  $('miPin').addEventListener('click', () => { if (menuTarget) togglePin(menuTarget); closeModal('msgMenuModal'); });
  $('miDelete').addEventListener('click', () => { if (menuTarget) confirmDelete(menuTarget); closeModal('msgMenuModal'); });
  $('msgMenuCancel').addEventListener('click', () => closeModal('msgMenuModal'));

  $('replyCancel').addEventListener('click', cancelReply);

  $('lockBtn').addEventListener('click', () => { lockArmed = !lockArmed; $('lockBtn').classList.toggle('active', lockArmed); updateComposerHint(); });
  $('urgentBtn').addEventListener('click', () => { urgentArmed = !urgentArmed; $('urgentBtn').classList.toggle('active', urgentArmed); updateComposerHint(); });
  $('locBtn').addEventListener('click', shareLocation);
  $('micBtn').addEventListener('click', () => {
    if (mediaRecorder && mediaRecorder.state === 'recording') stopRecording(false);
    else startRecording();
  });
  const recCancelBtn = $('recCancelBtn');
  if (recCancelBtn) recCancelBtn.addEventListener('click', () => stopRecording(false));
  $('emojiBtn').addEventListener('click', () => {
    const grid = $('emojiGrid');
    if (!grid.dataset.built){
      EMOJIS.forEach(e => {
        const b = el('button', null, e);
        b.addEventListener('click', () => insertEmoji(e));
        grid.appendChild(b);
      });
      grid.dataset.built = '1';
    }
    openModal('emojiModal');
  });
  $('emojiClose').addEventListener('click', () => closeModal('emojiModal'));

  $('attachBtn').addEventListener('click', () => $('fileInput').click());
  $('fileInput').addEventListener('change', e => { const f = e.target.files[0]; if (f) handleFile(f); e.target.value = ''; });
  document.addEventListener('paste', e => {
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (const it of items){
      if (it.type && it.type.startsWith('image/')){ const f = it.getAsFile(); if (f){ handleFile(f); e.preventDefault(); } break; }
    }
  });
  const contentBox = $('contentBox');
  contentBox.addEventListener('dragover', e => { e.preventDefault(); contentBox.classList.add('drag-over'); });
  contentBox.addEventListener('dragleave', () => contentBox.classList.remove('drag-over'));
  contentBox.addEventListener('drop', e => { e.preventDefault(); contentBox.classList.remove('drag-over'); const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) handleFile(f); });

  let lastTypingSent = 0;
  $('messageInput').addEventListener('input', () => {
    autoResize();
    updateSendHint();
    const now = Date.now();
    if (now - lastTypingSent > 2500){ lastTypingSent = now; sendControl(null, { t:'t' }, true); }
  });
  $('messageInput').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(min-width:601px)').matches){ e.preventDefault(); sendMessage(); }
  });
  $('sendBtn').addEventListener('click', () => {
    if (mediaRecorder && mediaRecorder.state === 'recording'){ stopRecording(true); return; }
    sendMessage();
  });

  $('lightboxClose').addEventListener('click', () => $('lightbox').classList.remove('show'));
  $('lightbox').addEventListener('click', e => { if (e.target === $('lightbox')) $('lightbox').classList.remove('show'); });
  $('lightboxDownload').addEventListener('click', downloadLightbox);

  ['settingsModal','newChatModal','passModal','qrModal','msgMenuModal','emojiModal','peopleModal','groupModal'].forEach(id => {
    $(id).addEventListener('click', e => { if (e.target === $(id)) { if (id === 'passModal') resolvePass(null); else closeModal(id); } });
  });
  document.addEventListener('click', () => document.querySelectorAll('.dropdown.show').forEach(d => d.classList.remove('show')));

  window.addEventListener('focus', () => { const c = activeChat(); if (c){ c.unread = 0; saveChats(); renderChatList(); } });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible'){
      const c = activeChat(); if (c){ c.unread = 0; saveChats(); renderChatList(); }
      updateStatus();
    }
  });

  /* Unlock audio on the first interaction so calls/ringtone behave. */
  const unlockOnce = () => { unlockAudio(); };
  document.addEventListener('pointerdown', unlockOnce, { passive: true });
  document.addEventListener('keydown', unlockOnce, { passive: true });

  /* ================= INIT ================= */
  function buildSwatches(){
    const box = $('swatches');
    box.innerHTML = '';
    ACCENTS.forEach(col => {
      const b = document.createElement('button');
      b.className = 'swatch' + (col === state.accent ? ' sel' : '');
      b.style.background = col;
      b.title = col;
      b.addEventListener('click', () => {
        state.accent = col; localStorage.setItem('ntfy_accent', col);
        applyAccent();
        Array.from(box.children).forEach(x => x.classList.remove('sel'));
        b.classList.add('sel');
      });
      box.appendChild(b);
    });
  }

  applyTheme();
  applyAccent();
  ensureOwnChat();
  buildSwatches();
  $('themeToggle').checked = document.body.classList.contains('dark');
  $('soundToggle').checked = state.sound;
  $('ringToggle').checked = state.ring;
  $('nameInput').value = state.name;
  $('joinName').value = state.name === 'Me' ? '' : state.name;
  $('joinOwnCode').textContent = ownCode();
  qrShow($('joinOwnQr'), ownCode());
  ['joinOwnQr','qrImage'].forEach(id => {
    const img = $(id);
    if (img) img.addEventListener('error', () => { img.style.opacity = '.25'; img.alt = 'QR code could not be drawn'; });
  });

  // Strip the reset cache-buster (?_reset=…) so it doesn't stay in the URL.
  try {
    if (location.search.includes('_reset=')) {
      const p = new URLSearchParams(location.search);
      p.delete('_reset');
      const q = p.toString();
      history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash);
    }
  } catch(_){}

  const urlParams = new URLSearchParams(location.search);
  let urlCode = (urlParams.get('code') || '').replace(/\D/g, '');
  const urlKey = urlParams.get('key') || '';
  const urlName = (urlParams.get('name') || '').trim().slice(0, 40);
  const urlGroup = urlParams.get('group') === '1' || !!urlKey;
  if (!urlCode && location.hash){ const m = location.hash.match(/\d{11}/); if (m) urlCode = m[0]; }

  seedSeen();
  restoreFromIdb();
  if (e2eSupported()) loadIdKeyPair().catch(() => {});

  const joinedFlag = localStorage.getItem('ntfy_joined') === '1';
  const hasRealChats = state.chats.some(c => !c.own) || state.chats.some(c => c.messages.length);

  if (urlCode){
    if (urlGroup) joinGroup(urlCode, urlName || null, urlKey);
    else joinCode(urlCode, urlName || null, true);
  } else if (joinedFlag || hasRealChats){
    hideJoin();
    if (!state.activeCode) state.activeCode = (state.chats.find(c => c.own) || state.chats[0]).code;
  } else {
    state.activeCode = ownCode();
    showJoin();
  }

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const open = Array.from(document.querySelectorAll('.modal.show, .help-overlay.show, .lightbox.show'));
    if (!open.length) return;
    const top = open[open.length - 1];
    if (top.id === 'passModal') resolvePass(null);
    else if (top.id === 'uiDialog') uiDialogClose(uiDialogMode === 'prompt' ? null : false);
    else top.classList.remove('show');
  });
  window.addEventListener('beforeunload', () => {
    stopCallCapture();
    if (mediaRecorder && mediaRecorder.state === 'recording'){ try { mediaRecorder.stop(); } catch(_){} }
    try { stopRingtone(); } catch(_){}
  });

  subscribeAll();
  renderChatList();
  renderMessages();
