/* audio.js
   Microphone capture, resampling and the shared audio context.
   Part of the ntfy Chat front end. */
  /* ======================================================================
     AUDIO / MICROPHONE PLUMBING
     ====================================================================== */
  let sharedAudioCtx = null;
  let micStream = null;

  function getAudioCtx(){
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed'){
      try { sharedAudioCtx = new AC(); } catch(_){ return null; }
    }
    return sharedAudioCtx;
  }
  function unlockAudio(){
    const ctx = getAudioCtx();
    if (!ctx) return null;
    if (ctx.state === 'suspended'){ try { ctx.resume(); } catch(_){} }
    return ctx;
  }
  function secureOriginOk(){
    return !!(window.isSecureContext ||
      location.hostname === 'localhost' ||
      location.hostname === '127.0.0.1' ||
      location.hostname === '[::1]');
  }
  function micBlockedReason(){
    if (!secureOriginOk()) return 'Microphone needs a secure page. Open this app over https:// (or on localhost) and try again.';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return 'This browser does not expose microphone access to the page.';
    return 'Microphone unavailable.';
  }
  function micErrorText(err){
    const n = err && err.name;
    if (n === 'NotAllowedError' || n === 'SecurityError')
      return 'Microphone blocked. Tap the lock/settings icon in the address bar, allow the microphone, then try again.';
    if (n === 'NotFoundError' || n === 'DevicesNotFoundError') return 'No microphone was found on this device.';
    if (n === 'NotReadableError' || n === 'TrackStartError') return 'The microphone is busy in another app. Close it and try again.';
    if (n === 'OverconstrainedError') return 'This microphone does not support the requested settings.';
    if (err && err.message) return err.message;
    return micBlockedReason();
  }
  async function acquireMic(){
    if (micStream && micStream.getAudioTracks().some(t => t.readyState === 'live')) return micStream;
    releaseMic();
    if (!secureOriginOk() || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){
      throw new Error(micBlockedReason());
    }
    const attempts = [
      { audio:{ echoCancellation:true, noiseSuppression:true, autoGainControl:true, channelCount:1 } },
      { audio:{ echoCancellation:true } },
      { audio:true }
    ];
    let lastErr = null;
    for (const constraints of attempts){
      try {
        micStream = await navigator.mediaDevices.getUserMedia(constraints);
        return micStream;
      } catch(err){
        lastErr = err;
        const n = err && err.name;
        if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'NotFoundError' || n === 'DevicesNotFoundError') break;
      }
    }
    throw lastErr || new Error('Microphone unavailable');
  }
  function releaseMic(){
    if (!micStream) return;
    try { micStream.getTracks().forEach(t => t.stop()); } catch(_){}
    micStream = null;
  }

