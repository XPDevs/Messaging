/* app.js
   App layer: settings, navigation, status, groups, communities, WebRTC calls, business.
   Part of the ntfy Chat front end. */

/* =====================================================================
   NTfy Chat complete app layer
   Adds the full settings page, the app navigation and the advanced
   feature set requested for a complete messaging app.
   ===================================================================== */
(() => {
'use strict';
if (window.__XA_APP__) return;
window.__XA_APP__ = true;

const Q = (s, r) => (r || document).querySelector(s);
const QA = (s, r) => Array.from((r || document).querySelectorAll(s));
const mk = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = text;
  return n;
};
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store = {
  get(k, d){ try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch(_) { return d; } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch(_) { return false; } },
  raw(k, d){ try { return localStorage.getItem(k) == null ? d : localStorage.getItem(k); } catch(_) { return d; } },
  rawSet(k, v){ try { localStorage.setItem(k, v); } catch(_) {} }
};

/* ---------- icons ---------- */
const ICONS = {
  chat: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z"/>',
  status: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  community: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  call: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.4 2.7a2 2 0 0 1-.6 1.7L7.2 9.9a16 16 0 0 0 6 6l1.8-1.8a2 2 0 0 1 1.7-.6l2.7.4a2 2 0 0 1 1.6 1.9z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 8.9 19a1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.6 1.6 0 0 0 5 8.9a1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9.4a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="M21 21l-4.3-4.3"/>',
  video: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="M16 10l6-3v10l-6-3z"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.4 2.7a2 2 0 0 1-.6 1.7L7.2 9.9a16 16 0 0 0 6 6l1.8-1.8a2 2 0 0 1 1.7-.6l2.7.4a2 2 0 0 1 1.6 1.9z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  star: '<path d="M12 3l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.8 6.2 21l1.1-6.5L2.6 9.8l6.5-.9z"/>',
  pin: '<path d="M12 17v5M5 10l7-7 7 7-3 1v5H8v-5z"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  data: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  sticker: '<path d="M20 12a8 8 0 1 0-8 8h3l5-5v-3z"/><path d="M15 20v-5h5"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 1 1 4.4 2.7c-.9.5-1.5 1.1-1.5 2.3M12 17h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  close: '<path d="M18 6L6 18M6 6l12 12"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  reply: '<path d="M9 17l-6-6 6-6"/><path d="M3 11h12a6 6 0 0 1 6 6v2"/>',
  forward: '<path d="M15 17l6-6-6-6"/><path d="M21 11H9a6 6 0 0 0-6 6v2"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
  select: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><path d="M14 3h7v7M3 14v7h7"/>',
  shield: '<path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z"/><path d="M9 12l2 2 4-4"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2"/>',
  camera: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7l2-3h4l2 3"/><circle cx="12" cy="13" r="4"/>',
  screen: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 19v3"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
  download: '<path d="M12 3v13M7 11l5 5 5-5M4 21h16"/>',
  upload: '<path d="M12 21V8M7 13l5-5 5 5M4 3h16"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/>'
};
function ic(name, size) {
  return '<svg width="' + (size || 20) + '" height="' + (size || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || ICONS.chat) + '</svg>';
}

/* ---------- language ---------- */
const I18N = {
  en: { chats:'Chats', status:'Status', communities:'Communities', calls:'Calls', settings:'Settings', profile:'Profile', privacy:'Privacy', chatSettings:'Chats', notifications:'Notifications', storage:'Storage and data', callSettings:'Calls and video', stickers:'Stickers and GIF', business:'Business', advanced:'Advanced', about:'About and help', back:'Back', save:'Save', cancel:'Cancel', add:'Add', done:'Done', search:'Search', delete:'Delete', block:'Block', unblock:'Unblock', report:'Report', mute:'Mute', unmute:'Unmute', archive:'Archive', unarchive:'Unarchive', pin:'Pin', unpin:'Unpin', favourite:'Favourite', remove:'Remove', yes:'Yes', no:'No' },
  es: { chats:'Chats', status:'Estados', communities:'Comunidades', calls:'Llamadas', settings:'Ajustes', profile:'Perfil', privacy:'Privacidad', chatSettings:'Chats', notifications:'Notificaciones', storage:'Almacenamiento y datos', callSettings:'Llamadas y video', stickers:'Stickers y GIF', business:'Empresa', advanced:'Avanzado', about:'Acerca de y ayuda', back:'Atras', save:'Guardar', cancel:'Cancelar', add:'Agregar', done:'Listo', search:'Buscar', delete:'Eliminar', block:'Bloquear', unblock:'Desbloquear', report:'Reportar', mute:'Silenciar', unmute:'Activar sonido', archive:'Archivar', unarchive:'Desarchivar', pin:'Fijar', unpin:'Soltar', favourite:'Favorito', remove:'Quitar', yes:'Si', no:'No' },
  fr: { chats:'Discussions', status:'Statuts', communities:'Communautes', calls:'Appels', settings:'Reglages', profile:'Profil', privacy:'Confidentialite', chatSettings:'Discussions', notifications:'Notifications', storage:'Stockage et donnees', callSettings:'Appels et video', stickers:'Stickers et GIF', business:'Entreprise', advanced:'Avance', about:'A propos et aide', back:'Retour', save:'Enregistrer', cancel:'Annuler', add:'Ajouter', done:'Termine', search:'Rechercher', delete:'Supprimer', block:'Bloquer', unblock:'Debloquer', report:'Signaler', mute:'Muet', unmute:'Reactiver', archive:'Archiver', unarchive:'Desarchiver', pin:'Epingler', unpin:'Detacher', favourite:'Favori', remove:'Retirer', yes:'Oui', no:'Non' },
  de: { chats:'Chats', status:'Status', communities:'Communitys', calls:'Anrufe', settings:'Einstellungen', profile:'Profil', privacy:'Datenschutz', chatSettings:'Chats', notifications:'Mitteilungen', storage:'Speicher und Daten', callSettings:'Anrufe und Video', stickers:'Sticker und GIF', business:'Geschaeft', advanced:'Erweitert', about:'Info und Hilfe', back:'Zurueck', save:'Speichern', cancel:'Abbrechen', add:'Hinzufuegen', done:'Fertig', search:'Suchen', delete:'Loeschen', block:'Blockieren', unblock:'Freigeben', report:'Melden', mute:'Stumm', unmute:'Ton an', archive:'Archivieren', unarchive:'Zurueckholen', pin:'Anheften', unpin:'Loesen', favourite:'Favorit', remove:'Entfernen', yes:'Ja', no:'Nein' }
};
function t(k) {
  const lang = (S && S.language) || 'en';
  return (I18N[lang] && I18N[lang][k]) || I18N.en[k] || k;
}

/* ---------- settings ---------- */
function deviceId() {
  let id = store.raw('xa_device_id', '');
  if (!id) { id = 'dev_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); store.rawSet('xa_device_id', id); }
  return id;
}
const DEF = {
  version: 2,
  server: 'https://ntfy.sh',
  language: 'en',
  fontScale: 1,
  theme: 'dark',
  wallpaper: '',
  privacyLastSeen: true,
  privacyOnline: true,
  privacyRead: true,
  privacyTyping: true,
  privacyPhoto: 'contacts',
  privacyAbout: 'contacts',
  privacyStatus: 'contacts',
  securityAlerts: true,
  readReceipts: true,
  notifications: true,
  notifPreview: true,
  quiet: false,
  quietStart: '22:00',
  quietEnd: '07:00',
  dnd: false,
  mentionOnly: false,
  autoDownload: true,
  autoLimit: 2,
  lowData: false,
  linkPreviews: true,
  callVideo: true,
  callPrivacy: 'contacts',
  callQuality: 'auto',
  sort: 'recent',
  showArchived: false,
  backupEncrypt: false,
  statusMuted: [],
  folders: [{ id: 'all', name: 'All chats' }, { id: 'work', name: 'Work' }, { id: 'family', name: 'Family' }],
  reminders: [],
  statuses: [],
  statusDraft: null,
  communities: [],
  blocked: [],
  reports: [],
  sessions: [],
  securityLog: [],
  notifHistory: [],
  quickReplies: ['On my way', 'Call me when you can', 'Thanks, got it', 'I will check and reply'],
  business: { enabled: false, name: '', description: '', hoursOpen: '09:00', hoursClose: '17:00', days: 'Monday to Friday', catalog: [], greeting: 'Hello, thanks for writing. I will reply as soon as I can.', away: 'I am away right now. I will reply when I am back.', awayOn: false, greetingOn: false, labels: ['New customer', 'Order', 'Support'], verified: false },
  customStickers: [],
  favStickers: [],
  stickerPacks: [
    { id: 'faces', name: 'Faces', items: ['\uD83D\uDE00','\uD83D\uDE02','\uD83D\uDE0D','\uD83D\uDE0E','\uD83E\uDD14','\uD83D\uDE22','\uD83D\uDE21','\uD83E\uDD73','\uD83D\uDE34','\uD83D\uDE31'] },
    { id: 'gestures', name: 'Gestures', items: ['\uD83D\uDC4D','\uD83D\uDC4E','\uD83D\uDC4F','\uD83D\uDE4C','\uD83D\uDC4C','\uD83E\uDD1D','\u270C\uFE0F','\uD83E\uDD1F'] },
    { id: 'marks', name: 'Marks', items: ['\u2764\uFE0F','\uD83D\uDD25','\u2728','\uD83C\uDF89','\u2705','\u274C','\u2B50','\uD83D\uDE80'] }
  ]
};
let S = store.get('xa_settings', {});
S = Object.assign({}, DEF, S || {});
S.business = Object.assign({}, DEF.business, S.business || {});
['statusMuted','folders','reminders','statuses','communities','blocked','reports','sessions','securityLog','notifHistory','quickReplies','customStickers','favStickers','stickerPacks'].forEach(k => {
  if (!Array.isArray(S[k])) S[k] = DEF[k].slice();
});
if (!S.sessions.length) S.sessions.push({ id: deviceId(), name: 'This device', created: Date.now(), last: Date.now(), current: true, ua: navigator.userAgent.slice(0, 90) });
function saveSettings() {
  store.set('xa_settings', S);
  store.rawSet('ntfy_server', S.server || 'https://ntfy.sh');
  applySettings();
}
function applySettings() {
  const scale = Math.max(0.85, Math.min(1.4, Number(S.fontScale) || 1));
  document.documentElement.style.setProperty('--xa-font-scale', String(scale));
  document.body.style.fontSize = (16 * scale) + 'px';
  const lang = S.language;
  if (lang === 'ar') { document.documentElement.lang = 'ar'; document.documentElement.dir = 'rtl'; }
  else { document.documentElement.lang = lang || 'en'; document.documentElement.dir = 'ltr'; }
  if (S.theme === 'light') document.body.classList.remove('dark');
  if (S.theme === 'dark') document.body.classList.add('dark');
  if (S.wallpaper) document.documentElement.style.setProperty('--xa-wallpaper', S.wallpaper);
  else document.documentElement.style.removeProperty('--xa-wallpaper');
}
function logSecurity(text) {
  S.securityLog.unshift({ at: Date.now(), text });
  S.securityLog = S.securityLog.slice(0, 60);
  saveSettings();
  if (S.securityAlerts) toast('Security alert, ' + text, 4200);
}
function serverBase() { return String(S.server || 'https://ntfy.sh').replace(/\/+$/, ''); }
function normaliseServer(v) {
  let s = String(v || '').trim();
  if (!s) throw new Error('Enter a server address');
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  let u;
  try { u = new URL(s); } catch(_) { throw new Error('That address is not valid'); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('Use http or https');
  if (window.location.protocol === 'https:' && u.protocol === 'http:') throw new Error('Use https on an https page');
  return (u.origin + u.pathname).replace(/\/+$/, '');
}
async function testServer(url) {
  const base = normaliseServer(url);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 9000);
  try {
    const res = await fetch(base + '/v1/health', { signal: ctl.signal, headers: { 'Accept': 'application/json' } });
    if (!res.ok) throw new Error('Server answered HTTP ' + res.status);
    const j = await res.json().catch(() => null);
    if (!j || typeof j.healthy === 'undefined') throw new Error('That address did not answer like an ntfy server');
    if (j.healthy !== true) throw new Error('The ntfy server reports that it is not healthy');
    return base;
  } finally { clearTimeout(timer); }
}

/* ---------- app state ---------- */
const XA = {
  page: null,
  settingsTab: 'profile',
  filter: 'all',
  selecting: false,
  selection: new Set(),
  unlocked: new Set(),
  inChatQuery: '',
  viewOnceArmed: false,
  scheduleAt: 0,
  quickReplyOpen: false,
  menuMsg: null,
  vc: null,
  statusOwner: null,
  community: null,
  tickTimer: null
};

function chatOf(code) { return state.chats.find(c => c.code === code); }
function curChat() { return state.activeCode ? chatOf(state.activeCode) : (state.chats[0] || null); }
function chatSettings(c) {
  if (!c.settings) c.settings = {};
  return c.settings;
}
function isAdmin(c, name) {
  if (!c) return false;
  if (c.owner === name) return true;
  return Array.isArray(c.admins) && c.admins.includes(name);
}
function mentionMe(text) {
  const n = (state.name || '').toLowerCase();
  if (!n) return false;
  return String(text || '').toLowerCase().includes('@' + n);
}
function fmtBytes(n) {
  n = Number(n) || 0;
  if (n < 1024) return n + ' B';
  if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
  if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB';
  return (n / 1073741824).toFixed(2) + ' GB';
}
function fmtDate(ts) {
  try { return new Date(ts).toLocaleString(); } catch(_) { return ''; }
}
function fmtClock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
function inQuietHours() {
  if (!S.quiet) return false;
  const now = new Date();
  const cur = now.getHours() * 60 + now.getMinutes();
  const a = String(S.quietStart || '22:00').split(':').map(Number);
  const b = String(S.quietEnd || '07:00').split(':').map(Number);
  const start = (a[0] || 0) * 60 + (a[1] || 0);
  const end = (b[0] || 0) * 60 + (b[1] || 0);
  if (start === end) return false;
  return start < end ? (cur >= start && cur < end) : (cur >= start || cur < end);
}

/* ---------- styles ---------- */
const CSS = `
:root{--xa-rail:68px;--xa-font-scale:1}
.xa-rail{position:fixed;left:0;top:0;bottom:0;width:var(--xa-rail);background:var(--sidebar);border-right:1px solid var(--border);display:flex;flex-direction:column;align-items:center;padding:calc(10px + env(safe-area-inset-top)) 6px 10px;gap:6px;z-index:70}
.xa-rail-logo{width:40px;height:40px;border-radius:12px;background:var(--primary);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;margin-bottom:8px;letter-spacing:.04em}
.xa-rail-btn{position:relative;width:48px;height:46px;border:0;border-radius:12px;background:transparent;color:var(--text);display:flex;align-items:center;justify-content:center;opacity:.72;transition:background .15s,opacity .15s;flex-shrink:0}
.xa-rail-btn:hover{background:var(--active-item);opacity:1}
.xa-rail-btn.on{background:rgba(var(--primary-rgb),.16);color:var(--primary);opacity:1}
  #settingsBtn, #helpBtn, #qrBtn, #settingsModal, #helpOverlay, #callScreen, #expGridActions { display:none !important; }
.sidebar-footer{display:grid !important;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px !important;padding:10px !important}
.sidebar-footer .new-item-btn{font-size:11px !important;padding:9px 4px !important;white-space:nowrap !important;justify-content:center !important;min-width:0 !important}
@media(max-width:600px){
  .xa-settings-nav{flex-wrap:wrap;overflow:visible}
  .xa-settings-nav button{font-size:12px;padding:8px 10px}
}
.xa-rail-btn i{display:none;font-style:normal}
.xa-rail-btn span.xa-tip{position:absolute;left:56px;top:50%;transform:translateY(-50%);background:var(--modal-bg);color:var(--text);border:1px solid var(--border);border-radius:8px;padding:5px 9px;font-size:12px;white-space:nowrap;opacity:0;pointer-events:none;transition:opacity .15s;box-shadow:0 6px 18px rgba(0,0,0,.25);z-index:2}
.xa-rail-btn:hover span.xa-tip{opacity:1}
.xa-rail-spacer{flex:1}
.xa-rail-dot{position:absolute;top:8px;right:8px;width:9px;height:9px;border-radius:50%;background:#28a645;border:2px solid var(--sidebar)}
.xa-rail-dot.off{background:#ff4d4d}
body.xa-has-rail .app-container{padding-left:var(--xa-rail)}
body.xa-has-rail .join-screen{padding-left:var(--xa-rail)}
.xa-page{position:fixed;inset:0 0 0 var(--xa-rail);background:var(--bg);z-index:80;display:none;flex-direction:column}
.xa-page.show{display:flex}
.xa-page-head{display:flex;align-items:center;gap:12px;padding:calc(12px + env(safe-area-inset-top)) 20px 12px;border-bottom:1px solid var(--border);background:var(--bg);flex-shrink:0;min-height:64px}
.xa-page-head h2{font-size:20px;margin:0;font-weight:700;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.xa-icon-btn{width:38px;height:38px;border-radius:50%;border:1px solid var(--border);background:var(--input-bg);color:var(--text);display:inline-flex;align-items:center;justify-content:center;flex-shrink:0}
.xa-icon-btn:hover{background:var(--active-item)}
.xa-page-body{flex:1;overflow:auto;overscroll-behavior:contain;padding:20px;padding-bottom:calc(40px + env(safe-area-inset-bottom))}
.xa-wrap{max-width:920px;margin:0 auto;display:flex;flex-direction:column;gap:14px}
.xa-settings{display:grid;grid-template-columns:230px minmax(0,1fr);gap:22px;max-width:1040px;margin:0 auto;align-items:start}
.xa-settings-nav{display:flex;flex-direction:column;gap:4px;position:sticky;top:0}
.xa-settings-nav button{border:0;background:transparent;color:var(--text);text-align:left;padding:11px 12px;border-radius:10px;font-size:14px;display:flex;align-items:center;gap:10px;opacity:.8}
.xa-settings-nav button:hover{background:var(--input-bg);opacity:1}
.xa-settings-nav button.on{background:rgba(var(--primary-rgb),.14);color:var(--primary);opacity:1;font-weight:600}
.xa-settings-content{display:flex;flex-direction:column;gap:14px;min-width:0}
.xa-card{background:var(--modal-bg);border:1px solid var(--border);border-radius:16px;padding:16px 18px;display:flex;flex-direction:column;gap:12px}
.xa-card h3{margin:0;font-size:15px;font-weight:700;letter-spacing:.01em}
.xa-card p.xa-hint{margin:0;font-size:13px;line-height:1.5;color:#8a8f94}
.xa-row{display:flex;align-items:center;justify-content:space-between;gap:14px;min-height:46px;border-top:1px solid var(--border);padding-top:10px}
.xa-row:first-of-type{border-top:0;padding-top:0}
.xa-row-main{min-width:0;display:flex;flex-direction:column;gap:3px}
.xa-row-main b{font-size:14px;font-weight:600}
.xa-row-main span{font-size:12px;color:#8a8f94;line-height:1.4}
.xa-input,.xa-select,.xa-textarea{background:var(--input-bg);border:1px solid var(--border);color:var(--text);border-radius:10px;padding:10px 12px;font:inherit;font-size:14px;width:100%;outline:none}
.xa-input:focus,.xa-select:focus,.xa-textarea:focus{border-color:var(--primary)}
.xa-textarea{min-height:86px;resize:vertical}
.xa-btn{border:1px solid var(--border);background:var(--input-bg);color:var(--text);border-radius:10px;padding:9px 14px;font-size:13px;font-weight:600;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:38px}
.xa-btn:hover{background:var(--active-item)}
.xa-btn.primary{background:var(--primary);border-color:var(--primary);color:#fff}
.xa-btn.danger{color:#ff5c5c;border-color:rgba(255,92,92,.35)}
.xa-btn.ghost{background:transparent}
.xa-btn.sm{padding:6px 10px;font-size:12px;min-height:32px}
.xa-btn:disabled{opacity:.5}
.xa-chips{display:flex;flex-wrap:wrap;gap:8px}
.xa-chip{border:1px solid var(--border);background:var(--input-bg);color:var(--text);border-radius:999px;padding:6px 11px;font-size:12px}
.xa-chip.on{background:rgba(var(--primary-rgb),.16);border-color:rgba(var(--primary-rgb),.5);color:var(--primary);font-weight:600}
.xa-list{display:flex;flex-direction:column;gap:8px}
.xa-item{display:flex;align-items:center;gap:12px;padding:11px 12px;border:1px solid var(--border);border-radius:12px;background:var(--bg)}
.xa-item:hover{background:var(--input-bg)}
.xa-item .xa-item-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.xa-item .xa-item-main b{font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.xa-item .xa-item-main span{font-size:12px;color:#8a8f94;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.xa-avatar{width:42px;height:42px;border-radius:50%;background:var(--active-item);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px;flex-shrink:0;overflow:hidden;color:var(--text)}
.xa-avatar img{width:100%;height:100%;object-fit:cover}
.xa-avatar.lg{width:84px;height:84px;font-size:26px}
.xa-avatar.sm{width:32px;height:32px;font-size:11px}
.xa-avatar.brand{background:var(--primary);color:#fff}
.xa-badge{font-size:10px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;border-radius:6px;padding:3px 6px;background:var(--input-bg);border:1px solid var(--border);color:#8a8f94}
.xa-badge.ok{color:#28a645;border-color:rgba(40,166,69,.4);background:rgba(40,166,69,.12)}
.xa-badge.warn{color:#f0a020;border-color:rgba(240,160,32,.4);background:rgba(240,160,32,.12)}
.xa-badge.bad{color:#ff5c5c;border-color:rgba(255,92,92,.4);background:rgba(255,92,92,.12)}
.xa-page .toggle{flex-shrink:0}
.xa-empty{text-align:center;color:#8a8f94;font-size:13px;padding:30px 10px;line-height:1.6}
.xa-sep{height:1px;background:var(--border);margin:2px 0}
.xa-toolbar{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.xa-search-line{display:flex;align-items:center;gap:8px;background:var(--input-bg);border:1px solid var(--border);border-radius:10px;padding:0 10px}
.xa-search-line input{flex:1;background:transparent;border:0;color:var(--text);padding:9px 0;outline:none;font:inherit;font-size:14px}
.xa-search-line svg{opacity:.6;flex-shrink:0}
.xa-msg-tools{display:flex;gap:4px;padding:0 0 6px;flex-wrap:wrap;align-items:center}
.xa-fmt{border:1px solid transparent;background:transparent;color:var(--text);border-radius:7px;min-width:30px;height:28px;font-size:13px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;opacity:.75}
.xa-fmt:hover{background:var(--input-bg);opacity:1}
.xa-fmt.on{background:rgba(var(--primary-rgb),.16);color:var(--primary);opacity:1}
.xa-select-bar{display:none;align-items:center;gap:8px;padding:8px 12px;background:var(--input-bg);border:1px solid var(--border);border-radius:12px;margin-bottom:8px;flex-wrap:wrap}
.xa-select-bar.show{display:flex}
.xa-select-bar b{margin-right:auto;font-size:13px}
.xa-pin-banner{display:flex;align-items:center;gap:8px;margin:0 16px 6px;padding:8px 12px;border-radius:10px;background:rgba(var(--primary-rgb),.1);border:1px solid rgba(var(--primary-rgb),.28);font-size:12.5px;color:var(--text);flex-shrink:0}
.xa-pin-banner span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.xa-inchat-search{display:none;align-items:center;gap:8px;padding:8px 16px;border-bottom:1px solid var(--border);background:var(--bg)}
.xa-inchat-search.show{display:flex}
.xa-inchat-search input{flex:1;background:var(--input-bg);border:1px solid var(--border);border-radius:9px;padding:8px 11px;color:var(--text);outline:none;font:inherit;font-size:13px}
.xa-page .modal{position:fixed}
.xa-sheet-card{max-width:460px;width:100%}
.xa-sheet-head{display:flex;align-items:center;gap:10px;margin-bottom:10px}
.xa-sheet-head h3{margin:0;flex:1;font-size:17px}
.xa-sheet-list{display:flex;flex-direction:column;gap:2px;max-height:60vh;overflow:auto}
.xa-menu-item{display:flex;align-items:center;gap:12px;border:0;background:transparent;color:var(--text);padding:11px 10px;border-radius:9px;text-align:left;font-size:14px;width:100%}
.xa-menu-item:hover{background:var(--input-bg)}
.xa-menu-item svg{opacity:.7;flex-shrink:0}
.xa-menu-item.danger{color:#ff5c5c}
.xa-menu-item small{margin-left:auto;color:#8a8f94;font-size:11px}
.xa-format{white-space:pre-wrap;word-break:break-word;line-height:1.55}
.xa-format a{color:#6ab0ff;text-decoration:underline;word-break:break-all}
.xa-format code{background:rgba(127,127,127,.2);padding:1px 5px;border-radius:5px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.92em}
.xa-spoiler{background:#555;color:transparent;border-radius:4px;padding:0 3px;cursor:pointer;user-select:none}
.xa-spoiler.open{background:transparent;color:inherit;user-select:text}
.xa-mention{color:var(--primary);font-weight:600}
.xa-sysline{font-size:11px;color:#8a8f94;margin-top:4px}
.xa-quote{border-left:3px solid var(--primary);padding:4px 8px;background:rgba(127,127,127,.12);border-radius:6px;font-size:12px;margin-bottom:6px;max-width:100%;overflow:hidden}
.xa-quote b{display:block;font-size:11px;opacity:.85}
.xa-quote span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.xa-forwarded{font-size:11px;color:#8a8f94;font-style:italic;margin-bottom:4px}
.xa-preview{display:flex;gap:10px;border:1px solid var(--border);border-radius:10px;padding:8px;margin-top:7px;background:var(--bg);text-decoration:none;color:inherit;max-width:340px}
.xa-preview img{width:64px;height:64px;object-fit:cover;border-radius:7px;flex-shrink:0}
.xa-preview .xa-preview-main{min-width:0;display:flex;flex-direction:column;gap:2px}
.xa-preview b{font-size:12px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.xa-preview span{font-size:11px;color:#8a8f94;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.xa-preview em{font-style:normal;font-size:10px;color:var(--primary);text-transform:uppercase;letter-spacing:.04em}
.xa-poll,.xa-event{border:1px solid var(--border);border-radius:10px;padding:10px;min-width:210px}
.xa-poll b,.xa-event b{display:block;margin-bottom:7px;font-size:13px}
.xa-poll-opt{display:block;width:100%;text-align:left;border:1px solid var(--border);background:var(--input-bg);color:var(--text);border-radius:8px;padding:7px 9px;font-size:12.5px;margin-top:5px;position:relative;overflow:hidden}
.xa-poll-opt i{position:absolute;left:0;top:0;bottom:0;background:rgba(var(--primary-rgb),.18);z-index:0}
.xa-poll-opt span{position:relative;z-index:1}
.xa-event-sub{font-size:11.5px;color:#8a8f94;margin-bottom:7px}
.xa-viewonce{display:flex;align-items:center;gap:10px;border:1px dashed var(--border);border-radius:10px;padding:11px;cursor:pointer;min-width:190px}
.xa-viewonce b{font-size:13px;display:block}
.xa-viewonce span{font-size:11px;color:#8a8f94}
.xa-expiry{font-size:10.5px;color:#8a8f94;margin-top:4px}
.xa-sticker-big{font-size:64px;line-height:1.1}
.xa-sticker-img{width:128px;height:128px;object-fit:contain;display:block}
.xa-msg.selected .bubble{outline:2px solid var(--primary);outline-offset:2px}
.xa-msg .xa-msg-check{position:absolute;top:8px;right:8px;width:20px;height:20px;border-radius:50%;border:2px solid var(--primary);background:var(--primary);color:#fff;display:flex;align-items:center;justify-content:center;font-size:11px}
.xa-status-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px}
.xa-status-card{border:1px solid var(--border);border-radius:14px;overflow:hidden;background:var(--modal-bg);display:flex;flex-direction:column;cursor:pointer}
.xa-status-media{height:130px;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;color:#fff;background-size:cover;background-position:center;position:relative}
.xa-status-media .xa-status-ring{position:absolute;left:10px;top:10px;width:34px;height:34px;border-radius:50%;border:3px solid var(--primary);background:rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700}
.xa-status-body{padding:10px 12px;display:flex;flex-direction:column;gap:3px}
.xa-status-body b{font-size:13px}
.xa-status-body span{font-size:11px;color:#8a8f94}
.xa-status-big{width:100%;max-height:60vh;object-fit:contain;background:#000;border-radius:12px}
.xa-tier{display:flex;align-items:center;gap:8px;font-size:12px;color:#8a8f94}
.xa-meter{height:8px;border-radius:99px;background:var(--input-bg);overflow:hidden;flex:1;min-width:60px}
.xa-meter i{display:block;height:100%;background:var(--primary);border-radius:99px}
.xa-auth{display:flex;gap:8px;flex-wrap:wrap}
.xa-center{text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px}
.xa-call-screen{position:fixed;inset:0;background:#0b0d12;z-index:120;display:none;flex-direction:column;color:#fff}
.xa-call-screen.show{display:flex}
.xa-call-top{display:flex;align-items:center;gap:10px;padding:18px 20px;padding-top:calc(18px + env(safe-area-inset-top))}
.xa-call-top b{font-size:15px;flex:1}
.xa-call-top span{font-size:12px;opacity:.7}
.xa-video-grid{flex:1;display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;padding:10px;align-content:center;min-height:0}
.xa-video-tile{position:relative;background:#151922;border-radius:14px;overflow:hidden;min-height:170px;display:flex;align-items:center;justify-content:center;font-size:13px;opacity:.95}
.xa-video-tile video{width:100%;height:100%;object-fit:cover;position:absolute;inset:0}
.xa-video-tile .xa-tile-name{position:absolute;left:10px;bottom:9px;background:rgba(0,0,0,.55);padding:3px 8px;border-radius:7px;font-size:11px;z-index:2}
.xa-video-tile .xa-tile-quality{position:absolute;right:10px;top:9px;width:9px;height:9px;border-radius:50%;background:#28a645;z-index:2}
.xa-video-tile .xa-tile-quality.warn{background:#f0a020}
.xa-video-tile .xa-tile-quality.bad{background:#ff5c5c}
.xa-call-tools{display:flex;align-items:center;justify-content:center;gap:12px;padding:16px 14px calc(24px + env(safe-area-inset-bottom));flex-wrap:wrap}
.xa-call-tool{width:48px;height:48px;border-radius:50%;border:0;background:rgba(255,255,255,.12);color:#fff;display:flex;align-items:center;justify-content:center}
.xa-call-tool.on{background:#fff;color:#111}
.xa-call-tool.end{background:#e53935}
.xa-call-tool.accept{background:#28a645}
.xa-call-stats{position:absolute;left:12px;top:12px;background:rgba(0,0,0,.45);border-radius:8px;padding:4px 8px;font-size:10.5px;z-index:3}
.xa-banner{position:fixed;left:var(--xa-rail);right:0;top:0;background:#b3261e;color:#fff;text-align:center;font-size:12px;padding:5px;z-index:100;display:none}
.xa-banner.show{display:block}
.xa-offline body{padding-top:26px}
.xa-call-incoming{position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:110;display:none;align-items:center;justify-content:center;padding:20px}
.xa-call-incoming.show{display:flex}
.xa-call-incoming .xa-card{max-width:340px;width:100%;text-align:center;align-items:center}
.xa-hidden{display:none !important}
.xa-folders{display:flex;gap:6px;overflow:auto;padding:2px 0 6px;scrollbar-width:none}
.xa-folders::-webkit-scrollbar{display:none}
.xa-folders .xa-chip{flex-shrink:0}
.xa-qr{width:190px;height:190px;border-radius:12px;background:#fff;padding:8px}
.xa-stat-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px}
.xa-stat{border:1px solid var(--border);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:3px}
.xa-stat b{font-size:20px}
.xa-stat span{font-size:11px;color:#8a8f94}
.xa-check{width:18px;height:18px;accent-color:var(--primary);flex-shrink:0}
.xa-modal-wide .modal-content{max-width:620px}
@media(max-width:900px){
  :root{--xa-rail:0px}
  .xa-rail{inset:auto 0 0 0;width:auto;height:calc(58px + env(safe-area-inset-bottom));flex-direction:row;justify-content:space-around;padding:4px 6px env(safe-area-inset-bottom);border-right:0;border-top:1px solid var(--border);gap:0}
  .xa-rail-logo,.xa-rail-spacer,.xa-rail-btn span.xa-tip{display:none}
  .xa-rail-btn{width:auto;flex:1;max-width:76px;height:50px;flex-direction:column;gap:2px;font-size:9px}
  .xa-rail-btn i{display:block;font-style:normal;font-size:9px;line-height:1;opacity:.8;letter-spacing:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  #encBadge, #statusText, #statusSpinner, #copyCodeBtn, #helpBtn, #xaInfoBtn, #xaSelectBtn, #qrBtn{display:none !important}
  .content-header-actions{gap:2px;flex-shrink:0}
  .content-header-actions .icon-btn, .content-header-actions .round-btn{width:34px;height:34px}
  .header-code{display:none !important}
  .content-title{font-size:16px;max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  body.xa-has-rail .app-container{padding-left:0;padding-bottom:calc(58px + env(safe-area-inset-bottom))}
  body.xa-has-rail .join-screen{padding-left:0;padding-bottom:70px}
  .xa-page{inset:0 0 calc(58px + env(safe-area-inset-bottom)) 0}
  .xa-page-body{padding:14px 12px 30px}
  .xa-settings{grid-template-columns:1fr;gap:12px}
  .xa-settings-nav{flex-direction:row;overflow:auto;position:static;padding-bottom:4px;scrollbar-width:none}
  .xa-settings-nav::-webkit-scrollbar{display:none}
  .xa-settings-nav button{white-space:nowrap;border:1px solid var(--border);background:var(--input-bg);flex-shrink:0}
  .xa-banner{left:0;bottom:calc(58px + env(safe-area-inset-bottom));top:auto;position:fixed}
  .xa-video-grid{grid-template-columns:1fr 1fr;padding:6px}
  .xa-video-tile{min-height:120px}
  .xa-pin-banner{margin:0 8px 4px}
}
@media(max-width:520px){
  .xa-video-grid{grid-template-columns:1fr}
  .xa-video-tile{min-height:140px}
  .xa-status-grid{grid-template-columns:1fr 1fr}
  .xa-status-media{height:105px}
}
`;

/* ---------- page shell ---------- */
let pageEl = null, pageBody = null, pageTitle = null, pageActions = null, pageBack = null;
function buildPageShell() {
  pageEl = mk('section', 'xa-page');
  pageEl.id = 'xaPage';
  pageEl.setAttribute('aria-hidden', 'true');
  const head = mk('header', 'xa-page-head');
  pageBack = mk('button', 'xa-icon-btn');
  pageBack.type = 'button';
  pageBack.innerHTML = ic('back', 19);
  pageBack.setAttribute('aria-label', t('back'));
  pageBack.addEventListener('click', closePage);
  pageTitle = mk('h2', null, '');
  pageActions = mk('div', 'xa-toolbar');
  head.append(pageBack, pageTitle, pageActions);
  pageBody = mk('div', 'xa-page-body');
  pageEl.append(head, pageBody);
  document.body.appendChild(pageEl);
}
function openPage(title, builder, actions) {
  if (!pageEl) buildPageShell();
  pageTitle.textContent = title || '';
  pageBody.innerHTML = '';
  pageActions.innerHTML = '';
  (actions || []).forEach(a => pageActions.appendChild(a));
  pageEl.classList.add('show');
  pageEl.setAttribute('aria-hidden', 'false');
  pageEl.scrollTop = 0;
  document.body.classList.add('xa-page-open');
  XA.page = title;
  builder(pageBody);
  syncRail();
}
function closePage() {
  if (!pageEl) return;
  pageEl.classList.remove('show');
  pageEl.setAttribute('aria-hidden', 'true');
  XA.page = null;
  document.body.classList.remove('xa-page-open');
  syncRail();
}
function pageBtn(label, iconName, fn, cls) {
  const b = mk('button', 'xa-btn ' + (cls || ''));
  b.type = 'button';
  if (iconName) b.innerHTML = ic(iconName, 15);
  b.appendChild(mk('span', null, label));
  b.addEventListener('click', fn);
  return b;
}
function iconBtn(label, iconName, fn) {
  const b = mk('button', 'xa-icon-btn');
  b.type = 'button';
  b.title = label;
  b.setAttribute('aria-label', label);
  b.innerHTML = ic(iconName, 18);
  b.addEventListener('click', fn);
  return b;
}

/* ---------- reusable form controls ---------- */
function card(title, hint) {
  const c = mk('div', 'xa-card');
  if (title) c.appendChild(mk('h3', null, title));
  if (hint) c.appendChild(mk('p', 'xa-hint', hint));
  return c;
}
function row(label, desc, control) {
  const r = mk('div', 'xa-row');
  const m = mk('div', 'xa-row-main');
  m.appendChild(mk('b', null, label));
  if (desc) m.appendChild(mk('span', null, desc));
  r.appendChild(m);
  if (control) r.appendChild(control);
  return r;
}
function switchEl(checked, onChange) {
  const l = mk('label', 'toggle');
  const i = document.createElement('input');
  i.type = 'checkbox';
  i.checked = !!checked;
  i.addEventListener('change', () => onChange(i.checked));
  l.append(i, mk('span', 'slider'));
  return l;
}
function toggleRow(label, desc, value, onChange) {
  return row(label, desc, switchEl(value, onChange));
}
function inputRow(label, value, onChange, type, placeholder) {
  const wrap = mk('div', 'xa-row');
  const m = mk('div', 'xa-row-main');
  m.appendChild(mk('b', null, label));
  wrap.appendChild(m);
  const i = document.createElement('input');
  i.className = 'xa-input';
  i.style.maxWidth = '230px';
  i.type = type || 'text';
  i.value = value == null ? '' : value;
  if (placeholder) i.placeholder = placeholder;
  i.addEventListener('change', () => onChange(i.value));
  wrap.appendChild(i);
  return wrap;
}
function selectRow(label, desc, value, options, onChange) {
  const wrap = mk('div', 'xa-row');
  const m = mk('div', 'xa-row-main');
  m.appendChild(mk('b', null, label));
  if (desc) m.appendChild(mk('span', null, desc));
  wrap.appendChild(m);
  const sel = mk('select', 'xa-select');
  sel.style.maxWidth = '230px';
  options.forEach(o => {
    const op = document.createElement('option');
    op.value = o[0]; op.textContent = o[1];
    if (String(value) === String(o[0])) op.selected = true;
    sel.appendChild(op);
  });
  sel.addEventListener('change', () => onChange(sel.value));
  wrap.appendChild(sel);
  return wrap;
}
function actionsRow(buttons) {
  const d = mk('div', 'xa-toolbar');
  buttons.forEach(b => d.appendChild(b));
  return d;
}
function chip(label, on, onClick) {
  const b = mk('button', 'xa-chip' + (on ? ' on' : ''), label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}
/* ---------- settings page ---------- */
const SETTINGS_TABS = [
  ['profile', 'user', 'profile'],
  ['privacy', 'shield', 'privacy'],
  ['chats', 'chat', 'chatSettings'],
  ['notifications', 'bell', 'notifications'],
  ['storage', 'data', 'storage'],
  ['calls', 'video', 'callSettings'],
  ['stickers', 'sticker', 'stickers'],
  ['business', 'briefcase', 'business'],
  ['advanced', 'globe', 'advanced'],
  ['about', 'help', 'about']
];

function openSettings(tab) {
  if (tab) XA.settingsTab = tab;
  if (!XA.settingsTab) XA.settingsTab = 'profile';
  openPage(t('settings'), body => {
    const grid = mk('div', 'xa-settings');
    const nav = mk('div', 'xa-settings-nav');
    const content = mk('div', 'xa-settings-content');
    SETTINGS_TABS.forEach(tabDef => {
      const b = mk('button', XA.settingsTab === tabDef[0] ? 'on' : '');
      b.type = 'button';
      b.innerHTML = ic(tabDef[1], 17);
      b.appendChild(mk('span', null, t(tabDef[2])));
      b.addEventListener('click', () => {
        XA.settingsTab = tabDef[0];
        QA('button', nav).forEach(x => x.classList.remove('on'));
        b.classList.add('on');
        content.innerHTML = '';
        renderSettingsTab(content, tabDef[0]);
      });
      nav.appendChild(b);
    });
    grid.append(nav, content);
    body.appendChild(grid);
    renderSettingsTab(content, XA.settingsTab);
  });
}

function settingsProfile(box) {
  S.about = S.about || 'Available';
  const c = card('Profile', 'This is what contacts see when they open your profile.');
  const head = mk('div', 'xa-row');
  const av = mk('div', 'xa-avatar lg brand');
  if (S.avatar) { const img = mk('img'); img.src = safeUrl(S.avatar); img.alt = 'Your profile photo'; av.appendChild(img); }
  else av.textContent = avatarText(state.name);
  head.appendChild(av);
  const controls = mk('div', 'xa-toolbar');
  const file = document.createElement('input');
  file.type = 'file'; file.accept = 'image/*'; file.hidden = true;
  controls.appendChild(pageBtn('Change photo', 'camera', () => file.click()));
  if (S.avatar) controls.appendChild(pageBtn('Remove photo', 'trash', () => { delete S.avatar; saveSettings(); openSettings('profile'); }, 'ghost'));
  file.addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const du = await fileToDataUrl(f);
      const p = await processImageSource(du, 320, 0.8);
      S.avatar = p.dataUrl;
      saveSettings();
      saveSettings();
      openSettings('profile');
      toast('Profile photo updated');
    } catch(_) { toast('Could not read that photo'); }
  });
  head.appendChild(controls);
  c.append(head, file);

  c.appendChild(inputRow('Display name', state.name, v => { saveDisplayName(v); saveSettings(); }, 'text', 'Your name'));
  c.appendChild(inputRow('About', S.about, v => { S.about = v.slice(0, 120); saveSettings(); }, 'text', 'About'));
  c.appendChild(row('Your number', ownCode(), pageBtn('Copy', 'copy', () => copyText(ownCode(), 'Number copied'), 'sm')));
  c.appendChild(row('Your QR code', 'Let someone scan this to start a chat with you.', pageBtn('Show QR', 'search', () => openQr(ownCode()), 'sm')));
  c.appendChild(row('Contact card', 'Share your number as a contact card.', pageBtn('Share', 'forward', () => {
    copyText('Name: ' + state.name + '\nNumber: ' + ownCode(), 'Contact card copied');
  }, 'sm')));
  box.appendChild(c);

  const c2 = card('Account', 'Security alerts and session control live in Privacy.');
  c2.appendChild(row('Security alerts', 'Notify me when account settings change.', pageBtn('View log', 'shield', () => openSettings('privacy'), 'sm')));
  c2.appendChild(row('Linked devices', S.sessions.length + ' device records', pageBtn('Manage', 'data', () => openSettings('privacy'), 'sm')));
  box.appendChild(c2);
}

function settingsPrivacy(box) {
  const c = card('Privacy', 'Control what other people can see and when.');
  c.appendChild(toggleRow('Last seen', 'Hide when you were last online.', S.privacyLastSeen, v => { S.privacyLastSeen = v; saveSettings(); logSecurity('last seen privacy changed'); }));
  c.appendChild(toggleRow('Online status', 'Hide when you are using the app.', S.privacyOnline, v => { S.privacyOnline = v; saveSettings(); }));
  c.appendChild(toggleRow('Read receipts', 'Hide the read marks on your messages.', S.privacyRead, v => { S.readReceipts = v; S.privacyRead = v; saveSettings(); }));
  c.appendChild(toggleRow('Typing indicator', 'Stop sending typing signals.', S.privacyTyping, v => { S.privacyTyping = v; saveSettings(); }));
  c.appendChild(selectRow('Profile photo', 'Who can see your photo.', S.privacyPhoto, [['everyone','Everyone'],['contacts','My contacts'],['nobody','Nobody']], v => { S.privacyPhoto = v; saveSettings(); }));
  c.appendChild(selectRow('About', 'Who can see your about text.', S.privacyAbout, [['everyone','Everyone'],['contacts','My contacts'],['nobody','Nobody']], v => { S.privacyAbout = v; saveSettings(); }));
  c.appendChild(selectRow('Status', 'Who can see your status updates.', S.privacyStatus, [['everyone','Everyone'],['contacts','My contacts'],['nobody','Nobody']], v => { S.privacyStatus = v; saveSettings(); }));
  box.appendChild(c);

  const lock = card('Chat lock', 'A passcode protects locked and hidden chats. It is stored as a hash on this device.');
  lock.appendChild(row(S.lockHash ? 'Passcode is set' : 'No passcode set', S.lockHash ? 'Locked chats ask for the passcode when opened.' : 'Set a passcode before locking a chat.', pageBtn(S.lockHash ? 'Change passcode' : 'Set passcode', 'lock', async () => {
    const p = await uiPrompt('Enter a passcode with at least four characters.', '', { title: 'Chat lock', ok: 'Save passcode', placeholder: 'Passcode' });
    if (p == null) return;
    if (String(p).trim().length < 4) { toast('Use at least four characters'); return; }
    S.lockHash = await hashPin(String(p).trim());
    saveSettings();
    toast('Passcode saved');
    openSettings('privacy');
  }, 'sm')));
  lock.appendChild(row('Hidden chats', 'Hidden chats are kept out of the main list.', pageBtn('Open', 'eye', openHiddenChats, 'sm')));
  box.appendChild(lock);

  const blocked = card('Blocked contacts', 'Blocked contacts cannot start new chats and their messages are not announced.');
  if (!S.blocked.length) blocked.appendChild(mk('p', 'xa-hint', 'No blocked contacts.'));
  S.blocked.forEach(n => {
    const r = mk('div', 'xa-row');
    const m = mk('div', 'xa-row-main');
    m.appendChild(mk('b', null, n));
    m.appendChild(mk('span', null, 'Blocked'));
    r.append(m, pageBtn('Unblock', null, () => { S.blocked = S.blocked.filter(x => x !== n); saveSettings(); openSettings('privacy'); toast('Contact unblocked'); }, 'sm'));
    blocked.appendChild(r);
  });
  box.appendChild(blocked);

  const sessions = card('Active sessions', 'Devices that have used this account on this browser profile.');
  S.sessions.forEach(s => {
    const r = mk('div', 'xa-row');
    const m = mk('div', 'xa-row-main');
    m.appendChild(mk('b', null, (s.name || 'Device') + (s.current ? ' (this device)' : '')));
    m.appendChild(mk('span', null, 'Last active ' + fmtDate(s.last || s.created || Date.now())));
    r.appendChild(m);
    if (!s.current) r.appendChild(pageBtn('Log out', null, async () => {
      const ok = await uiConfirm('This removes the session record from this device.', { title: 'Log out this session?', ok: 'Log out', danger: true });
      if (!ok) return;
      S.sessions = S.sessions.filter(x => x.id !== s.id);
      saveSettings();
      logSecurity('remote session logged out');
      openSettings('privacy');
    }, 'sm danger'));
    else r.appendChild(mk('span', 'xa-badge ok', 'Current'));
    sessions.appendChild(r);
  });
  sessions.appendChild(pageBtn('Log out all other sessions', 'shield', async () => {
    const ok = await uiConfirm('Every other session record will be removed. You will stay signed in on this device.', { title: 'Log out other sessions?', ok: 'Log out others', danger: true });
    if (!ok) return;
    S.sessions = S.sessions.filter(x => x.current);
    saveSettings();
    logSecurity('all other sessions logged out');
    openSettings('privacy');
  }, 'sm danger'));
  box.appendChild(sessions);

  const log = card('Security log', 'Recent account and privacy events on this device.');
  if (!S.securityLog.length) log.appendChild(mk('p', 'xa-hint', 'No security events yet.'));
  S.securityLog.slice(0, 12).forEach(e => {
    const r = mk('div', 'xa-row');
    const m = mk('div', 'xa-row-main');
    m.appendChild(mk('b', null, e.text));
    m.appendChild(mk('span', null, fmtDate(e.at)));
    r.appendChild(m);
    log.appendChild(r);
  });
  box.appendChild(log);
}

async function hashPin(pin) {
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ntfychat:' + pin));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  } catch(_) { return 'plain:' + pin; }
}
async function checkPin(pin) {
  if (!S.lockHash) return true;
  const h = await hashPin(String(pin));
  return h === S.lockHash;
}

function settingsChats(box) {
  const c = card('Appearance', 'Themes, wallpaper and text size.');
  const themes = mk('div', 'xa-chips');
  ['dark', 'light'].forEach(th => themes.appendChild(chip(th === 'dark' ? 'Dark' : 'Light', S.theme === th, () => {
    S.theme = th;
    store.rawSet('ntfy_theme', th);
    saveSettings();
    openSettings('chats');
  })));
  c.appendChild(mk('div', 'xa-row-main')).appendChild(mk('b', null, 'Theme'));
  c.appendChild(themes);
  const sizes = mk('div', 'xa-chips');
  [['Small', 0.9], ['Normal', 1], ['Large', 1.12], ['Larger', 1.25]].forEach(x => sizes.appendChild(chip(x[0], Math.abs(S.fontScale - x[1]) < 0.01, () => {
    S.fontScale = x[1]; saveSettings(); openSettings('chats');
  })));
  c.appendChild(mk('div', 'xa-row-main')).appendChild(mk('b', null, 'Text size'));
  c.appendChild(sizes);
  c.appendChild(selectRow('Language', 'Interface labels for the main areas.', S.language, [['en', 'English'], ['es', 'Spanish'], ['fr', 'French'], ['de', 'German']], v => {
    S.language = v;
    saveSettings();
    toast('Language saved, reloading');
    setTimeout(() => location.reload(), 500);
  }));
  const walls = mk('div', 'xa-chips');
  [['Default', ''], ['Slate', 'linear-gradient(135deg,#1e293b,#0f172a)'], ['Forest', 'linear-gradient(135deg,#064e3b,#022c22)'], ['Dusk', 'linear-gradient(135deg,#312e81,#1e1b4b)'], ['Rose', 'linear-gradient(135deg,#831843,#4c0519)'], ['Sand', 'linear-gradient(135deg,#78350f,#451a03)']].forEach(x => walls.appendChild(chip(x[0], S.wallpaper === x[1], () => {
    S.wallpaper = x[1]; saveSettings(); applyWallpaper(); openSettings('chats');
  })));
  c.appendChild(mk('div', 'xa-row-main')).appendChild(mk('b', null, 'Default wallpaper'));
  c.appendChild(walls);
  box.appendChild(c);

  const folders = card('Chat folders', 'Folders filter the chat list without moving any messages.');
  S.folders.forEach(f => {
    const r = mk('div', 'xa-row');
    const m = mk('div', 'xa-row-main');
    m.appendChild(mk('b', null, f.name));
    m.appendChild(mk('span', null, f.id === 'all' ? 'Built in folder' : 'Custom folder'));
    r.appendChild(m);
    if (f.id !== 'all') r.appendChild(pageBtn('Delete', null, async () => {
      const ok = await uiConfirm('Chats in this folder move back to All chats.', { title: 'Delete folder?', ok: 'Delete', danger: true });
      if (!ok) return;
      S.folders = S.folders.filter(x => x.id !== f.id);
      state.chats.forEach(ch => { if (ch.folder === f.id) delete ch.folder; });
      saveChats(); saveSettings(); renderChatList(); openSettings('chats');
    }, 'sm danger'));
    folders.appendChild(r);
  });
  folders.appendChild(pageBtn('Add folder', 'plus', async () => {
    const name = await uiPrompt('Give the folder a name.', '', { title: 'New folder', ok: 'Create', placeholder: 'Folder name' });
    if (!name || !String(name).trim()) return;
    S.folders.push({ id: 'f' + Date.now().toString(36), name: String(name).trim().slice(0, 30) });
    saveSettings(); openSettings('chats');
  }, 'sm'));
  box.appendChild(folders);

  const order = card('Chat list', 'How conversations are sorted and filtered.');
  order.appendChild(selectRow('Sort order', 'Default order for the chat list.', S.sort, [['recent','Most recent'],['unread','Unread first'],['name','Name'],['favourites','Favourites first']], v => {
    S.sort = v; saveSettings(); renderChatList();
  }));
  order.appendChild(toggleRow('Show archived chats in the list', 'Archived chats stay out of the way unless this is on.', S.showArchived, v => { S.showArchived = v; saveSettings(); renderChatList(); }));
  order.appendChild(row('Archived chats', 'Open the archive to restore chats.', pageBtn('Open archive', 'archive', openArchivePage, 'sm')));
  order.appendChild(row('Starred messages', 'Every message you starred, from all chats.', pageBtn('Open', 'star', openStarredPage, 'sm')));
  order.appendChild(row('Saved messages', 'Your own channel keeps notes and saved media.', pageBtn('Open', 'chat', () => { closePage(); openChatByCode(ownCode()); }, 'sm')));
  order.appendChild(row('Drafts', 'Drafts are saved as you type and restored when you reopen a chat.', pageBtn('Clear drafts', 'trash', async () => {
    const ok = await uiConfirm('All saved drafts will be removed.', { title: 'Clear drafts?', ok: 'Clear', danger: true });
    if (!ok) return;
    state.chats.forEach(ch => { delete ch.draft; });
    saveChats(); toast('Drafts cleared'); openSettings('chats');
  }, 'sm')));
  box.appendChild(order);
}

function settingsNotifications(box) {
  const c = card('Notifications', 'Choose when and how new messages are announced.');
  c.appendChild(toggleRow('Notifications', 'Browser notifications while the app is running.', S.notifications, v => { S.notifications = v; saveSettings(); if (v && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission(); }));
  c.appendChild(toggleRow('Message previews', 'Show message text in notifications.', S.notifPreview, v => { S.notifPreview = v; saveSettings(); }));
  c.appendChild(toggleRow('Mention only', 'Only announce messages that mention your name.', S.mentionOnly, v => { S.mentionOnly = v; saveSettings(); }));
  c.appendChild(toggleRow('Do Not Disturb', 'Silence everything until you turn it off.', S.dnd, v => { S.dnd = v; saveSettings(); }));
  c.appendChild(toggleRow('Quiet hours', 'Silence notifications during a daily window.', S.quiet, v => { S.quiet = v; saveSettings(); }));
  c.appendChild(inputRow('Quiet start', S.quietStart, v => { S.quietStart = v; saveSettings(); }, 'time'));
  c.appendChild(inputRow('Quiet end', S.quietEnd, v => { S.quietEnd = v; saveSettings(); }, 'time'));
  c.appendChild(row('Browser permission', 'Allow the browser to show message notifications.', pageBtn('Enable', 'bell', async () => {
    if (!('Notification' in window)) { toast('Notifications are not supported'); return; }
    const r = await Notification.requestPermission();
    toast(r === 'granted' ? 'Notifications enabled' : 'Permission was not granted');
  }, 'sm')));
  c.appendChild(row('Test notification', 'Send a local test notification.', pageBtn('Test', 'bell', () => {
    notifyLocal('Test notification', 'Notifications are working', 'xa-test');
  }, 'sm')));
  box.appendChild(c);

  const per = card('Per chat settings', 'Custom tones, mute durations and mention only modes.');
  const chats = state.chats.filter(ch => !ch.own).slice(0, 30);
  if (!chats.length) per.appendChild(mk('p', 'xa-hint', 'No chats yet.'));
  chats.forEach(ch => {
    const sc = chatSettings(ch);
    const r = mk('div', 'xa-row');
    const m = mk('div', 'xa-row-main');
    m.appendChild(mk('b', null, ch.title || ch.code));
    const bits = [];
    if (sc.muted) bits.push('Muted');
    if (sc.notify === 'mentions') bits.push('Mentions only');
    if (sc.notify === 'none') bits.push('Notifications off');
    m.appendChild(mk('span', null, bits.length ? bits.join(', ') : 'Default settings'));
    r.append(m, pageBtn('Configure', 'settings', () => openChatInfo(ch, 'notifications'), 'sm'));
    per.appendChild(r);
  });
  box.appendChild(per);

  const hist = card('Notification history', 'Recent announcements from this device.');
  if (!S.notifHistory.length) hist.appendChild(mk('p', 'xa-hint', 'No notifications yet.'));
  S.notifHistory.slice(0, 12).forEach(n => {
    const r = mk('div', 'xa-row');
    const m = mk('div', 'xa-row-main');
    m.appendChild(mk('b', null, n.title));
    m.appendChild(mk('span', null, n.body + ', ' + fmtDate(n.at)));
    r.appendChild(m);
    hist.appendChild(r);
  });
  if (S.notifHistory.length) hist.appendChild(pageBtn('Clear history', 'trash', () => { S.notifHistory = []; saveSettings(); openSettings('notifications'); }, 'sm'));
  box.appendChild(hist);
}

function settingsStorage(box) {
  const usage = storageUsage();
  const c = card('Storage', 'A summary of what this browser stores for the app.');
  const stats = mk('div', 'xa-stat-grid');
  [['Conversations', usage.chats], ['Messages', usage.messages], ['Media', fmtBytes(usage.media)], ['Total', fmtBytes(usage.total)]].forEach(x => {
    const st = mk('div', 'xa-stat');
    st.append(mk('b', null, String(x[1])), mk('span', null, x[0]));
    stats.appendChild(st);
  });
  c.appendChild(stats);
  box.appendChild(c);

  const per = card('Usage per conversation', 'The largest conversations on this device.');
  const rows = usage.perChat.slice(0, 12);
  if (!rows.length) per.appendChild(mk('p', 'xa-hint', 'No conversations yet.'));
  const max = Math.max(1, ...rows.map(r => r.bytes));
  rows.forEach(r => {
    const line = mk('div', 'xa-row');
    const m = mk('div', 'xa-row-main');
    m.appendChild(mk('b', null, r.title));
    const meter = mk('div', 'xa-meter');
    const bar = mk('i'); bar.style.width = Math.max(3, Math.round(r.bytes / max * 100)) + '%';
    meter.appendChild(bar);
    m.appendChild(meter);
    m.appendChild(mk('span', null, r.messages + ' messages, ' + fmtBytes(r.bytes)));
    line.append(m, pageBtn('Manage', 'data', () => openMediaManager(r.code), 'sm'));
    per.appendChild(line);
  });
  box.appendChild(per);

  const controls = card('Media and data', 'Keep mobile data under control.');
  controls.appendChild(toggleRow('Automatic media download', 'Save incoming photos and voice notes for offline use.', S.autoDownload, v => { S.autoDownload = v; saveSettings(); }));
  controls.appendChild(selectRow('Download size limit', 'Skip automatic downloads bigger than this.', S.autoLimit, [['1','1 MB'],['2','2 MB'],['5','5 MB'],['10','10 MB'],['25','25 MB']], v => { S.autoLimit = Number(v); saveSettings(); }));
  controls.appendChild(toggleRow('Low data mode', 'Do not download media and reduce preview requests.', S.lowData, v => { S.lowData = v; saveSettings(); }));
  controls.appendChild(row('Clear media cache', 'Photos and voice notes stored on this device are removed. Messages stay.', pageBtn('Clear cache', 'trash', async () => {
    const ok = await uiConfirm('Removing cached media cannot be undone. Messages and text stay on this device.', { title: 'Clear media cache?', ok: 'Clear', danger: true });
    if (!ok) return;
    let n = 0;
    state.chats.forEach(ch => (ch.messages || []).forEach(m => { if (m.dataUrl) { delete m.dataUrl; n++; } if (m.attachUrl && m.attachUrl.startsWith('blob:')) { delete m.attachUrl; n++; } }));
    saveChats(); renderMessages(); toast(n + ' media items cleared');
    openSettings('storage');
  }, 'sm danger')));
  controls.appendChild(row('Cache all media now', 'Download available media while online.', pageBtn('Download', 'download', async () => {
    toast('Downloading available media');
    for (const ch of state.chats) {
      for (const m of (ch.messages || [])) {
        if ((m.kind === 'image' || m.kind === 'audio') && !m.dataUrl && m.attachUrl && !m.enc) await cacheMedia(ch, m);
      }
    }
    toast('Media download finished');
    openSettings('storage');
  }, 'sm')));
  box.appendChild(controls);

  const backup = card('Backup and export', 'Move history to another device or keep an encrypted copy.');
  backup.appendChild(row('Standard backup', 'A JSON file with chats, contacts and settings.', actionsRow([
    pageBtn('Export', 'download', () => exportBackup(), 'sm'),
    pageBtn('Import', 'upload', () => $('importInput').click(), 'sm')
  ])));
  backup.appendChild(toggleRow('Encrypt backups with a passcode', 'Encrypted files ask for the passcode on import.', S.backupEncrypt, v => { S.backupEncrypt = v; saveSettings(); }));
  backup.appendChild(row('Encrypted backup', 'AES GCM protected JSON file.', actionsRow([
    pageBtn('Export', 'lock', exportEncryptedBackup, 'sm'),
    pageBtn('Import', 'upload', () => { const i = $('xaEncImport'); if (i) i.click(); }, 'sm')
  ])));
  const encInput = document.createElement('input');
  encInput.type = 'file'; encInput.accept = '.json,application/json'; encInput.id = 'xaEncImport'; encInput.hidden = true;
  encInput.addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importEncryptedBackup(f); });
  backup.appendChild(encInput);
  backup.appendChild(row('Export a conversation', 'Save the open conversation as text.', pageBtn('Export chat', 'download', exportCurrentChat, 'sm')));
  backup.appendChild(row('Device sync', 'Send a copy of this device history to your own channel.', pageBtn('Send snapshot', 'upload', sendDeviceSnapshot, 'sm')));
  box.appendChild(backup);
}

function settingsCalls(box) {
  const c = card('Calls and video', 'Voice and video calls run through your ntfy server for signalling.');
  c.appendChild(toggleRow('Video calling', 'Allow camera calls from the call button.', S.callVideo, v => { S.callVideo = v; saveSettings(); }));
  c.appendChild(selectRow('Who can call me', 'Incoming call privacy.', S.callPrivacy, [['everyone','Everyone'],['contacts','My contacts'],['nobody','Nobody']], v => { S.callPrivacy = v; saveSettings(); }));
  c.appendChild(selectRow('Video quality', 'Preferred capture quality.', S.callQuality, [['low','Low, 360p'],['auto','Automatic'],['high','High, 720p']], v => { S.callQuality = v; saveSettings(); }));
  c.appendChild(row('Camera and microphone', 'Check permissions before a call.', pageBtn('Test devices', 'camera', testCallDevices, 'sm')));
  box.appendChild(c);

  const hist = card('Call history', 'Recent voice and video calls.');
  const calls = [];
  state.chats.forEach(ch => (ch.messages || []).forEach(m => { if (m.kind === 'call') calls.push({ ch, m }); }));
  calls.sort((a, b) => b.m.time - a.m.time);
  if (!calls.length) hist.appendChild(mk('p', 'xa-hint', 'No calls yet.'));
  calls.slice(0, 15).forEach(x => {
    const r = mk('div', 'xa-row');
    const m = mk('div', 'xa-row-main');
    m.appendChild(mk('b', null, x.ch.title || x.ch.code));
    m.appendChild(mk('span', null, (x.m.video ? 'Video call' : 'Voice call') + ', ' + fmtDate(x.m.time)));
    r.append(m, pageBtn('Call back', 'phone', () => { openChat(x.ch.code); startCall('video'); }, 'sm'));
    hist.appendChild(r);
  });
  box.appendChild(hist);
}

function settingsStickers(box) {
  const c = card('Sticker packs', 'Tap a sticker to send it to the open chat.');
  S.stickerPacks.forEach(pack => {
    const r = mk('div', 'xa-row');
    const m = mk('div', 'xa-row-main');
    m.appendChild(mk('b', null, pack.name));
    m.appendChild(mk('span', null, pack.items.length + ' stickers'));
    r.appendChild(m);
    r.appendChild(pageBtn('Open', 'sticker', () => openStickerPicker(pack.id), 'sm'));
    c.appendChild(r);
  });
  c.appendChild(pageBtn('Create custom pack', 'plus', async () => {
    const name = await uiPrompt('Name the new sticker pack.', '', { title: 'New sticker pack', ok: 'Create', placeholder: 'Pack name' });
    if (!name || !String(name).trim()) return;
    S.stickerPacks.push({ id: 'p' + Date.now().toString(36), name: String(name).trim().slice(0, 24), items: [] });
    saveSettings(); openSettings('stickers');
  }, 'sm'));
  box.appendChild(c);

  const custom = card('Custom stickers', 'Upload an image to use as a sticker. It is stored on this device.');
  const grid = mk('div', 'xa-chips');
  S.customStickers.forEach((s, idx) => {
    const img = mk('img');
    img.src = safeUrl(s); img.alt = 'Custom sticker'; img.style.cssText = 'width:38px;height:38px;object-fit:contain;border-radius:8px;background:var(--input-bg)';
    const b = mk('button', 'xa-chip');
    b.type = 'button'; b.style.padding = '4px'; b.appendChild(img);
    b.title = 'Send this sticker';
    b.addEventListener('click', () => sendCustomSticker(s));
    const del = mk('button', 'xa-chip', 'Remove');
    del.addEventListener('click', () => { S.customStickers.splice(idx, 1); saveSettings(); openSettings('stickers'); });
    grid.append(b, del);
  });
  if (!S.customStickers.length) grid.appendChild(mk('p', 'xa-hint', 'No custom stickers yet.'));
  custom.appendChild(grid);
  const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*'; f.hidden = true;
  f.addEventListener('change', async e => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try {
      const du = await fileToDataUrl(file);
      let stickerUrl = du;
      if (!(file.type || '').includes('gif')) {
        const p = await processImageSource(du, 320, 0.85);
        stickerUrl = p.dataUrl;
      } else if (du.length > 900000) {
        toast('That GIF is too large');
        return;
      }
      S.customStickers.push(stickerUrl);
      saveSettings(); openSettings('stickers'); toast('Sticker added');
    } catch(_) { toast('Could not read that image'); }
  });
  custom.append(f, pageBtn('Upload sticker', 'upload', () => f.click(), 'sm'));
  box.appendChild(custom);

  const gif = card('GIF search', 'Search a public GIF service and send the result as a photo.');
  const line = mk('div', 'xa-search-line');
  line.innerHTML = ic('search', 16);
  const gi = document.createElement('input'); gi.placeholder = 'Search GIFs';
  const gb = mk('button', 'xa-btn sm', 'Search');
  line.append(gi, gb);
  const results = mk('div', 'xa-chips');
  async function doGif() {
    const q = gi.value.trim();
    if (!q) return;
    results.innerHTML = 'Searching';
    const list = await searchGifs(q);
    results.innerHTML = '';
    if (!list.length) { results.appendChild(mk('p', 'xa-hint', 'No GIF results. Check the connection and try again.')); return; }
    list.forEach(g => {
      const img = mk('img'); img.src = g.preview; img.alt = g.title || 'GIF';
      img.style.cssText = 'width:84px;height:64px;object-fit:cover;border-radius:8px';
      const b = mk('button', 'xa-chip'); b.style.padding = '3px'; b.appendChild(img);
      b.addEventListener('click', () => sendGif(g));
      results.appendChild(b);
    });
  }
  gb.addEventListener('click', doGif);
  gi.addEventListener('keydown', e => { if (e.key === 'Enter') doGif(); });
  gif.append(line, results);
  box.appendChild(gif);
}

function settingsBusiness(box) {
  const b = S.business;
  const c = card('Business profile', 'Optional details shown to people you talk to.');
  c.appendChild(toggleRow('Business mode', 'Show the business badge and enable auto replies.', !!b.enabled, v => { b.enabled = v; saveSettings(); openSettings('business'); }));
  c.appendChild(inputRow('Business name', b.name, v => { b.name = v; saveSettings(); }, 'text', 'Shop or business name'));
  c.appendChild(inputRow('Description', b.description, v => { b.description = v; saveSettings(); }, 'text', 'What you do'));
  c.appendChild(inputRow('Open time', b.hoursOpen, v => { b.hoursOpen = v; saveSettings(); }, 'time'));
  c.appendChild(inputRow('Close time', b.hoursClose, v => { b.hoursClose = v; saveSettings(); }, 'time'));
  c.appendChild(inputRow('Open days', b.days, v => { b.days = v; saveSettings(); }, 'text', 'Monday to Friday'));
  c.appendChild(toggleRow('Verified profile', 'Show a verified mark on this device.', !!b.verified, v => { b.verified = v; saveSettings(); }));
  box.appendChild(c);

  const auto = card('Automated messages', 'Greetings and away replies are sent once per contact each day.');
  auto.appendChild(toggleRow('Greeting message', 'Send a greeting when a new contact writes first.', !!b.greetingOn, v => { b.greetingOn = v; saveSettings(); }));
  auto.appendChild(inputRow('Greeting text', b.greeting, v => { b.greeting = v; saveSettings(); }, 'text'));
  auto.appendChild(toggleRow('Away message', 'Reply automatically while you are away.', !!b.awayOn, v => { b.awayOn = v; saveSettings(); }));
  auto.appendChild(inputRow('Away text', b.away, v => { b.away = v; saveSettings(); }, 'text'));
  box.appendChild(auto);

  const qr = card('Quick replies', 'Reusable answers you can insert in one tap.');
  qr.appendChild(row('Saved replies', S.quickReplies.length + ' replies', pageBtn('Manage', 'chat', openQuickReplies, 'sm')));
  box.appendChild(qr);

  const cat = card('Product catalogue', 'Share products with customers in a chat.');
  if (!b.catalog.length) cat.appendChild(mk('p', 'xa-hint', 'No products yet.'));
  b.catalog.forEach((p, idx) => {
    const r = mk('div', 'xa-row');
    const m = mk('div', 'xa-row-main');
    m.appendChild(mk('b', null, p.name + ', ' + p.price));
    m.appendChild(mk('span', null, p.desc || ''));
    r.appendChild(m);
    r.appendChild(pageBtn('Share', 'forward', () => sendProduct(p), 'sm'));
    r.appendChild(pageBtn('Remove', null, () => { b.catalog.splice(idx, 1); saveSettings(); openSettings('business'); }, 'sm danger'));
    cat.appendChild(r);
  });
  cat.appendChild(pageBtn('Add product', 'plus', async () => {
    const name = await uiPrompt('Product name.', '', { title: 'New product', ok: 'Next', placeholder: 'Product name' });
    if (!name) return;
    const price = await uiPrompt('Price text.', '', { title: 'New product', ok: 'Next', placeholder: 'Price' });
    if (price == null) return;
    const desc = await uiPrompt('Short description.', '', { title: 'New product', ok: 'Save', placeholder: 'Description' });
    if (desc == null) return;
    b.catalog.push({ name: String(name).slice(0, 60), price: String(price).slice(0, 24), desc: String(desc).slice(0, 160) });
    saveSettings(); openSettings('business');
  }, 'sm'));
  box.appendChild(cat);

  const stats = card('Business statistics', 'Counts from this device only.');
  const grid = mk('div', 'xa-stat-grid');
  const totalMsgs = state.chats.reduce((n, ch) => n + (ch.messages || []).length, 0);
  const customers = state.chats.filter(ch => !ch.own && !ch.group).length;
  const photos = state.chats.reduce((n, ch) => n + (ch.messages || []).filter(m => m.kind === 'image').length, 0);
  [['Customers', customers], ['Messages', totalMsgs], ['Photos', photos], ['Quick replies', S.quickReplies.length]].forEach(x => {
    const st = mk('div', 'xa-stat'); st.append(mk('b', null, String(x[1])), mk('span', null, x[0])); grid.appendChild(st);
  });
  stats.appendChild(grid);
  box.appendChild(stats);
}

function settingsAdvanced(box) {
  const c = card('Advanced', 'Transport and server settings. Change these only if you run or trust another ntfy server.');
  const line = mk('div', 'xa-search-line');
  line.appendChild(mk('span', 'xa-badge', 'URL'));
  const input = document.createElement('input');
  input.value = S.server || 'https://ntfy.sh';
  input.placeholder = 'https://ntfy.sh';
  input.spellcheck = false;
  line.appendChild(input);
  c.appendChild(line);
  c.appendChild(mk('p', 'xa-hint', 'The default is ntfy.sh. Any compatible ntfy server works, including a self hosted one. The address must answer the ntfy health endpoint. Chats are resubscribed after a change.'));
  const status = mk('p', 'xa-hint', 'Current server, ' + serverBase());
  const test = pageBtn('Test and save', 'check', async () => {
    status.textContent = 'Testing the server';
    try {
      const base = await testServer(input.value);
      S.server = base;
      store.rawSet('ntfy_server', base);
      saveSettings();
      input.value = base;
      status.textContent = 'Connected to ' + base;
      resubscribeAll();
      toast('Server saved, ' + base);
      logSecurity('ntfy server changed');
    } catch(err) {
      status.textContent = 'Test failed, ' + ((err && err.message) || 'unknown error');
    }
  }, 'sm primary');
  const reset = pageBtn('Reset to ntfy.sh', null, async () => {
    const ok = await uiConfirm('All chats will reconnect to the public ntfy.sh server.', { title: 'Reset server?', ok: 'Reset' });
    if (!ok) return;
    S.server = 'https://ntfy.sh';
    store.rawSet('ntfy_server', S.server);
    saveSettings();
    input.value = S.server;
    resubscribeAll();
    status.textContent = 'Current server, ' + S.server;
    openSettings('advanced');
  }, 'sm');
  c.append(actionsRow([test, reset]), status);
  box.appendChild(c);

  const flags = card('Connection', 'Diagnostics and low level options.');
  flags.appendChild(toggleRow('Link previews', 'Fetch a title and image for links you send.', S.linkPreviews, v => { S.linkPreviews = v; saveSettings(); }));
  flags.appendChild(row('Push transport', (typeof EventSource !== 'undefined' ? 'SSE' : 'WebSocket') + ' with automatic fallback', mk('span', 'xa-badge ok', 'Automatic')));
  flags.appendChild(row('Encryption', e2eSupported() ? 'Available on this page' : 'Unavailable on this origin', mk('span', 'xa-badge ' + (e2eSupported() ? 'ok' : 'bad'), e2eSupported() ? 'On' : 'Off')));
  flags.appendChild(row('Export diagnostics', 'A JSON file with settings and connection state, no message text.', pageBtn('Export', 'download', exportDiagnostics, 'sm')));
  box.appendChild(flags);

  /* Experimental transport. One test service, so it lives at the bottom of
     Advanced rather than next to the real ntfy server setting. */
  const relayCard = card('Experimental relay', 'Sends messages through a file vault service instead of ntfy. A test for now: the app uploads each message and checks the vault every few seconds, so delivery is slower and the service can read anything the chat has not encrypted.');
  relayCard.appendChild(toggleRow('Route messages through the relay', 'When on, outgoing messages, edits, receipts and the key exchange go to the vault instead of ntfy.', relayEnabled(), v => {
    relaySetEnabled(v);
    toast(v ? 'Relay on, messages now use ' + relayBase() : 'Relay off, messages use ntfy again');
    openSettings('advanced');
  }));
  const relayLine = mk('div', 'xa-search-line');
  relayLine.appendChild(mk('span', 'xa-badge', 'URL'));
  const relayInput = document.createElement('input');
  relayInput.value = relayBase();
  relayInput.placeholder = RELAY_DEFAULT_BASE;
  relayInput.spellcheck = false;
  relayLine.appendChild(relayInput);
  relayCard.appendChild(relayLine);
  relayCard.appendChild(mk('p', 'xa-hint', 'Base URL of the vault, with /upload, /files, GET and DELETE /files/{id} and /health behind it. It is saved on this device only.'));
  relayInput.addEventListener('change', () => {
    relaySetBase(relayInput.value);
    relayInput.value = relayBase();
    if (relayEnabled()) relayStart();
  });
  const relayStatus = mk('p', 'xa-hint', relayStatusText());
  const relaySave = pageBtn('Test and save', 'check', async () => {
    relayStatus.textContent = 'Testing the relay';
    const r = await relayTest(relayInput.value);
    relaySetBase(relayInput.value);
    relayInput.value = relayBase();
    relayStatus.textContent = r.note + (relayEnabled() ? '' : '. Turn the switch on to use it.');
    if (r.ok){ toast('Relay reachable, ' + relayBase()); relayStart(); }
  }, 'sm primary');
  const relayReset = pageBtn('Reset URL', null, () => {
    relaySetBase(RELAY_DEFAULT_BASE);
    relayInput.value = relayBase();
    relayStatus.textContent = 'URL reset to ' + relayBase();
    if (relayEnabled()) relayStart();
  }, 'sm');
  relayCard.append(actionsRow([relaySave, relayReset]), relayStatus);
  box.appendChild(relayCard);

  const shortcuts = card('Keyboard shortcuts', 'Desktop keys.');
  [['Ctrl or Cmd and K','Search all messages'],['Ctrl or Cmd and comma','Open settings'],['Ctrl or Cmd and N','New chat'],['Ctrl or Cmd and F','Search in the open chat'],['Alt and Up or Down','Previous or next chat'],['Escape','Close the open panel']].forEach(x => {
    const r = mk('div', 'xa-row');
    const m = mk('div', 'xa-row-main'); m.appendChild(mk('b', null, x[1]));
    r.append(m, mk('span', 'xa-badge', x[0]));
    shortcuts.appendChild(r);
  });
  box.appendChild(shortcuts);

  const danger = card('Danger zone', 'These actions change your identity or clear this device.');
  danger.appendChild(row('New number', 'Stop listening on the old topic and start a new one.', pageBtn('Generate', 'refresh', () => $('regenBtn').click(), 'sm danger')));
  danger.appendChild(row('Reset device', 'Delete chats, media, contacts and settings on this device.', pageBtn('Reset', 'trash', () => $('resetBtn').click(), 'sm danger')));
  box.appendChild(danger);
}

function settingsAbout(box) {
  const c = card('About ntfy Chat', 'A complete messaging client built on ntfy topics.');
  const top = mk('div', 'xa-center');
  const logo = mk('div', 'xa-avatar lg brand', 'NC');
  top.append(logo, mk('b', null, 'ntfy Chat'), mk('span', 'xa-badge', 'Version 2.0'));
  c.appendChild(top);
  c.appendChild(mk('p', 'xa-hint', 'Messages are delivered through an ntfy server. One to one chats derive an end to end key automatically. Groups made here get a random group key, and the invite link carries it; a group joined by number only stays open until you add its key. Visit the group info page for its key and fingerprint.'));
  box.appendChild(c);

  const help = card('Help centre', 'Answers to common questions.');
  [['How do I start a chat?', 'Share your eleven digit number or QR code, or enter the number of another person in New chat.'],
       ['Are messages private?', 'One to one chats are sealed with a key derived on both devices. Groups are sealed with a shared group key that travels in the invite link. The ntfy server still sees encrypted frames and timing, and a group whose key you do not have shows ciphertext.'],
   ['What happens when I change the server?', 'The app unsubscribes from the old server and subscribes on the new one. History stays on this device.'],
   ['Do disappearing messages delete on the server?', 'No. They disappear from this app after the timer. Copies already delivered to the server or other devices are outside this app control.'],
   ['How do backups work?', 'Backups are JSON files. You can encrypt one with a passcode and import it on another device.']].forEach(x => {
    const r = mk('div', 'xa-row');
    const m = mk('div', 'xa-row-main');
    m.appendChild(mk('b', null, x[0]));
    m.appendChild(mk('span', null, x[1]));
    r.appendChild(m);
    help.appendChild(r);
  });
  box.appendChild(help);

  const actions = card('Support', 'Install the app, check for updates or send feedback.');
  actions.appendChild(row('Install app', 'Add ntfy Chat to your home screen.', pageBtn('Install', 'download', promptInstall, 'sm')));
  actions.appendChild(row('Check for updates', 'Reload when a new version is available.', pageBtn('Check', 'refresh', checkForUpdates, 'sm')));
  actions.appendChild(row('Send feedback', 'Open your mail app with a feedback message.', pageBtn('Feedback', 'forward', sendFeedback, 'sm')));
  actions.appendChild(row('Privacy summary', 'What is stored and what leaves the device.', pageBtn('Read', 'shield', () => uiAlert('Messages and media are stored on this device in browser storage and IndexedDB. Text and attachments are sent to the ntfy server you configure. One to one chats are encrypted before sending. No analytics are sent anywhere.', { title: 'Privacy summary' }), 'sm')));
  box.appendChild(actions);
}

function renderSettingsTab(box, tab) {
  if (tab === 'profile') settingsProfile(box);
  else if (tab === 'privacy') settingsPrivacy(box);
  else if (tab === 'chats') settingsChats(box);
  else if (tab === 'notifications') settingsNotifications(box);
  else if (tab === 'storage') settingsStorage(box);
  else if (tab === 'calls') settingsCalls(box);
  else if (tab === 'stickers') settingsStickers(box);
  else if (tab === 'business') settingsBusiness(box);
  else if (tab === 'advanced') settingsAdvanced(box);
  else settingsAbout(box);
}

/* ---------- rail ---------- */
let railEl = null;
function buildRail() {
  railEl = mk('nav', 'xa-rail');
  railEl.setAttribute('aria-label', 'Main navigation');
  const logo = mk('div', 'xa-rail-logo', 'NC');
  logo.title = 'ntfy Chat';
  railEl.appendChild(logo);
  [
    ['chats', 'chat', 'chats', () => { closePage(); $('sidebar').classList.remove('open'); }],
    ['status', 'status', 'status', openStatusPage],
    ['communities', 'community', 'communities', openCommunitiesPage],
    ['calls', 'call', 'calls', openCallsPage],
    ['settings', 'settings', 'settings', () => openSettings()]
  ].forEach(def => {
    const b = mk('button', 'xa-rail-btn');
    b.type = 'button';
    b.dataset.tab = def[0];
    b.innerHTML = ic(def[1], 22);
    b.appendChild(mk('i', null, t(def[2])));
    b.appendChild(mk('span', 'xa-tip', t(def[2])));
    b.setAttribute('aria-label', t(def[2]));
    b.addEventListener('click', def[3]);
    railEl.appendChild(b);
  });
  railEl.appendChild(mk('div', 'xa-rail-spacer'));
  const dot = mk('span', 'xa-rail-dot');
  dot.id = 'xaRailDot';
  const net = mk('button', 'xa-rail-btn');
  net.type = 'button';
  net.title = 'Connection';
  net.innerHTML = ic('globe', 20);
  net.appendChild(dot);
  net.addEventListener('click', () => openSettings('advanced'));
  railEl.appendChild(net);
  document.body.appendChild(railEl);
  document.body.classList.add('xa-has-rail');
  syncRail();
}
function syncRail() {
  if (!railEl) return;
  const title = pageTitle ? pageTitle.textContent : '';
  const tab = title === t('settings') ? 'settings' : title === t('status') ? 'status' : title === t('communities') ? 'communities' : title === t('calls') ? 'calls' : 'chats';
  QA('.xa-rail-btn[data-tab]', railEl).forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  const dot = Q('#xaRailDot');
  if (dot) dot.classList.toggle('off', !navigator.onLine);
}
/* ---------- small utilities ---------- */
  function safeCssImage(v) {
  const s = String(v || '').trim();
  if (!s || /(?:file|javascript|vbscript):/i.test(s)) return '';
  return s;
}
function applyWallpaper() {
  const box = $('contentBox');
  if (!box) return;
  const wall = safeCssImage(S.wallpaper);
  if (wall) {
    box.style.backgroundImage = wall;
    box.style.backgroundSize = 'cover';
    box.style.backgroundAttachment = 'fixed';
  } else {
    box.style.backgroundImage = '';
  }
}
function memberName(num) {
  const c = state.contacts.find(x => x.number === num);
  return c ? c.name : num;
}
function currentChatOrToast() {
  const c = curChat();
  if (!c) { toast('Open a conversation first'); return null; }
  return c;
}
function openChatByCode(code) {
  if (!code) return;
  if (typeof window.openChat === 'function') window.openChat(code);
}
function isBlocked(chat) {
  if (!chat) return false;
  return S.blocked.includes(chat.code) || S.blocked.includes(chat.title) || !!(chat.settings && chat.settings.blocked);
}

/* ---------- storage usage ---------- */
function messageBytes(m) {
  let n = 0;
  try { n += JSON.stringify(m).length; } catch(_) {}
  if (m.dataUrl) n += m.dataUrl.length;
  if (m.attachUrl && m.attachUrl.startsWith('blob:')) n += 1000;
  return n;
}
function storageUsage() {
  let messages = 0, media = 0, total = 0;
  const perChat = [];
  state.chats.forEach(ch => {
    let bytes = 0;
    (ch.messages || []).forEach(m => {
      messages++;
      bytes += messageBytes(m);
      if (m.dataUrl) media += m.dataUrl.length;
    });
    total += bytes;
    perChat.push({ code: ch.code, title: ch.title || ch.code, messages: (ch.messages || []).length, bytes });
  });
  perChat.sort((a, b) => b.bytes - a.bytes);
  return { chats: state.chats.length, messages, media, total, perChat };
}
function openMediaManager(code) {
  const ch = chatOf(code);
  if (!ch) return;
  openPage('Media, ' + (ch.title || ch.code), body => {
    const wrap = mk('div', 'xa-wrap');
    const usage = (ch.messages || []).reduce((n, m) => n + (m.dataUrl ? m.dataUrl.length : 0), 0);
    const c = card('Conversation media', fmtBytes(usage) + ' stored on this device.');
    const media = (ch.messages || []).filter(m => m.dataUrl || m.attachUrl);
    if (!media.length) c.appendChild(mk('p', 'xa-hint', 'No cached media in this conversation.'));
    media.forEach(m => {
      const r = mk('div', 'xa-row');
      const info = mk('div', 'xa-row-main');
      info.appendChild(mk('b', null, m.kind === 'image' ? 'Photo' : m.kind === 'audio' ? 'Voice note' : 'File, ' + (m.fileName || 'file')));
      info.appendChild(mk('span', null, fmtDate(m.time) + ', ' + (m.dataUrl ? fmtBytes(m.dataUrl.length) : 'remote only')));
      r.appendChild(info);
      r.appendChild(pageBtn('Delete media', null, () => {
        delete m.dataUrl; delete m.attachUrl; delete m.cached;
        saveChats(); renderMessages(); openMediaManager(code);
      }, 'sm danger'));
      c.appendChild(r);
    });
    c.appendChild(pageBtn('Clear all media here', 'trash', () => {
      (ch.messages || []).forEach(m => { delete m.dataUrl; delete m.attachUrl; delete m.cached; });
      saveChats(); renderMessages(); openMediaManager(code);
    }, 'sm danger'));
    wrap.appendChild(c);
    body.appendChild(wrap);
  });
}

/* ---------- archive, hidden, quick replies ---------- */
function openStarredPage() {
  openPage('Starred messages', body => {
    const wrap = mk('div', 'xa-wrap');
    const c = card('Starred messages', 'Messages you marked with a star.');
    let found = 0;
    state.chats.forEach(ch => {
      (ch.messages || []).forEach(m => {
        if (!m.starred) return;
        found++;
        const r = mk('div', 'xa-row');
        const mm = mk('div', 'xa-row-main');
        mm.appendChild(mk('b', null, (ch.title || ch.code) + ', ' + (m.sender || '')));
        mm.appendChild(mk('span', null, (m.text || snippet(m)).slice(0, 140)));
        r.appendChild(mm);
        r.appendChild(pageBtn('Open', 'chat', () => { closePage(); openChatByCode(ch.code); }, 'sm'));
        r.appendChild(pageBtn('Remove star', null, () => { m.starred = false; saveChats(); openStarredPage(); }, 'sm danger'));
        c.appendChild(r);
      });
    });
    if (!found) c.appendChild(mk('p', 'xa-hint', 'No starred messages yet. Open a message menu and choose Star message.'));
    wrap.appendChild(c);
    body.appendChild(wrap);
  });
}
function openArchivePage() {
  openPage('Archived chats', body => {
    const wrap = mk('div', 'xa-wrap');
    const c = card('Archived chats', 'Restore a chat to put it back in the main list.');
    const list = state.chats.filter(ch => ch.settings && ch.settings.archived);
    if (!list.length) c.appendChild(mk('p', 'xa-hint', 'No archived chats.'));
    list.forEach(ch => {
      const r = mk('div', 'xa-row');
      const m = mk('div', 'xa-row-main');
      m.appendChild(mk('b', null, ch.title || ch.code));
      m.appendChild(mk('span', null, (ch.messages || []).length + ' messages'));
      r.append(m, pageBtn('Restore', 'archive', () => {
        chatSettings(ch).archived = false;
        ch.archived = false;
        saveChats(); renderChatList(); openArchivePage();
      }, 'sm'));
      c.appendChild(r);
    });
    wrap.appendChild(c);
    body.appendChild(wrap);
  });
}
async function openHiddenChats() {
  if (S.lockHash) {
    const p = await askPasscode({ title: 'Hidden chats', desc: 'Enter your chat lock passcode.', ok: 'Open' });
    if (p == null) return;
    if (!(await checkPin(p))) { toast('Wrong passcode'); return; }
  }
  openPage('Hidden chats', body => {
    const wrap = mk('div', 'xa-wrap');
    const c = card('Hidden chats', 'These chats are not shown in the main list.');
    const list = state.chats.filter(ch => ch.settings && ch.settings.hidden);
    if (!list.length) c.appendChild(mk('p', 'xa-hint', 'No hidden chats.'));
    list.forEach(ch => {
      const r = mk('div', 'xa-row');
      const m = mk('div', 'xa-row-main');
      m.appendChild(mk('b', null, ch.title || ch.code));
      m.appendChild(mk('span', null, (ch.messages || []).length + ' messages'));
      r.append(m,
        pageBtn('Open', 'chat', async () => {
          if (S.lockHash) {
            const p = await askPasscode({ title: 'Chat lock', desc: 'Enter your passcode.', ok: 'Open' });
            if (p == null || !(await checkPin(p))) return;
          }
          XA.unlocked.add(ch.code);
          closePage(); openChatByCode(ch.code);
        }, 'sm'),
        pageBtn('Unhide', null, () => { chatSettings(ch).hidden = false; saveChats(); renderChatList(); openHiddenChats(); }, 'sm'));
      c.appendChild(r);
    });
    wrap.appendChild(c);
    body.appendChild(wrap);
  });
}
function openQuickReplies() {
  openPage('Quick replies', body => {
    const wrap = mk('div', 'xa-wrap');
    const c = card('Quick replies', 'Tap one to insert it into the open chat composer.');
    S.quickReplies.forEach((q, idx) => {
      const r = mk('div', 'xa-row');
      const m = mk('div', 'xa-row-main');
      m.appendChild(mk('b', null, q));
      r.appendChild(m);
      r.appendChild(pageBtn('Insert', 'chat', () => { insertTextComposer(q); closePage(); }, 'sm'));
      r.appendChild(pageBtn('Delete', null, () => { S.quickReplies.splice(idx, 1); saveSettings(); openQuickReplies(); }, 'sm danger'));
      c.appendChild(r);
    });
    c.appendChild(pageBtn('Add reply', 'plus', async () => {
      const v = await uiPrompt('Quick reply text.', '', { title: 'New quick reply', ok: 'Save' });
      if (!v || !String(v).trim()) return;
      S.quickReplies.push(String(v).trim().slice(0, 200));
      saveSettings(); openQuickReplies();
    }, 'sm'));
    wrap.appendChild(c);
    body.appendChild(wrap);
  });
}
function insertTextComposer(text) {
  const i = $('messageInput');
  if (!i) return;
  i.value = i.value ? i.value + ' ' + text : text;
  i.focus();
  autoResize();
}

/* ---------- message formatting ---------- */
function formatMessageText(text) {
  let s = esc(text);
  const urls = [];
  s = s.replace(/https?:\/\/[^\s<]+/g, u => { urls.push(u); return '\u0000' + (urls.length - 1) + '\u0000'; });
  s = s.replace(/\|\|([\s\S]+?)\|\|/g, '<span class="xa-spoiler" role="button" tabindex="0">$1</span>');
  s = s.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  s = s.replace(/\*([^*\n]+)\*/g, '<strong>$1</strong>');
  s = s.replace(/_([^_\n]+)_/g, '<em>$1</em>');
  s = s.replace(/~([^~\n]+)~/g, '<del>$1</del>');
  s = s.replace(/(^|[\s(])@([A-Za-z0-9_.]{2,30})/g, '$1<span class="xa-mention">@$2</span>');
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => '<a href="' + esc(urls[Number(i)]) + '" target="_blank" rel="noopener noreferrer">' + esc(urls[Number(i)]) + '</a>');
  return s;
}
function wrapComposer(marker) {
  const t = $('messageInput');
  if (!t) return;
  const s = t.selectionStart == null ? t.value.length : t.selectionStart;
  const e = t.selectionEnd == null ? s : t.selectionEnd;
  const sel = t.value.slice(s, e) || 'text';
  t.value = t.value.slice(0, s) + marker + sel + marker + t.value.slice(e);
  t.focus();
  const pos = s + marker.length;
  try { t.selectionStart = pos; t.selectionEnd = pos + sel.length; } catch(_) {}
  autoResize();
}
function linkPreviewCard(p) {
  const a = mk('a', 'xa-preview');
  a.href = safeUrl(p.url) || '#'; a.target = '_blank'; a.rel = 'noopener noreferrer';
  if (p.image) { const img = mk('img'); img.src = safeUrl(p.image); img.alt = ''; img.loading = 'lazy'; a.appendChild(img); }
  const m = mk('div', 'xa-preview-main');
  m.appendChild(mk('em', null, p.site || 'Link'));
  m.appendChild(mk('b', null, p.title || p.url || 'Link'));
  if (p.desc) m.appendChild(mk('span', null, p.desc));
  a.appendChild(m);
  return a;
}
async function attachLinkPreview(chat, m) {
  if (!S.linkPreviews || S.lowData || m.enc) return;
  const url = ((m.text || '').match(/https?:\/\/[^\s]+/) || [])[0];
  if (!url) return;
  let host = '';
  try { host = new URL(url).hostname.replace(/^www\./, ''); } catch(_) {}
  m.linkPreview = { url, site: host, title: url };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 6500);
  try {
    const res = await fetch('https://api.microlink.io/?url=' + encodeURIComponent(url), { signal: ctl.signal });
    const j = await res.json();
    if (j && j.status === 'success' && j.data) {
      m.linkPreview = {
        url,
        site: (j.data.publisher && j.data.publisher.name) || (j.data.url && new URL(j.data.url).hostname) || host,
        title: j.data.title || url,
        desc: j.data.description || '',
        image: j.data.image && j.data.image.url ? j.data.image.url : ''
      };
    }
  } catch(_) {} finally { clearTimeout(timer); }
  saveChats();
  if (state.activeCode === chat.code) renderMessages();
  if (m.eventId && m.linkPreview) sendControl(chat.code, { t: 'lp', id: m.eventId, p: m.linkPreview }, true);
}

/* ---------- bubble overrides ---------- */
const originalBuildBubble = window.buildBubble;
function viewOnceCard(m) {
  const wrap = mk('div', 'xa-viewonce');
  const icon = mk('div', 'xa-avatar sm brand'); icon.innerHTML = ic('eye', 16);
  const body = mk('div');
  const opened = !!m.viewed;
  body.appendChild(mk('b', null, opened ? 'View once photo opened' : 'View once photo'));
  body.appendChild(mk('span', null, opened ? 'This photo cannot be opened again' : 'Tap to open one time'));
  wrap.append(icon, body);
  if (!opened && !m.mine) {
    wrap.addEventListener('click', async () => {
      const src = m.dataUrl || m.attachUrl;
      if (!src) { toast('This photo is no longer available'); return; }
      openLightbox(src, 'view once photo');
      m.viewed = true;
      m.viewedAt = Date.now();
      saveChats();
      setTimeout(() => {
        delete m.dataUrl; delete m.attachUrl;
        saveChats();
        if (state.activeCode === (m.chatCode || state.activeCode)) renderMessages();
        renderMessages();
      }, 1200);
    });
  }
  return wrap;
}
function pollBubble(m) {
  const c = mk('div', 'xa-poll');
  const p = m.poll || { q: 'Poll', options: [] };
  c.appendChild(mk('b', null, p.q));
  const votes = m.pollVotes || {};
  const total = Object.keys(votes).length;
  p.options.forEach((opt, i) => {
    const count = Object.values(votes).filter(v => Number(v) === i).length;
    const b = mk('button', 'xa-poll-opt');
    const bar = mk('i');
    bar.style.width = (total ? Math.round(count / total * 100) : 0) + '%';
    const sp = mk('span', null, opt + ', ' + count + ' vote' + (count === 1 ? '' : 's'));
    b.append(bar, sp);
    b.addEventListener('click', () => votePoll(m, i));
    c.appendChild(b);
  });
  c.appendChild(mk('div', 'xa-sysline', total + ' total votes'));
  return c;
}
function eventBubble(m) {
  const c = mk('div', 'xa-event');
  const e = m.event || {};
  c.appendChild(mk('b', null, e.title || 'Group event'));
  c.appendChild(mk('div', 'xa-event-sub', e.when || ''));
  if (e.place) c.appendChild(mk('div', 'xa-event-sub', e.place));
  const yes = (m.rsvps || []).filter(x => x.yes).length;
  c.appendChild(mk('div', 'xa-sysline', yes + ' going'));
  const b = mk('button', 'xa-btn sm', 'I am going');
  b.addEventListener('click', () => rsvpEvent(m));
  c.appendChild(b);
  return c;
}
function stickerBubble(m) {
  const wrap = mk('div');
  if (m.stickerImage) {
    const img = mk('img', 'xa-sticker-img');
    img.src = safeUrl(m.stickerImage); img.alt = 'Sticker';
    wrap.appendChild(img);
  } else {
    wrap.appendChild(mk('div', 'xa-sticker-big', m.text || ''));
  }
  return wrap;
}
window.buildBubble = function(m) {
  if (m.kind === 'poll') return pollBubble(m);
  if (m.kind === 'event') return eventBubble(m);
  if (m.kind === 'sticker') return stickerBubble(m);
  if (m.viewOnce && m.kind === 'image' && !m.mine) return viewOnceCard(m);
  if (m.kind === 'text' && !m.locked) {
    const b = mk('div', 'bubble xa-text-bubble');
    if (m.forwarded) b.appendChild(mk('div', 'xa-forwarded', 'Forwarded' + (m.forwardedFrom ? ' from ' + m.forwardedFrom : '')));
    if (m.quote) {
      const q = mk('div', 'xa-quote');
      q.appendChild(mk('b', null, m.quote.s || ''));
      q.appendChild(mk('span', null, m.quote.x || ''));
      b.appendChild(q);
    }
    const text = mk('div', 'xa-format');
    text.innerHTML = formatMessageText(m.text || '');
    b.appendChild(text);
    if (m.viewOnce) b.appendChild(mk('div', 'xa-sysline', m.viewed ? 'Opened' : 'View once message'));
    if (m.linkPreview) b.appendChild(linkPreviewCard(m.linkPreview));
    if (m.expiresAt) b.appendChild(mk('div', 'xa-expiry', m.expiresAt < Date.now() ? 'Expired' : 'Disappears ' + fmtDate(m.expiresAt)));
    return b;
  }
  const b = originalBuildBubble(m);
  if (m.forwarded) {
    const f = mk('div', 'xa-forwarded', 'Forwarded');
    b.insertBefore(f, b.firstChild);
  }
  if (m.expiresAt) b.appendChild(mk('div', 'xa-expiry', 'Disappears ' + fmtDate(m.expiresAt)));
  return b;
};

/* ---------- chat list ---------- */
function sortedChats() {
  let list = state.chats.slice();
  list = list.filter(c => {
    const sc = c.settings || {};
    if (sc.hidden && !XA.showHidden) return false;
    if (sc.archived && !S.showArchived && XA.filter !== 'archived') return false;
    if (XA.filter === 'unread' && !(c.unread > 0)) return false;
    if (XA.filter === 'favourites' && !(sc.favourite || c.favourite)) return false;
    if (XA.filter === 'groups' && !c.group) return false;
    if (XA.filter === 'archived' && !sc.archived) return false;
    if (XA.filter.indexOf('folder:') === 0 && c.folder !== XA.filter.slice(7)) return false;
    return true;
  });
  const sort = S.sort;
  list.sort((a, b) => {
    if (sort === 'name') return String(a.title || a.code).localeCompare(String(b.title || b.code));
    if (sort === 'unread') return (b.unread || 0) - (a.unread || 0) || lastTime(b) - lastTime(a);
    if (sort === 'favourites') return ((b.settings && b.settings.favourite) ? 1 : 0) - ((a.settings && a.settings.favourite) ? 1 : 0) || lastTime(b) - lastTime(a);
    return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || lastTime(b) - lastTime(a);
  });
  return list;
}
function chatListRow(c) {
  const sc = c.settings || {};
  const last = c.messages[c.messages.length - 1];
  const li = mk('li', 'list-item' + (c.code === state.activeCode ? ' active' : ''));
  li.dataset.code = c.code;
  const avatar = mk('div', 'item-avatar');
  if (c.photo) { const img = mk('img'); img.src = safeUrl(c.photo); img.alt = ''; img.style.cssText = 'width:100%;height:100%;border-radius:50%;object-fit:cover'; avatar.appendChild(img); }
  else avatar.textContent = avatarText(c.title || c.code);
  if (c.own) avatar.appendChild(mk('span', 'online-dot'));
  const main = mk('div', 'item-main');
  const title = mk('div', 'item-title');
  title.appendChild(document.createTextNode(c.title || c.code));
  if (c.pinned) title.appendChild(mk('span', 'pin-ico', 'PIN'));
  if (sc.favourite) title.appendChild(mk('span', 'pin-ico', 'FAV'));
  if (sc.muted) title.appendChild(mk('span', 'pin-ico', 'MUTE'));
  const preview = mk('div', 'item-preview', last ? ((last.mine ? 'You, ' : '') + snippet(last)) : (c.draft ? 'Draft, ' + c.draft : 'No messages yet'));
  main.append(title, preview);
  const side = mk('div', 'item-side');
  side.appendChild(mk('span', 'item-time', last ? formatTime(last.time) : ''));
  if (c.unread) side.appendChild(mk('span', 'unread-badge', String(c.unread)));
  const dots = mk('button', 'dots-btn', '\u22EE');
  dots.title = 'Options';
  dots.setAttribute('aria-label', 'Chat options');
  li.append(avatar, main, side, dots);
  const dd = mk('div', 'dropdown');
  const opt = (label, fn, cls) => {
    const b = mk('button', cls || null, label);
    b.addEventListener('click', e => { e.stopPropagation(); dd.classList.remove('show'); fn(); });
    return b;
  };
  dd.appendChild(opt(c.pinned ? 'Unpin' : 'Pin', () => { c.pinned = !c.pinned; saveChats(); renderChatList(); }));
  dd.appendChild(opt(c.unread ? 'Mark read' : 'Mark unread', () => {
    c.unread = c.unread ? 0 : 1;
    saveChats(); renderChatList();
    toast(c.unread ? 'Marked unread' : 'Marked read');
  }));
  dd.appendChild(opt(sc.favourite ? 'Remove favourite' : 'Favourite', () => { sc.favourite = !sc.favourite; saveChats(); renderChatList(); }));
  dd.appendChild(opt(sc.archived ? 'Unarchive' : 'Archive', () => { sc.archived = !sc.archived; saveChats(); renderChatList(); toast(sc.archived ? 'Archived' : 'Restored'); }));
  dd.appendChild(opt(sc.muted ? 'Unmute' : 'Mute', () => { sc.muted = !sc.muted; saveChats(); renderChatList(); toast(sc.muted ? 'Muted' : 'Unmuted'); }));
  dd.appendChild(opt('Chat info', () => openChatInfo(c)));
  if (c.own) dd.appendChild(opt('Copy code', () => copyText(c.code, 'Code copied')));
  else dd.appendChild(opt('Delete chat', () => {
    uiConfirm('The conversation is removed from this device. Messages already delivered to the server are not deleted.', { title: 'Delete this chat?', ok: 'Delete', danger: true }).then(ok => {
      if (!ok) return;
      state.chats = state.chats.filter(x => x.code !== c.code);
      const next = (state.chats[0] || {}).code || null;
      if (state.activeCode === c.code) state.activeCode = next;
      saveChats(); renderChatList();
      if (next) openChatByCode(next); else renderMessages();
    });
  }, 'delete-opt'));
  li.appendChild(dd);
  dots.addEventListener('click', e => {
    e.stopPropagation();
    const open = dd.classList.contains('show');
    QA('.dropdown.show').forEach(d => d.classList.remove('show'));
    if (!open) dd.classList.add('show');
  });
  li.addEventListener('click', () => { if (!dd.classList.contains('show')) openChatByCode(c.code); });
  li.addEventListener('contextmenu', e => {
    e.preventDefault();
    QA('.dropdown.show').forEach(d => d.classList.remove('show'));
    dd.classList.add('show');
  });
  return li;
}
function renderChatListPro() {
  const totalUnread = state.chats.reduce((n, c) => n + (c.code === state.activeCode ? 0 : (c.unread || 0)), 0);
  document.title = (totalUnread ? '(' + totalUnread + ') ' : '') + 'ntfy Chat';
  const list = $('chatList');
  if (!list) return;
  list.innerHTML = '';
  const q = state.search.trim().toLowerCase();
  if (q) {
    let hits = 0;
    state.chats.forEach(c => {
      (c.messages || []).forEach(m => {
        const hay = ((m.text || '') + ' ' + (m.sender || '') + ' ' + (m.fileName || '')).toLowerCase();
        if (hay.includes(q)) {
          hits++;
          const row = mk('li', 'search-result');
          row.appendChild(mk('div', 'sr-title', (c.title || c.code) + ', ' + (m.sender || '')));
          row.appendChild(mk('div', 'sr-text', snippet(m)));
          row.addEventListener('click', () => { state.search = ''; $('searchInput').value = ''; openChatByCode(c.code); });
          list.appendChild(row);
        }
      });
    });
    if (!hits) list.appendChild(mk('div', 'empty-note', 'No matches'));
    return;
  }
  const chats = sortedChats();
  if (!chats.length) list.appendChild(mk('div', 'empty-note', 'No conversations in this view'));
  chats.forEach(c => list.appendChild(chatListRow(c)));
  syncChatFilterChips();
}
window.renderChatList = renderChatListPro;

function buildChatFilters() {
  const sidebar = $('sidebar');
  if (!sidebar || Q('#xaChatFilters')) return;
  const wrap = mk('div');
  wrap.id = 'xaChatFilters';
  wrap.style.cssText = 'padding:0 12px 6px';
  const row = mk('div', 'xa-folders');
  const defs = [['all', 'All'], ['unread', 'Unread'], ['favourites', 'Favourites'], ['groups', 'Groups'], ['archived', 'Archived']];
  defs.forEach(d => {
    const b = mk('button', 'xa-chip' + (XA.filter === d[0] ? ' on' : ''), d[1]);
    b.type = 'button';
    b.dataset.filter = d[0];
    b.addEventListener('click', () => { XA.filter = d[0]; renderChatList(); });
    row.appendChild(b);
  });
  S.folders.forEach(f => {
    if (f.id === 'all') return;
    const b = mk('button', 'xa-chip', f.name);
    b.type = 'button';
    b.dataset.filter = 'folder:' + f.id;
    b.addEventListener('click', () => { XA.filter = 'folder:' + f.id; renderChatList(); });
    row.appendChild(b);
  });
  wrap.appendChild(row);
  const search = sidebar.querySelector('.search-container');
  if (search && search.nextSibling) sidebar.insertBefore(wrap, search.nextSibling);
  else sidebar.insertBefore(wrap, $('chatList'));
}
function syncChatFilterChips() {
  QA('#xaChatFilters .xa-chip').forEach(b => b.classList.toggle('on', b.dataset.filter === XA.filter));
}

/* ---------- chat info page ---------- */
function openChatInfo(chat, tab) {
  if (!chat) chat = currentChatOrToast();
  if (!chat) return;
  const sc = chatSettings(chat);
  openPage(chat.title || chat.code, body => {
    const wrap = mk('div', 'xa-wrap');
    const head = card();
    const top = mk('div', 'xa-row');
    const av = mk('div', 'xa-avatar lg brand');
    if (chat.photo) { const img = mk('img'); img.src = safeUrl(chat.photo); img.alt = ''; av.appendChild(img); }
    else av.textContent = avatarText(chat.title || chat.code);
    top.appendChild(av);
    const hm = mk('div', 'xa-row-main');
    hm.appendChild(mk('b', null, chat.title || chat.code));
    hm.appendChild(mk('span', null, (chat.group ? 'Group, ' : 'Chat, ') + chat.code));
    top.appendChild(hm);
    head.appendChild(top);
    if (chat.group) {
      const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*'; f.hidden = true;
      f.addEventListener('change', async e => {
        const file = e.target.files[0]; e.target.value = '';
        if (!file) return;
        try { const du = await fileToDataUrl(file); const p = await processImageSource(du, 320, 0.8); chat.photo = p.dataUrl; saveChats(); renderChatList(); openChatInfo(chat); }
        catch(_) { toast('Could not read that photo'); }
      });
      head.append(f, actionsRow([
        pageBtn('Change photo', 'camera', () => f.click(), 'sm'),
        pageBtn('Rename', 'edit', async () => {
          const n = await uiPrompt('Chat name.', chat.title || chat.code, { title: 'Rename', ok: 'Save' });
          if (n == null) return;
          chat.title = String(n).trim() || chat.code;
          saveChats(); renderChatList(); openChatInfo(chat);
        }, 'sm'),
        pageBtn('Export', 'download', () => exportChat(chat), 'sm')
      ]));
      head.appendChild(inputRow('Group description', chat.description || '', v => { chat.description = v; saveChats(); }, 'text', 'What is this group about'));
    } else {
      head.appendChild(actionsRow([
        pageBtn('Voice call', 'phone', () => { openChatByCode(chat.code); startCall('audio'); }, 'sm'),
        pageBtn('Video call', 'video', () => { openChatByCode(chat.code); startCall('video'); }, 'sm'),
        pageBtn('Export', 'download', () => exportChat(chat), 'sm')
      ]));
    }
    wrap.appendChild(head);

    const notify = card('Notifications', 'Mute this chat or choose how it announces messages.');
    notify.appendChild(toggleRow('Mute', 'Stop sounds and notifications for this chat.', !!sc.muted, v => { sc.muted = v; saveChats(); renderChatList(); }));
    notify.appendChild(selectRow('Mute duration', 'Mute for a while even when the mute switch is off.', String(sc.muteUntil && sc.muteUntil > Date.now() ? sc.muteUntil : 0), [['0', 'No timed mute'], ['3600000', 'One hour'], ['28800000', 'Eight hours'], ['604800000', 'One week']], v => {
      const until = Number(v) ? Date.now() + Number(v) : 0;
      sc.muteUntil = until;
      saveChats(); toast(until ? 'Muted until ' + fmtDate(until) : 'Timed mute removed');
    }));
    notify.appendChild(selectRow('Announce', 'Which messages should notify you.', sc.notify || 'all', [['all', 'All messages'], ['mentions', 'Mentions only'], ['none', 'Nothing']], v => { sc.notify = v; saveChats(); }));
    notify.appendChild(selectRow('Tone', 'Sound used for this chat.', sc.tone || 'default', [['default', 'Default'], ['chime', 'Chime'], ['drop', 'Drop'], ['pulse', 'Pulse'], ['silent', 'Silent']], v => { sc.tone = v; saveChats(); }));
    wrap.appendChild(notify);

    const priv = card('Privacy', 'Disappearing messages, lock and hidden chats.');
    const ttl = Number(sc.ttl) || 0;
    priv.appendChild(selectRow('Disappearing messages', 'New messages disappear from this app after the timer.', String(ttl), [['0', 'Off'], ['86400000', '24 hours'], ['604800000', '7 days'], ['7776000000', '90 days']], v => setChatTtl(chat, Number(v))));
    priv.appendChild(row('Chat lock', 'Ask for the passcode when opening this chat.', switchEl(!!sc.locked, async v => {
      if (v && !S.lockHash) { toast('Set a chat lock passcode in Privacy first'); return; }
      sc.locked = v; saveChats();
    })));
    priv.appendChild(row('Hidden chat', 'Keep this chat out of the main list.', switchEl(!!sc.hidden, v => { sc.hidden = v; saveChats(); renderChatList(); toast(v ? 'Chat hidden' : 'Chat visible'); })));
    if (!chat.own) {
      priv.appendChild(row('Block contact', 'Stop announcements and prevent new messages.', switchEl(isBlocked(chat), v => {
        if (v) { if (!S.blocked.includes(chat.code)) S.blocked.push(chat.code); }
        else S.blocked = S.blocked.filter(x => x !== chat.code);
        sc.blocked = v;
        saveChats(); saveSettings(); renderChatList(); toast(v ? 'Contact blocked' : 'Contact unblocked');
      })));
      priv.appendChild(row('Report contact', 'Record a local report for this conversation.', pageBtn('Report', 'shield', async () => {
        const reason = await uiPrompt('What is the problem?', '', { title: 'Report contact', ok: 'Report', placeholder: 'Reason' });
        if (reason == null) return;
        S.reports.push({ code: chat.code, title: chat.title, reason: String(reason).slice(0, 300), at: Date.now() });
        saveSettings();
        sendControl(chat.code, { t: 'report', r: String(reason).slice(0, 200) }, true);
        toast('Report saved on this device');
      }, 'sm danger')));
    }
    wrap.appendChild(priv);

    const look = card('Appearance', 'Wallpaper and colour for this chat.');
    const walls = mk('div', 'xa-chips');
    [['Default', ''], ['Indigo', 'linear-gradient(135deg,#312e81,#1e1b4b)'], ['Green', 'linear-gradient(135deg,#064e3b,#022c22)'], ['Plum', 'linear-gradient(135deg,#701a75,#4a044e)'], ['Amber', 'linear-gradient(135deg,#78350f,#451a03)'], ['Blue', 'linear-gradient(135deg,#0c4a6e,#082f49)']].forEach(x => {
      walls.appendChild(chip(x[0], (sc.wallpaper || '') === x[1], () => { sc.wallpaper = x[1]; saveChats(); applyChatWallpaper(chat); openChatInfo(chat); }));
    });
    look.appendChild(mk('div', 'xa-row-main')).appendChild(mk('b', null, 'Wallpaper'));
    look.appendChild(walls);
    const colors = mk('div', 'xa-chips');
    ['#1a73e8', '#28a645', '#8e44ad', '#e53935', '#f39c12', '#00bcd4'].forEach(col => {
      const b = mk('button', 'xa-chip');
      b.style.background = col; b.style.width = '28px'; b.style.height = '28px'; b.style.padding = '0';
      b.title = col;
      b.addEventListener('click', () => { sc.color = col; saveChats(); openChatInfo(chat); });
      colors.appendChild(b);
    });
    look.appendChild(mk('div', 'xa-row-main')).appendChild(mk('b', null, 'Chat colour'));
    look.appendChild(colors);
    wrap.appendChild(look);

    if (S.business.enabled) {
      const labels = [['', 'None']].concat((S.business.labels || []).map(x => [x, x]));
      wrap.appendChild(selectRow('Customer label', 'Business label for this conversation.', chat.customerLabel || '', labels, v => { chat.customerLabel = v; saveChats(); }));
    }

    if ((chat.scheduled || []).length) {
      const sch = card('Scheduled messages', 'These send while the app is open.');
      chat.scheduled.forEach((s, i) => {
        const r = mk('div', 'xa-row');
        const m = mk('div', 'xa-row-main');
        m.appendChild(mk('b', null, s.text));
        m.appendChild(mk('span', null, 'Sends ' + fmtDate(s.at)));
        r.appendChild(m);
        r.appendChild(pageBtn('Cancel', null, () => { chat.scheduled.splice(i, 1); saveChats(); openChatInfo(chat); }, 'sm danger'));
        sch.appendChild(r);
      });
      wrap.appendChild(sch);
    }

    if (chat.group) {
      wrap.appendChild(groupInfoCard(chat));
    }
    body.appendChild(wrap);
  });
}
function applyChatWallpaper(chat) {
  const sc = chatSettings(chat);
  const box = $('contentBox');
  if (!box) return;
  const wall = safeCssImage(sc.wallpaper);
  if (wall) { box.style.backgroundImage = wall; box.style.backgroundSize = 'cover'; }
  else applyWallpaper();
}
function setChatTtl(chat, ms) {
  chatSettings(chat).ttl = ms;
  chat.ttl = ms;
  if (ms) sendControl(chat.code, { t: 'ttl', ms }, false);
  saveChats(); toast(ms ? 'Disappearing messages on' : 'Disappearing messages off');
}

function groupInfoCard(chat) {
  const c = card('Group', 'Members, admins and invitations.');
  const sc = chatSettings(chat);
  const members = Array.isArray(chat.members) ? chat.members : [];
  c.appendChild(row('Members', members.length + ' selected on this device', pageBtn('Invite', 'plus', () => openInviteGroup(chat), 'sm')));
  c.appendChild(row('Announcement mode', 'Only admins can send messages.', switchEl(!!(chat.permissions && chat.permissions.send === 'admins'), v => {
    chat.permissions = chat.permissions || {};
    chat.permissions.send = v ? 'admins' : 'all';
    chat.announce = v;
    saveChats(); toast(v ? 'Announcement mode on' : 'Announcement mode off');
  })));
  c.appendChild(row('Group invite link', chat.groupKey ? 'Carries the group key, so only the people you send it to can read the group.' : 'Anyone who opens this can read and post to the group.', actionsRow([
    pageBtn('Copy', 'copy', () => copyText(groupInviteLink(chat), 'Invite link copied'), 'sm'),
    pageBtn('QR code', 'search', () => openQr(chat.code), 'sm')
  ])));
  c.appendChild(groupEncryptionCard(chat));

  const search = document.createElement('input');
  search.className = 'xa-input';
  search.placeholder = 'Search members';
  const list = mk('div', 'xa-list');
  function paint(filter) {
    list.innerHTML = '';
    members.filter(n => !filter || (memberName(n) + ' ' + n).toLowerCase().includes(filter.toLowerCase())).forEach(num => {
      const r = mk('div', 'xa-item');
      const av = mk('div', 'xa-avatar sm', avatarText(memberName(num)));
      const m = mk('div', 'xa-item-main');
      m.appendChild(mk('b', null, memberName(num)));
      m.appendChild(mk('span', null, num));
      r.append(av, m);
      const isAd = isAdmin(chat, memberName(num));
      r.appendChild(mk('span', 'xa-badge ' + (isAd ? 'ok' : ''), isAd ? 'Admin' : 'Member'));
      if (!isAd) r.appendChild(pageBtn('Make admin', null, () => {
        chat.admins = chat.admins || [];
        if (!chat.admins.includes(memberName(num))) chat.admins.push(memberName(num));
        saveChats(); openChatInfo(chat);
      }, 'sm'));
      else r.appendChild(pageBtn('Remove admin', null, () => {
        chat.admins = (chat.admins || []).filter(x => x !== memberName(num));
        saveChats(); openChatInfo(chat);
      }, 'sm'));
      r.appendChild(pageBtn('Remove', null, () => {
        chat.members = members.filter(x => x !== num);
        saveChats(); openChatInfo(chat);
      }, 'sm danger'));
      list.appendChild(r);
    });
    if (!list.children.length) list.appendChild(mk('p', 'xa-hint', 'No members match that search.'));
  }
  paint('');
  search.addEventListener('input', () => paint(search.value));
  c.append(search, list);
  const pending = chat.joinRequests || [];
  if (pending.length) {
    const p = card('Join requests', 'People waiting to join this group.');
    pending.forEach((req, i) => {
      const r = mk('div', 'xa-row');
      const m = mk('div', 'xa-row-main');
      m.appendChild(mk('b', null, req.name || req.code));
      m.appendChild(mk('span', null, 'Requested ' + fmtDate(req.at)));
      r.appendChild(m);
      r.appendChild(pageBtn('Approve', 'check', () => {
        chat.members = chat.members || [];
        if (!chat.members.includes(req.code || req.name)) chat.members.push(req.code || req.name);
        chat.joinRequests.splice(i, 1);
        saveChats(); openChatInfo(chat); toast('Member approved');
      }, 'sm primary'));
      r.appendChild(pageBtn('Deny', null, () => { chat.joinRequests.splice(i, 1); saveChats(); openChatInfo(chat); }, 'sm danger'));
      p.appendChild(r);
    });
    c.appendChild(p);
  }
  c.appendChild(actionsRow([
    pageBtn('Create poll', 'chat', () => createPoll(chat), 'sm'),
    pageBtn('Create event', 'calendar', () => createEvent(chat), 'sm'),
    pageBtn('Transfer ownership', 'user', async () => {
      const n = await uiPrompt('Name of the new owner.', state.name, { title: 'Transfer ownership', ok: 'Transfer' });
      if (!n) return;
      chat.owner = String(n).trim();
      saveChats(); toast('Ownership transferred to ' + chat.owner);
    }, 'sm'),
    pageBtn('Leave group', 'trash', async () => {
      const ok = await uiConfirm('The group will be removed from this device.', { title: 'Leave group?', ok: 'Leave', danger: true });
      if (!ok) return;
      state.chats = state.chats.filter(x => x.code !== chat.code);
      saveChats(); closePage(); renderChatList(); renderMessages();
    }, 'sm danger')
  ]));
  return c;
}
/* groupInviteLink lives in messages.js, where group creation and joining are. */
function groupEncryptionCard(chat) {
  const key = chat.groupKey && typeof normalizeGroupKey === 'function' ? normalizeGroupKey(chat.groupKey) : '';
  const c = card('Encryption', key
    ? 'New messages are sealed with the group key before they reach ntfy.'
    : 'The group topic is readable by anyone who knows its number until you turn this on.');
  if (key) {
    c.appendChild(row('Status', 'Text, photos, voice notes, locations, polls and edits are sealed. The ntfy server sees ciphertext and timing only.', mk('span', 'xa-badge ok', 'E2E')));
    const fp = mk('b', null, 'Checking key…');
    c.appendChild(row('Key fingerprint', 'Compare this with another member to be sure you both hold the same key.', fp));
    if (typeof groupFingerprint === 'function') groupFingerprint(chat).then(v => { fp.textContent = v || 'Key could not be read'; });
    c.appendChild(actionsRow([
      pageBtn('Copy key', 'copy', () => copyText(key, 'Group key copied'), 'sm'),
      pageBtn('Copy invite link', 'copy', () => copyText(groupInviteLink(chat), 'Encrypted invite link copied'), 'sm'),
      pageBtn('Replace key', 'trash', async () => {
        const ok = await uiConfirm('A new key is generated. Messages sent from now on need the new invite link; anything already delivered stays readable here.', { title: 'Replace the group key?', ok: 'Replace', danger: true });
        if (!ok) return;
        chat.groupKey = newGroupKey();
        delete chat.sealed;
        clearGroupKeyCache(chat.code);
        saveChats(); renderChatList(); openChatInfo(chat);
        toast('New group key. Share the new invite link.');
      }, 'sm danger')
    ]));
  } else {
    c.appendChild(row('Status', 'Off. Anyone with the group number can read and post, and every invitation link is interchangeable.', mk('span', 'xa-badge', 'GROUP')));
    if (chat.sealed) c.appendChild(mk('p', 'xa-hint', 'Messages on this topic arrived sealed with a key this device does not have. Ask a member for the invite link, or paste the key below.'));
    c.appendChild(actionsRow([
      pageBtn('Turn on encryption', 'shield', async () => {
        const ok = await uiConfirm('A random key is created on this device and put in the invite link. Everyone needs that new link, and anyone holding only the number will see ciphertext. Messages already sent stay as they are.', { title: 'Turn on group encryption?', ok: 'Turn on' });
        if (!ok) return;
        chat.groupKey = newGroupKey();
        delete chat.sealed;
        clearGroupKeyCache(chat.code);
        saveChats(); renderChatList(); openChatInfo(chat);
        toast('Group encrypted. Share the new invite link.');
      }, 'sm primary'),
      pageBtn('Paste a key', 'copy', async () => {
        const v = await uiPrompt('Paste the group key a member sent you. It is 44 characters, and it is also the part of an encrypted invite link after key=.', '', { title: 'Group key', ok: 'Save' });
        if (v == null) return;
        const k = normalizeGroupKey(v);
        if (!k) { toast('That is not a valid group key'); return; }
        chat.groupKey = k;
        delete chat.sealed;
        clearGroupKeyCache(chat.code);
        saveChats(); renderChatList(); openChatInfo(chat);
        toast('Group key saved');
      }, 'sm')
    ]));
  }
  return c;
}
function openInviteGroup(chat) {
  const sheet = modalSheet('Invite to ' + (chat.title || 'group'));
  const line = mk('div', 'xa-search-line');
  line.innerHTML = ic('search', 16);
  const input = document.createElement('input');
  input.placeholder = 'Search contacts';
  const list = mk('div', 'xa-sheet-list');
  line.appendChild(input);
  function paint(q) {
    list.innerHTML = '';
    state.contacts.filter(c => !q || (c.name + ' ' + c.number).toLowerCase().includes(q.toLowerCase())).forEach(c => {
      const b = mk('button', 'xa-menu-item');
      b.innerHTML = ic('user', 17);
      b.appendChild(mk('span', null, c.name + ', ' + c.number));
      b.addEventListener('click', () => {
        chat.members = chat.members || [];
        if (!chat.members.includes(c.number)) chat.members.push(c.number);
        saveChats();
        sendControl(chat.code, { t: 'ginvite', g: chat.title, from: state.name }, true);
        toast(c.name + ' added to the group');
        closeSheet();
        openChatInfo(chat);
      });
      list.appendChild(b);
    });
    if (!list.children.length) list.appendChild(mk('p', 'xa-hint', 'No contacts match.'));
  }
  paint('');
  input.addEventListener('input', () => paint(input.value));
  sheet.body.append(line, list, actionsRow([pageBtn('Copy invite link', 'copy', () => copyText(groupInviteLink(chat), 'Invite link copied'), 'sm')]));
}

/* ---------- sheet helpers ---------- */
let sheetEl = null;
function modalSheet(title) {
  if (!sheetEl) {
    sheetEl = mk('div', 'modal');
    sheetEl.id = 'xaSheet';
    const content = mk('div', 'modal-content xa-sheet-card');
    sheetEl.appendChild(content);
    document.body.appendChild(sheetEl);
    sheetEl.addEventListener('click', e => { if (e.target === sheetEl) closeSheet(); });
  }
  const content = sheetEl.querySelector('.modal-content');
  content.innerHTML = '';
  const head = mk('div', 'xa-sheet-head');
  head.appendChild(mk('h3', null, title));
  head.appendChild(iconBtn('Close', 'close', closeSheet));
  const body = mk('div');
  content.append(head, body);
  sheetEl.classList.add('show');
  sheetEl.setAttribute('aria-hidden', 'false');
  return { el: sheetEl, body, close: closeSheet };
}
function closeSheet() {
  if (sheetEl) sheetEl.classList.remove('show');
}

/* ---------- message menu ---------- */
function msgMenuButton(label, iconName, fn, danger, hint) {
  const b = mk('button', 'xa-menu-item' + (danger ? ' danger' : ''));
  b.type = 'button';
  b.innerHTML = ic(iconName, 17);
  b.appendChild(mk('span', null, label));
  if (hint) b.appendChild(mk('small', null, hint));
  b.addEventListener('click', () => { closeModal('msgMenuModal'); fn(); });
  return b;
}
window.openMsgMenu = function(m) {
  XA.menuMsg = m;
  const dlg = $('msgMenuModal');
  if (!dlg) return;
  let content = dlg.querySelector('.modal-content');
  if (!content) { content = mk('div', 'modal-content xa-sheet-card'); dlg.appendChild(content); }
  content.innerHTML = '';
  const reactRow = mk('div', 'sheet-head');
  QUICK_REACT.forEach(e => {
    const b = mk('button', null, e);
    b.addEventListener('click', () => { myReactionToggle(m, e); closeModal('msgMenuModal'); });
    reactRow.appendChild(b);
  });
  content.appendChild(reactRow);
  const list = mk('div', 'xa-sheet-list');
  list.appendChild(msgMenuButton('Reply', 'reply', () => startReply(m)));
  list.appendChild(msgMenuButton('Copy', 'copy', () => copyText(m.text || snippet(m), 'Copied')));
  list.appendChild(msgMenuButton('Forward', 'forward', () => openForwardPicker(m)));
  if (m.mine && m.kind === 'text' && !m.locked) list.appendChild(msgMenuButton('Edit', 'edit', () => startEdit(m)));
  list.appendChild(msgMenuButton(m.starred ? 'Remove star' : 'Star message', 'star', () => toggleStar(m)));
  list.appendChild(msgMenuButton(m.pinned ? 'Unpin message' : 'Pin message', 'pin', () => togglePin(m)));
  list.appendChild(msgMenuButton('Select messages', 'select', () => beginSelection(m)));
  list.appendChild(msgMenuButton('Message info', 'info', () => showMessageInfo(m)));
  list.appendChild(msgMenuButton('Remind me', 'bell', () => remindMessage(m)));
  if (m.kind === 'image' || m.kind === 'audio' || m.kind === 'file') {
    list.appendChild(msgMenuButton('Save media', 'download', () => {
      if (m.dataUrl) downloadUrl(m.dataUrl, m.fileName || 'media');
      else if (m.attachUrl) downloadUrl(m.attachUrl, m.fileName || 'media');
      else toast('Media is no longer available');
    }));
  }
  list.appendChild(msgMenuButton('Delete message', 'trash', () => confirmDelete(m), true));
  content.appendChild(list);
  const cancel = mk('button', 'xa-btn ghost');
  cancel.style.width = '100%';
  cancel.style.marginTop = '10px';
  cancel.textContent = 'Cancel';
  cancel.addEventListener('click', () => closeModal('msgMenuModal'));
  content.appendChild(cancel);
  openModal('msgMenuModal');
};
function toggleStar(m) {
  m.starred = !m.starred;
  saveChats(); renderMessages();
  toast(m.starred ? 'Message starred' : 'Star removed');
  if (m.starred) {
    const chat = curChat();
    if (chat && m.eventId) sendControl(chat.code, { t: 'star', id: m.eventId }, true);
  }
}
function showMessageInfo(m) {
  const chat = curChat();
  const sheet = modalSheet('Message info');
  const rows = [
    ['Sender', m.sender || (m.mine ? 'You' : 'Remote')],
    ['Sent', fmtDate(m.time)],
    ['Delivered', m.eventId ? 'Yes, ' + fmtDate(Math.max(m.time, (chat && chat.since) || m.time)) : 'Waiting'],
    ['Read', m.read ? 'Read by the other side' : 'Not read yet'],
    ['Encryption', m.enc ? 'End to end encrypted' : m.locked ? 'Vault Lock passcode' : 'Topic only'],
    ['Type', m.kind || 'text'],
    ['Expires', m.expiresAt ? fmtDate(m.expiresAt) : 'Never'],
    ['Message id', m.id]
  ];
  rows.forEach(r => {
    const rowEl = mk('div', 'xa-row');
    const mm = mk('div', 'xa-row-main');
    mm.appendChild(mk('b', null, r[0]));
    mm.appendChild(mk('span', null, r[1]));
    rowEl.appendChild(mm);
    sheet.body.appendChild(rowEl);
  });
}
async function remindMessage(m) {
  const sheet = modalSheet('Remind me');
  [['In one hour', 3600000], ['In three hours', 10800000], ['Tomorrow', 86400000], ['Next week', 604800000]].forEach(x => {
    const b = mk('button', 'xa-menu-item');
    b.innerHTML = ic('bell', 17);
    b.appendChild(mk('span', null, x[0]));
    b.addEventListener('click', () => {
      S.reminders.push({ at: Date.now() + x[1], text: snippet(m), code: state.activeCode, id: m.id });
      saveSettings();
      closeSheet();
      toast('Reminder set for ' + x[0].toLowerCase());
    });
    sheet.body.appendChild(b);
  });
}
function beginSelection(m) {
  XA.selecting = true;
  XA.selection.clear();
  if (m) XA.selection.add(m.id);
  renderMessages();
  toast('Tap messages to select');
}
function endSelection() {
  XA.selecting = false;
  XA.selection.clear();
  const bar = Q('#xaSelectBar');
  if (bar) bar.classList.remove('show');
  renderMessages();
}
function selectedMessages() {
  const chat = curChat();
  if (!chat) return [];
  return (chat.messages || []).filter(m => XA.selection.has(m.id));
}
async function bulkDelete() {
  const chat = curChat();
  if (!chat) return;
  const msgs = selectedMessages();
  if (!msgs.length) return;
  const ok = await uiConfirm('Delete ' + msgs.length + ' selected messages?', { title: 'Delete messages', ok: 'Delete', danger: true });
  if (!ok) return;
  msgs.forEach(m => {
    if (m.mine && m.eventId) sendControl(chat.code, { t: 'd', id: m.eventId });
    chat.messages = chat.messages.filter(x => x.id !== m.id);
  });
  saveChats(); endSelection();
}
function bulkStar() {
  selectedMessages().forEach(m => { m.starred = true; });
  saveChats(); endSelection(); toast('Messages starred');
}
function bulkCopy() {
  const text = selectedMessages().map(m => (m.sender || '') + ': ' + (m.text || snippet(m))).join('\n');
  copyText(text, 'Selected messages copied');
  endSelection();
}
function bulkForward() {
  const msgs = selectedMessages();
  if (!msgs.length) return;
  const sheet = modalSheet('Forward ' + msgs.length + ' messages');
  state.chats.filter(c => c.code !== state.activeCode).forEach(c => {
    const b = mk('button', 'xa-menu-item');
    b.innerHTML = ic('forward', 17);
    b.appendChild(mk('span', null, c.title || c.code));
    b.addEventListener('click', async () => {
      closeSheet();
      for (const m of msgs) await forwardMessage(m, c);
      endSelection();
      toast('Forwarded to ' + (c.title || c.code));
    });
    sheet.body.appendChild(b);
  });
  if (!sheet.body.children.length) sheet.body.appendChild(mk('p', 'xa-hint', 'No other chats to forward to.'));
}
async function forwardMessage(m, target) {
  if (!target) return;
  const msg = {
    id: newId(), text: m.text || '', sender: state.name, time: Date.now(), mine: true,
    status: 'sending', kind: m.kind === 'text' ? 'text' : m.kind, forwarded: true, forwardedFrom: m.sender
  };
  if (m.kind !== 'text') {
    msg.kind = 'text';
    msg.text = (m.fileName ? m.fileName + ', ' : '') + (m.text || snippet(m));
    msg.forwarded = true;
  }
  target.messages.push(msg);
  saveChats();
  await sendTextPayload(target, state.name, msg.text, null, msg);
  if (m.linkPreview) sendControl(target.code, { t: 'lp', id: msg.eventId, p: m.linkPreview }, true);
}
function openForwardPicker(m) {
  const sheet = modalSheet('Forward message');
  state.chats.filter(c => c.code !== state.activeCode).forEach(c => {
    const b = mk('button', 'xa-menu-item');
    b.innerHTML = ic('chat', 17);
    b.appendChild(mk('span', null, c.title || c.code));
    b.addEventListener('click', async () => {
      closeSheet();
      await forwardMessage(m, c);
      toast('Forwarded to ' + (c.title || c.code));
    });
    sheet.body.appendChild(b);
  });
  if (!sheet.body.children.length) sheet.body.appendChild(mk('p', 'xa-hint', 'No other chats to forward to.'));
}

/* ---------- polls and events ---------- */
function createPoll(chat) {
  const sheet = modalSheet('Create poll');
  const q = document.createElement('input'); q.className = 'xa-input'; q.placeholder = 'Question';
  const opts = [];
  for (let i = 0; i < 4; i++) { const o = document.createElement('input'); o.className = 'xa-input'; o.placeholder = 'Option ' + (i + 1); opts.push(o); }
  sheet.body.append(q, ...opts);
  sheet.body.appendChild(pageBtn('Send poll', 'chat', async () => {
    const question = q.value.trim();
    const options = opts.map(o => o.value.trim()).filter(Boolean);
    if (!question || options.length < 2) { toast('Add a question and at least two options'); return; }
    const msg = {
      id: newId(), sender: state.name, time: Date.now(), mine: true, status: 'sending',
      kind: 'poll', text: question, poll: { q: question, options }, pollVotes: {}
    };
    chat.messages.push(msg);
    saveChats(); closeSheet(); renderMessages();
    await sendControlEx(chat.code, { t: 'poll', id: msg.id, q: question, o: options }, {});
    saveChats(); renderMessages();
  }, 'primary'));
  sheet.body.appendChild(pageBtn('Cancel', null, closeSheet, 'ghost'));
}
function votePoll(m, idx) {
  const chat = curChat();
  if (!chat) return;
  m.pollVotes = m.pollVotes || {};
  m.pollVotes[state.name] = idx;
  saveChats(); renderMessages();
  sendControl(chat.code, { t: 'pv', id: m.id, v: idx }, true);
}
function rsvpEvent(m) {
  const chat = curChat();
  if (!chat) return;
  m.rsvps = m.rsvps || [];
  const mine = m.rsvps.find(x => x.name === state.name);
  if (mine) mine.yes = !mine.yes;
  else m.rsvps.push({ name: state.name, yes: true });
  saveChats(); renderMessages();
  sendControl(chat.code, { t: 'rsvp', id: m.id, y: 1 }, true);
}
function createEvent(chat) {
  const sheet = modalSheet('Create event');
  const title = document.createElement('input'); title.className = 'xa-input'; title.placeholder = 'Event title';
  const when = document.createElement('input'); when.className = 'xa-input'; when.type = 'datetime-local';
  const place = document.createElement('input'); place.className = 'xa-input'; place.placeholder = 'Place or link';
  sheet.body.append(title, when, place);
  sheet.body.appendChild(pageBtn('Send event', 'calendar', async () => {
    if (!title.value.trim()) { toast('Add an event title'); return; }
    const msg = {
      id: newId(), sender: state.name, time: Date.now(), mine: true, status: 'sending',
      kind: 'event', text: title.value.trim(), event: { title: title.value.trim(), when: when.value, place: place.value }, rsvps: []
    };
    chat.messages.push(msg);
    saveChats(); closeSheet(); renderMessages();
    await sendControl(chat.code, { t: 'ev', id: msg.id, e: msg.event }, {});
    saveChats(); renderMessages();
  }, 'primary'));
}

/* ---------- message rendering decoration ---------- */
const originalRenderMessages = window.renderMessages;
window.renderMessages = function() {
  if (XA.inChatQuery) {
    const old = state.search;
    state.search = XA.inChatQuery;
    originalRenderMessages();
    state.search = old;
  } else {
    originalRenderMessages();
  }
  decorateMessages();
  updatePinBanner();
  updateSelectBar();
  const chat = curChat();
  if (chat) applyChatWallpaper(chat);
};
function decorateMessages() {
  const box = $('contentBox');
  if (!box) return;
  QA('.message', box).forEach(row => {
    row.classList.add('xa-msg');
    const m = (curChat() || { messages: [] }).messages.find(x => x.id === row.dataset.id);
    if (!m) return;
    row.classList.toggle('selected', XA.selection.has(m.id));
    if (XA.selecting) {
      row.style.cursor = 'pointer';
      if (!Q('.xa-msg-check', row) && XA.selection.has(m.id)) row.appendChild(mk('div', 'xa-msg-check', '1'));
      row.addEventListener('click', ev => {
        if (!XA.selecting) return;
        if (ev.target.closest('a,audio,button,video')) return;
        ev.preventDefault(); ev.stopPropagation();
        if (XA.selection.has(m.id)) XA.selection.delete(m.id); else XA.selection.add(m.id);
        row.classList.toggle('selected', XA.selection.has(m.id));
        updateSelectBar();
      }, { once: false });
    }
  });
  if (!box.dataset.xaDelegated) {
    box.dataset.xaDelegated = '1';
    box.addEventListener('click', e => {
      const sp = e.target.closest('.xa-spoiler');
      if (sp) { sp.classList.toggle('open'); return; }
    });
  }
}
function updateSelectBar() {
  const bar = Q('#xaSelectBar');
  if (!bar) return;
  bar.classList.toggle('show', XA.selecting);
  const count = Q('#xaSelCount');
  if (count) count.textContent = XA.selection.size + ' selected';
}
function updatePinBanner() {
  const box = $('contentBox');
  if (!box) return;
  const chat = curChat();
  let banner = Q('#xaPinBanner');
  const pinned = chat ? (chat.messages || []).filter(m => m.pinned).slice(-1)[0] : null;
  if (!pinned) { if (banner) banner.remove(); return; }
  if (!banner) {
    banner = mk('div', 'xa-pin-banner');
    banner.id = 'xaPinBanner';
    const b = mk('button', 'xa-pin-banner');
    banner = b;
    banner.id = 'xaPinBanner';
    banner.type = 'button';
    banner.style.cssText = 'display:flex;align-items:center;gap:8px;margin:0 16px 6px;padding:8px 12px;border-radius:10px;background:rgba(var(--primary-rgb),.1);border:1px solid rgba(var(--primary-rgb),.28);font-size:12.5px;color:var(--text);text-align:left;flex-shrink:0';
    const icon = mk('span'); icon.innerHTML = ic('pin', 14);
    banner.appendChild(icon);
    const txt = mk('span'); txt.id = 'xaPinText'; txt.style.cssText = 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
    banner.appendChild(txt);
    const close = mk('span', 'xa-badge', 'Pinned');
    banner.appendChild(close);
    banner.addEventListener('click', () => { openMsgMenu(pinned); });
    const main = box.parentNode;
    main.insertBefore(banner, box);
  }
  const txt = Q('#xaPinText', banner);
  if (txt) txt.textContent = (pinned.sender || '') + ', ' + (pinned.text || snippet(pinned));
}

/* ---------- composer and drafts ---------- */
function saveDraft(chat, value) {
  if (!chat) return;
  if (value && value.trim()) chat.draft = value;
  else delete chat.draft;
  clearTimeout(saveDraft._t);
  saveDraft._t = setTimeout(() => saveChats(), 500);
}
const originalOpenChat = window.openChat;
window.openChat = async function(code) {
  const c = chatOf(code);
  if (c && !XA.unlocked.has(code)) {
    const sc = chatSettings(c);
    if (sc.locked || sc.hidden) {
      if (!S.lockHash) { toast('This chat is locked but no passcode is set'); }
      else {
        const p = await askPasscode({ title: 'Chat locked', desc: 'Enter your passcode to open this chat.', ok: 'Open' });
        if (p == null) return;
        if (!(await checkPin(p))) { toast('Wrong passcode'); return; }
      }
      XA.unlocked.add(code);
    }
  }
  const prev = curChat();
  if (prev && $('messageInput')) saveDraft(prev, $('messageInput').value);
  originalOpenChat(code);
  if (c) {
    const input = $('messageInput');
    if (input) { input.value = c.draft || ''; autoResize(); }
    applyChatWallpaper(c);
    delete c.draft;
    saveChats();
  }
  XA.selection.clear();
  XA.selecting = false;
  updateSelectBar();
};

function buildComposerTools() {
  const container = Q('.input-container');
  if (!container || Q('#xaFmtBar')) return;
  const fmt = mk('div', 'xa-msg-tools');
  fmt.id = 'xaFmtBar';
  [['B', 'Bold', '*'], ['I', 'Italic', '_'], ['S', 'Strikethrough', '~'], ['{ }', 'Monospace', '`'], ['||', 'Spoiler', '||']].forEach(x => {
    const b = mk('button', 'xa-fmt', x[0]);
    b.type = 'button'; b.title = x[1]; b.setAttribute('aria-label', x[1]);
    b.addEventListener('click', () => wrapComposer(x[2]));
    fmt.appendChild(b);
  });
  fmt.appendChild(mk('span', 'spacer')).style.flex = '1';
  const sch = mk('button', 'xa-fmt');
  sch.type = 'button'; sch.title = 'Schedule message'; sch.innerHTML = ic('calendar', 15);
  sch.addEventListener('click', openScheduleSheet);
  const once = mk('button', 'xa-fmt');
  once.type = 'button'; once.id = 'xaViewOnceBtn'; once.title = 'View once photo'; once.innerHTML = ic('eye', 15);
  once.addEventListener('click', () => {
    XA.viewOnceArmed = !XA.viewOnceArmed;
    once.classList.toggle('on', XA.viewOnceArmed);
    toast(XA.viewOnceArmed ? 'Next photo is view once' : 'View once off');
  });
  const sticker = mk('button', 'xa-fmt');
  sticker.type = 'button'; sticker.title = 'Stickers and GIF'; sticker.innerHTML = ic('sticker', 15);
  sticker.addEventListener('click', () => openStickerPicker());
  const qr = mk('button', 'xa-fmt');
  qr.type = 'button'; qr.title = 'Quick replies'; qr.innerHTML = ic('chat', 15);
  qr.addEventListener('click', openQuickReplySheet);
  fmt.append(sch, once, sticker, qr);
  const tools = container.querySelector('.composer-tools');
  if (tools && tools.parentNode) tools.parentNode.insertBefore(fmt, tools);
  else container.insertBefore(fmt, container.firstChild);

  const bar = mk('div', 'xa-select-bar');
  bar.id = 'xaSelectBar';
  const count = mk('b', null, '0 selected');
  count.id = 'xaSelCount';
  bar.appendChild(count);
  bar.appendChild(pageBtn('Copy', 'copy', bulkCopy, 'sm'));
  bar.appendChild(pageBtn('Forward', 'forward', bulkForward, 'sm'));
  bar.appendChild(pageBtn('Star', 'star', bulkStar, 'sm'));
  bar.appendChild(pageBtn('Delete', 'trash', bulkDelete, 'sm danger'));
  bar.appendChild(pageBtn('Cancel', null, endSelection, 'sm ghost'));
  container.insertBefore(bar, container.firstChild);
}
function openQuickReplySheet() {
  const sheet = modalSheet('Quick replies');
  if (!S.quickReplies.length) sheet.body.appendChild(mk('p', 'xa-hint', 'No quick replies yet.'));
  S.quickReplies.forEach(q => {
    const b = mk('button', 'xa-menu-item');
    b.innerHTML = ic('chat', 17);
    b.appendChild(mk('span', null, q));
    b.addEventListener('click', () => { closeSheet(); insertTextComposer(q); });
    sheet.body.appendChild(b);
  });
  sheet.body.appendChild(pageBtn('Manage quick replies', 'settings', () => { closeSheet(); openQuickReplies(); }, 'sm'));
}
function openScheduleSheet() {
  const chat = currentChatOrToast();
  if (!chat) return;
  const sheet = modalSheet('Schedule message');
  const ta = document.createElement('textarea');
  ta.className = 'xa-textarea';
  ta.placeholder = 'Message to send later';
  ta.value = $('messageInput').value;
  const when = document.createElement('input');
  when.className = 'xa-input';
  when.type = 'datetime-local';
  const quick = mk('div', 'xa-chips');
  [['In one hour', 3600000], ['In three hours', 10800000], ['Tomorrow morning', 0]].forEach(x => {
    quick.appendChild(chip(x[0], false, () => {
      const d = new Date(Date.now() + (x[1] || 16 * 3600000));
      if (!x[1]) d.setDate(d.getDate() + 1);
      if (!x[1]) d.setHours(9, 0, 0, 0);
      when.value = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    }));
  });
  sheet.body.append(ta, quick, when);
  sheet.body.appendChild(pageBtn('Schedule', 'calendar', () => {
    const text = ta.value.trim();
    if (!text) { toast('Write a message first'); return; }
    if (!when.value) { toast('Pick a time'); return; }
    chat.scheduled = chat.scheduled || [];
    chat.scheduled.push({ id: 'sch' + Date.now(), text, at: new Date(when.value).getTime() });
    saveChats();
    $('messageInput').value = '';
    autoResize();
    closeSheet();
    toast('Message scheduled');
  }, 'primary'));
}

/* ---------- header buttons ---------- */
function buildHeaderExtras() {
  const actions = Q('.content-header-actions');
  if (!actions || Q('#xaChatSearchBtn')) return;
  const search = iconBtn('Search in chat', 'search', toggleChatSearch);
  search.id = 'xaChatSearchBtn';
  const video = iconBtn('Video call', 'video', () => startCall('video'));
  video.id = 'xaVideoBtn';
  const info = iconBtn('Chat info', 'info', () => openChatInfo(curChat()));
  info.id = 'xaInfoBtn';
  actions.append(search, video, info);

  const header = Q('.content-header');
  const bar = mk('div', 'xa-inchat-search');
  bar.id = 'xaChatSearch';
  const i = document.createElement('input');
  i.placeholder = 'Search in this chat';
  i.setAttribute('aria-label', 'Search in this chat');
  const count = mk('span', 'xa-badge', '0');
  const close = iconBtn('Close search', 'close', toggleChatSearch);
  bar.append(ic('search', 16), i, count, close);
  if (header && header.parentNode) header.parentNode.insertBefore(bar, header.nextSibling);
  i.addEventListener('input', () => {
    XA.inChatQuery = i.value.trim();
    renderMessages();
    const n = XA.inChatQuery ? QA('.message', $('contentBox')).length : 0;
    count.textContent = String(n);
  });
  i.addEventListener('keydown', e => { if (e.key === 'Escape') toggleChatSearch(); });
}
function toggleChatSearch() {
  const bar = Q('#xaChatSearch');
  if (!bar) return;
  const on = bar.classList.toggle('show');
  const i = bar.querySelector('input');
  if (on && i) i.focus();
  else { XA.inChatQuery = ''; if (i) i.value = ''; renderMessages(); }
}
/* ---------- status ---------- */
function statusAlive(s) { return s && (!s.expiresAt || s.expiresAt > Date.now()); }
function myStatuses() { return S.statuses.filter(s => s.mine && statusAlive(s)); }
function otherStatuses() {
  return S.statuses.filter(s => !s.mine && statusAlive(s) && !S.statusMuted.includes(s.owner));
}
function openStatusPage() {
  openPage('Status', body => {
    const wrap = mk('div', 'xa-wrap');
    const head = card('My status', 'Text, photo, video, GIF or voice. Status updates expire after 24 hours.');
    const top = mk('div', 'xa-row');
    const av = mk('div', 'xa-avatar lg brand');
    if (S.avatar) { const img = mk('img'); img.src = safeUrl(S.avatar); av.appendChild(img); }
    else av.textContent = avatarText(state.name);
    top.appendChild(av);
    const m = mk('div', 'xa-row-main');
    m.appendChild(mk('b', null, 'Add a status update'));
    m.appendChild(mk('span', null, myStatuses().length + ' active updates'));
    top.appendChild(m);
    top.appendChild(pageBtn('Create', 'plus', openStatusComposer, 'sm primary'));
    head.appendChild(top);
    const mine = myStatuses();
    if (mine.length) {
      const row = mk('div', 'xa-status-grid');
      mine.forEach(s => row.appendChild(statusCard(s)));
      head.appendChild(row);
    }
    wrap.appendChild(head);

    const others = otherStatuses();
    const c = card('Recent updates', others.length ? others.length + ' updates from your contacts' : 'No recent updates from contacts.');
    if (!others.length) c.appendChild(mk('p', 'xa-hint', 'When contacts share a status you will see it here for 24 hours.'));
    const grid = mk('div', 'xa-status-grid');
    others.forEach(s => grid.appendChild(statusCard(s)));
    c.appendChild(grid);
    if (S.statusMuted.length) {
      const muteRow = mk('div', 'xa-chips');
      S.statusMuted.forEach(n => muteRow.appendChild(chip(n, false, () => { S.statusMuted = S.statusMuted.filter(x => x !== n); saveSettings(); openStatusPage(); })));
      c.appendChild(mk('p', 'xa-hint', 'Muted status owners, tap to unmute.'));
      c.appendChild(muteRow);
    }
    wrap.appendChild(c);

    const draft = S.statusDraft;
    if (draft && (draft.text || draft.caption)) {
      const d = card('Status draft', 'You have an unfinished status.');
      d.appendChild(row('Draft text', (draft.text || draft.caption || '').slice(0, 90), pageBtn('Resume', 'edit', openStatusComposer, 'sm')));
      wrap.appendChild(d);
    }
    body.appendChild(wrap);
  });
}
function statusCard(s) {
  const c = mk('div', 'xa-status-card');
  const media = mk('div', 'xa-status-media');
  const mediaUrl = safeUrl(s.media);
  media.style.background = s.type === 'text' ? (safeCssImage(s.bg) || 'linear-gradient(135deg,#1a73e8,#8e44ad)') : '#222';
  if (s.type === 'photo' && mediaUrl) media.style.backgroundImage = 'url("' + mediaUrl.replace(/"/g, '%22') + '")';
  if (s.type === 'video' && mediaUrl) {
    const v = mk('video'); v.src = mediaUrl; v.muted = true; v.playsInline = true;
    v.style.cssText = 'width:100%;height:100%;object-fit:cover';
    media.appendChild(v);
  }
  if (s.type === 'text') {
    const t = mk('div', null, (s.text || '').slice(0, 90));
    t.style.cssText = 'padding:14px;font-weight:600;font-size:13px;color:#fff;text-align:center';
    media.appendChild(t);
  }
  if (s.type === 'voice') media.appendChild(mk('div', null, 'Voice status'));
  if (s.type === 'gif') media.appendChild(mk('div', null, 'GIF status'));
  const ring = mk('div', 'xa-status-ring', avatarText(s.owner || state.name));
  ring.style.borderColor = s.seenByMe ? 'var(--border)' : 'var(--primary)';
  media.appendChild(ring);
  const body = mk('div', 'xa-status-body');
  body.appendChild(mk('b', null, s.mine ? 'You' : (s.owner || 'Contact')));
  body.appendChild(mk('span', null, s.mine ? (s.viewers || []).length + ' viewers, expires ' + fmtDate(s.expiresAt) : fmtDate(s.createdAt)));
  c.append(media, body);
  c.addEventListener('click', () => openStatusViewer(s));
  return c;
}
function openStatusComposer() {
  const sheet = modalSheet('Create status');
  const draft = S.statusDraft || {};
  let type = draft.type || 'text';
  let media = draft.media || '';
  const typeRow = mk('div', 'xa-chips');
  const types = [['text', 'Text'], ['photo', 'Photo'], ['video', 'Video'], ['gif', 'GIF'], ['voice', 'Voice']];
  const text = document.createElement('textarea');
  text.className = 'xa-textarea';
  text.placeholder = 'What is on your mind?';
  text.value = draft.text || '';
  const caption = document.createElement('input');
  caption.className = 'xa-input';
  caption.placeholder = 'Caption';
  caption.value = draft.caption || '';
  const bgRow = mk('div', 'xa-chips');
  const colors = ['linear-gradient(135deg,#1a73e8,#8e44ad)', 'linear-gradient(135deg,#064e3b,#022c22)', 'linear-gradient(135deg,#78350f,#451a03)', 'linear-gradient(135deg,#831843,#4c0519)', 'linear-gradient(135deg,#0c4a6e,#082f49)'];
  let bg = draft.bg || colors[0];
  colors.forEach(col => {
    const b = mk('button', 'xa-chip');
    b.style.cssText = 'width:30px;height:30px;padding:0;background:' + col;
    b.addEventListener('click', () => { bg = col; toast('Background selected'); });
    bgRow.appendChild(b);
  });
  const file = document.createElement('input');
  file.type = 'file'; file.accept = 'image/*,video/*'; file.hidden = true;
  const mediaNote = mk('div', 'xa-hint', media ? 'Media selected' : 'No media selected');
  const privacy = document.createElement('select');
  privacy.className = 'xa-select';
  [['contacts', 'My contacts'], ['everyone', 'Everyone'], ['except', 'My contacts except some'], ['only', 'Only share with some']].forEach(x => {
    const o = document.createElement('option'); o.value = x[0]; o.textContent = x[1];
    if ((draft.privacy || S.privacyStatus) === x[0]) o.selected = true;
    privacy.appendChild(o);
  });
  const except = document.createElement('select');
  except.className = 'xa-select';
  except.multiple = true;
  except.style.minHeight = '90px';
  state.chats.filter(c => !c.own && !c.group).forEach(c => {
    const o = document.createElement('option'); o.value = c.code; o.textContent = c.title || c.code;
    if ((draft.exclude || []).includes(c.code)) o.selected = true;
    except.appendChild(o);
  });
  file.addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      if ((f.type || '').startsWith('video/')) {
        if (f.size > 8 * 1024 * 1024) { toast('Choose a video under 8 MB'); return; }
        media = await fileToDataUrl(f);
        type = 'video';
      } else {
        const du = await fileToDataUrl(f);
        const p = await processImageSource(du, 720, 0.72);
        media = p.dataUrl;
        type = 'photo';
      }
      mediaNote.textContent = 'Media ready';
    } catch(_) { toast('Could not read that file'); }
  });
  let recorder = null, chunks = [];
  const voiceBtn = pageBtn('Record voice', 'mic', async () => {
    if (recorder && recorder.state === 'recording') { recorder.stop(); return; }
    if (!navigator.mediaDevices) { toast('Microphone not available'); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recorder = new MediaRecorder(stream);
      chunks = [];
      recorder.ondataavailable = e => chunks.push(e.data);
      recorder.onstop = async () => {
        stream.getTracks().forEach(x => x.stop());
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size > 900000) { toast('Voice status is too long, keep it short'); return; }
        media = await blobToDataUrl(blob);
        type = 'voice';
        mediaNote.textContent = 'Voice status ready';
      };
      recorder.start();
      toast('Recording, tap again to stop');
    } catch(_) { toast('Microphone permission denied'); }
  }, 'sm');

  function paint() {
    typeRow.innerHTML = '';
    types.forEach(x => typeRow.appendChild(chip(x[1], type === x[0], () => { type = x[0]; paint(); })));
    text.style.display = type === 'text' ? 'block' : 'none';
    caption.style.display = type === 'text' ? 'none' : 'block';
    bgRow.style.display = type === 'text' ? 'flex' : 'none';
    voiceBtn.style.display = type === 'voice' ? 'inline-flex' : 'none';
    except.style.display = privacy.value === 'except' || privacy.value === 'only' ? 'block' : 'none';
  }
  typeRow.addEventListener('click', paint);
  privacy.addEventListener('change', paint);
  paint();
  sheet.body.append(typeRow, text, caption, bgRow, actionsRow([pageBtn('Choose file', 'upload', () => file.click(), 'sm'), voiceBtn]), file, mediaNote, privacy, except);
  const saveDraft = () => {
    S.statusDraft = { type, media, text: text.value, caption: caption.value, bg, privacy: privacy.value, exclude: Array.from(except.selectedOptions).map(o => o.value) };
    saveSettings();
  };
  [text, caption].forEach(el => el.addEventListener('input', saveDraft));
  except.addEventListener('change', saveDraft);
  sheet.body.appendChild(pageBtn('Publish status', 'check', () => {
    const bodyText = text.value.trim() || caption.value.trim();
    if (!bodyText && !media) { toast('Add some text or media'); return; }
    const s = {
      id: 'st' + Date.now() + Math.random().toString(36).slice(2, 5),
      owner: state.name, mine: true, type, text: text.value.trim().slice(0, 800), caption: caption.value.trim().slice(0, 300),
      media, bg, createdAt: Date.now(), expiresAt: Date.now() + 86400000,
      privacy: privacy.value, exclude: Array.from(except.selectedOptions).map(o => o.value),
      viewers: [], reactions: {}
    };
    S.statuses.push(s);
    S.statusDraft = null;
    saveSettings();
    closeSheet();
    broadcastStatus(s);
    openStatusPage();
    toast('Status published');
  }, 'primary'));
}
function broadcastStatus(s) {
  if (S.privacyStatus === 'nobody') return;
  state.chats.forEach(c => {
    if (c.own) return;
    if (s.exclude && s.exclude.includes(c.code)) return;
    if (s.privacy === 'only' && !(s.exclude || []).includes(c.code)) return;
    const payload = { t: 'st', id: s.id, o: state.name, k: s.type, x: s.text, c: s.caption, b: s.bg, at: s.createdAt, ex: s.expiresAt, v: 1 };
    if (s.type === 'text') payload.x = s.text;
    if (s.type === 'photo') payload.c = s.caption || 'Photo status';
    if (s.type === 'video') payload.c = s.caption || 'Video status';
    if (s.type === 'gif') payload.u = s.media;
    if (s.type === 'voice') payload.c = s.caption || 'Voice status';
    sendControl(c.code, payload, false);
  });
}
function openStatusViewer(s) {
  const sheet = modalSheet((s.mine ? 'Your status' : s.owner) + ' status');
  const mediaBox = mk('div');
  const mediaUrl = safeUrl(s.media);
  if (s.type === 'photo' && mediaUrl) {
    const img = mk('img', 'xa-status-big'); img.src = mediaUrl; img.alt = 'Status';
    mediaBox.appendChild(img);
  } else if (s.type === 'video' && mediaUrl) {
    const v = mk('video', 'xa-status-big'); v.src = mediaUrl; v.controls = true; v.playsInline = true;
    mediaBox.appendChild(v);
  } else if (s.type === 'voice' && mediaUrl) {
    const a = document.createElement('audio'); a.src = mediaUrl; a.controls = true;
    mediaBox.appendChild(a);
  } else if (s.type === 'gif' && mediaUrl) {
    const img = mk('img', 'xa-status-big'); img.src = mediaUrl; img.alt = 'GIF status';
    mediaBox.appendChild(img);
  } else {
    const t = mk('div', null, s.text || '');
    t.style.cssText = 'background:' + (s.bg || 'linear-gradient(135deg,#1a73e8,#8e44ad)') + ';color:#fff;border-radius:12px;padding:26px 18px;font-size:18px;font-weight:600;min-height:180px;display:flex;align-items:center;justify-content:center;text-align:center';
    mediaBox.appendChild(t);
  }
  sheet.body.appendChild(mediaBox);
  if (s.caption) sheet.body.appendChild(mk('p', 'xa-hint', s.caption));
  sheet.body.appendChild(row('Posted', fmtDate(s.createdAt), mk('span', 'xa-badge', s.type)));
  sheet.body.appendChild(row('Expires', fmtDate(s.expiresAt), mk('span', 'xa-badge warn', '24 hours')));
  if (s.mine) {
    const viewers = s.viewers || [];
    const vc = card('Viewers', viewers.length ? viewers.length + ' people viewed this status' : 'No viewers yet');
    viewers.forEach(v => {
      const r = mk('div', 'xa-row');
      const m = mk('div', 'xa-row-main');
      m.appendChild(mk('b', null, v.name));
      m.appendChild(mk('span', null, fmtDate(v.at)));
      r.appendChild(m);
      vc.appendChild(r);
    });
    sheet.body.appendChild(vc);
    sheet.body.appendChild(actionsRow([
      pageBtn('Delete status', 'trash', () => {
        S.statuses = S.statuses.filter(x => x.id !== s.id);
        saveSettings(); closeSheet(); openStatusPage(); toast('Status deleted');
      }, 'sm danger'),
      pageBtn('Reshare', 'forward', () => {
        const copy = Object.assign({}, s, { id: 'st' + Date.now(), mine: true, owner: state.name, createdAt: Date.now(), expiresAt: Date.now() + 86400000, viewers: [], reactions: {} });
        S.statuses.push(copy); saveSettings(); broadcastStatus(copy); closeSheet(); openStatusPage(); toast('Status reshared');
      }, 'sm')
    ]));
  } else {
    const react = mk('div', 'xa-chips');
    QUICK_REACT.forEach(e => {
      const b = mk('button', 'xa-chip', e);
      b.addEventListener('click', () => {
        s.reactions = s.reactions || {};
        s.reactions[e] = (s.reactions[e] || 0) + 1;
        saveSettings();
        sendControl(state.activeCode, { t: 'str', id: s.id, e, to: s.owner }, true);
        toast('Reaction sent');
      });
      react.appendChild(b);
    });
    sheet.body.appendChild(mk('div', 'xa-row-main')).appendChild(mk('b', null, 'React'));
    sheet.body.appendChild(react);
    if (s.reactions && Object.keys(s.reactions).length) {
      const rrow = mk('div', 'xa-chips');
      Object.keys(s.reactions).forEach(e => rrow.appendChild(mk('span', 'xa-chip', e + ' ' + s.reactions[e])));
      sheet.body.appendChild(mk('div', 'xa-row-main')).appendChild(mk('b', null, 'Reactions'));
      sheet.body.appendChild(rrow);
    }
    sheet.body.appendChild(actionsRow([
      pageBtn('Reply', 'reply', () => {
        closeSheet();
        const chat = state.chats.find(c => c.title === s.owner || memberName(c.code) === s.owner);
        if (chat) { openChatByCode(chat.code); setTimeout(() => insertTextComposer('Replying to your status, '), 350); }
        else toast('Open the chat with ' + s.owner + ' to reply');
      }, 'sm'),
      pageBtn('Reshare', 'forward', () => {
        const copy = Object.assign({}, s, { id: 'st' + Date.now(), mine: true, owner: state.name, createdAt: Date.now(), expiresAt: Date.now() + 86400000, viewers: [], reactions: {} });
        S.statuses.push(copy); saveSettings(); broadcastStatus(copy); closeSheet(); openStatusPage(); toast('Status reshared');
      }, 'sm'),
      pageBtn('Mute this person', null, () => {
        if (!S.statusMuted.includes(s.owner)) S.statusMuted.push(s.owner);
        saveSettings(); closeSheet(); openStatusPage();
      }, 'sm danger')
    ]));
    s.seenByMe = true;
    if (s.mine === false) {
      const chat = state.chats.find(c => c.title === s.owner);
      sendControl(chat ? chat.code : state.activeCode, { t: 'stv', id: s.id, to: s.owner }, true);
      saveSettings();
    }
  }
}

/* ---------- communities ---------- */
function openCommunitiesPage() {
  openPage('Communities', body => {
    const wrap = mk('div', 'xa-wrap');
    const head = card('Your communities', 'Communities group several chats under one announcement channel.');
    head.appendChild(row('Create a community', 'Add a name, description, photo and existing groups.', pageBtn('Create', 'plus', openCommunityComposer, 'sm primary')));
    wrap.appendChild(head);
    const list = card('Community list', S.communities.length ? S.communities.length + ' communities' : 'No communities yet.');
    if (!S.communities.length) list.appendChild(mk('p', 'xa-hint', 'Create a community to bring related groups together.'));
    S.communities.forEach(c => {
      const r = mk('div', 'xa-item');
      const av = mk('div', 'xa-avatar');
      if (c.photo) { const img = mk('img'); img.src = safeUrl(c.photo); av.appendChild(img); }
      else av.textContent = avatarText(c.name);
      const m = mk('div', 'xa-item-main');
      m.appendChild(mk('b', null, c.name));
      m.appendChild(mk('span', null, (c.groups || []).length + ' groups, ' + (c.members || []).length + ' members'));
      r.append(av, m);
      r.appendChild(mk('span', 'xa-badge' + (c.muted ? ' warn' : ' ok'), c.muted ? 'Muted' : 'Active'));
      r.addEventListener('click', () => openCommunity(c));
      list.appendChild(r);
    });
    wrap.appendChild(list);
    body.appendChild(wrap);
  });
}
function openCommunityComposer() {
  const sheet = modalSheet('Create community');
  const name = document.createElement('input'); name.className = 'xa-input'; name.placeholder = 'Community name';
  const desc = document.createElement('textarea'); desc.className = 'xa-textarea'; desc.placeholder = 'Description';
  const groups = mk('div', 'xa-list');
  const chosen = [];
  state.chats.filter(c => c.group && !c.own).forEach(c => {
    const lab = mk('label', 'xa-row');
    const m = mk('div', 'xa-row-main');
    m.appendChild(mk('b', null, c.title || c.code));
    m.appendChild(mk('span', null, (c.members || []).length + ' members'));
    const chk = document.createElement('input'); chk.type = 'checkbox'; chk.className = 'xa-check'; chk.value = c.code;
    chk.addEventListener('change', () => {
      const i = chosen.indexOf(c.code);
      if (chk.checked && i < 0) chosen.push(c.code);
      if (!chk.checked && i > -1) chosen.splice(i, 1);
    });
    lab.append(m, chk); groups.appendChild(lab);
  });
  if (!groups.children.length) groups.appendChild(mk('p', 'xa-hint', 'You have no groups yet. A new announcement group will be created.'));
  sheet.body.append(name, desc, mk('b', null, 'Groups in this community'), groups);
  sheet.body.appendChild(pageBtn('Create community', 'community', () => {
    if (!name.value.trim()) { toast('Give the community a name'); return; }
    const id = 'com' + Date.now().toString(36);
    let announce = state.chats.find(c => c.group && c.title === name.value.trim() + ' announcements');
    if (!announce) {
      const code = makeCode();
      announce = { code, title: name.value.trim() + ' announcements', messages: [], unread: 0, own: false, group: true, members: state.contacts.map(c => c.number), admins: [state.name], owner: state.name, communityId: id, announce: true, permissions: { send: 'admins' } };
      state.chats.push(announce);
    } else { announce.communityId = id; announce.announce = true; }
    const com = {
      id, name: name.value.trim().slice(0, 50), description: desc.value.trim().slice(0, 300),
      photo: '', groups: Array.from(new Set([announce.code].concat(chosen))), members: state.contacts.map(c => c.number),
      admins: [state.name], owner: state.name, createdAt: Date.now(), muted: false, announcementCode: announce.code
    };
    S.communities.push(com);
    saveSettings(); saveChats(); subscribe(announce.code); closeSheet(); openCommunitiesPage();
    toast('Community created');
  }, 'primary'));
}
function openCommunity(com) {
  openPage(com.name, body => {
    const wrap = mk('div', 'xa-wrap');
    const head = card();
    const top = mk('div', 'xa-row');
    const av = mk('div', 'xa-avatar lg');
    if (com.photo) { const img = mk('img'); img.src = safeUrl(com.photo); av.appendChild(img); }
    else av.textContent = avatarText(com.name);
    top.appendChild(av);
    const m = mk('div', 'xa-row-main');
    m.appendChild(mk('b', null, com.name));
    m.appendChild(mk('span', null, com.description || 'No description yet'));
    top.appendChild(m);
    head.appendChild(top);
    const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*'; f.hidden = true;
    f.addEventListener('change', async e => {
      const file = e.target.files[0]; e.target.value = '';
      if (!file) return;
      const du = await fileToDataUrl(file);
      const p = await processImageSource(du, 320, 0.8);
      com.photo = p.dataUrl; saveSettings(); openCommunity(com);
    });
    head.append(f, actionsRow([
      pageBtn('Change photo', 'camera', () => f.click(), 'sm'),
      pageBtn('Edit description', 'edit', async () => {
        const d = await uiPrompt('Community description.', com.description || '', { title: 'Edit description', ok: 'Save' });
        if (d == null) return;
        com.description = String(d).slice(0, 300); saveSettings(); openCommunity(com);
      }, 'sm'),
      pageBtn('Announcement', 'bell', () => sendCommunityAnnouncement(com), 'sm primary')
    ]));
    wrap.appendChild(head);

    const groups = card('Groups', 'Groups that belong to this community.');
    (com.groups || []).forEach(code => {
      const c = chatOf(code);
      const r = mk('div', 'xa-row');
      const mm = mk('div', 'xa-row-main');
      mm.appendChild(mk('b', null, c ? (c.title || c.code) : ('Group ' + code)));
      mm.appendChild(mk('span', null, c ? ((c.members || []).length + ' members') : 'Not on this device'));
      r.appendChild(mm);
      if (c) r.appendChild(pageBtn('Open', 'chat', () => { closePage(); openChatByCode(c.code); }, 'sm'));
      r.appendChild(pageBtn('Remove', null, () => { com.groups = com.groups.filter(x => x !== code); saveSettings(); openCommunity(com); }, 'sm danger'));
      groups.appendChild(r);
    });
    groups.appendChild(pageBtn('Add group', 'plus', () => {
      const available = state.chats.filter(c => c.group && !com.groups.includes(c.code));
      if (!available.length) { toast('No other groups available'); return; }
      const sheet = modalSheet('Add a group');
      available.forEach(c => {
        const b = mk('button', 'xa-menu-item');
        b.innerHTML = ic('community', 17);
        b.appendChild(mk('span', null, c.title || c.code));
        b.addEventListener('click', () => { com.groups.push(c.code); c.communityId = com.id; saveSettings(); saveChats(); closeSheet(); openCommunity(com); });
        sheet.body.appendChild(b);
      });
    }, 'sm'));
    wrap.appendChild(groups);

    const admins = card('Administrators', 'Community admins can post announcements.');
    (com.admins || []).forEach(n => {
      const r = mk('div', 'xa-row');
      const mm = mk('div', 'xa-row-main'); mm.appendChild(mk('b', null, n));
      r.appendChild(mm);
      r.appendChild(mk('span', 'xa-badge ok', 'Admin'));
      admins.appendChild(r);
    });
    admins.appendChild(pageBtn('Add admin', 'plus', async () => {
      const n = await uiPrompt('Name of the person.', '', { title: 'Add administrator', ok: 'Add' });
      if (!n) return;
      com.admins = com.admins || [];
      com.admins.push(String(n).trim());
      saveSettings(); openCommunity(com);
    }, 'sm'));
    wrap.appendChild(admins);

    const members = card('Membership', 'People in the community groups.');
    const memberList = Array.from(new Set([].concat(...(com.groups || []).map(code => { const c = chatOf(code); return c ? (c.members || []) : []; }))));
    memberList.forEach(num => {
      const r = mk('div', 'xa-row');
      const mm = mk('div', 'xa-row-main');
      mm.appendChild(mk('b', null, memberName(num)));
      mm.appendChild(mk('span', null, num));
      r.appendChild(mm);
      r.appendChild(pageBtn('Remove', null, () => {
        (com.groups || []).forEach(code => { const c = chatOf(code); if (c && c.members) c.members = c.members.filter(x => x !== num); });
        saveChats(); openCommunity(com);
      }, 'sm danger'));
      members.appendChild(r);
    });
    if (!memberList.length) members.appendChild(mk('p', 'xa-hint', 'No members yet.'));
    wrap.appendChild(members);

    const settingsCard = card('Notifications and invite', 'Community wide controls.');
    settingsCard.appendChild(toggleRow('Mute community', 'Silence announcements from this community.', !!com.muted, v => { com.muted = v; saveSettings(); }));
    const inviteCode = com.announcementCode || (com.groups || [])[0] || '';
    settingsCard.appendChild(row('Invite link', inviteCode ? buildJoinLink(inviteCode) : 'No group yet', actionsRow([
      pageBtn('Copy', 'copy', () => { if (inviteCode) copyText(buildJoinLink(inviteCode), 'Invite link copied'); }, 'sm'),
      pageBtn('QR code', 'search', () => { if (inviteCode) openQr(inviteCode); }, 'sm')
    ])));
    settingsCard.appendChild(pageBtn('Delete community', 'trash', async () => {
      const ok = await uiConfirm('The community is removed from this device. Group chats stay.', { title: 'Delete community?', ok: 'Delete', danger: true });
      if (!ok) return;
      S.communities = S.communities.filter(x => x.id !== com.id);
      saveSettings(); closePage(); openCommunitiesPage();
    }, 'sm danger'));
    wrap.appendChild(settingsCard);
    body.appendChild(wrap);
  });
}
function sendCommunityAnnouncement(com) {
  const sheet = modalSheet('Community announcement');
  const ta = document.createElement('textarea');
  ta.className = 'xa-textarea';
  ta.placeholder = 'Message to every group in this community';
  sheet.body.appendChild(ta);
  sheet.body.appendChild(pageBtn('Send announcement', 'bell', async () => {
    const text = ta.value.trim();
    if (!text) { toast('Write an announcement first'); return; }
    closeSheet();
    for (const code of com.groups || []) {
      const chat = chatOf(code);
      if (!chat) continue;
      const msg = { id: newId(), text: 'Community announcement, ' + text, sender: state.name, time: Date.now(), mine: true, status: 'sending', kind: 'text', community: com.name };
      chat.messages.push(msg);
      await sendTextPayload(chat, state.name, msg.text, null, msg);
    }
    toast('Announcement sent to ' + (com.groups || []).length + ' groups');
  }, 'primary'));
}

/* ---------- calls page ---------- */
function allCalls() {
  const out = [];
  state.chats.forEach(ch => (ch.messages || []).forEach(m => { if (m.kind === 'call') out.push({ ch, m }); }));
  return out.sort((a, b) => b.m.time - a.m.time);
}
function openCallsPage() {
  openPage('Calls', body => {
    const wrap = mk('div', 'xa-wrap');
    const c = card('Start a call', 'Voice and video calls use your ntfy server for signalling.');
    const rowEl = mk('div', 'xa-toolbar');
    rowEl.appendChild(pageBtn('New call', 'phone', openNewCallPicker, 'sm primary'));
    rowEl.appendChild(pageBtn('Group voice call', 'mic', () => startGroupCall(false), 'sm'));
    rowEl.appendChild(pageBtn('Group video call', 'video', () => startGroupCall(true), 'sm'));
    c.appendChild(rowEl);
    wrap.appendChild(c);
    const list = card('Recent calls', 'Calls from every conversation.');
    const calls = allCalls();
    if (!calls.length) list.appendChild(mk('p', 'xa-hint', 'No calls yet.'));
    calls.slice(0, 40).forEach(x => {
      const r = mk('div', 'xa-item');
      const av = mk('div', 'xa-avatar', avatarText(x.ch.title || x.ch.code));
      const m = mk('div', 'xa-item-main');
      const call = x.m.call || {};
      const label = call.status === 'missed' ? 'Missed call' : call.status === 'declined' ? 'Declined call' : call.status === 'connected' || call.status === 'ended' ? 'Call' : 'Call attempt';
      m.appendChild(mk('b', null, x.ch.title || x.ch.code));
      m.appendChild(mk('span', null, label + ', ' + fmtDate(x.m.time) + (call.duration ? ', ' + fmtClock(call.duration * 1000) : '')));
      r.append(av, m);
      r.appendChild(pageBtn(x.m.video ? 'Video' : 'Voice', x.m.video ? 'video' : 'phone', () => {
        closePage(); openChatByCode(x.ch.code);
        setTimeout(() => startCall(x.m.video ? 'video' : 'audio'), 200);
      }, 'sm'));
      list.appendChild(r);
    });
    wrap.appendChild(list);
    body.appendChild(wrap);
  });
}
function openNewCallPicker() {
  const sheet = modalSheet('Call someone');
  state.chats.filter(c => !c.own).forEach(c => {
    const b = mk('button', 'xa-menu-item');
    b.innerHTML = ic(c.group ? 'community' : 'user', 17);
    b.appendChild(mk('span', null, c.title || c.code));
    b.addEventListener('click', () => {
      closeSheet(); closePage(); openChatByCode(c.code);
      setTimeout(() => startCall('video'), 180);
    });
    sheet.body.appendChild(b);
  });
}
function startGroupCall(video) {
  const groups = state.chats.filter(c => c.group && !c.own);
  if (!groups.length) { toast('Create a group first'); return; }
  const sheet = modalSheet(video ? 'Group video call' : 'Group voice call');
  groups.forEach(c => {
    const b = mk('button', 'xa-menu-item');
    b.innerHTML = ic('community', 17);
    b.appendChild(mk('span', null, c.title || c.code));
    b.addEventListener('click', () => { closeSheet(); closePage(); openChatByCode(c.code); setTimeout(() => startCall(video ? 'video' : 'audio'), 180); });
    sheet.body.appendChild(b);
  });
}

/* ---------- contacts ---------- */
function openContactsPage(tab) {
  openPage('Contacts', body => {
    const wrap = mk('div', 'xa-wrap');
    const top = card('Contacts', 'Saved on this device. Labels, favourites and blocks are local.');
    const line = mk('div', 'xa-search-line');
    line.innerHTML = ic('search', 16);
    const q = document.createElement('input'); q.placeholder = 'Search contacts';
    line.appendChild(q);
    top.appendChild(line);
    top.appendChild(actionsRow([
      pageBtn('Add contact', 'plus', () => editContact(null), 'sm primary'),
      pageBtn('Scan QR code', 'search', () => openScanner(), 'sm'),
      pageBtn('Import', 'upload', () => { const i = $('xaContactImport'); if (i) i.click(); }, 'sm'),
      pageBtn('Export', 'download', exportContacts, 'sm'),
      pageBtn('Sync from chats', 'refresh', syncContactsFromChats, 'sm')
    ]));
    const imp = document.createElement('input'); imp.type = 'file'; imp.accept = '.json,application/json'; imp.id = 'xaContactImport'; imp.hidden = true;
    imp.addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importContacts(f); });
    top.appendChild(imp);
    wrap.appendChild(top);

    const listCard = card('All contacts', '');
    const list = mk('div', 'xa-list');
    function paint(filter) {
      list.innerHTML = '';
      state.contacts.filter(c => !filter || (c.name + ' ' + c.number + ' ' + (c.label || '')).toLowerCase().includes(filter.toLowerCase())).forEach(c => {
        const r = mk('div', 'xa-item');
        const av = mk('div', 'xa-avatar', avatarText(c.name));
        const m = mk('div', 'xa-item-main');
        m.appendChild(mk('b', null, c.name + (c.favourite ? ' (favourite)' : '')));
        m.appendChild(mk('span', null, c.number + (c.label ? ', ' + c.label : '') + (S.blocked.includes(c.number) ? ', blocked' : '')));
        r.append(av, m);
        r.addEventListener('click', () => openContact(c));
        const more = mk('button', 'xa-icon-btn');
        more.innerHTML = ic('more', 16);
        more.title = 'Contact options';
        more.addEventListener('click', e => { e.stopPropagation(); openContact(c); });
        r.appendChild(more);
        list.appendChild(r);
      });
      if (!list.children.length) list.appendChild(mk('p', 'xa-hint', 'No contacts match.'));
    }
    paint('');
    q.addEventListener('input', () => paint(q.value));
    listCard.appendChild(list);
    wrap.appendChild(listCard);

    const blocked = card('Blocked contacts', 'Unblock someone to exchange messages again.');
    S.blocked.forEach(n => {
      const r = mk('div', 'xa-row');
      const m = mk('div', 'xa-row-main');
      m.appendChild(mk('b', null, memberName(n)));
      m.appendChild(mk('span', null, n));
      r.append(m, pageBtn('Unblock', null, () => { S.blocked = S.blocked.filter(x => x !== n); saveSettings(); openContactsPage(); }, 'sm'));
      blocked.appendChild(r);
    });
    if (!S.blocked.length) blocked.appendChild(mk('p', 'xa-hint', 'Nobody is blocked.'));
    wrap.appendChild(blocked);
    body.appendChild(wrap);
  });
}
function editContact(contact) {
  const sheet = modalSheet(contact ? 'Edit contact' : 'Add contact');
  const name = document.createElement('input'); name.className = 'xa-input'; name.placeholder = 'Name'; name.value = contact ? contact.name : '';
  const num = document.createElement('input'); num.className = 'xa-input'; num.placeholder = 'Eleven digit number'; num.maxLength = 11; num.inputMode = 'numeric'; num.value = contact ? contact.number : '';
  const label = document.createElement('input'); label.className = 'xa-input'; label.placeholder = 'Label'; label.value = contact && contact.label ? contact.label : '';
  num.addEventListener('input', () => { num.value = num.value.replace(/\D/g, '').slice(0, 11); });
  sheet.body.append(name, num, label);
  sheet.body.appendChild(pageBtn(contact ? 'Save' : 'Add contact', 'check', () => {
    const n = name.value.trim();
    const d = num.value.trim();
    if (!n || d.length !== 11) { toast('Enter a name and an eleven digit number'); return; }
    if (contact) { contact.name = n; contact.number = d; contact.label = label.value.trim(); }
    else state.contacts.push({ name: n, number: d, label: label.value.trim(), favourite: false });
    saveContacts(); closeSheet(); openContactsPage(); toast('Contact saved');
  }, 'primary'));
}
function openContact(c) {
  const sheet = modalSheet(c.name);
  const head = mk('div', 'xa-center');
  const av = mk('div', 'xa-avatar lg brand', avatarText(c.name));
  head.append(av, mk('b', null, c.name), mk('span', 'xa-badge', c.number));
  sheet.body.appendChild(head);
  const qr = mk('img', 'xa-qr');
  qr.alt = 'Contact QR code';
  qrShow(qr, c.number);
  sheet.body.appendChild(qr);
  sheet.body.appendChild(row('Label', c.label || 'None', pageBtn('Edit', 'edit', () => { closeSheet(); editContact(c); }, 'sm')));
  sheet.body.appendChild(actionsRow([
    pageBtn('Message', 'chat', () => { closeSheet(); joinCode(c.number, c.name); }, 'sm primary'),
    pageBtn('Call', 'phone', () => { closeSheet(); joinCode(c.number, c.name); setTimeout(() => startCall('audio'), 250); }, 'sm'),
    pageBtn('Video', 'video', () => { closeSheet(); joinCode(c.number, c.name); setTimeout(() => startCall('video'), 250); }, 'sm')
  ]));
  sheet.body.appendChild(actionsRow([
    pageBtn(c.favourite ? 'Remove favourite' : 'Favourite', 'star', () => { c.favourite = !c.favourite; saveContacts(); closeSheet(); openContact(c); }, 'sm'),
    pageBtn('Share', 'forward', () => copyText('Name: ' + c.name + '\nNumber: ' + c.number, 'Contact card copied'), 'sm'),
    pageBtn(S.blocked.includes(c.number) ? 'Unblock' : 'Block', 'shield', () => {
      if (S.blocked.includes(c.number)) S.blocked = S.blocked.filter(x => x !== c.number);
      else S.blocked.push(c.number);
      saveSettings(); closeSheet(); openContactsPage(); toast(S.blocked.includes(c.number) ? 'Contact blocked' : 'Contact unblocked');
    }, 'sm danger'),
    pageBtn('Remove', 'trash', () => { state.contacts = state.contacts.filter(x => x !== c); saveContacts(); closeSheet(); openContactsPage(); }, 'sm danger')
  ]));
}
function exportContacts() {
  downloadJson('contacts.json', { contacts: state.contacts, blocked: S.blocked, exportedAt: Date.now() });
}
async function importContacts(file) {
  try {
    const text = await file.text();
    const j = JSON.parse(text);
    if (!Array.isArray(j.contacts)) throw new Error('No contacts found');
    j.contacts.forEach(c => {
      if (!c || !c.number || !c.name) return;
      if (!state.contacts.some(x => x.number === c.number)) state.contacts.push({ name: c.name, number: c.number, label: c.label || '', favourite: !!c.favourite });
    });
    if (Array.isArray(j.blocked)) j.blocked.forEach(n => { if (!S.blocked.includes(n)) S.blocked.push(n); });
    saveContacts(); saveSettings(); openContactsPage(); toast('Contacts imported');
  } catch(_) { toast('That file is not a contact export'); }
}
function syncContactsFromChats() {
  let n = 0;
  state.chats.forEach(c => {
    if (c.own || c.group) return;
    if (!state.contacts.some(x => x.number === c.code)) {
      state.contacts.push({ name: c.title || c.code, number: c.code, label: '', favourite: false });
      n++;
    }
  });
  saveContacts();
  openContactsPage();
  toast(n + ' contacts added');
}
/* ---------- message send overrides ---------- */
function applyMessageFlags(chat, m) {
  if (!m) return;
  m.sentAt = m.sentAt || Date.now();
  const ttl = Number((chat.settings && chat.settings.ttl) || chat.ttl || 0);
  if (ttl) m.expiresAt = m.time + ttl;
}
const originalSendMessage = window.sendMessage;
window.sendMessage = async function() {
  const input = $('messageInput');
  if (!input) return;
  const text = input.value.trim();
  if (!text) return;
  const chat = curChat();
  if (!chat) return;
  if (isBlocked(chat)) { toast('This contact is blocked. Unblock them in Privacy or Contacts.'); return; }
  if (chat.group && chat.permissions && chat.permissions.send === 'admins' && !isAdmin(chat, state.name)) {
    toast('Only admins can send messages in this group'); return;
  }
  if (chat.group && chat.announce && !isAdmin(chat, state.name)) {
    toast('Announcement mode is on, only admins can post'); return;
  }
  const before = chat.messages.length;
  await originalSendMessage();
  const m = chat.messages[chat.messages.length - 1];
  if (m && chat.messages.length > before) {
    applyMessageFlags(chat, m);
    delete chat.draft;
    saveChats();
    if (S.linkPreviews && m.kind === 'text' && m.text) attachLinkPreview(chat, m);
    if (chat.ttl) sendControl(chat.code, { t: 'ttl', ms: chat.ttl }, false);
    if (mentionMe(m.text)) sendControl(chat.code, { t: 'mention', n: state.name }, true);
    if (m.kind === 'text') maybeBusinessReply(chat, m);
    renderMessages();
  }
  saveChats();
};
const originalSendAttachment = window.sendAttachment;
window.sendAttachment = async function(opts) {
  const chat = curChat();
  if (!chat || !opts) return originalSendAttachment(opts);
  const before = chat.messages.length;
  const wanted = opts.viewOnce || (opts.kind === 'image' && XA.viewOnceArmed);
  await originalSendAttachment(opts);
  const m = chat.messages[chat.messages.length - 1];
  if (m && chat.messages.length > before) {
    applyMessageFlags(chat, m);
    if (wanted) {
      m.viewOnce = true;
      if (m.eventId) sendControl(chat.code, { t: 'vo', id: m.eventId }, true);
      XA.viewOnceArmed = false;
      const btn = $('xaViewOnceBtn');
      if (btn) btn.classList.remove('on');
      if (m.text) m.text = '';
    }
    if (opts.sticker) {
      m.kind = 'sticker';
      m.stickerImage = opts.localDataUrl || m.dataUrl || '';
      if (m.eventId) sendControl(chat.code, { t: 'stk', id: m.eventId, img: 1 }, false);
      saveChats(); renderMessages();
    }
    if (opts.gif) m.gif = true;
    if (chat.ttl) sendControl(chat.code, { t: 'ttl', ms: chat.ttl }, false);
    saveChats();
    renderMessages();
  }
};
const originalCacheMedia = window.cacheMedia;
window.cacheMedia = function(chat, m) {
  if (S.lowData || !S.autoDownload) return;
  const limit = (Number(S.autoLimit) || 2) * 1024 * 1024;
  if (m && m.size && m.size > limit) return;
  return originalCacheMedia(chat, m);
};
const originalDeliver = window.deliver;
window.deliver = function(chat, msg) {
  originalDeliver(chat, msg);
  applyMessageFlags(chat, msg);
  saveChats();
  maybeBusinessReply(chat, msg);
  if (msg.kind === 'text' && mentionMe(msg.text)) notifyLocal('You were mentioned', (msg.sender || 'Someone') + ' mentioned you', 'ntfy-mention-' + chat.code);
};
const originalSendControl = window.sendControl;
window.sendControl = function(code, obj, ephemeral) {
  if (obj && obj.t === 't' && !S.privacyTyping) return Promise.resolve(null);
  if (obj && obj.t === 's' && !S.readReceipts) return Promise.resolve(null);
  if (obj && obj.t === 's' && S.privacyRead === false) return Promise.resolve(null);
  return originalSendControl(code, obj, ephemeral);
};

/* ---------- read and delivery timestamps ---------- */
const originalHandleControl = window.handleControl;
window.handleControl = function(chat, from, c, base) {
  if (!c || !c.t) return;
  if (c.t === 'lp') {
    const m = chat.messages.find(x => x.eventId === c.id);
    if (m) { m.linkPreview = c.p; saveChats(); if (state.activeCode === chat.code) renderMessages(); }
    return;
  }
  if (c.t === 'ttl') {
    chat.ttl = Number(c.ms) || 0;
    chatSettings(chat).ttl = chat.ttl;
    saveChats();
    if (state.activeCode === chat.code) renderMessages();
    return;
  }
  if (c.t === 'vo') {
    const m = chat.messages.find(x => x.eventId === c.id);
    if (m) { m.viewOnce = true; saveChats(); if (state.activeCode === chat.code) renderMessages(); }
    return;
  }
  if (c.t === 'stk') {
    const m = chat.messages.find(x => x.eventId === c.id);
    if (m) { m.kind = 'sticker'; if (c.img) m.stickerImage = m.dataUrl || m.attachUrl || ''; saveChats(); if (state.activeCode === chat.code) renderMessages(); }
    return;
  }
  if (c.t === 'star') {
    const m = chat.messages.find(x => x.eventId === c.id);
    if (m) { m.starred = true; saveChats(); if (state.activeCode === chat.code) renderMessages(); }
    return;
  }
  if (c.t === 's') {
    const m = chat.messages.find(x => x.eventId === c.id);
    if (m) { m.read = true; m.readAt = Date.now(); saveChats(); if (state.activeCode === chat.code) renderMessages(); }
    return;
  }
  if (c.t === 'poll') {
    const msg = {
      id: c.id || newId(), eventId: base.eventId, sender: from, time: base.time, mine: false,
      status: 'received', kind: 'poll', text: c.q, poll: { q: c.q, options: c.o || [] }, pollVotes: {}
    };
    deliver(chat, msg);
    notifyMsg(msg);
    return;
  }
  if (c.t === 'pv') {
    const m = chat.messages.find(x => x.id === c.id);
    if (m && m.kind === 'poll') {
      m.pollVotes = m.pollVotes || {};
      m.pollVotes[from] = Number(c.v);
      saveChats(); if (state.activeCode === chat.code) renderMessages();
    }
    return;
  }
  if (c.t === 'ev') {
    const msg = {
      id: c.id || newId(), eventId: base.eventId, sender: from, time: base.time, mine: false,
      status: 'received', kind: 'event', text: c.e && c.e.title, event: c.e || {}, rsvps: []
    };
    deliver(chat, msg);
    notifyMsg(msg);
    return;
  }
  if (c.t === 'rsvp') {
    const m = chat.messages.find(x => x.id === c.id);
    if (m && m.kind === 'event') {
      m.rsvps = m.rsvps || [];
      const found = m.rsvps.find(x => x.name === from);
      if (found) found.yes = !!c.y; else m.rsvps.push({ name: from, yes: !!c.y });
      saveChats(); if (state.activeCode === chat.code) renderMessages();
    }
    return;
  }
  if (c.t === 'st') {
    if (!c.id) return;
    if (S.statuses.some(s => s.id === c.id)) return;
    if (S.statusMuted.includes(c.o)) return;
    S.statuses.push({
      id: c.id, owner: c.o || from, mine: false, type: c.k || 'text', text: c.x || '',
      caption: c.c || '', media: c.u || '', bg: c.b || 'linear-gradient(135deg,#1a73e8,#8e44ad)',
      createdAt: c.at || Date.now(), expiresAt: c.ex || (Date.now() + 86400000),
      viewers: [], reactions: {}, seenByMe: false
    });
    saveSettings();
    notifyLocal((c.o || from) + ' posted a status', c.x || c.c || 'Tap Status to view', 'ntfy-status-' + (c.o || from));
    if (XA.page === 'Status') openStatusPage();
    return;
  }
  if (c.t === 'stv') {
    const s = S.statuses.find(x => x.id === c.id && x.mine);
    if (s) {
      s.viewers = s.viewers || [];
      if (!s.viewers.some(v => v.name === (c.to || from))) s.viewers.push({ name: c.to || from, at: Date.now() });
      saveSettings();
    }
    return;
  }
  if (c.t === 'str') {
    const s = S.statuses.find(x => x.id === c.id && x.mine);
    if (s) {
      s.reactions = s.reactions || {};
      s.reactions[c.e] = (s.reactions[c.e] || 0) + 1;
      saveSettings();
    }
    return;
  }
  if (c.t === 'report') {
    S.reports.push({ code: chat.code, title: chat.title, reason: String(c.r || 'No reason given'), at: Date.now(), from });
    saveSettings();
    toast('A report was received from ' + from);
    return;
  }
  if (c.t === 'ginvite') {
    toast((from || 'Someone') + ' invited you to ' + (c.g || 'a group'));
    return;
  }
  if (c.t === 'joinreq') {
    if (!chat.joinRequests) chat.joinRequests = [];
    if (!chat.joinRequests.some(x => x.name === from)) chat.joinRequests.push({ name: from, code: c.c || '', at: Date.now() });
    saveChats();
    toast((from || 'Someone') + ' asked to join ' + (chat.title || chat.code));
    return;
  }
  if (c.t === 'sp') {
    if (c.pack && c.pack.items) {
      const exists = S.stickerPacks.some(p => p.id === c.pack.id);
      if (!exists) { S.stickerPacks.push({ id: c.pack.id, name: c.pack.name || 'Shared pack', items: c.pack.items.slice(0, 50) }); saveSettings(); toast('Sticker pack added, ' + (c.pack.name || 'shared pack')); }
    }
    return;
  }
  if (c.t === 'presence') {
    chat.presence = { name: from, online: !!c.on, at: Date.now() };
    if (state.activeCode === chat.code) updatePresenceLine();
    return;
  }
  if (c.t && c.t.indexOf('vc_') === 0) {
    handleVideoSignal(chat, from, c);
    return;
  }
  return originalHandleControl(chat, from, c, base);
};

/* ---------- notifications ---------- */
function notificationAllowed(chat, msg) {
  if (S.dnd) return false;
  if (inQuietHours()) return false;
  if (!S.notifications) return false;
  if (!chat) return true;
  const sc = chat.settings || {};
  if (sc.muted) return false;
  if (sc.muteUntil && sc.muteUntil > Date.now()) return false;
  if (sc.notify === 'none') return false;
  if (S.mentionOnly && !mentionMe(msg && msg.text)) return false;
  if (sc.notify === 'mentions' && !mentionMe(msg && msg.text)) return false;
  if (isBlocked(chat)) return false;
  return true;
}
function notifyLocal(title, body, tag) {
  if (!notificationAllowed(null, null)) return;
  if ('Notification' in window && Notification.permission === 'granted') {
    try { new Notification(title, { body, tag: tag || 'ntfy-chat', icon: 'favicon.ico' }); } catch(_) {}
  }
  toast(title + ', ' + body, 3800);
  S.notifHistory.unshift({ title, body, at: Date.now() });
  S.notifHistory = S.notifHistory.slice(0, 50);
  saveSettings();
}
const originalNotifyMsg = window.notifyMsg;
window.notifyMsg = function(msg) {
  let chat = null;
  for (const c of state.chats) { if (c.messages && c.messages.indexOf(msg) > -1) { chat = c; break; } }
  if (!notificationAllowed(chat, msg)) {
    if (chat && !S.dnd && !inQuietHours()) {
      S.notifHistory.unshift({ title: (chat.title || chat.code) + ', silenced', body: 'A message arrived', at: Date.now() });
      S.notifHistory = S.notifHistory.slice(0, 50);
      saveSettings();
    }
    return;
  }
  const title = chat ? (chat.title || chat.code) + ', ' + (msg.sender || 'New message') : (msg.sender || 'New message');
  let body = 'New message';
  if (S.notifPreview) {
    body = msg.kind === 'image' ? 'Photo' : msg.kind === 'audio' ? 'Voice message' : msg.kind === 'poll' ? 'Poll' : msg.kind === 'event' ? 'Event' : msg.kind === 'sticker' ? 'Sticker' : (msg.text || 'New message');
  }
  if ('Notification' in window && Notification.permission === 'granted') {
    try { new Notification(title, { body, tag: 'ntfy-' + (chat ? chat.code : 'chat'), icon: 'favicon.ico', silent: true }); } catch(_) {}
  }
  const tone = (chat && chat.settings && chat.settings.tone) || 'default';
  playChatTone(tone);
  S.notifHistory.unshift({ title, body, at: Date.now() });
  S.notifHistory = S.notifHistory.slice(0, 50);
  saveSettings();
  if (document.visibilityState === 'visible' && (!chat || state.activeCode !== chat.code)) {
    toast(title + ', ' + body, 3400);
  }
};
function playChatTone(tone) {
  if (tone === 'silent') return;
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const patterns = { default: [[660, .08]], chime: [[880, .1], [1170, .12]], drop: [[520, .12], [390, .16]], pulse: [[740, .09], [740, .09]] };
    const seq = patterns[tone] || patterns.default;
    let at = ctx.currentTime;
    seq.forEach(x => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = x[0];
      g.gain.value = .06;
      o.connect(g); g.connect(ctx.destination);
      o.start(at); o.stop(at + x[1]);
      at += x[1] + .05;
    });
  } catch(_) {}
}

/* ---------- presence ---------- */
let presenceTimer = null;
function sendPresence() {
  if (!navigator.onLine) return;
  state.chats.forEach(c => {
    if (c.own) return;
    if (!S.privacyOnline && !S.privacyLastSeen) return;
    sendControl(c.code, { t: 'presence', on: S.privacyOnline ? 1 : 0, l: S.privacyLastSeen ? Date.now() : 0 }, true);
  });
}
function updatePresenceLine() {
  const chat = curChat();
  const line = $('typingIndicator');
  if (!line || !chat || !chat.presence) return;
  if (chat.presence.online) {
    line.textContent = chat.presence.name + ' is online';
    line.style.display = 'inline';
    clearTimeout(updatePresenceLine._t);
    updatePresenceLine._t = setTimeout(() => { line.textContent = ''; line.style.display = 'none'; }, 8000);
  }
}

/* ---------- business auto replies ---------- */
function businessOpen() {
  const b = S.business;
  if (!b.enabled) return false;
  const now = new Date();
  const cur = now.getHours() * 60 + now.getMinutes();
  const a = String(b.hoursOpen || '09:00').split(':').map(Number);
  const z = String(b.hoursClose || '17:00').split(':').map(Number);
  const open = (a[0] || 0) * 60 + (a[1] || 0);
  const close = (z[0] || 0) * 60 + (z[1] || 0);
  if (open === close) return true;
  return cur >= open && cur < close;
}
async function maybeBusinessReply(chat, msg) {
  if (!chat || chat.own || msg.mine) return;
  if (!S.business.enabled) return;
  const last = chat.lastAutoReply || 0;
  if (Date.now() - last < 12 * 3600000) return;
  let text = '';
  if (S.business.awayOn && (!businessOpen() || S.business.away)) text = S.business.away;
  else if (S.business.greetingOn && (chat.messages || []).filter(m => m.mine).length === 0) text = S.business.greeting;
  if (!text) return;
  chat.lastAutoReply = Date.now();
  const m = { id: newId(), text, sender: state.name, time: Date.now(), mine: true, status: 'sending', kind: 'text', auto: true };
  chat.messages.push(m);
  saveChats();
  await sendTextPayload(chat, state.name, text, null, m);
  renderMessages();
}

async function sendProduct(p) {
  const chat = curChat();
  if (!chat) { toast('Open a chat first'); return; }
  const text = 'Product, ' + p.name + ', ' + p.price + (p.desc ? '. ' + p.desc : '');
  const msg = { id: newId(), text, sender: state.name, time: Date.now(), mine: true, status: 'sending', kind: 'text', product: p };
  chat.messages.push(msg);
  saveChats(); renderMessages();
  await sendTextPayload(chat, state.name, text, null, msg);
  if (S.business.verified) sendControl(chat.code, { t: 'business', n: S.business.name, v: 1 }, true);
}

/* ---------- stickers and GIF ---------- */
function openStickerPicker(packId) {
  const sheet = modalSheet('Stickers and GIF');
  const chat = curChat();
  if (!chat) { sheet.body.appendChild(mk('p', 'xa-hint', 'Open a chat first.')); return; }
  const tabs = mk('div', 'xa-chips');
  const searchLine = mk('div', 'xa-search-line');
  searchLine.innerHTML = ic('search', 16);
  const search = document.createElement('input');
  search.placeholder = 'Search stickers';
  searchLine.appendChild(search);
  const grid = mk('div', 'xa-chips');
  let active = packId || (S.stickerPacks[0] && S.stickerPacks[0].id) || '';
  function paint() {
    tabs.innerHTML = '';
    S.stickerPacks.forEach(p => tabs.appendChild(chip(p.name, p.id === active, () => { active = p.id; search.value = ''; paint(); })));
    tabs.appendChild(chip('Favourites', false, () => { active = 'fav'; paint(); }));
    tabs.appendChild(chip('Custom', false, () => { active = 'custom'; paint(); }));
    const q = search.value.trim().toLowerCase();
    grid.innerHTML = '';
    if (active === 'custom') {
      S.customStickers.forEach(s => {
        const img = mk('img'); img.src = safeUrl(s); img.alt = 'Sticker';
        img.style.cssText = 'width:64px;height:64px;object-fit:contain;border-radius:10px;background:var(--input-bg)';
        const b = mk('button', 'xa-chip'); b.style.padding = '3px'; b.appendChild(img);
        b.addEventListener('click', () => { closeSheet(); sendCustomSticker(s); });
        grid.appendChild(b);
      });
      if (!S.customStickers.length) grid.appendChild(mk('p', 'xa-hint', 'No custom stickers yet. Add some in Settings, Stickers.'));
      return;
    }
    if (active === 'fav') {
      S.favStickers.forEach(s => {
        const b = mk('button', 'xa-chip');
        b.style.fontSize = '26px';
        b.textContent = s;
        b.addEventListener('click', () => { closeSheet(); sendEmojiSticker(s); });
        grid.appendChild(b);
      });
      if (!S.favStickers.length) grid.appendChild(mk('p', 'xa-hint', 'No favourite stickers yet. Long tap a sticker to favourite it.'));
      return;
    }
    const pack = S.stickerPacks.find(p => p.id === active) || S.stickerPacks[0];
    if (!pack) return;
    pack.items.filter(x => !q || x.includes(q)).forEach(item => {
      const b = mk('button', 'xa-chip');
      b.style.fontSize = '26px';
      b.textContent = item;
      b.title = 'Send sticker. Right click to favourite.';
      b.addEventListener('click', () => { closeSheet(); sendEmojiSticker(item); });
      b.addEventListener('contextmenu', e => {
        e.preventDefault();
        if (!S.favStickers.includes(item)) S.favStickers.push(item);
        saveSettings(); toast('Sticker added to favourites');
      });
      grid.appendChild(b);
    });
  }
  search.addEventListener('input', paint);
  paint();
  sheet.body.append(tabs, searchLine, grid);
  const share = pageBtn('Share this pack', 'forward', () => {
    const pack = S.stickerPacks.find(p => p.id === active);
    if (!pack) { toast('Open a pack first'); return; }
    sendControl(chat.code, { t: 'sp', pack: { id: pack.id, name: pack.name, items: pack.items } }, false);
    toast('Sticker pack shared');
  }, 'sm');
  sheet.body.appendChild(actionsRow([share]));
  const gi = mk('div', 'xa-search-line');
  gi.innerHTML = ic('search', 16);
  const gq = document.createElement('input'); gq.placeholder = 'Search GIF and press Enter';
  gi.appendChild(gq);
  const gres = mk('div', 'xa-chips');
  gq.addEventListener('keydown', async e => {
    if (e.key !== 'Enter') return;
    const list = await searchGifs(gq.value.trim());
    gres.innerHTML = '';
    if (!list.length) { gres.appendChild(mk('p', 'xa-hint', 'No GIF results.')); return; }
    list.forEach(g => {
      const img = mk('img'); img.src = g.preview; img.alt = g.title || 'GIF';
      img.style.cssText = 'width:80px;height:60px;object-fit:cover;border-radius:8px';
      const b = mk('button', 'xa-chip'); b.style.padding = '3px'; b.appendChild(img);
      b.addEventListener('click', () => { closeSheet(); sendGif(g); });
      gres.appendChild(b);
    });
  });
  sheet.body.append(gi, gres);
}
async function sendEmojiSticker(item) {
  const chat = curChat();
  if (!chat) return;
  const msg = { id: newId(), text: item, sender: state.name, time: Date.now(), mine: true, status: 'sending', kind: 'sticker' };
  chat.messages.push(msg);
  saveChats(); renderMessages();
  await sendTextPayload(chat, state.name, item, null, msg);
  if (msg.eventId) sendControl(chat.code, { t: 'stk', id: msg.eventId }, false);
  saveChats(); renderMessages();
}
async function sendCustomSticker(dataUrl) {
  if (!dataUrl) return;
  const blob = dataURLtoBlob(dataUrl);
  await sendAttachment({ blob, kind: 'image', fileName: 'sticker.png', mime: blob.type || 'image/png', localDataUrl: dataUrl, sticker: true });
}
async function searchGifs(q) {
  if (!q) return [];
  try {
    const res = await fetch('https://api.giphy.com/v1/gifs/search?api_key=dc6zaTOxFJmzC&limit=12&rating=pg&q=' + encodeURIComponent(q));
    const j = await res.json();
    return (j.data || []).map(g => ({
      id: g.id,
      title: g.title || 'GIF',
      preview: g.images && g.images.fixed_height_small ? g.images.fixed_height_small.url : (g.images && g.images.original ? g.images.original.url : ''),
      original: g.images && g.images.original ? g.images.original.url : ''
    })).filter(g => g.preview && g.original);
  } catch(_) { return []; }
}
async function sendGif(g) {
  try {
    const blob = await (await fetch(g.original)).blob();
    if (blob.size > 20 * 1024 * 1024) { toast('That GIF is too large'); return; }
    await sendAttachment({ blob, kind: 'image', fileName: 'gif-' + g.id + '.gif', mime: 'image/gif', gif: true });
  } catch(_) { toast('Could not fetch that GIF'); }
}

/* ---------- view once and disappearing ---------- */
function cleanExpired() {
  let changed = false;
  const now = Date.now();
  state.chats.forEach(chat => {
    const msgs = chat.messages || [];
    const keep = msgs.filter(m => !m.expiresAt || m.expiresAt > now || m.pinned || m.starred);
    if (keep.length !== msgs.length) {
      chat.messages = keep;
      changed = true;
      if (state.activeCode === chat.code) renderMessages();
    }
  });
  const alive = S.statuses.filter(statusAlive);
  if (alive.length !== S.statuses.length) { S.statuses = alive; saveSettings(); changed = true; }
  if (changed) { saveChats(); renderChatList(); }
}
function flushScheduled() {
  const now = Date.now();
  state.chats.forEach(chat => {
    const due = (chat.scheduled || []).filter(s => s.at <= now);
    if (!due.length) return;
    chat.scheduled = chat.scheduled.filter(s => s.at > now);
    due.forEach(async s => {
      if (!state.chats.some(c => c.code === chat.code)) return;
      const msg = { id: newId(), text: s.text, sender: state.name, time: Date.now(), mine: true, status: 'sending', kind: 'text' };
      chat.messages.push(msg);
      saveChats();
      await sendTextPayload(chat, state.name, s.text, null, msg);
      renderChatList();
      if (state.activeCode === chat.code) renderMessages();
      toast('Scheduled message sent to ' + (chat.title || chat.code));
    });
  });
}
function flushReminders() {
  const now = Date.now();
  const due = S.reminders.filter(r => r.at <= now);
  if (!due.length) return;
  S.reminders = S.reminders.filter(r => r.at > now);
  saveSettings();
  due.forEach(r => notifyLocal('Message reminder', r.text || 'A message you saved', 'ntfy-reminder'));
}
async function flushFailed() {
  if (!navigator.onLine) return;
  for (const chat of state.chats) {
    for (const m of (chat.messages || [])) {
      if (!m.mine || m.status !== 'failed' || m.eventId || m.kind !== 'text' || !m.text) continue;
      m.status = 'sending';
      saveChats();
      try { await sendTextPayload(chat, state.name, m.text, m.quote || null, m); } catch(_) {}
    }
  }
  renderChatList();
  if (state.activeCode) renderMessages();
}
async function tick() {
  cleanExpired();
  flushScheduled();
  flushReminders();
  flushFailed();
  syncRail();
  const dot = Q('#xaRailDot');
  if (dot) dot.classList.toggle('off', !navigator.onLine);
}
function updateConnectionBanner() {
  let b = Q('#xaBanner');
  if (!b) {
    b = mk('div', 'xa-banner');
    b.id = 'xaBanner';
    document.body.appendChild(b);
  }
  if (!navigator.onLine) {
    b.textContent = 'No connection. Messages will be retried when the network returns.';
    b.classList.add('show');
    document.body.classList.add('xa-offline');
  } else {
    b.classList.remove('show');
    document.body.classList.remove('xa-offline');
    flushFailed();
  }
  syncRail();
}
/* ---------- real time voice and video calls ---------- */
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] };
let incomingRing = null, ringbackTimer = null;
function callCtx() { try { return getAudioCtx(); } catch(_) { return null; } }
function beep(freq, dur, when) {
  const ctx = callCtx();
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.value = freq; g.gain.value = .05;
  o.connect(g); g.connect(ctx.destination);
  const t0 = ctx.currentTime + (when || 0);
  o.start(t0); o.stop(t0 + dur);
}
function startIncomingRing() {
  stopIncomingRing();
  const ring = () => { beep(760, .18, 0); beep(620, .18, .23); beep(760, .18, .46); };
  ring();
  incomingRing = setInterval(ring, 1800);
}
function stopIncomingRing() { if (incomingRing) clearInterval(incomingRing); incomingRing = null; }
function startRingback() {
  stopRingback();
  ringbackTimer = setInterval(() => beep(480, .25), 2200);
}
function stopRingback() { if (ringbackTimer) clearInterval(ringbackTimer); ringbackTimer = null; }

function ensureCallUI() {
  if ($('xaCallScreen')) return;
  const el = mk('div', 'xa-call-screen');
  el.id = 'xaCallScreen';
  const top = mk('div', 'xa-call-top');
  const icon = mk('span'); icon.innerHTML = ic('video', 18);
  const title = mk('b', null, 'Call');
  title.id = 'xaCallTitle';
  const status = mk('span', null, 'Connecting');
  status.id = 'xaCallStatus';
  const timer = mk('span', null, '0:00');
  timer.id = 'xaCallTimer';
  top.append(icon, title, status, timer);
  const grid = mk('div', 'xa-video-grid');
  grid.id = 'xaVideoGrid';
  const tools = mk('div', 'xa-call-tools');
  const tool = (id, iconName, label, fn, cls) => {
    const b = mk('button', 'xa-call-tool ' + (cls || ''));
    b.id = id; b.type = 'button'; b.title = label; b.setAttribute('aria-label', label);
    b.innerHTML = ic(iconName, 20);
    b.addEventListener('click', fn);
    return b;
  };
  tools.append(
    tool('xaMuteBtn', 'mic', 'Mute', toggleCallMute),
    tool('xaCamBtn', 'camera', 'Camera', toggleCallCamera),
    tool('xaScreenBtn', 'screen', 'Share screen', toggleScreenShare),
    tool('xaPartsBtn', 'community', 'Participants', openParticipants),
    tool('xaEndBtn', 'phone', 'End call', () => endCall('ended'), 'end')
  );
  el.append(top, grid, tools);
  document.body.appendChild(el);
}
function setCallStatus(text) { const e = $('xaCallStatus'); if (e) e.textContent = text; }
function callTile(id, name, video, muted) {
  let tile = Q('[data-peer="' + id + '"]');
  if (tile) return tile;
  tile = mk('div', 'xa-video-tile');
  tile.dataset.peer = id;
  const v = document.createElement('video');
  v.autoplay = true; v.playsInline = true;
  if (id === 'local') v.muted = true;
  tile.appendChild(v);
  const nm = mk('div', 'xa-tile-name', name + (muted ? ', muted' : ''));
  tile.appendChild(nm);
  const q = mk('div', 'xa-tile-quality');
  q.dataset.q = 'good';
  tile.appendChild(q);
  Q('#xaVideoGrid').appendChild(tile);
  return tile;
}
function attachStream(id, stream, name, muted) {
  const tile = callTile(id, name || id, true, muted);
  const v = tile.querySelector('video');
  if (v && stream) { try { v.srcObject = stream; v.play().catch(() => {}); } catch(_) {} }
}
async function getCallMedia(video) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Camera and microphone are not available');
  const quality = S.callQuality === 'low' ? { width: 640, height: 360 } : S.callQuality === 'high' ? { width: 1280, height: 720 } : { width: 960, height: 540 };
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: true, video: video ? quality : false });
  } catch(err) {
    if (video) {
      try { return await navigator.mediaDevices.getUserMedia({ audio: true, video: false }); }
      catch(_) {}
    }
    try {
      toast('No microphone, joining in listen only mode');
      return new MediaStream();
    } catch(_) { return new MediaStream(); }
  }
}
function vidTrack() {
  if (!XA.vc) return null;
  if (XA.vc.screen) { const t = XA.vc.screen.getVideoTracks()[0]; if (t) return t; }
  const s = XA.vc.localStream;
  return s ? s.getVideoTracks()[0] : null;
}
function addLocalTracks(pc) {
  const v = XA.vc;
  if (!v || !v.localStream) return;
  v.localStream.getAudioTracks().forEach(t => { try { pc.addTrack(t, v.localStream); } catch(_) {} });
  const vid = vidTrack();
  if (vid) { try { pc.addTrack(vid, v.screen || v.localStream); } catch(_) {} }
}
function createPeer(id, initiator) {
  const v = XA.vc;
  if (!v || v.peers.has(id)) return v && v.peers.get(id);
  const pc = new RTCPeerConnection(ICE);
  const peer = { id, pc, stream: new MediaStream(), candidates: [], remoteSet: false, video: true, name: id };
  v.peers.set(id, peer);
  addLocalTracks(pc);
  pc.ontrack = ev => {
    try { peer.stream.addTrack(ev.track); } catch(_) {}
    attachStream(id, peer.stream, peer.name, false);
  };
  pc.onicecandidate = ev => {
    if (ev.candidate) sendControl(v.chat.code, { t: 'vc_ice', to: id, from: state.name, c: ev.candidate.toJSON() }, true);
  };
  pc.onconnectionstatechange = () => {
    const st = pc.connectionState;
    if (st === 'connected' && !v.connectedAt) { v.connectedAt = Date.now(); stopRingback(); setCallStatus('Connected'); }
    if (st === 'failed') { try { pc.restartIce(); } catch(_) {} if (initiator) makeOffer(peer); }
    if (st === 'disconnected') setCallStatus('Reconnecting');
    if (st === 'connected') setCallStatus('Connected');
  };
  pc.oniceconnectionstatechange = () => {
    if (pc.iceConnectionState === 'failed') { try { pc.restartIce(); } catch(_) {} if (initiator) makeOffer(peer); }
  };
  if (initiator) makeOffer(peer);
  return peer;
}
async function makeOffer(peer) {
  const v = XA.vc;
  if (!v) return;
  try {
    const offer = await peer.pc.createOffer();
    await peer.pc.setLocalDescription(offer);
    sendControl(v.chat.code, { t: 'vc_offer', to: peer.id, from: state.name, sdp: peer.pc.localDescription }, true);
  } catch(err) { toast('Call setup failed, ' + ((err && err.message) || 'unknown error')); }
}
async function handleVideoSignal(chat, from, c) {
  if (!c || !c.t) return;
  if (c.to && c.to !== state.name) return;
  if (from === state.name) return;
  if (XA.vc && XA.vc.chat.code !== chat.code) {
    if (c.t === 'vc_ring') sendControl(chat.code, { t: 'vc_busy', to: from, from: state.name }, true);
    return;
  }
  if (c.t === 'vc_ring') {
    if (XA.vc) { sendControl(chat.code, { t: 'vc_busy', to: from, from: state.name }, true); return; }
    if (S.callPrivacy === 'nobody') { sendControl(chat.code, { t: 'vc_decline', to: from, from: state.name }, true); return; }
    if (S.callPrivacy === 'contacts' && !state.contacts.some(x => x.name === from || x.number === chat.code)) {
      sendControl(chat.code, { t: 'vc_decline', to: from, from: state.name }, true); return;
    }
    XA.pendingCall = { chat, from, video: !!c.video };
    showIncomingCall(chat, from, !!c.video);
    return;
  }
  if (c.t === 'vc_accept') {
    if (XA.vc && XA.vc.direction === 'out' && !XA.vc.chat.group) {
      stopRingback();
      setCallStatus('Connecting');
      createPeer(c.from, true);
    }
    return;
  }
  if (c.t === 'vc_decline') {
    if (XA.pendingCall) { XA.pendingCall = null; hideIncomingCall(); }
    toast((from || 'The other side') + ' declined the call');
    if (XA.vc) endCall('declined', false);
    return;
  }
  if (c.t === 'vc_busy') {
    toast((from || 'The other side') + ' is in another call');
    if (XA.vc) endCall('busy', false);
    return;
  }
  if (c.t === 'vc_join') {
    if (!XA.vc || XA.vc.chat.code !== chat.code) {
      if (chat.group) showGroupCallInvite(chat, from, !!c.video);
      return;
    }
    if (from === state.name) return;
    attachStream(from, null, from, false);
    createPeer(from, true);
    return;
  }
  if (c.t === 'vc_offer') {
    if (!XA.vc) return;
    const peer = createPeer(from, false);
    try {
      await peer.pc.setRemoteDescription(new RTCSessionDescription(c.sdp));
      peer.remoteSet = true;
      for (const cand of peer.candidates.splice(0)) { try { await peer.pc.addIceCandidate(cand); } catch(_) {} }
      const ans = await peer.pc.createAnswer();
      await peer.pc.setLocalDescription(ans);
      sendControl(XA.vc.chat.code, { t: 'vc_answer', to: from, from: state.name, sdp: peer.pc.localDescription }, true);
    } catch(err) { toast('Could not answer the call'); }
    return;
  }
  if (c.t === 'vc_answer') {
    if (!XA.vc) return;
    const peer = XA.vc.peers.get(from);
    if (!peer) return;
    try {
      await peer.pc.setRemoteDescription(new RTCSessionDescription(c.sdp));
      peer.remoteSet = true;
      for (const cand of peer.candidates.splice(0)) { try { await peer.pc.addIceCandidate(cand); } catch(_) {} }
    } catch(_) {}
    return;
  }
  if (c.t === 'vc_ice') {
    if (!XA.vc) return;
    const peer = XA.vc.peers.get(from);
    if (!peer) return;
    const cand = new RTCIceCandidate(c.c);
    if (peer.remoteSet) { try { await peer.pc.addIceCandidate(cand); } catch(_) {} }
    else peer.candidates.push(cand);
    return;
  }
  if (c.t === 'vc_end') {
    if (XA.pendingCall && XA.pendingCall.from === from) { hideIncomingCall(); return; }
    if (!XA.vc) return;
    const peer = XA.vc.peers.get(from);
    if (peer) {
      try { peer.pc.close(); } catch(_) {}
      XA.vc.peers.delete(from);
      const tile = Q('[data-peer="' + from + '"]');
      if (tile) tile.remove();
      if (!XA.vc.peers.size) endCall('ended', false);
    }
    return;
  }
  if (c.t === 'vc_kick') { if (XA.vc) endCall('removed', false); return; }
  if (c.t === 'vc_mute') {
    if (!XA.vc) return;
    const tile = Q('[data-peer="' + from + '"] .xa-tile-name');
    if (tile) tile.textContent = from + (c.m ? ', muted' : '');
    return;
  }
}
function showIncomingCall(chat, from, video) {
  let el = $('xaIncoming');
  if (!el) {
    el = mk('div', 'xa-call-incoming');
    el.id = 'xaIncoming';
    document.body.appendChild(el);
  }
  el.innerHTML = '';
  const c = mk('div', 'xa-card');
  const av = mk('div', 'xa-avatar lg brand', avatarText(from));
  c.append(av, mk('b', null, from + ' is calling'), mk('p', 'xa-hint', video ? 'Incoming video call' : 'Incoming voice call'));
  const row = mk('div', 'xa-toolbar');
  const decline = mk('button', 'xa-call-tool end');
  decline.innerHTML = ic('phone', 20);
  decline.title = 'Decline';
  decline.addEventListener('click', () => {
    sendControl(chat.code, { t: 'vc_decline', to: from, from: state.name }, true);
    hideIncomingCall();
    addCallRecord(chat, 0, 'declined', video, 'in');
  });
  const accept = mk('button', 'xa-call-tool accept');
  accept.innerHTML = ic('phone', 20);
  accept.title = 'Accept';
  accept.addEventListener('click', acceptIncomingCall);
  row.append(decline, accept);
  c.appendChild(row);
  el.appendChild(c);
  el.classList.add('show');
  startIncomingRing();
  clearTimeout(showIncomingCall._timeout);
  showIncomingCall._timeout = setTimeout(() => {
    if (XA.pendingCall) {
      sendControl(chat.code, { t: 'vc_decline', to: from, from: state.name }, true);
      addCallRecord(chat, 0, 'missed', video, 'in');
      hideIncomingCall();
    }
  }, 45000);
}
function hideIncomingCall() {
  const el = $('xaIncoming');
  if (el) el.classList.remove('show');
  stopIncomingRing();
  XA.pendingCall = null;
}
async function acceptIncomingCall() {
  const p = XA.pendingCall;
  if (!p) return;
  hideIncomingCall();
  await startCall(p.video ? 'video' : 'audio', { chat: p.chat, from: p.from, incoming: true });
  sendControl(p.chat.code, { t: 'vc_accept', to: p.from, from: state.name }, true);
}
function showGroupCallInvite(chat, from, video) {
  toast(from + ' started a ' + (video ? 'video' : 'voice') + ' call in ' + (chat.title || chat.code));
  if (XA.groupCallInvite) return;
  XA.groupCallInvite = true;
  const sheet = modalSheet('Group call');
  sheet.body.appendChild(mk('p', 'xa-hint', from + ' started a ' + (video ? 'video' : 'voice') + ' call in this group.'));
  sheet.body.appendChild(pageBtn('Join call', video ? 'video' : 'phone', () => { closeSheet(); XA.groupCallInvite = false; startCall(video ? 'video' : 'audio'); }, 'primary'));
  sheet.el.addEventListener('click', e => { if (e.target === sheet.el) XA.groupCallInvite = false; });
}
async function startCall(mode, incoming) {
  const chat = (incoming && incoming.chat) || currentChatOrToast();
  if (!chat) return;
  if (XA.vc) { toast('A call is already in progress'); return; }
  if (!window.RTCPeerConnection) { toast('This browser does not support WebRTC calls'); return; }
  const video = mode === 'video';
  ensureCallUI();
  XA.vc = {
    chat, mode, video, peers: new Map(), localStream: null, screen: null,
    startedAt: Date.now(), connectedAt: 0, direction: incoming && incoming.incoming ? 'in' : 'out',
    timer: null, stats: null, muted: false, camOn: video, ended: false, incoming: !!(incoming && incoming.incoming)
  };
  $('xaCallScreen').classList.add('show');
  $('xaCallScreen').setAttribute('aria-hidden', 'false');
  $('xaVideoGrid').innerHTML = '';
  $('xaCallTitle').textContent = (chat.title || chat.code) + ', ' + (video ? 'video call' : 'voice call');
  setCallStatus(incoming ? 'Connecting' : (chat.group ? 'Starting group call' : 'Calling'));
  $('xaCallTimer').textContent = '0:00';
  XA.vc.timer = setInterval(() => {
    if (!XA.vc) return;
    const t = $('xaCallTimer');
    if (t) t.textContent = fmtClock(Date.now() - (XA.vc.connectedAt || XA.vc.startedAt));
  }, 1000);
  const stream = await getCallMedia(video);
  if (!XA.vc) { stream.getTracks().forEach(t2 => t2.stop()); return; }
  XA.vc.localStream = stream;
  attachStream('local', stream, 'You', false);
  if (!(incoming && incoming.incoming)) {
    if (chat.group) {
      sendControl(chat.code, { t: 'vc_join', from: state.name, video: video ? 1 : 0 }, true);
      setCallStatus('Waiting for participants');
    } else {
      sendControl(chat.code, { t: 'vc_ring', from: state.name, video: video ? 1 : 0 }, true);
      startRingback();
    }
  }
  XA.vc.stats = setInterval(pollCallStats, 3000);
  if (!incoming) {
    XA.vc.timeout = setTimeout(() => {
      if (XA.vc && !XA.vc.connectedAt) { toast('No answer'); endCall('missed'); }
    }, 45000);
  }
}
function endCall(reason, send) {
  const v = XA.vc;
  if (!v) return;
  if (send !== false) { try { sendControl(v.chat.code, { t: 'vc_end', from: state.name }, true); } catch(_) {} }
  stopRingback();
  clearInterval(v.timer); clearInterval(v.stats);
  if (v.timeout) clearTimeout(v.timeout);
  v.peers.forEach(p => { try { p.pc.close(); } catch(_) {} });
  if (v.localStream) v.localStream.getTracks().forEach(t => { try { t.stop(); } catch(_) {} });
  if (v.screen) v.screen.getTracks().forEach(t => { try { t.stop(); } catch(_) {} });
  const duration = Math.floor((Date.now() - (v.connectedAt || v.startedAt)) / 1000);
  if (!v.incoming || reason === 'declined') addCallRecord(v.chat, duration, reason || 'ended', v.video, v.incoming ? 'in' : 'out');
  else addCallRecord(v.chat, duration, reason || 'ended', v.video, 'in');
  XA.vc = null;
  const screen = $('xaCallScreen');
  if (screen) { screen.classList.remove('show'); screen.setAttribute('aria-hidden', 'true'); }
  hideIncomingCall();
  toast('Call ended' + (duration > 1 ? ', ' + fmtClock(duration * 1000) : ''));
}
function addCallRecord(chat, duration, status, video, dir) {
  if (!chat) return;
  const msg = {
    id: newId(), time: Date.now(), mine: dir === 'out', kind: 'call', status: 'received', sender: state.name,
    video: !!video, call: { dir: dir || 'out', status: status || 'ended', duration: Math.max(0, duration), encrypted: true, video: !!video }
  };
  chat.messages.push(msg);
  saveChats(); renderChatList();
  if (state.activeCode === chat.code) renderMessages();
}
function toggleCallMute() {
  const v = XA.vc;
  if (!v || !v.localStream) return;
  v.muted = !v.muted;
  v.localStream.getAudioTracks().forEach(t => { t.enabled = !v.muted; });
  const b = $('xaMuteBtn');
  if (b) b.classList.toggle('on', v.muted);
  sendControl(v.chat.code, { t: 'vc_mute', from: state.name, m: v.muted ? 1 : 0 }, true);
  toast(v.muted ? 'Microphone muted' : 'Microphone on');
}
function toggleCallCamera() {
  const v = XA.vc;
  if (!v || !v.localStream) return;
  v.camOn = !v.camOn;
  v.localStream.getVideoTracks().forEach(t => { t.enabled = v.camOn; });
  const b = $('xaCamBtn');
  if (b) b.classList.toggle('on', !v.camOn);
  toast(v.camOn ? 'Camera on' : 'Camera off');
}
async function toggleScreenShare() {
  const v = XA.vc;
  if (!v) return;
  if (v.screen) {
    v.screen.getTracks().forEach(t => { try { t.stop(); } catch(_) {} });
    v.screen = null;
    const cam = v.localStream ? v.localStream.getVideoTracks()[0] : null;
    v.peers.forEach(p => {
      const sender = p.pc.getSenders().find(s => s.track && (s.track.kind === 'video' || (cam && s.track.id === cam.id)));
      if (sender && cam) sender.replaceTrack(cam).catch(() => {});
    });
    attachStream('local', v.localStream, 'You', false);
    $('xaScreenBtn').classList.remove('on');
    return;
  }
  try {
    if (!navigator.mediaDevices.getDisplayMedia) { toast('Screen sharing is not available in this browser'); return; }
    const screen = await navigator.mediaDevices.getDisplayMedia({ video: true });
    v.screen = screen;
    const track = screen.getVideoTracks()[0];
    v.peers.forEach(p => {
      const sender = p.pc.getSenders().find(s => s.track && s.track.kind === 'video');
      if (sender) sender.replaceTrack(track).catch(() => {});
      else p.pc.addTrack(track, screen);
    });
    attachStream('local', screen, 'You, screen', false);
    $('xaScreenBtn').classList.add('on');
    track.addEventListener('ended', () => { if (XA.vc && XA.vc.screen) toggleScreenShare(); });
  } catch(_) { toast('Screen share cancelled'); }
}
function openParticipants() {
  const v = XA.vc;
  if (!v) return;
  const sheet = modalSheet('Call participants');
  sheet.body.appendChild(row('You', 'This device', mk('span', 'xa-badge ok', 'Connected')));
  v.peers.forEach(p => {
    const r = mk('div', 'xa-row');
    const m = mk('div', 'xa-row-main');
    m.appendChild(mk('b', null, p.name || p.id));
    m.appendChild(mk('span', null, p.pc.connectionState || 'connecting'));
    r.appendChild(m);
    r.appendChild(pageBtn('Mute', 'mic', () => { sendControl(v.chat.code, { t: 'vc_mute', to: p.id, from: state.name, m: 1 }, true); toast('Mute request sent'); }, 'sm'));
    r.appendChild(pageBtn('Remove', null, () => { sendControl(v.chat.code, { t: 'vc_kick', to: p.id, from: state.name }, true); try { p.pc.close(); } catch(_) {} v.peers.delete(p.id); const t = Q('[data-peer="' + p.id + '"]'); if (t) t.remove(); }, 'sm danger'));
    sheet.body.appendChild(r);
  });
  if (!v.peers.size) sheet.body.appendChild(mk('p', 'xa-hint', 'Waiting for the other side to connect.'));
}
async function pollCallStats() {
  const v = XA.vc;
  if (!v) return;
  for (const peer of v.peers.values()) {
    try {
      const stats = await peer.pc.getStats();
      let lost = 0, received = 0, bitrate = 0;
      stats.forEach(r => {
        if (r.type === 'inbound-rtp') {
          lost += r.packetsLost || 0;
          received += r.packetsReceived || 0;
          if (peer.lastBytes && peer.lastAt && r.bytesReceived) bitrate = (r.bytesReceived - peer.lastBytes) * 8 / ((Date.now() - peer.lastAt) / 1000);
          if (r.bytesReceived) { peer.lastBytes = r.bytesReceived; peer.lastAt = Date.now(); }
        }
      });
      const loss = received ? lost / (lost + received) : 0;
      const dot = Q('[data-peer="' + peer.id + '"] .xa-tile-quality');
      if (dot) {
        dot.className = 'xa-tile-quality ' + (loss > 0.08 || bitrate < 80000 ? 'bad' : loss > 0.03 ? 'warn' : '');
        dot.title = 'Quality, ' + Math.round(loss * 100) + ' percent loss, ' + Math.round(bitrate / 1000) + ' kbps';
      }
    } catch(_) {}
  }
}
async function testCallDevices() {
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
    s.getTracks().forEach(t => t.stop());
    toast('Camera and microphone are working');
  } catch(err) {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      s.getTracks().forEach(t => t.stop());
      toast('Microphone works, camera is not available');
    } catch(_) { toast('Camera and microphone permission was refused'); }
  }
}

/* ---------- backup, export and diagnostics ---------- */
function downloadBlob(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => { try { URL.revokeObjectURL(url); } catch(_) {} }, 5000);
}
function downloadJson(name, obj) { downloadBlob(name, new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' })); }
function backupObject() {
  return {
    app: 'ntfy-chat', version: 3, exportedAt: Date.now(), name: state.name, code: ownCode(),
    contacts: state.contacts, chats: state.chats, settings: S
  };
}
async function exportEncryptedBackup() {
  if (!vaultAvailable()) { toast('Encryption is not available on this page'); return; }
  const pass = await uiPrompt('Choose a passcode for this backup. You will need it to import.', '', { title: 'Encrypted backup', ok: 'Encrypt and export', placeholder: 'Passcode' });
  if (pass == null) return;
  if (String(pass).length < 4) { toast('Use at least four characters'); return; }
  try {
    const payload = await vaultEncryptText(String(pass), JSON.stringify(backupObject()));
    downloadJson('ntfy-chat-encrypted-' + new Date().toISOString().slice(0, 10) + '.json', { format: 'ntfy-chat-encrypted', version: 1, payload });
    toast('Encrypted backup exported');
  } catch(_) { toast('Could not create the backup'); }
}
async function importEncryptedBackup(file) {
  try {
    const j = JSON.parse(await file.text());
    if (!j || j.format !== 'ntfy-chat-encrypted' || !j.payload) throw new Error('Not an encrypted ntfy Chat backup');
    const pass = await uiPrompt('Enter the passcode for this backup.', '', { title: 'Import encrypted backup', ok: 'Decrypt', placeholder: 'Passcode' });
    if (pass == null) return;
    const text = await vaultDecryptText(String(pass), j.payload);
    const data = JSON.parse(text);
    applyBackup(data);
  } catch(err) { uiAlert('The backup could not be opened. Check the passcode and the file.', { title: 'Import failed' }); }
}
function applyBackup(data) {
  if (!data || !Array.isArray(data.chats)) { toast('That file has no chat data'); return; }
  state.chats = mergeChatLists(state.chats, data.chats);
  if (Array.isArray(data.contacts)) {
    data.contacts.forEach(c => { if (c && c.number && c.name && !state.contacts.some(x => x.number === c.number)) state.contacts.push(c); });
    saveContacts();
  }
  if (data.settings) {
    const server = S.server;
    S = Object.assign({}, S, data.settings);
    S.business = Object.assign({}, DEF.business, S.business || {});
    S.server = server || S.server;
    saveSettings();
  }
  seedSeen(); saveChats(); renderChatList(); renderMessages(); subscribeAll();
  toast('Backup imported, ' + state.chats.length + ' conversations');
}
function exportChat(chat) {
  chat = chat || currentChatOrToast();
  if (!chat) return;
  const lines = (chat.messages || []).map(m => '[' + fmtDate(m.time) + '] ' + (m.sender || (m.mine ? 'You' : 'Remote')) + ': ' + (m.text || snippet(m)));
  downloadBlob('chat-' + chat.code + '-' + new Date().toISOString().slice(0, 10) + '.txt', new Blob([lines.join('\n')], { type: 'text/plain' }));
  toast('Conversation exported');
}
function exportCurrentChat() { exportChat(curChat()); }
async function sendDeviceSnapshot() {
  ensureOwnChat();
  const own = state.chats.find(c => c.own);
  if (!own) { toast('Open your own channel first'); return; }
  const blob = new Blob([JSON.stringify(backupObject())], { type: 'application/json' });
  const prev = state.activeCode;
  state.activeCode = own.code;
  try {
    await sendAttachment({ blob, kind: 'file', fileName: 'device-sync.json', mime: 'application/json' });
    toast('Snapshot sent to your channel');
  } catch(_) { toast('Could not send the snapshot'); }
  state.activeCode = prev;
  saveChats(); renderChatList(); renderMessages();
}
function exportDiagnostics() {
  downloadJson('ntfy-chat-diagnostics.json', {
    app: 'ntfy-chat', version: 3, at: Date.now(), server: serverBase(),
    online: navigator.onLine, userAgent: navigator.userAgent,
    chats: state.chats.length, messages: state.chats.reduce((n, c) => n + (c.messages || []).length, 0),
    usage: storageUsage(), e2e: e2eSupported(), settings: {
      theme: S.theme, language: S.language, privacyPhoto: S.privacyPhoto, notifications: S.notifications,
      autoDownload: S.autoDownload, lowData: S.lowData, callPrivacy: S.callPrivacy
    }
  });
}

/* ---------- PWA and platform ---------- */
let installPromptEvent = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPromptEvent = e; });
async function promptInstall() {
  if (installPromptEvent) {
    installPromptEvent.prompt();
    const res = await installPromptEvent.userChoice.catch(() => null);
    installPromptEvent = null;
    toast(res && res.outcome === 'accepted' ? 'Installing the app' : 'Install cancelled');
    return;
  }
  if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) { toast('The app is already installed'); return; }
  await uiAlert('Use the browser menu and choose Install app or Add to home screen. Installation needs https or localhost.', { title: 'Install ntfy Chat' });
}
async function checkForUpdates() {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map(r => r.update().catch(() => null)));
      toast('Update check finished');
    } else { toast('Updates are handled by the browser cache'); }
  } catch(_) { toast('Could not check for updates'); }
}
function sendFeedback() {
  const subject = encodeURIComponent('ntfy Chat feedback');
  const body = encodeURIComponent('App version 3\n\nWhat happened:\n\nWhat you expected:\n');
  try { window.location.href = 'mailto:?subject=' + subject + '&body=' + body; } catch(_) { toast('No mail app available'); }
}
async function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && !(location.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname))) return;
  try {
    const reg = await navigator.serviceWorker.register('sw.js');
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      if (!w) return;
      w.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) toast('An update is ready, reload to use it', 5000);
      });
    });
  } catch(_) {}
}
function resubscribeAll() {
  const any = window.globalStreams || {};
  Object.keys(any).forEach(k => { try { any[k].close(); } catch(_) {} delete any[k]; });
  if (typeof subscribeAll === 'function') subscribeAll();
  toast('Reconnecting to ' + serverBase());
  setTimeout(() => { state.chats.forEach(c => { if (!any[c.code]) subscribe(c.code); }); updateStatus(); }, 400);
}

/* ---------- boot ---------- */
function injectStyles() {
  if ($('xaStyles')) return;
  const st = document.createElement('style');
  st.id = 'xaStyles';
  st.textContent = CSS;
  document.head.appendChild(st);
}
function bindOverrides() {
  document.addEventListener('click', e => {
    const t = e.target.closest('button, a');
    if (!t) return;
    if (t.id === 'contactsBtn') { e.preventDefault(); e.stopPropagation(); openContactsPage(); }
    else if (t.id === 'callBtn') { e.preventDefault(); e.stopPropagation(); startCall('audio'); }
  }, true);

  const input = $('messageInput');
  if (input) {
    input.addEventListener('input', () => {
      const c = curChat();
      if (c) saveDraft(c, input.value);
    });
  }
  const themeToggle = $('themeToggle');
  if (themeToggle) themeToggle.addEventListener('change', () => { S.theme = themeToggle.checked ? 'dark' : 'light'; saveSettings(); });
  const themeSet = () => { const tg = $('themeToggle'); if (tg) tg.checked = document.body.classList.contains('dark'); };
  themeSet();
  const accent = (window.state && state.accent) || '';
  if (accent) S.accent = accent;

  window.addEventListener('online', updateConnectionBanner);
  window.addEventListener('offline', updateConnectionBanner);
  document.addEventListener('keydown', e => {
    const meta = e.ctrlKey || e.metaKey;
    if (meta && e.key.toLowerCase() === 'k') { e.preventDefault(); const s = $('searchInput'); if (s) { s.focus(); s.select(); } }
    else if (meta && e.key === ',') { e.preventDefault(); openSettings(); }
    else if (meta && e.key.toLowerCase() === 'n') { e.preventDefault(); const b = $('newChatBtn'); if (b) b.click(); }
    else if (meta && e.key.toLowerCase() === 'f') { e.preventDefault(); if (XA.page) closePage(); toggleChatSearch(); }
    else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      const list = sortedChats();
      if (!list.length) return;
      let i = list.findIndex(c => c.code === state.activeCode);
      i = e.key === 'ArrowDown' ? Math.min(list.length - 1, i + 1) : Math.max(0, i - 1);
      openChatByCode(list[i].code);
    } else if (e.key === 'Escape') {
      if (sheetEl && sheetEl.classList.contains('show')) closeSheet();
      else if (XA.page) closePage();
      else if (XA.selecting) endSelection();
      else if ($('xaChatSearch') && $('xaChatSearch').classList.contains('show')) toggleChatSearch();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      S.sessions.forEach(s => { if (s.current) s.last = Date.now(); });
      saveSettings();
      updateConnectionBanner();
    }
  });
  setInterval(sendPresence, 45000);
  setTimeout(sendPresence, 2500);
}

function mergeBusiness() {
  if (!S.business) S.business = Object.assign({}, DEF.business);
  if (!S.about) S.about = 'Available';
}
function boot() {
  injectStyles();
  mergeBusiness();
  try { const savedTheme = localStorage.getItem('ntfy_theme'); if (savedTheme) S.theme = savedTheme; } catch(_) {}
  applySettings();
  applyWallpaper();
  S.server = serverBase();
  store.rawSet('ntfy_server', S.server);
  buildRail();
  buildChatFilters();
  buildComposerTools();
  buildHeaderExtras();
  updateConnectionBanner();
  bindOverrides();
  const liveToast = $('toast');
  if (liveToast) liveToast.setAttribute('aria-live', 'polite');
  const skip = mk('a', null, 'Skip to conversation');
  skip.href = '#messageInput';
  skip.style.cssText = 'position:fixed;left:8px;top:-60px;z-index:300;background:var(--primary);color:#fff;padding:9px 12px;border-radius:8px;font-size:13px';
  skip.addEventListener('focus', () => { skip.style.top = '8px'; });
  skip.addEventListener('blur', () => { skip.style.top = '-60px'; });
  document.body.appendChild(skip);
  if (typeof renderChatList === 'function') renderChatList();
  if (typeof renderMessages === 'function') renderMessages();
  if (S.sessions.length) { S.sessions.forEach(s => { if (s.current) s.last = Date.now(); }); saveSettings(); }
  XA.tickTimer = setInterval(tick, 12000);
  setTimeout(tick, 1500);
  registerSW();
  try {
    const params = new URLSearchParams(location.search);
    const com = params.get('community');
    if (com) {
      const found = S.communities.find(c => c.id === com || c.name === com);
      if (found) openCommunity(found);
    }
    if (params.get('group') === '1') {
      const gcode = (params.get('code') || '').replace(/\D/g, '');
      if (gcode) {
        const gname = params.get('name') || ('Group ' + gcode);
        let g = chatOf(gcode);
        if (!g) { g = { code: gcode, title: gname, messages: [], unread: 0, own: false, group: true, members: [] }; state.chats.push(g); saveChats(); }
        g.group = true;
        if (!g.members) g.members = [];
        sendControl(g.code, { t: 'joinreq', n: state.name, c: ownCode() }, false);
        toast('Join request sent to ' + (g.title || g.code));
      }
    }
  } catch(_) {}
  document.documentElement.style.setProperty('--xa-ready', '1');
  console.log('ntfy Chat app layer ready');
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();

})();

