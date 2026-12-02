/* transport.js
   ntfy URLs, the sending pace guard, control messages and the publish path.
   Part of the ntfy Chat front end. */
  /* =====================================================================
     SENDING PACE GUARD (anti spam)
     ---------------------------------------------------------------------
     ntfy.sh counts every single POST and PUT against the visitor's IP: 250
     messages a day, plus a short request burst. The server cannot tell a
     person typing from a script, so fifty messages in a row look exactly
     like an attack and the day's allowance is gone before lunch. This guard
     runs entirely in the browser. It keeps a ledger of what this device
     actually put on the wire and asks the person to slow down before ntfy
     has to refuse.

       burst   twenty sends back to back, then one more every four seconds,
               which stays inside the server's own bucket of sixty requests
               with one refilled every five seconds
       day     250 messages per rolling 24 hours, the free ntfy.sh allowance
               (switched off for a self hosted server, which sets its own)
       wire    typing indicators, receipts, link previews, call signalling
               and the parts of a long message count against the day but do
               not use a send token, because stopping halfway through one
               message or a call setup would only break it

     The ledger lives in localStorage, so reloading does not hand back an
     allowance that has already been spent. Nothing leaves the device.
     ===================================================================== */
  const PACE_BURST     = 20;                 /* sends allowed back to back */
  const PACE_REFILL_MS = 4000;               /* one more send after this */
  const PACE_DAY_MAX   = 250;                /* ntfy.sh daily allowance */
  const PACE_DAY_MS    = 24 * 60 * 60 * 1000;
  const PACE_WARN_AT   = 50;                 /* start showing what is left */
  const PACE_KEY       = 'ntfy_pace';

  /* ntfy.sh is the free public server with the 250 a day allowance. Any other
     server is the person's own, so the daily ceiling is left off there. */
  function paceLimit(){
    const host = ntfyBase().replace(/^https?:\/\//i, '').split('/')[0].toLowerCase();
    return /(^|\.)ntfy\.sh$/.test(host) ? PACE_DAY_MAX : 0;
  }
  function paceLoad(){
    let p = null;
    try { p = JSON.parse(localStorage.getItem(PACE_KEY) || 'null'); } catch(_){ p = null; }
    if (!p || typeof p !== 'object') p = {};
    if (!Array.isArray(p.day)) p.day = [];
    if (typeof p.tokens !== 'number' || !isFinite(p.tokens)) p.tokens = PACE_BURST;
    if (typeof p.at !== 'number') p.at = Date.now();
    return p;
  }
  function paceSave(p){ try { localStorage.setItem(PACE_KEY, JSON.stringify(p)); } catch(_){} }
  function pacePrune(p, at){
    const now = at || Date.now();
    if (p.day.length && p.day[0] < now - PACE_DAY_MS) p.day = p.day.filter(t => t > now - PACE_DAY_MS);
    if (p.tokens > PACE_BURST) p.tokens = PACE_BURST;
    return p;
  }
  function paceLeft(){
    const max = paceLimit();
    if (!max) return -1;                     /* own server: no ceiling */
    return Math.max(0, max - pacePrune(paceLoad()).day.length);
  }
  function paceDayWaitMs(){
    const p = pacePrune(paceLoad());
    return p.day.length ? Math.max(1000, p.day[0] + PACE_DAY_MS - Date.now()) : 0;
  }
  function paceHuman(ms){
    const s = Math.max(1, Math.ceil(ms / 1000));
    if (s < 60) return s + 's';
    const m = Math.ceil(s / 60);
    if (m < 60) return m + ' min';
    const h = Math.floor(m / 60), r = m % 60;
    return h + ' h' + (r ? ' ' + r + ' min' : '');
  }
  /* May this person send right now? Pure check, spends nothing. */
  function paceCheck(){
    const now = Date.now();
    const p = pacePrune(paceLoad(), now);
    const max = paceLimit();
    if (max && p.day.length >= max){
      return { ok:false, reason:'day', waitMs: Math.max(1000, p.day[0] + PACE_DAY_MS - now), left:0 };
    }
    const tokens = Math.min(PACE_BURST, p.tokens + (now - p.at) / PACE_REFILL_MS);
    if (tokens < 1) return { ok:false, reason:'burst', waitMs: Math.ceil((1 - tokens) * PACE_REFILL_MS), left: paceLeft() };
    return { ok:true, reason:null, waitMs:0, left: paceLeft() };
  }
  /* Spend one wire message. 'action' also spends a send token, 'wire' does not. */
  function paceSpend(kind){
    const now = Date.now();
    const p = pacePrune(paceLoad(), now);
    const max = paceLimit();
    if (max && p.day.length >= max){
      const waitMs = Math.max(1000, p.day[0] + PACE_DAY_MS - now);
      paceSave(p);
      return { ok:false, reason:'day', waitMs, left:0 };
    }
    let left = -1;
    if (kind !== 'wire'){
      const tokens = Math.min(PACE_BURST, p.tokens + (now - p.at) / PACE_REFILL_MS);
      p.at = now;
      if (tokens < 1){
        p.tokens = tokens;
        paceSave(p);
        return { ok:false, reason:'burst', waitMs: Math.ceil((1 - tokens) * PACE_REFILL_MS), left: paceLeft() };
      }
      p.tokens = tokens - 1;
    }
    p.day.push(now);
    paceSave(p);
    if (max) left = Math.max(0, max - p.day.length);
    return { ok:true, reason:null, waitMs:0, left };
  }
  function paceBlockedToast(res){
    if (!res || res.ok) return;
    if (res.reason === 'burst'){
      toast('Please slow down a moment. You can send again in ' + paceHuman(res.waitMs) + '.', 4200);
      return;
    }
    toast('The 250 free ntfy messages for today are used up. Sending works again in about ' +
      paceHuman(res.waitMs || paceDayWaitMs()) + '. Nothing you typed is lost.', 8000);
  }
  /* Say something once when the allowance gets thin, not after every message. */
  function paceWarn(left){
    if (left < 0 || left > PACE_WARN_AT) return;
    if ([50, 25, 10, 5, 1, 0].indexOf(left) < 0) return;
    const key = 'ntfy_pace_warn_' + left;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch(_){}
    if (!left){
      toast('That was the last ntfy message for today. Sending resumes when the 24 hour window rolls over.', 8000);
      return;
    }
    toast('About ' + left + ' ntfy messages left today. Long messages and calls use several each.', 6000);
  }
  /* The composer line: only shown when the allowance is getting thin. */
  function paceHintText(){
    const left = paceLeft();
    if (left < 0 || left > PACE_WARN_AT) return '';
    if (!left) return 'Daily ntfy message limit reached, sending resumes in about ' + paceHuman(paceDayWaitMs());
    return left + ' of ' + PACE_DAY_MAX + ' ntfy messages left today';
  }
  function paceSpendError(res){
    return res.reason === 'burst'
      ? 'Please slow down, try again in ' + paceHuman(res.waitMs)
      : 'Daily ntfy message limit reached, try again in ' + paceHuman(res.waitMs);
  }

  /* One ntfy POST with the retries worth doing: 429, 5xx and network stalls are
     tried again, a 413 is reported so the caller can shrink the payload, and a
     4xx that will never succeed is not retried in a loop. */
  async function postControlBody(topic, body, opts){
    opts = opts || {};
    if (LOCAL_ONLY) return { id:null, error:'Local file mode. Use a local server or https.' };
    /* Experimental relay: with it on, messages and control traffic go to the
       file vault instead of ntfy. The pace guard is skipped on purpose, since
       the allowance it protects belongs to ntfy.sh and not to this service. */
    if (typeof relayEnabled === 'function' && relayEnabled()){
      return relayUpload(topic, body, opts);
    }
    const gate = paceSpend(opts.pace || 'action');
    if (!gate.ok) return { id:null, error: paceSpendError(gate), slowDown:true, waitMs:gate.waitMs };
    const qs = opts.noQuery ? '' : ('?title=' + encodeURIComponent(ownCode()) + (opts.ephemeral ? '&cache=no' : ''));
    let last = { id:null, error:'Network error' };
    for (let attempt = 0; attempt < 3; attempt++){
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), opts.timeout || 12000);
      try {
        const res = await fetch(ntfyUrl(topic) + qs, {
          method:'POST', body, signal: ctl.signal, headers: opts.headers || undefined
        });
        if (res.ok){
          const j = await res.json().catch(() => null);
          if (j && j.id){ seenIds.add(j.id); paceWarn(gate.left); return { id:j.id, error:null }; }
          return { id:null, error:'ntfy did not return a message id' };
        }
        const extra = await res.text().catch(() => '');
        last = { id:null, error:'HTTP ' + res.status + (extra ? ': ' + extra.slice(0, 80) : ''), status:res.status };
        if (res.status === 413){ last.tooLarge = true; return last; }
        if (res.status !== 429 && res.status < 500) return last;
        const ra = Number(res.headers && res.headers.get && res.headers.get('Retry-After')) || 0;
        if (attempt < 2) await new Promise(r => setTimeout(r, ra > 0 ? Math.min(5000, ra * 1000) : 700 * (attempt + 1)));
      } catch(err){
        last = { id:null, error: err && err.name === 'AbortError' ? 'Request timed out' : ((err && err.message) || 'Network error') };
        if (attempt < 2) await new Promise(r => setTimeout(r, 700 * (attempt + 1)));
      } finally {
        clearTimeout(timer);
      }
    }
    return last;
  }

  /* A control message too big for one body (a long edit, a big poll, a long
     status caption) is sent as 'cx' parts and rebuilt by the other side. Before
     this it failed with 413 and the change was silently lost. */
  async function sendControlSplit(topic, json, opts){
    const cid = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const parts = splitByBytes(json, CONTROL_PART_BYTES);
    if (parts.length > MAX_PARTS) return { id:null, error:'That message is too long to send' };
    let firstId = null;
    for (let i = 0; i < parts.length; i++){
      const body = state.name + ': ' + CTL_RAW + JSON.stringify({ t:'cx', cid, i, n:parts.length, m:parts[i] });
      const r = await postControlBody(topic, body, { timeout: opts.timeout, ephemeral: opts.ephemeral, pace:'wire' });
      if (!r.id) return { id:null, error:r.error || 'network error', status:r.status };
      if (!firstId) firstId = r.id;
    }
    return { id:firstId, error:null };
  }

  async function sendControlEx(codeOrTopic, obj, opts){
    opts = opts || {};
    /* Background chatter (typing, receipts, previews, call signalling) must not
       use up the person's send tokens, or one call or one chatty minute would
       block real messages. It is still counted against the day. */
    const wireExact = { t:1, s:1, presence:1, lp:1, tpr:1, fpr:1, cx:1 };
    const wireType = String((obj && obj.t) || '');
    const isWire = !!wireExact[wireType] || /^v(c_|_)/.test(wireType);
    if (!opts.pace) opts = Object.assign({}, opts, { pace: isWire ? 'wire' : 'action' });
    const topic = codeOrTopic || (activeChat() ? activeChat().code : null);
    if (!topic) return { id:null, error:'No active chat' };
    /* Typing, presence and link previews are chatter, not messages. The relay
       is a test of message delivery, so they are left off rather than filling
       the vault with files nobody needs. */
    if (typeof relayEnabled === 'function' && relayEnabled() &&
        ['t', 'presence', 'lp'].indexOf(String((obj && obj.t) || '')) > -1){
      return { id:null, error:null };
    }
    const json = JSON.stringify(obj);
    const body = state.name + ': ' + (opts.raw ? CTL_RAW + json : CTL_MAGIC + b64EncodeUtf8(json));
    if (textBytes(body) <= TEXT_BODY_LIMIT) return postControlBody(topic, body, opts);
    if (opts.noSplit) return { id:null, error:'Payload too large (' + textBytes(body) + ' B)', status:413, tooLarge:true };
    return sendControlSplit(topic, json, opts);
  }
  async function sendControl(codeOrTopic, obj, ephemeral){
    const r = await sendControlEx(codeOrTopic, obj, { ephemeral:!!ephemeral });
    return r.id;
  }

  function parseTextEvent(ev){
    let raw = (ev.message || '').trim();
    let name = 'Remote', text = raw;
    const i = raw.indexOf(':');
    if (i > -1){
      const left = raw.slice(0, i).trim();
      const right = raw.slice(i + 1).trim();
      if (left && left.length <= 40){ name = left; text = right; }
    }
    return { name, text };
  }

