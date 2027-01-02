/* =========================================================
   GSS LMS — Google Meet-Style Group Audio & Video Calls (v4)
   Host Controls • Group Mesh WebRTC • Screen Share • Chat
   Raise Hand • Emoji Reactions • Waiting Room • Pin Tile
   Active Speaker Glow • Meeting Code / Link (?meet=CODE)
   QAT users receive calls / join via invite or ?meet=CODE.
   ========================================================= */
(function () {
  if (window.__GSS_CALLS_LOADED__) return;
  window.__GSS_CALLS_LOADED__ = true;

  var SUPABASE_URL = 'https://vdglyvehezapesbrovqp.supabase.co';
  var SUPABASE_ANON_KEY = 'sb_publishable_t0AeLmN1tQkQLaH5s968eA_KSeFdTGl';
  var MAX_MESH_PEERS = 8;
  var DEFAULT_STUN_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];
  function getIceConfig() {
    var turn = Array.isArray(window.GSS_TURN_SERVERS) ? window.GSS_TURN_SERVERS : [];
    return { iceServers: DEFAULT_STUN_SERVERS.concat(turn) };
  }

  /* ---------- Session Helpers ---------- */
  function readJson(k) {
    try { var r = localStorage.getItem(k); return r ? JSON.parse(r) : null; } catch (e) { return null; }
  }
  function normGid(v) { return String(v || '').trim().toLowerCase(); }
  function getSession() {
    var sa = readJson('currentSuperAdmin');
    if (sa && sa.user_name && sa.bootstrap !== true) {
      return {
        role: 'super_admin',
        gid: String(sa.super_admin_g_id || sa.gid || sa.user_name),
        name: String(sa.super_admin_name || sa.name || sa.user_name),
        department: String(sa.department || 'General'),
        showOnline: sa.show_online_status !== false,
      };
    }
    var ad = readJson('currentAdmin');
    if (ad) {
      return {
        role: 'admin',
        gid: String(ad.admin_g_id || ad.gid || ad.user_name),
        name: String(ad.admin_name || ad.name || ad.user_name),
        department: String(ad.department || 'Training'),
        showOnline: ad.show_online_status !== false,
      };
    }
    var qt = readJson('currentQat');
    if (qt) {
      return {
        role: 'qat',
        gid: String(qt.qat_g_id || qt.gid || qt.user_name),
        name: String(qt.name || qt.user_name),
        department: String(qt.department || 'Training'),
        showOnline: qt.show_online_status !== false,
      };
    }
    return null;
  }

  var session = getSession();
  if (!session || !session.gid) return;

  var myGidNorm = normGid(session.gid);
  var canInitiate = session.role === 'super_admin' || session.role === 'admin';
  var isGeneralAdmin = session.role === 'super_admin' && ['general', 'all'].indexOf(session.department.toLowerCase()) !== -1;

  function roleLabel(role, dept) {
    if (role === 'super_admin') {
      var d = String(dept || '').trim();
      return (!d || d.toLowerCase() === 'general' || d.toLowerCase() === 'all') ? 'General Admin' : d + ' Head';
    }
    return role === 'admin' ? 'Trainer' : 'QAT';
  }
  function initials(name) {
    var p = String(name || 'U').trim().split(/\s+/).filter(Boolean);
    if (!p.length) return 'U';
    return p.length === 1 ? p[0].slice(0, 2).toUpperCase() : (p[0][0] + p[p.length - 1][0]).toUpperCase();
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function genId(prefix) {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') return (prefix || '') + window.crypto.randomUUID();
    return (prefix || 'id_') + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
  }
  function genMeetCode() {
    var chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    var seg = function (n) {
      var out = '';
      var arr = window.crypto && window.crypto.getRandomValues ? window.crypto.getRandomValues(new Uint8Array(n)) : null;
      for (var i = 0; i < n; i++) out += chars[(arr ? arr[i] : Math.floor(Math.random() * 256)) % chars.length];
      return out;
    };
    return 'gss-' + seg(4) + '-' + seg(3);
  }
  function sanitizeCode(raw) {
    var s = String(raw || '').trim();
    var m = s.match(/[?&]meet=([a-zA-Z0-9-]+)/);
    if (m) s = m[1];
    return s.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 48);
  }
  function fmtDur(sec) {
    var h = Math.floor(sec / 3600);
    var m = Math.floor((sec % 3600) / 60);
    var s = sec % 60;
    return (h > 0 ? String(h).padStart(2, '0') + ':' : '') + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }
  function fmtTime(ts) {
    try { return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; }
  }
  function copyText(txt, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { toast(okMsg || 'Copied!'); }).catch(function () { fallbackCopy(txt, okMsg); });
    } else {
      fallbackCopy(txt, okMsg);
    }
  }
  function fallbackCopy(txt, okMsg) {
    var ta = document.createElement('textarea');
    ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast(okMsg || 'Copied!'); } catch (e) { toast('Copy failed.', true); }
    ta.remove();
  }

  /* ---------- Supabase Client Resolver ---------- */
  function getOrLoadSupabase(cb) {
    if (window.LMS && window.LMS.db && typeof window.LMS.db.channel === 'function') return cb(window.LMS.db);
    if (window.supabaseClient && typeof window.supabaseClient.channel === 'function') return cb(window.supabaseClient);
    if (window._supabase && typeof window._supabase.channel === 'function') return cb(window._supabase);
    if (window.db && typeof window.db.channel === 'function') return cb(window.db);
    if (window.supabase && typeof window.supabase.createClient === 'function') {
      window.__gssCallSb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      return cb(window.__gssCallSb);
    }
    var script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
    script.onload = function () {
      if (window.supabase && typeof window.supabase.createClient === 'function') {
        window.__gssCallSb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
        cb(window.__gssCallSb);
      }
    };
    document.head.appendChild(script);
  }

  /* ---------- Audio Tones ---------- */
  var ringCtx = null, ringTimer = null;
  function ensureRingCtx() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ringCtx || ringCtx.state === 'closed') ringCtx = new AC();
      if (ringCtx.state === 'suspended') ringCtx.resume().catch(function () {});
      return ringCtx;
    } catch (e) { return null; }
  }
  function playTone(freq, ms, vol, delayMs) {
    var ctx = ensureRingCtx(); if (!ctx) return;
    try {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq;
      var t0 = ctx.currentTime + (delayMs || 0) / 1000, t1 = t0 + ms / 1000;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.045, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t1);
      o.connect(g); g.connect(ctx.destination);
      o.start(t0); o.stop(t1 + 0.02);
    } catch (e) {}
  }
  function stopRing() { if (ringTimer) { clearInterval(ringTimer); ringTimer = null; } }
  function startIncomingRing() {
    stopRing();
    var r = function () {
      playTone(587.33, 200, 0.06, 0); playTone(880, 290, 0.06, 180);
      playTone(587.33, 200, 0.05, 640); playTone(880, 290, 0.05, 820);
    };
    r(); ringTimer = setInterval(r, 2400);
  }
  function startOutgoingRing() {
    stopRing();
    var b = function () { playTone(440, 420, 0.028, 0); playTone(480, 420, 0.022, 0); };
    b(); ringTimer = setInterval(b, 2800);
  }
  function playChime(ok) {
    stopRing();
    if (ok) { playTone(523.25, 100, 0.04, 0); playTone(659.25, 150, 0.04, 80); }
    else { playTone(440, 110, 0.035, 0); playTone(329.63, 180, 0.035, 90); }
  }
  function playPing() { playTone(784, 90, 0.03, 0); }

  /* ---------- Styles (Google Meet Dark Glass UI) ---------- */
  function injectStyles() {
    if (document.getElementById('gss-calls-style')) return;
    var css = [
      '#gss-call-toast{position:fixed;top:16px;right:16px;z-index:2147483647;display:flex;flex-direction:column;gap:8px;pointer-events:none;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
      '.gss-ct-item{background:rgba(15,23,42,.94);color:#f8fafc;border:1px solid rgba(255,255,255,.16);backdrop-filter:blur(14px);padding:10px 15px;border-radius:12px;font-size:12.5px;font-weight:600;box-shadow:0 12px 30px rgba(0,0,0,.45);max-width:340px}',
      '.gss-ct-err{border-color:rgba(244,63,94,.6);background:rgba(127,29,29,.94)}',
      '#gss-call-fab{position:fixed;bottom:20px;right:20px;z-index:2147483640;display:inline-flex;align-items:center;gap:8px;padding:11px 17px;border-radius:999px;border:1px solid rgba(255,255,255,.26);background:linear-gradient(135deg,#0f766e,#1e3a8a);color:#fff;font:600 13px system-ui,-apple-system,sans-serif;cursor:pointer;box-shadow:0 12px 28px rgba(0,0,0,.4);transition:transform .15s}',
      '#gss-call-fab:hover{transform:translateY(-2px)}',
      '#gss-call-badge{background:#10b981;color:#fff;font-size:11px;font-weight:700;padding:2px 7px;border-radius:999px;min-width:20px;text-align:center}',
      '#gss-call-drawer{position:fixed;bottom:74px;right:20px;z-index:2147483640;width:380px;max-width:calc(100vw - 24px);max-height:540px;display:none;flex-direction:column;border-radius:20px;background:rgba(15,20,30,.94);backdrop-filter:blur(22px);border:1px solid rgba(255,255,255,.18);color:#fff;box-shadow:0 24px 60px rgba(0,0,0,.6);overflow:hidden;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
      '#gss-call-drawer.open{display:flex}',
      '.gss-cd-head{display:flex;align-items:center;justify-content:space-between;padding:13px 16px;border-bottom:1px solid rgba(255,255,255,.1)}',
      '.gss-cd-head h4{margin:0;font-size:14px;font-weight:700;display:flex;align-items:center;gap:8px}',
      '.gss-cd-dot{width:8px;height:8px;border-radius:50%;background:#10b981;box-shadow:0 0 0 4px rgba(16,185,129,.2)}',
      '.gss-cd-close{background:rgba(255,255,255,.1);border:none;color:#fff;width:28px;height:28px;border-radius:8px;cursor:pointer;font-size:16px}',
      '.gss-cd-quick{padding:10px 12px;border-bottom:1px solid rgba(255,255,255,.08);display:flex;flex-direction:column;gap:8px}',
      '.gss-cd-qrow{display:flex;gap:6px}',
      '.gss-cd-input{flex:1;min-width:0;padding:8px 10px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.07);color:#fff;font-size:12px;outline:none}',
      '.gss-cd-input::placeholder{color:rgba(255,255,255,.45)}',
      '.gss-cd-qbtn{border:none;border-radius:10px;padding:8px 11px;font-size:11.5px;font-weight:700;cursor:pointer;color:#fff;white-space:nowrap}',
      '.gss-cd-qbtn-new{background:linear-gradient(135deg,#0d9488,#2563eb);flex:1}',
      '.gss-cd-qbtn-aud{background:#059669;flex:1}',
      '.gss-cd-qbtn-join{background:rgba(255,255,255,.16)}',
      '.gss-cd-body{padding:10px 12px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:7px;max-height:290px}',
      '.gss-cd-empty{text-align:center;color:rgba(255,255,255,.55);font-size:12px;padding:22px 10px}',
      '.gss-cd-row{display:flex;align-items:center;gap:9px;padding:9px 10px;border-radius:13px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.09)}',
      '.gss-cd-chk{width:15px;height:15px;accent-color:#10b981;cursor:pointer;flex-shrink:0}',
      '.gss-cd-meta{min-width:0;flex:1}',
      '.gss-cd-name{font-size:12.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.gss-cd-sub{font-size:10.5px;color:rgba(255,255,255,.65);margin-top:1px}',
      '.gss-cd-btns{display:flex;gap:5px;flex-shrink:0}',
      '.gss-cbtn{border:none;border-radius:9px;padding:6px 8px;font-size:12px;font-weight:700;cursor:pointer;color:#fff}',
      '.gss-cbtn-audio{background:#059669}',
      '.gss-cbtn-video{background:#2563eb}',
      '.gss-cd-foot{display:flex;gap:6px;padding:10px 12px;border-top:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.22)}',
      /* Fullscreen Meet Shell */
      '#gss-meet,#gss-meet *,#gss-meet *::before,#gss-meet *::after{box-sizing:border-box}',
      '#gss-meet{position:fixed;inset:0;top:0;left:0;right:0;bottom:0;width:100vw;height:100vh;height:100dvh;z-index:2147483644;display:none;flex-direction:column;background:#111317;color:#f1f5f9;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
      '#gss-meet.open{display:flex}',
      '#gss-meet.ring-mode{background:rgba(5,8,15,.72);backdrop-filter:blur(10px);align-items:center;justify-content:center;padding:16px}',
      '#gss-meet.mini-mode{inset:auto 18px 18px auto;top:auto;left:auto;right:18px;bottom:18px;width:340px;max-width:calc(100vw - 24px);height:auto;border-radius:18px;border:1px solid rgba(255,255,255,.2);box-shadow:0 20px 55px rgba(0,0,0,.65);overflow:hidden}',
      '.gss-ring-card{background:rgba(17,24,39,.96);border:1px solid rgba(255,255,255,.18);border-radius:24px;padding:28px;width:360px;max-width:100%;text-align:center;box-shadow:0 28px 70px rgba(0,0,0,.65)}',
      '.gss-avatar-lg{width:84px;height:84px;border-radius:50%;margin:14px auto;background:linear-gradient(135deg,#0d9488,#1d4ed8);border:2px solid rgba(255,255,255,.28);display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:800;color:#fff}',
      '.gss-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:999px;background:rgba(45,212,191,.16);border:1px solid rgba(45,212,191,.42);color:#99f6e4;font-size:11px;font-weight:700}',
      '.gss-host-badge{display:inline-flex;align-items:center;gap:3px;padding:2px 7px;border-radius:999px;background:rgba(245,158,11,.22);border:1px solid rgba(245,158,11,.5);color:#fcd34d;font-size:10px;font-weight:700}',
      '.gss-meet-top{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 16px;background:#181b21;border-bottom:1px solid rgba(255,255,255,.08);flex-shrink:0}',
      '.gss-meet-title{display:flex;align-items:center;gap:10px;min-width:0;flex-wrap:wrap}',
      '.gss-meet-code{font:600 12px ui-monospace,SFMono-Regular,monospace;padding:4px 9px;border-radius:8px;background:rgba(255,255,255,.08);color:#e2e8f0;cursor:pointer;border:1px solid rgba(255,255,255,.1)}',
      '.gss-meet-timer{font:700 12px ui-monospace,SFMono-Regular,monospace;color:#6ee7b7}',
      '.gss-meet-top-r{display:flex;align-items:center;gap:6px}',
      '.gss-mini-btn{border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.08);color:#fff;border-radius:9px;padding:6px 10px;font-size:11.5px;font-weight:600;cursor:pointer}',
      /* Stage + Side panel */
      '.gss-meet-main{flex:1;min-height:0;width:100%;height:100%;display:flex;position:relative;overflow:hidden}',
      '.gss-stage{flex:1;width:100%;height:100%;min-width:0;min-height:0;padding:12px;display:grid;gap:10px;align-content:stretch;justify-content:stretch;align-items:stretch;justify-items:stretch;overflow:hidden;position:relative}',
      '.gss-stage.n1{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr)}',
      '.gss-stage.n2{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:minmax(0,1fr)}',
      '.gss-stage.n3,.gss-stage.n4{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr))}',
      '.gss-stage.n5,.gss-stage.n6{grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr))}',
      '.gss-stage.n7,.gss-stage.n8,.gss-stage.n9{grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(3,minmax(0,1fr))}',
      '.gss-stage.pinned{grid-template-columns:minmax(0,3fr) minmax(200px,1fr);grid-template-rows:minmax(0,1fr)}',
      '.gss-pin-sub{display:flex;flex-direction:column;gap:8px;overflow-y:auto;min-height:0;min-width:0}',
      '.gss-pin-sub .gss-tile{height:auto;flex:0 0 auto;aspect-ratio:16/9;min-height:110px}',
      '.gss-tile{position:relative;width:100%;height:100%;min-width:0;min-height:0;border-radius:16px;overflow:hidden;background:#1e232d;border:2px solid rgba(255,255,255,.08);display:flex;align-items:center;justify-content:center;transition:border-color .15s,box-shadow .15s}',
      '.gss-tile.speaking{border-color:#10b981;box-shadow:0 0 0 2px rgba(16,185,129,.28)}',
      '.gss-tile video{position:absolute;inset:0;width:100%;height:100%;max-width:none;max-height:none;object-fit:cover;background:#000;filter:none !important;backdrop-filter:none !important}',
      '.gss-tile video.screen{object-fit:contain;background:#090b10}',
      '.gss-tile video.mirror{transform:scaleX(-1)}',
      '.gss-tile-fb{display:flex;flex-direction:column;align-items:center;gap:8px;z-index:1}',
      '.gss-tile-av{width:68px;height:68px;border-radius:50%;background:linear-gradient(135deg,#0d9488,#1e40af);display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:800;color:#fff;border:2px solid rgba(255,255,255,.2)}',
      '.gss-tile-label{position:absolute;left:10px;bottom:10px;z-index:2;display:flex;align-items:center;gap:6px;padding:4px 9px;border-radius:9px;background:rgba(0,0,0,.62);backdrop-filter:blur(6px);font-size:11.5px;font-weight:600;max-width:calc(100% - 20px)}',
      '.gss-tile-label span.nm{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.gss-tile-top{position:absolute;top:8px;right:8px;z-index:2;display:flex;gap:5px}',
      '.gss-tile-icon{border:none;background:rgba(0,0,0,.58);color:#fff;border-radius:8px;padding:4px 7px;font-size:11px;cursor:pointer}',
      '.gss-hand-pill{position:absolute;top:8px;left:8px;z-index:2;background:#f59e0b;color:#111827;font-size:11px;font-weight:800;padding:3px 8px;border-radius:999px}',
      /* Reactions float */
      '.gss-react-layer{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:5}',
      '.gss-react-pop{position:absolute;bottom:16px;font-size:32px;animation:gssFloat 2.4s ease-out forwards;display:flex;flex-direction:column;align-items:center}',
      '.gss-react-pop span{font-size:10px;background:rgba(0,0,0,.7);color:#fff;padding:1px 6px;border-radius:999px;font-weight:600}',
      '@keyframes gssFloat{0%{transform:translateY(0) scale(.8);opacity:1}80%{opacity:1}100%{transform:translateY(-260px) scale(1.15);opacity:0}}',
      /* Side drawer */
      '.gss-side{width:320px;max-width:86vw;background:#1a1e26;border-left:1px solid rgba(255,255,255,.1);display:flex;flex-direction:column;flex-shrink:0}',
      '.gss-side-head{padding:12px 14px;border-bottom:1px solid rgba(255,255,255,.1);display:flex;align-items:center;justify-content:space-between;font-weight:700;font-size:13.5px}',
      '.gss-side-body{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px}',
      '.gss-side-foot{padding:10px;border-top:1px solid rgba(255,255,255,.1);display:flex;gap:6px}',
      '.gss-p-row{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:11px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.07)}',
      '.gss-p-info{flex:1;min-width:0}',
      '.gss-p-name{font-size:12.5px;font-weight:700;display:flex;align-items:center;gap:5px;flex-wrap:wrap}',
      '.gss-p-sub{font-size:10.5px;color:#94a3b8}',
      '.gss-p-acts{display:flex;gap:4px}',
      '.gss-p-btn{border:none;border-radius:7px;padding:4px 6px;font-size:11px;cursor:pointer;background:rgba(255,255,255,.12);color:#fff}',
      '.gss-p-btn.danger{background:rgba(225,29,72,.8)}',
      '.gss-p-btn.ok{background:#059669}',
      '.gss-host-sec{padding:10px;border-radius:12px;background:rgba(245,158,11,.08);border:1px solid rgba(245,158,11,.25);display:flex;flex-direction:column;gap:7px;margin-bottom:6px}',
      '.gss-toggle-row{display:flex;align-items:center;justify-content:space-between;font-size:11.5px;color:#e2e8f0;gap:8px}',
      '.gss-msg{background:rgba(255,255,255,.07);border-radius:11px;padding:8px 10px;font-size:12px;line-height:1.4;word-break:break-word}',
      '.gss-msg.me{background:rgba(13,148,136,.28);border:1px solid rgba(45,212,191,.3)}',
      '.gss-msg-meta{font-size:10px;color:#94a3b8;margin-bottom:3px;display:flex;justify-content:space-between;gap:6px}',
      /* Bottom Controls */
      '.gss-bar{display:flex;align-items:center;justify-content:center;gap:9px;padding:12px 14px;background:#181b21;border-top:1px solid rgba(255,255,255,.08);flex-wrap:wrap;flex-shrink:0}',
      '.gss-ctrl{height:44px;min-width:44px;padding:0 12px;border-radius:999px;border:1px solid rgba(255,255,255,.14);background:#2b313c;color:#fff;font-size:15px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:5px;position:relative;transition:background .12s}',
      '.gss-ctrl:hover{background:#38404f}',
      '.gss-ctrl.off{background:#dc2626;border-color:#dc2626}',
      '.gss-ctrl.active{background:#0d9488;border-color:#14b8a6}',
      '.gss-ctrl.end{background:#e11d48;border-color:#e11d48;padding:0 18px;font-size:13px}',
      '.gss-ctrl-dot{position:absolute;top:-3px;right:-3px;background:#ef4444;color:#fff;font-size:10px;font-weight:800;min-width:17px;height:17px;border-radius:999px;display:flex;align-items:center;justify-content:center;padding:0 4px}',
      '.gss-react-bar{position:absolute;bottom:76px;left:50%;transform:translateX(-50%);background:#1f2430;border:1px solid rgba(255,255,255,.16);border-radius:999px;padding:6px 10px;display:flex;gap:6px;z-index:8;box-shadow:0 14px 35px rgba(0,0,0,.5)}',
      '.gss-react-bar button{background:none;border:none;font-size:22px;cursor:pointer;padding:4px 6px;border-radius:8px}',
      '.gss-react-bar button:hover{background:rgba(255,255,255,.12)}',
      '.gss-end-menu{position:absolute;bottom:76px;left:50%;transform:translateX(-50%);background:#1f2430;border:1px solid rgba(255,255,255,.18);border-radius:16px;padding:12px;display:flex;flex-direction:column;gap:8px;z-index:9;min-width:230px;box-shadow:0 18px 45px rgba(0,0,0,.6)}',
      '.gss-end-menu button{border:none;border-radius:10px;padding:9px 12px;font-size:12.5px;font-weight:700;cursor:pointer;color:#fff}',
      '.gss-lobby{text-align:center;padding:30px;max-width:420px;margin:auto}',
      '@media(max-width:720px){.gss-stage{overflow-y:auto;padding:8px;gap:8px}.gss-stage.n1{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr)}.gss-stage.n2,.gss-stage.n3,.gss-stage.n4,.gss-stage.n5,.gss-stage.n6,.gss-stage.n7,.gss-stage.n8,.gss-stage.n9{grid-template-columns:minmax(0,1fr);grid-template-rows:none;grid-auto-rows:minmax(180px,1fr)}.gss-stage.pinned{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) 120px}.gss-pin-sub{flex-direction:row;overflow-x:auto;overflow-y:hidden}.gss-pin-sub .gss-tile{width:170px;height:100%;min-height:0;aspect-ratio:auto;flex:0 0 auto}.gss-side{position:absolute;inset:0 0 0 auto;z-index:10;width:100%;max-width:340px}.gss-ctrl{height:40px;min-width:40px;padding:0 9px;font-size:14px}}',
    ].join('');
    var s = document.createElement('style'); s.id = 'gss-calls-style'; s.textContent = css;
    document.head.appendChild(s);
  }

  function toast(msg, isErr) {
    var box = document.getElementById('gss-call-toast');
    if (!box) { box = document.createElement('div'); box.id = 'gss-call-toast'; document.body.appendChild(box); }
    var el = document.createElement('div');
    el.className = 'gss-ct-item' + (isErr ? ' gss-ct-err' : '');
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 4200);
  }

  /* ---------- Runtime State ---------- */
  var sb = null;
  var onlinePeers = [];
  var selectedGids = new Set();

  var status = 'idle'; // idle | ringing | lobby | active
  var meeting = null;  // { code, mode, hostGid, hostName, title, locked, allowUnmute, allowScreen, direction }
  var roomCh = null;
  var localStream = null;
  var camTrackBackup = null;
  var isMuted = false, isCamOff = false, isScreenSharing = false, myHandRaised = false;
  var isMini = false;
  var pinnedGid = null; // 'self' | gidNorm | null
  var sideTab = null;   // 'people' | 'chat' | 'invite' | null
  var showReacts = false, showEndMenu = false;

  // peerGidNorm -> { gid, name, role, department, pc, stream, muted, camOff, screenSharing, handRaised, speaking, iceQueue, iceRestarted, analyser, audioCtx, videoSender }
  var peers = new Map();
  var waitingList = new Map(); // gidNorm -> { gid, name, role, department }
  var chatMsgs = [];
  var seenMsgIds = new Set();
  var unreadChat = 0;
  var handledInvites = new Set();

  var startedAt = null, durTimer = null, ringTimeout = null, localSpkTimer = null, localAudioCtx = null, localAnalyser = null, localSpeaking = false;
  var remoteAudioEls = new Map();

  function isHost() { return !!(meeting && normGid(meeting.hostGid) === myGidNorm); }
  function myStatePayload() {
    return {
      gid: session.gid, name: session.name, role: session.role, department: session.department,
      muted: isMuted, camOff: isCamOff, screenSharing: isScreenSharing, handRaised: myHandRaised,
    };
  }
  function getMeetingUrl(code) {
    try {
      var u = new URL(window.location.href);
      u.searchParams.set('meet', code);
      return u.toString();
    } catch (e) { return window.location.origin + window.location.pathname + '?meet=' + encodeURIComponent(code); }
  }

  function waitSub(ch, ms) {
    return new Promise(function (resolve) {
      var done = false;
      function fin() { if (done) return; done = true; clearTimeout(t); resolve(); }
      var t = setTimeout(fin, ms || 4000);
      ch.subscribe(function (st) { if (st === 'SUBSCRIBED' || st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') fin(); });
    });
  }
  function sendInbox(targetGid, event, payload) {
    var norm = normGid(targetGid);
    if (!norm || !sb) return Promise.resolve(false);
    var ch = sb.channel('lms-call-inbox:' + norm);
    return waitSub(ch, 3500)
      .then(function () { return ch.send({ type: 'broadcast', event: event, payload: payload }); })
      .then(function (r) { return r === 'ok'; })
      .catch(function () { return false; })
      .finally(function () { setTimeout(function () { try { sb.removeChannel(ch); } catch (e) {} }, 500); });
  }
  function sendRoom(event, payload) {
    if (!roomCh) return;
    try { roomCh.send({ type: 'broadcast', event: event, payload: payload }); } catch (e) {}
  }

  function closePeer(gidN) {
    var p = peers.get(gidN);
    if (!p) return;
    if (p.discTimer) { clearTimeout(p.discTimer); p.discTimer = null; }
    if (p.pc) { try { p.pc.onicecandidate = null; p.pc.ontrack = null; p.pc.onconnectionstatechange = null; p.pc.close(); } catch (e) {} }
    if (p.stream) { p.stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); }
    var aEl = remoteAudioEls.get(gidN);
    if (aEl) { try { aEl.srcObject = null; aEl.remove(); } catch (e) {} remoteAudioEls.delete(gidN); }
    if (p.audioCtx) { try { p.audioCtx.close(); } catch (e) {} }
    peers.delete(gidN);
    if (pinnedGid === gidN) pinnedGid = null;
  }

  function cleanupMeeting() {
    stopRing();
    if (durTimer) { clearInterval(durTimer); durTimer = null; }
    if (ringTimeout) { clearTimeout(ringTimeout); ringTimeout = null; }
    if (localSpkTimer) { clearInterval(localSpkTimer); localSpkTimer = null; }
    if (localAudioCtx) { try { localAudioCtx.close(); } catch (e) {} localAudioCtx = null; localAnalyser = null; }
    Array.from(peers.keys()).forEach(closePeer);
    if (localStream) { localStream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); localStream = null; }
    if (camTrackBackup) { try { camTrackBackup.stop(); } catch (e) {} camTrackBackup = null; }
    if (roomCh && sb) { var old = roomCh; roomCh = null; try { sb.removeChannel(old); } catch (e) {} }
    waitingList.clear();
    chatMsgs = []; seenMsgIds.clear(); unreadChat = 0;
    status = 'idle'; meeting = null;
    isMuted = false; isCamOff = false; isScreenSharing = false; myHandRaised = false;
    isMini = false; pinnedGid = null; sideTab = null; showReacts = false; showEndMenu = false;
    localSpeaking = false; startedAt = null;
    renderMeet();
  }

  /* ---------- Active Speaker Monitor ---------- */
  function startLocalSpeakerMonitor(stream) {
    if (!stream || !stream.getAudioTracks().length) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (localAudioCtx) try { localAudioCtx.close(); } catch (e) {}
      localAudioCtx = new AC();
      var src = localAudioCtx.createMediaStreamSource(stream);
      localAnalyser = localAudioCtx.createAnalyser();
      localAnalyser.fftSize = 256;
      src.connect(localAnalyser);
      var buf = new Uint8Array(localAnalyser.frequencyBinCount);
      if (localSpkTimer) clearInterval(localSpkTimer);
      localSpkTimer = setInterval(function () {
        var changed = false;
        if (localAnalyser && !isMuted) {
          localAnalyser.getByteFrequencyData(buf);
          var sum = 0; for (var i = 0; i < buf.length; i++) sum += buf[i];
          var sp = (sum / buf.length) > 18;
          if (sp !== localSpeaking) { localSpeaking = sp; changed = true; }
        } else if (localSpeaking) { localSpeaking = false; changed = true; }
        peers.forEach(function (p, gidN) {
          if (!p.analyser || p.muted) {
            if (p.speaking) { p.speaking = false; updateTileSpeaking(gidN, false); }
            return;
          }
          p.analyser.getByteFrequencyData(buf);
          var s = 0; for (var j = 0; j < buf.length; j++) s += buf[j];
          var spk = (s / buf.length) > 18;
          if (spk !== p.speaking) { p.speaking = spk; updateTileSpeaking(gidN, spk); }
        });
        if (changed) updateTileSpeaking('self', localSpeaking);
      }, 280);
    } catch (e) {}
  }
  function attachRemoteAnalyser(p) {
    if (!p || !p.stream || !p.stream.getAudioTracks().length || p.analyser) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      p.audioCtx = new AC();
      var src = p.audioCtx.createMediaStreamSource(p.stream);
      p.analyser = p.audioCtx.createAnalyser();
      p.analyser.fftSize = 256;
      src.connect(p.analyser);
    } catch (e) {}
  }
  function updateTileSpeaking(key, on) {
    var el = document.querySelector('.gss-tile[data-key="' + key + '"]');
    if (el) el.classList.toggle('speaking', !!on);
  }

  /* ---------- WebRTC Mesh Peer Helpers ---------- */
  function ensurePeer(info) {
    var gidN = normGid(info.gid);
    if (!gidN || gidN === myGidNorm) return null;
    if (!peers.has(gidN)) {
      peers.set(gidN, {
        gid: info.gid, name: info.name || info.gid, role: info.role || 'qat',
        department: info.department || 'General',
        pc: null, stream: new MediaStream(),
        muted: !!info.muted, camOff: info.camOff !== false,
        screenSharing: !!info.screenSharing, handRaised: !!info.handRaised,
        speaking: false, iceQueue: [], iceRestarted: false, discTimer: null,
        analyser: null, audioCtx: null, videoSender: null,
      });
    } else {
      var ex = peers.get(gidN);
      if (info.name) ex.name = info.name;
      if (info.role) ex.role = info.role;
      if (info.department) ex.department = info.department;
      if (typeof info.muted === 'boolean') ex.muted = info.muted;
      if (typeof info.camOff === 'boolean') ex.camOff = info.camOff;
      if (typeof info.screenSharing === 'boolean') ex.screenSharing = info.screenSharing;
      if (typeof info.handRaised === 'boolean') ex.handRaised = info.handRaised;
    }
    return peers.get(gidN);
  }

  function drainPeerIce(p) {
    if (!p || !p.pc || !p.pc.remoteDescription) return;
    var q = p.iceQueue.splice(0, p.iceQueue.length);
    q.forEach(function (c) { p.pc.addIceCandidate(new RTCIceCandidate(c)).catch(function () {}); });
  }

  function createPeerConnection(p) {
    var gidN = normGid(p.gid);
    if (p.pc) return p.pc;
    p.iceRestarted = false;
    var pc = new RTCPeerConnection(getIceConfig());
    p.pc = pc;
    if (localStream) {
      localStream.getTracks().forEach(function (t) { var sd = pc.addTrack(t, localStream); if (t.kind === 'video') p.videoSender = sd; });
    }
    pc.onicecandidate = function (e) {
      if (!e.candidate || !meeting) return;
      sendRoom('rtc:ice', { code: meeting.code, fromGid: myGidNorm, toGid: gidN, candidate: e.candidate.toJSON() });
    };
    pc.ontrack = function (e) {
      if (!p.stream) p.stream = new MediaStream();
      var tracks = (e.streams && e.streams[0]) ? e.streams[0].getTracks() : (e.track ? [e.track] : []);
      tracks.forEach(function (t) {
        if (!p.stream.getTracks().some(function (x) { return x.id === t.id; })) p.stream.addTrack(t);
      });
      var aEl = remoteAudioEls.get(gidN);
      if (!aEl) {
        aEl = document.createElement('audio'); aEl.autoplay = true; aEl.playsInline = true; aEl.style.display = 'none';
        document.body.appendChild(aEl); remoteAudioEls.set(gidN, aEl);
      }
      aEl.srcObject = p.stream;
      aEl.play().catch(function () {});
      attachRemoteAnalyser(p);
      bindMediaElements();
    };
    pc.onconnectionstatechange = function () {
      if (!p.pc) return;
      var st = p.pc.connectionState;
      if (st === 'connected') {
        p.iceRestarted = false;
        if (p.discTimer) { clearTimeout(p.discTimer); p.discTimer = null; }
        stopRing();
      } else if (st === 'disconnected' || st === 'failed') {
        if (!p.iceRestarted && typeof p.pc.restartIce === 'function') {
          p.iceRestarted = true;
          try { p.pc.restartIce(); } catch (e) {}
        }
        if (!p.discTimer) {
          p.discTimer = setTimeout(function () {
            if (p.pc && (p.pc.connectionState === 'disconnected' || p.pc.connectionState === 'failed')) {
              if (meeting && p.pc.connectionState === 'failed') {
                toast(p.name + ' සමඟ සම්බන්ධතාවය අසාර්ථක විය (TURN server අවශ්‍ය විය හැක).', true);
              }
              closePeer(gidN);
              renderMeet();
            }
          }, 8000);
        }
      }
    };
    return pc;
  }

  function sendOfferTo(p) {
    var gidN = normGid(p.gid);
    var pc = createPeerConnection(p);
    pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true })
      .then(function (offer) {
        return pc.setLocalDescription(offer).then(function () {
          sendRoom('rtc:offer', { code: meeting.code, fromGid: myGidNorm, toGid: gidN, sdp: offer });
        });
      })
      .catch(function () {});
  }

  function replaceVideoTrackEverywhere(newTrack) {
    peers.forEach(function (p) {
      if (!p.pc) return;
      var sender = p.videoSender || p.pc.getSenders().find(function (s) { return s.track && s.track.kind === 'video'; });
      if (sender) {
        p.videoSender = sender;
        sender.replaceTrack(newTrack).catch(function () {});
      } else if (newTrack && localStream) {
        try { p.videoSender = p.pc.addTrack(newTrack, localStream); sendOfferTo(p); } catch (e) {}
      }
    });
  }

  /* ---------- Media Acquire ---------- */
  function acquireMedia(mode) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return Promise.reject({ name: 'NotSupported' });
    }
    var wantVid = mode === 'video';
    return navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
      video: wantVid ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : false,
    }).catch(function (err) {
      if (wantVid && (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError')) {
        toast('කැමරාවක් හමු නොවීය — Audio පමණක් භාවිතා කරයි.');
        return navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      }
      throw err;
    });
  }
  function mediaErrMsg(err, mode) {
    var n = err && err.name;
    if (n === 'NotAllowedError' || n === 'PermissionDeniedError') {
      return mode === 'video' ? 'කැමරාව/මයික්‍රොෆෝනය සඳහා බ්‍රවුසර අවසරය දී නැත.' : 'මයික්‍රොෆෝනය සඳහා බ්‍රවුසර අවසරය දී නැත.';
    }
    if (n === 'NotFoundError' || n === 'DevicesNotFoundError') return 'මයික්‍රොෆෝනයක් / කැමරාවක් හමු නොවීය.';
    return 'Microphone/Camera access failed.';
  }

  /* ---------- Meeting Room Channel ---------- */
  function joinMeetingRoom(code, isCreating) {
    if (roomCh && sb) { var old = roomCh; roomCh = null; try { sb.removeChannel(old); } catch (e) {} }
    var ch = sb.channel('lms-meet:' + code, { config: { broadcast: { self: false } } });

    ch.on('broadcast', { event: 'meet:hello' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.code !== code || !meeting || normGid(d.gid) === myGidNorm) return;
      if (status !== 'active') return;
      if (peers.size >= MAX_MESH_PEERS) return;
      var p = ensurePeer(d);
      if (!p) return;
      sendRoom('meet:welcome', {
        code: code, toGid: normGid(d.gid), from: myStatePayload(),
        hostGid: meeting.hostGid, hostName: meeting.hostName, title: meeting.title,
        mode: meeting.mode, locked: !!meeting.locked,
        allowUnmute: meeting.allowUnmute !== false, allowScreen: meeting.allowScreen !== false,
      });
      if (myGidNorm < normGid(d.gid)) sendOfferTo(p);
      renderMeet();
    });

    ch.on('broadcast', { event: 'meet:welcome' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.code !== code || !meeting || normGid(d.toGid) !== myGidNorm) return;
      if (status !== 'active') return;
      if (d.hostGid) {
        meeting.hostGid = d.hostGid;
        meeting.hostName = d.hostName || meeting.hostName;
        if (d.title) meeting.title = d.title;
        meeting.locked = !!d.locked;
        meeting.allowUnmute = d.allowUnmute !== false;
        meeting.allowScreen = d.allowScreen !== false;
      }
      var p = ensurePeer(d.from);
      if (p && myGidNorm < normGid(d.from.gid)) sendOfferTo(p);
      renderMeet();
    });

    ch.on('broadcast', { event: 'meet:knock' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.code !== code || !isHost()) return;
      var gidN = normGid(d.gid);
      if (!gidN || gidN === myGidNorm) return;
      if (!meeting.locked) {
        sendRoom('host:admit', { code: code, fromGid: myGidNorm, toGid: gidN, meta: { hostGid: meeting.hostGid, hostName: meeting.hostName, title: meeting.title, mode: meeting.mode, allowUnmute: meeting.allowUnmute, allowScreen: meeting.allowScreen } });
        return;
      }
      waitingList.set(gidN, { gid: d.gid, name: d.name || d.gid, role: d.role || 'qat', department: d.department || 'General' });
      sendRoom('host:wait', { code: code, fromGid: myGidNorm, toGid: gidN, hostGid: meeting.hostGid, hostName: meeting.hostName, title: meeting.title });
      playPing();
      toast(d.name + ' meeting එකට join වීමට අවසර ඉල්ලයි.');
      if (!sideTab) sideTab = 'people';
      renderMeet();
    });

    ch.on('broadcast', { event: 'host:wait' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.code !== code || normGid(d.toGid) !== myGidNorm || status !== 'lobby') return;
      meeting.hostConfirmed = true;
      meeting.hostGid = d.hostGid || meeting.hostGid;
      meeting.hostName = d.hostName || meeting.hostName;
      if (d.title) meeting.title = d.title;
      meeting.locked = true;
      renderMeet();
    });

    ch.on('broadcast', { event: 'host:admit' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.code !== code || normGid(d.toGid) !== myGidNorm || status !== 'lobby') return;
      if (d.meta) {
        meeting.hostGid = d.meta.hostGid || meeting.hostGid;
        meeting.hostName = d.meta.hostName || meeting.hostName;
        meeting.title = d.meta.title || meeting.title;
        meeting.mode = d.meta.mode || meeting.mode;
        meeting.allowUnmute = d.meta.allowUnmute !== false;
        meeting.allowScreen = d.meta.allowScreen !== false;
      }
      enterActiveMeeting();
    });

    ch.on('broadcast', { event: 'host:deny' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.code !== code || normGid(d.toGid) !== myGidNorm || status !== 'lobby') return;
      playChime(false);
      toast('Host ඔබගේ join ඉල්ලීම ප්‍රතික්ෂේප කළේය.', true);
      cleanupMeeting();
    });

    ch.on('broadcast', { event: 'rtc:offer' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.code !== code || normGid(d.toGid) !== myGidNorm || status !== 'active') return;
      var p = ensurePeer({ gid: d.fromGid });
      if (!p) return;
      var pc = createPeerConnection(p);
      pc.setRemoteDescription(new RTCSessionDescription(d.sdp))
        .then(function () { drainPeerIce(p); return pc.createAnswer(); })
        .then(function (ans) {
          return pc.setLocalDescription(ans).then(function () {
            sendRoom('rtc:answer', { code: code, fromGid: myGidNorm, toGid: normGid(d.fromGid), sdp: ans });
          });
        })
        .catch(function () {});
    });

    ch.on('broadcast', { event: 'rtc:answer' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.code !== code || normGid(d.toGid) !== myGidNorm || status !== 'active') return;
      var p = peers.get(normGid(d.fromGid));
      if (!p || !p.pc) return;
      p.pc.setRemoteDescription(new RTCSessionDescription(d.sdp)).then(function () { drainPeerIce(p); }).catch(function () {});
    });

    ch.on('broadcast', { event: 'rtc:ice' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.code !== code || normGid(d.toGid) !== myGidNorm || !d.candidate) return;
      var p = peers.get(normGid(d.fromGid));
      if (!p) return;
      if (!p.pc || !p.pc.remoteDescription) { p.iceQueue.push(d.candidate); return; }
      p.pc.addIceCandidate(new RTCIceCandidate(d.candidate)).catch(function () {});
    });

    ch.on('broadcast', { event: 'meet:state' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.code !== code || normGid(d.gid) === myGidNorm) return;
      var p = peers.get(normGid(d.gid));
      if (!p) return;
      if (typeof d.muted === 'boolean') p.muted = d.muted;
      if (typeof d.camOff === 'boolean') p.camOff = d.camOff;
      if (typeof d.screenSharing === 'boolean') p.screenSharing = d.screenSharing;
      if (typeof d.handRaised === 'boolean') {
        if (d.handRaised && !p.handRaised) { playPing(); toast('✋ ' + p.name + ' අත එසවීය.'); }
        p.handRaised = d.handRaised;
      }
      renderMeet();
    });

    ch.on('broadcast', { event: 'meet:chat' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.code !== code || !d.id || seenMsgIds.has(d.id)) return;
      seenMsgIds.add(d.id);
      chatMsgs.push(d);
      if (sideTab !== 'chat') { unreadChat++; playPing(); }
      renderMeet();
      var box = document.getElementById('gss-chat-scroll');
      if (box) box.scrollTop = box.scrollHeight;
    });

    ch.on('broadcast', { event: 'meet:react' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.code !== code || !d.emoji) return;
      spawnReaction(d.emoji, d.name || '');
    });

    ch.on('broadcast', { event: 'meet:leave' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.code !== code) return;
      var gidN = normGid(d.fromGid);
      var p = peers.get(gidN);
      if (p) { toast(p.name + ' meeting එකෙන් ඉවත් විය.'); closePeer(gidN); renderMeet(); }
    });

    /* --- Host-Verified Controls --- */
    ch.on('broadcast', { event: 'host:policy' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.code !== code || !meeting || normGid(d.fromGid) !== normGid(meeting.hostGid)) return;
      meeting.locked = !!d.locked;
      meeting.allowUnmute = d.allowUnmute !== false;
      meeting.allowScreen = d.allowScreen !== false;
      if (!isHost() && !meeting.allowScreen && isScreenSharing) stopScreenShare();
      renderMeet();
    });

    ch.on('broadcast', { event: 'host:mute' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.code !== code || !meeting || normGid(d.fromGid) !== normGid(meeting.hostGid)) return;
      if (d.toGid !== 'all' && normGid(d.toGid) !== myGidNorm) return;
      if (!isHost() && !isMuted) {
        setMuted(true, true);
        toast('Host ඔබව Mute කළේය.');
      }
    });

    ch.on('broadcast', { event: 'host:cam-off' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.code !== code || !meeting || normGid(d.fromGid) !== normGid(meeting.hostGid)) return;
      if (normGid(d.toGid) !== myGidNorm) return;
      if (!isHost()) {
        if (isScreenSharing) stopScreenShare();
        setCamOff(true, true);
        toast('Host ඔබගේ කැමරාව Off කළේය.');
      }
    });

    ch.on('broadcast', { event: 'host:remove' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.code !== code || !meeting || normGid(d.fromGid) !== normGid(meeting.hostGid)) return;
      if (normGid(d.toGid) !== myGidNorm) return;
      playChime(false);
      toast('Host ඔබව meeting එකෙන් ඉවත් කළේය.', true);
      cleanupMeeting();
    });

    ch.on('broadcast', { event: 'host:transfer' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.code !== code || !meeting || normGid(d.fromGid) !== normGid(meeting.hostGid)) return;
      if (!d.newHostGid) return;
      meeting.hostGid = d.newHostGid;
      meeting.hostName = d.newHostName || d.newHostGid;
      if (normGid(d.newHostGid) === myGidNorm) {
        toast('👑 ඔබ දැන් මෙම meeting එකේ නව Host වේ.');
      } else {
        toast('👑 ' + meeting.hostName + ' දැන් නව Host වේ.');
      }
      renderMeet();
    });

    ch.on('broadcast', { event: 'host:end-all' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.code !== code || !meeting || normGid(d.fromGid) !== normGid(meeting.hostGid)) return;
      playChime(false);
      toast('Host meeting එක සියලු දෙනාටම අවසන් කළේය.');
      cleanupMeeting();
    });

    ch.on('broadcast', { event: 'meet:decline' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.code !== code) return;
      toast((d.name || 'පරිශීලකයා') + ' ඇමතුම ප්‍රතික්ෂේප කළේය.');
      if (peers.size === 0 && isCreating) { /* host stays in meeting so others can still join */ }
    });

    roomCh = ch;
    return waitSub(ch, 4500);
  }

  function enterActiveMeeting() {
    status = 'active';
    startedAt = Date.now();
    playChime(true);
    if (localStream) startLocalSpeakerMonitor(localStream);
    if (durTimer) clearInterval(durTimer);
    durTimer = setInterval(function () {
      var el = document.getElementById('gss-meet-timer');
      if (el && startedAt) el.textContent = fmtDur(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    renderMeet();
    sendRoom('meet:hello', Object.assign({ code: meeting.code }, myStatePayload()));
  }
   
