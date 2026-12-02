/* qr.js
   QR codes for sharing a number, and the camera or photo scanner that reads one.
   Codes are drawn on this device with the bundled encoder, so they work offline
   and no third party ever sees the number. Scanning uses the browser's own
   BarcodeDetector where it exists (Chrome, Edge, Android) and the bundled jsQR
   decoder everywhere else (Safari, Firefox, older phones), and also accepts a
   screenshot instead of a live camera.
   Part of the ntfy Chat front end. */

  let qrScanGen = 0;

  /* ---------- payload ---------- */

  /* A join link carrying the number and, when known, the display name, so a
     scan adds the person by name instead of "Chat 12345678901". */
  function qrPayload(code){
    const base = buildJoinLink(code);
    const chat = state.chats.find(c => c.code === code);
    /* A group code carries its title and, when encrypted, its key, because a
       scan has no other channel to receive a secret through. */
    if (chat && chat.group){
      let url = base + '&group=1&name=' + encodeURIComponent(String(chat.title || 'Group').slice(0, 40));
      const key = chat.groupKey && typeof normalizeGroupKey === 'function' ? normalizeGroupKey(chat.groupKey) : '';
      if (key) url += '&key=' + encodeURIComponent(key);
      return url;
    }
    const name = String(state.name || '').trim().slice(0, 40);
    if (!name || name === 'Me') return base;
    return base + '&name=' + encodeURIComponent(name);
  }

  /* Read a scanned value back. Accepts a join link, a bare number, or any text
     that contains an eleven digit number. */
  function qrParse(raw){
    const s = String(raw == null ? '' : raw).trim();
    const out = { code:'', name:'', group:false, key:'' };
    if (!s) return out;
    try {
      const u = new URL(s, location.href);
      out.name = String(u.searchParams.get('name') || '').trim().slice(0, 40);
      out.group = u.searchParams.get('group') === '1' || !!u.searchParams.get('key');
      out.key = u.searchParams.get('key') || '';
    } catch(_){}
    if (!out.name){
      const m = s.match(/[?&]name=([^&#\s]+)/);
      if (m){
        try { out.name = decodeURIComponent(m[1]).replace(/\+/g, ' ').trim().slice(0, 40); } catch(_){}
      }
    }
    const hit = s.match(/(?:^|\D)(\d{11})(?!\d)/);
    if (hit) out.code = hit[1];
    return out;
  }

  /* ---------- drawing ---------- */

  /* Draw the code ourselves. Returns a PNG data URL, or an empty string when
     the encoder is missing or the text will not fit. */
  function qrDataUrl(text, px){
    if (typeof qrcode !== 'function') return '';
    try {
      const qr = qrcode(0, 'M');
      qr.addData(String(text));
      qr.make();
      const count = qr.getModuleCount();
      const quiet = 4;
      const total = count + quiet * 2;
      const scale = Math.max(2, Math.floor((px || 480) / total));
      const side = total * scale;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = side;
      const ctx = canvas.getContext('2d');
      if (!ctx) return '';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, side, side);
      ctx.fillStyle = '#000000';
      for (let row = 0; row < count; row++){
        for (let col = 0; col < count; col++){
          if (qr.isDark(row, col)) ctx.fillRect((col + quiet) * scale, (row + quiet) * scale, scale, scale);
        }
      }
      return canvas.toDataURL('image/png');
    } catch(_){ return ''; }
  }

  /* Show a code in an <img>. Falls back to the plain link if a name with
     characters the encoder cannot handle is what broke it. */
  function qrShow(img, code){
    if (!img) return false;
    let url = qrDataUrl(qrPayload(code));
    if (!url) url = qrDataUrl(buildJoinLink(code));
    if (!url) return false;
    img.src = url;
    img.alt = 'QR code for ' + code;
    img.style.opacity = '';
    return true;
  }

  function openQr(code){
    const c = code || (activeChat() || {}).code || ownCode();
    const img = $('qrImage'), label = $('qrCodeText');
    if (label) label.textContent = c;
    if (img){
      img.dataset.code = c;
      if (!qrShow(img, c)) img.alt = 'QR code could not be drawn';
    }
    openModal('qrModal');
  }

  /* ---------- scanning ---------- */

  function qrDetector(){
    if (!('BarcodeDetector' in window)) return null;
    try { return new BarcodeDetector({ formats:['qr_code'] }); } catch(_){ return null; }
  }

  function qrCameraMessage(err){
    const name = err && err.name;
    if (name === 'NotAllowedError' || name === 'SecurityError')
      return 'Camera permission was denied. Allow it in the browser, or pick a photo instead.';
    if (name === 'NotFoundError' || name === 'OverconstrainedError')
      return 'No camera was found. Pick a photo instead, or type the number below.';
    if (name === 'NotReadableError')
      return 'The camera is busy in another app. Close it and try again, or type the number below.';
    return 'The camera could not be opened. Pick a photo instead, or type the number below.';
  }

  function scanStop(){
    qrScanGen++;
    if (scanTimer){ clearTimeout(scanTimer); clearInterval(scanTimer); scanTimer = null; }
    if (scanStream){
      try { scanStream.getTracks().forEach(t => t.stop()); } catch(_){}
      scanStream = null;
    }
    const video = $('scanVideo');
    if (video) video.srcObject = null;
  }

  function closeScanner(){
    scanStop();
    closeModal('scanModal');
  }

  /* A scanned value is used straight away, with the name from the code when it
     has one. Returns false when the text is not a chat code, so the camera
     keeps looking instead of refusing the whole scan. */
  function qrAccept(raw){
    const got = qrParse(raw);
    if (!got.code) return false;
    scanStop();
    closeModal('scanModal');
    if (got.code === ownCode()){ toast('That is your own code'); return true; }
    if (got.group || got.key) joinGroup(got.code, got.name || null, got.key || '');
    else joinCode(got.code, got.name || null);
    return true;
  }

  async function openScanner(){
    openModal('scanModal');
    scanStop();
    const gen = qrScanGen;
    const video = $('scanVideo'), note = $('scanNote');
    if (note) note.textContent = 'Starting the camera…';
    if (!video || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){
      if (note) note.textContent = 'This browser cannot open a camera. Pick a photo instead, or type the number below.';
      return;
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode:{ ideal:'environment' }, width:{ ideal:1280 }, height:{ ideal:720 } }
      });
    } catch(err){
      if (gen === qrScanGen && note) note.textContent = qrCameraMessage(err);
      return;
    }
    if (gen !== qrScanGen){ try { stream.getTracks().forEach(t => t.stop()); } catch(_){} return; }
    scanStream = stream;
    video.srcObject = stream;
    try { await video.play(); } catch(_){}
    if (note) note.textContent = 'Point the camera at the QR code.';

    const detector = qrDetector();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently:true });
    let nativeFailures = 0;

    const tick = async () => {
      scanTimer = null;
      if (gen !== qrScanGen || !scanStream || !ctx) return;
      if (document.hidden){ scanTimer = setTimeout(tick, 600); return; }
      let raw = '';

      /* Native detector first: it is much cheaper on phones. */
      if (detector && nativeFailures < 3){
        try {
          const hits = await detector.detect(video);
          if (hits && hits.length) raw = hits[0].rawValue || '';
        } catch(_){ nativeFailures++; }
      }

      /* jsQR keeps Safari, Firefox and desktop browsers working. */
      if (!raw && typeof jsQR === 'function' && video.videoWidth){
        try {
          const w = Math.min(720, video.videoWidth);
          const h = Math.max(1, Math.round(video.videoHeight * (w / video.videoWidth)));
          if (canvas.width !== w || canvas.height !== h){ canvas.width = w; canvas.height = h; }
          ctx.drawImage(video, 0, 0, w, h);
          const frame = ctx.getImageData(0, 0, w, h);
          const got = jsQR(frame.data, w, h, { inversionAttempts:'attemptBoth' });
          if (got && got.data) raw = got.data;
        } catch(_){}
      }

      if (raw && qrAccept(raw)) return;
      scanTimer = setTimeout(tick, 220);
    };
    scanTimer = setTimeout(tick, 300);
  }

  /* Decode a screenshot or photo, for a device whose camera is unavailable or
     for a code somebody sent as an image. */
  async function scanQrImage(file){
    if (!file) return;
    const note = $('scanNote');
    if (typeof jsQR !== 'function'){
      if (note) note.textContent = 'Photo scanning is not available in this browser. Type the number below.';
      return;
    }
    scanStop();
    const gen = qrScanGen;
    if (note) note.textContent = 'Looking for a QR code in that photo…';
    let url = '';
    try {
      url = URL.createObjectURL(file);
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('image'));
        el.src = url;
      });
      if (gen !== qrScanGen) return;
      const widest = Math.max(img.naturalWidth || 0, img.naturalHeight || 0);
      const scale = widest > 1400 ? 1400 / widest : 1;
      const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
      const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently:true });
      if (!ctx) throw new Error('canvas');
      ctx.drawImage(img, 0, 0, w, h);
      const frame = ctx.getImageData(0, 0, w, h);
      const got = jsQR(frame.data, w, h, { inversionAttempts:'attemptBoth' });
      if (got && got.data && qrAccept(got.data)) return;
      if (note) note.textContent = 'No chat code in that picture. Try a clearer one, or type the number below.';
    } catch(_){
      if (note) note.textContent = 'That picture could not be read. Try another one, or type the number below.';
    } finally {
      if (url){ try { URL.revokeObjectURL(url); } catch(_){} }
    }
  }
