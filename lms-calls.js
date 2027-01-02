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
   /* ---------- Host Actions ---------- */
  function startMeeting(targets, mode, customCode) {
    if (!canInitiate) return toast('QAT ගිණුම් වලට නව ඇමතුම් ආරම්භ කළ නොහැක.', true);
    if (status !== 'idle') return toast('ඔබ දැනටමත් meeting එකක සිටී.');
    var code = sanitizeCode(customCode) || genMeetCode();
    var list = Array.isArray(targets) ? targets : (targets ? [targets] : []);
    acquireMedia(mode).then(function (stream) {
      localStream = stream;
      var hasVid = stream.getVideoTracks().length > 0;
      isMuted = false;
      isCamOff = mode !== 'video' || !hasVid;
      if (hasVid) camTrackBackup = stream.getVideoTracks()[0];
      meeting = {
        code: code, mode: mode, hostGid: session.gid, hostName: session.name,
        title: list.length === 1 ? list[0].name : (mode === 'video' ? 'GSS Video Meeting' : 'GSS Audio Meeting'),
        locked: false, allowUnmute: true, allowScreen: true, direction: 'outgoing',
      };
      var dr = document.getElementById('gss-call-drawer');
      if (dr) dr.classList.remove('open');
      selectedGids.clear();
      return joinMeetingRoom(code, true).then(function () {
        enterActiveMeeting();
        if (list.length) {
          startOutgoingRing();
          ringTimeout = setTimeout(stopRing, 20000);
          list.forEach(function (peer) {
            sendInbox(peer.gid, 'call:invite', {
              code: code, mode: mode, hostGid: session.gid, hostName: session.name,
              title: meeting.title, from: session, toGid: peer.gid, sentAt: Date.now(),
            });
          });
          toast(list.length + ' දෙනෙකුට invite යවන ලදී.');
        } else {
          toast('Meeting ආරම්භ විය! Code: ' + code);
        }
      });
    }).catch(function (err) { toast(mediaErrMsg(err, mode), true); });
  }

  function joinByCode(rawCode, mode) {
    var code = sanitizeCode(rawCode);
    if (!code) return toast('කරුණාකර වලංගු Meeting Code එකක් දමන්න.', true);
    if (status !== 'idle') return toast('ඔබ දැනටමත් meeting එකක සිටී.');
    mode = mode || 'video';
    acquireMedia(mode).then(function (stream) {
      localStream = stream;
      var hasVid = stream.getVideoTracks().length > 0;
      isMuted = false; isCamOff = mode !== 'video' || !hasVid;
      if (hasVid) camTrackBackup = stream.getVideoTracks()[0];
      meeting = {
        code: code, mode: mode, hostGid: '', hostName: 'Host',
        title: 'Meeting ' + code, locked: false, allowUnmute: true, allowScreen: true, direction: 'join',
      };
      status = 'lobby';
      var dr = document.getElementById('gss-call-drawer');
      if (dr) dr.classList.remove('open');
      renderMeet();
      return joinMeetingRoom(code, false).then(function () {
        sendRoom('meet:knock', { code: code, gid: session.gid, name: session.name, role: session.role, department: session.department });
        setTimeout(function () {
          if (status === 'lobby' && meeting && meeting.code === code && !meeting.hostConfirmed) {
            enterActiveMeeting(); // Open room when no active host locked it
          }
        }, 5000);
      });
    }).catch(function (err) { toast(mediaErrMsg(err, mode), true); });
  }

  function acceptIncoming() {
    if (!meeting || status !== 'ringing') return;
    var cur = meeting;
    stopRing();
    if (ringTimeout) { clearTimeout(ringTimeout); ringTimeout = null; }
    acquireMedia(cur.mode).then(function (stream) {
      localStream = stream;
      var hasVid = stream.getVideoTracks().length > 0;
      isMuted = false; isCamOff = cur.mode !== 'video' || !hasVid;
      if (hasVid) camTrackBackup = stream.getVideoTracks()[0];
      return joinMeetingRoom(cur.code, false).then(function () { enterActiveMeeting(); });
    }).catch(function (err) {
      toast(mediaErrMsg(err, cur.mode), true);
      declineIncoming();
    });
  }
  function declineIncoming() {
    if (!meeting) return;
    var cur = meeting; stopRing();
    var ch = sb.channel('lms-meet:' + cur.code);
    waitSub(ch, 2500).then(function () {
      ch.send({ type: 'broadcast', event: 'meet:decline', payload: { code: cur.code, gid: session.gid, name: session.name } });
      setTimeout(function () { try { sb.removeChannel(ch); } catch (e) {} }, 400);
    });
    cleanupMeeting();
  }
  function invitePeerLive(peer) {
    if (!meeting || !isHost()) return;
    sendInbox(peer.gid, 'call:invite', {
      code: meeting.code, mode: meeting.mode, hostGid: session.gid, hostName: session.name,
      title: meeting.title, from: session, toGid: peer.gid, sentAt: Date.now(),
    });
    toast(peer.name + ' වෙත invite යවන ලදී.');
  }

  /* ---------- Controls ---------- */
  function setMuted(val, silent) {
    isMuted = !!val;
    if (localStream) localStream.getAudioTracks().forEach(function (t) { t.enabled = !isMuted; });
    if (meeting) sendRoom('meet:state', Object.assign({ code: meeting.code }, myStatePayload()));
    renderMeet();
  }
  function toggleMute() {
    if (!meeting) return;
    if (isMuted && !isHost() && meeting.allowUnmute === false) {
      return toast('Host ඔබට unmute වීමට අවසරය අවහිර කර ඇත.', true);
    }
    setMuted(!isMuted);
  }
  function setCamOff(val) {
    isCamOff = !!val;
    if (localStream) localStream.getVideoTracks().forEach(function (t) { t.enabled = !isCamOff; });
    if (meeting) sendRoom('meet:state', Object.assign({ code: meeting.code }, myStatePayload()));
    renderMeet();
  }
  function toggleCam() {
    if (!localStream || !meeting) return;
    if (isScreenSharing) return toast('මුලින්ම Screen Share එක නවත්වන්න.');
    var vts = localStream.getVideoTracks();
    if (!vts.length) {
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } })
        .then(function (vs) {
          var t = vs.getVideoTracks()[0];
          camTrackBackup = t; localStream.addTrack(t);
          replaceVideoTrackEverywhere(t);
          setCamOff(false);
        }).catch(function () { toast('කැමරාව ආරම්භ කළ නොහැකි විය.', true); });
      return;
    }
    setCamOff(!isCamOff);
  }
  function toggleScreenShare() {
    if (!meeting) return;
    if (isScreenSharing) return stopScreenShare();
    if (!isHost() && meeting.allowScreen === false) {
      return toast('Host screen sharing අවහිර කර ඇත.', true);
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      return toast('ඔබගේ බ්‍රවුසරය Screen Share සඳහා සහය නොදක්වයි.', true);
    }
    navigator.mediaDevices.getDisplayMedia({ video: true, audio: false }).then(function (sc) {
      var st = sc.getVideoTracks()[0];
      if (!st) return;
      isScreenSharing = true;
      var old = localStream.getVideoTracks()[0];
      if (old && old !== camTrackBackup) old.stop();
      if (old) localStream.removeTrack(old);
      localStream.addTrack(st);
      replaceVideoTrackEverywhere(st);
      isCamOff = false;
      st.onended = function () { stopScreenShare(); };
      sendRoom('meet:state', Object.assign({ code: meeting.code }, myStatePayload()));
      renderMeet();
    }).catch(function () {});
  }
  function stopScreenShare() {
    if (!isScreenSharing) return;
    isScreenSharing = false;
    var cur = localStream ? localStream.getVideoTracks()[0] : null;
    if (cur && cur !== camTrackBackup) { try { cur.stop(); } catch (e) {} localStream.removeTrack(cur); }
    if (camTrackBackup && camTrackBackup.readyState === 'live') {
      localStream.addTrack(camTrackBackup);
      replaceVideoTrackEverywhere(camTrackBackup);
    } else {
      replaceVideoTrackEverywhere(null);
      isCamOff = true;
    }
    if (meeting) sendRoom('meet:state', Object.assign({ code: meeting.code }, myStatePayload()));
    renderMeet();
  }
  function toggleHand() {
    if (!meeting) return;
    myHandRaised = !myHandRaised;
    sendRoom('meet:state', Object.assign({ code: meeting.code }, myStatePayload()));
    renderMeet();
  }
  function sendReaction(emoji) {
    if (!meeting) return;
    showReacts = false;
    sendRoom('meet:react', { code: meeting.code, emoji: emoji, name: session.name });
    spawnReaction(emoji, 'You');
    renderMeet();
  }
  function spawnReaction(emoji, name) {
    var layer = document.getElementById('gss-react-layer');
    if (!layer) return;
    var el = document.createElement('div');
    el.className = 'gss-react-pop';
    el.style.left = (15 + Math.random() * 70) + '%';
    el.innerHTML = esc(emoji) + '<span>' + esc(name) + '</span>';
    layer.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 2500);
  }
  function sendChat() {
    var inp = document.getElementById('gss-chat-input');
    if (!inp || !meeting) return;
    var txt = inp.value.trim();
    if (!txt) return;
    inp.value = '';
    var msg = { id: genId('m_'), code: meeting.code, fromGid: session.gid, name: session.name, role: session.role, text: txt.slice(0, 600), ts: Date.now() };
    seenMsgIds.add(msg.id);
    chatMsgs.push(msg);
    sendRoom('meet:chat', msg);
    renderMeet();
    var box = document.getElementById('gss-chat-scroll');
    if (box) box.scrollTop = box.scrollHeight;
  }
  function pickNextHost() {
    var list = Array.from(peers.values());
    if (!list.length) return null;
    var rank = function (r) { return r === 'super_admin' ? 0 : (r === 'admin' ? 1 : 2); };
    list.sort(function (a, b) { return rank(a.role) - rank(b.role); });
    return list[0];
  }
  function leaveMeeting(endForAll) {
    if (!meeting) return cleanupMeeting();
    if (endForAll && isHost()) {
      sendRoom('host:end-all', { code: meeting.code, fromGid: myGidNorm });
    } else {
      if (isHost() && peers.size > 0) {
        var next = pickNextHost();
        if (next) sendRoom('host:transfer', { code: meeting.code, fromGid: myGidNorm, newHostGid: next.gid, newHostName: next.name });
      }
      sendRoom('meet:leave', { code: meeting.code, fromGid: myGidNorm });
    }
    playChime(false);
    cleanupMeeting();
  }
  function broadcastPolicy() {
    if (!meeting || !isHost()) return;
    sendRoom('host:policy', { code: meeting.code, fromGid: myGidNorm, locked: !!meeting.locked, allowUnmute: meeting.allowUnmute !== false, allowScreen: meeting.allowScreen !== false });
  }

  /* ---------- UI Rendering ---------- */
  function scopedPeers() {
    var dLow = session.department.toLowerCase();
    return onlinePeers.filter(function (p) {
      if (isGeneralAdmin) return true;
      var pd = String(p.department || 'General').toLowerCase();
      if (session.role === 'super_admin') return pd === dLow || (p.role === 'super_admin' && (pd === 'general' || pd === 'all'));
      if (p.role === 'qat') return pd === dLow || !p.department;
      if (p.role === 'super_admin') return pd === dLow || pd === 'general' || pd === 'all';
      return false;
    });
  }

  function renderDrawer() {
    if (!canInitiate) return;
    var badge = document.getElementById('gss-call-badge');
    var body = document.getElementById('gss-cd-body');
    var foot = document.getElementById('gss-cd-foot');
    var list = scopedPeers();
    if (badge) badge.textContent = String(list.length);
    if (!body) return;
    if (!list.length) {
      body.innerHTML = '<div class="gss-cd-empty">දැනට Online සිටින පරිශීලකයින් නොමැත.<br>ඉහළින් <b>New Video/Audio Meeting</b> ආරම්භ කර Code එක share කළ හැක.</div>';
    } else {
      body.innerHTML = list.map(function (p, i) {
        var gn = normGid(p.gid);
        var checked = selectedGids.has(gn) ? ' checked' : '';
        return '<div class="gss-cd-row">' +
          '<input type="checkbox" class="gss-cd-chk" data-gid="' + esc(gn) + '"' + checked + '>' +
          '<div class="gss-cd-meta"><div class="gss-cd-name">' + esc(p.name) + '</div>' +
          '<div class="gss-cd-sub">' + esc(roleLabel(p.role, p.department)) + ' • ' + esc(p.gid) + '</div></div>' +
          '<div class="gss-cd-btns">' +
          '<button class="gss-cbtn gss-cbtn-audio" data-idx="' + i + '" data-mode="audio" title="Audio Call">📞</button>' +
          '<button class="gss-cbtn gss-cbtn-video" data-idx="' + i + '" data-mode="video" title="Video Call">🎥</button>' +
          '</div></div>';
      }).join('');
      body.querySelectorAll('.gss-cd-chk').forEach(function (chk) {
        chk.onchange = function () {
          var g = chk.getAttribute('data-gid');
          if (chk.checked) selectedGids.add(g); else selectedGids.delete(g);
          renderDrawerFoot(list);
        };
      });
      body.querySelectorAll('button[data-idx]').forEach(function (btn) {
        btn.onclick = function () {
          var peer = list[Number(btn.getAttribute('data-idx'))];
          if (peer) startMeeting([peer], btn.getAttribute('data-mode'));
        };
      });
    }
    if (foot) renderDrawerFoot(list);
  }
  function renderDrawerFoot(list) {
    var foot = document.getElementById('gss-cd-foot');
    if (!foot) return;
    var chosen = (list || scopedPeers()).filter(function (p) { return selectedGids.has(normGid(p.gid)); });
    if (!chosen.length) { foot.style.display = 'none'; return; }
    foot.style.display = 'flex';
    foot.innerHTML =
      '<button class="gss-cd-qbtn gss-cd-qbtn-aud" id="gss-grp-aud">📞 Group Audio (' + chosen.length + ')</button>' +
      '<button class="gss-cd-qbtn gss-cd-qbtn-new" id="gss-grp-vid">🎥 Group Video (' + chosen.length + ')</button>';
    document.getElementById('gss-grp-aud').onclick = function () { startMeeting(chosen, 'audio'); };
    document.getElementById('gss-grp-vid').onclick = function () { startMeeting(chosen, 'video'); };
  }

  function tileHtml(key, data) {
    var isSelf = key === 'self';
    var isHostTile = meeting && normGid(data.gid) === normGid(meeting.hostGid);
    var showVid = isSelf
      ? (localStream && localStream.getVideoTracks().some(function (t) { return t.readyState === 'live'; }) && !isCamOff)
      : (data.stream && data.stream.getVideoTracks().some(function (t) { return t.readyState === 'live'; }) && (!data.camOff || data.screenSharing));
    var vidCls = (data.screenSharing ? 'screen' : (isSelf ? 'mirror' : ''));
    return '<div class="gss-tile' + (data.speaking ? ' speaking' : '') + '" data-key="' + esc(key) + '">' +
      '<video data-vkey="' + esc(key) + '" autoplay playsinline' + (isSelf ? ' muted' : '') + ' class="' + vidCls + '" style="opacity:' + (showVid ? '1' : '0') + '"></video>' +
      (showVid ? '' : '<div class="gss-tile-fb"><div class="gss-tile-av">' + esc(initials(data.name)) + '</div><div style="font-size:12.5px;font-weight:700">' + esc(data.name) + '</div></div>') +
      (data.handRaised ? '<div class="gss-hand-pill">✋ Hand</div>' : '') +
      '<div class="gss-tile-top">' +
      '<button class="gss-tile-icon" data-pin="' + esc(key) + '" title="' + (pinnedGid === key ? 'Unpin' : 'Pin') + '">' + (pinnedGid === key ? '📍' : '📌') + '</button>' +
      '</div>' +
      '<div class="gss-tile-label">' +
      (data.muted ? '<span>🔇</span>' : '') +
      (data.screenSharing ? '<span>🖥️</span>' : '') +
      '<span class="nm">' + esc(isSelf ? data.name + ' (You)' : data.name) + '</span>' +
      (isHostTile ? '<span class="gss-host-badge">👑 Host</span>' : '') +
      '</div></div>';
  }

  function bindMediaElements() {
    document.querySelectorAll('video[data-vkey]').forEach(function (v) {
      var k = v.getAttribute('data-vkey');
      var st = k === 'self' ? localStream : (peers.get(k) ? peers.get(k).stream : null);
      if (st && v.srcObject !== st) { v.srcObject = st; v.play().catch(function () {}); }
    });
  }

  function renderMeet() {
    var root = document.getElementById('gss-meet');
    if (!root) return;
    if (status === 'idle' || !meeting) { root.className = ''; root.innerHTML = ''; return; }

    if (status === 'ringing') {
      root.className = 'open ring-mode';
      root.innerHTML = '<div class="gss-ring-card">' +
        '<span class="gss-pill">' + (meeting.mode === 'video' ? '🎥 Incoming Video Meeting' : '📞 Incoming Audio Meeting') + '</span>' +
        '<div class="gss-avatar-lg">' + esc(initials(meeting.hostName)) + '</div>' +
        '<div style="font-size:20px;font-weight:800">' + esc(meeting.hostName) + '</div>' +
        '<div style="font-size:12px;color:#94a3b8;margin-top:4px">Host • Code: <span style="font-family:monospace">' + esc(meeting.code) + '</span></div>' +
        '<div style="display:flex;justify-content:center;gap:18px;margin-top:22px">' +
        '<button class="gss-ctrl end" id="gss-in-dec">✖ Decline</button>' +
        '<button class="gss-ctrl" style="background:#059669;border-color:#059669;padding:0 18px;font-size:13px" id="gss-in-acc">' + (meeting.mode === 'video' ? '🎥 Join' : '📞 Answer') + '</button>' +
        '</div></div>';
      document.getElementById('gss-in-dec').onclick = declineIncoming;
      document.getElementById('gss-in-acc').onclick = acceptIncoming;
      return;
    }

    if (status === 'lobby') {
      root.className = 'open ring-mode';
      root.innerHTML = '<div class="gss-ring-card gss-lobby">' +
        '<span class="gss-pill">⏳ Waiting for Host</span>' +
        '<div class="gss-avatar-lg">' + esc(initials(session.name)) + '</div>' +
        '<div style="font-size:17px;font-weight:700">' + esc(meeting.code) + '</div>' +
        '<p style="font-size:12.5px;color:#94a3b8;margin:10px 0 18px">Host ඔබව meeting එකට admit කරන තෙක් රැඳී සිටින්න...</p>' +
        '<button class="gss-ctrl end" id="gss-lobby-cancel">Cancel</button></div>';
      document.getElementById('gss-lobby-cancel').onclick = cleanupMeeting;
      return;
    }

    var durTxt = startedAt ? fmtDur(Math.floor((Date.now() - startedAt) / 1000)) : '00:00';
    var totalCount = 1 + peers.size;
    var amHost = isHost();

    if (isMini) {
      root.className = 'open mini-mode';
      root.innerHTML = '<div class="gss-meet-top" style="border-bottom:none">' +
        '<div class="gss-meet-title"><span style="font-size:12.5px;font-weight:700">' + esc(meeting.title) + '</span>' +
        '<span class="gss-meet-timer" id="gss-meet-timer">' + durTxt + '</span></div>' +
        '<div class="gss-meet-top-r">' +
        '<button class="gss-mini-btn" id="gss-unmini">Expand</button></div></div>' +
        '<div class="gss-bar" style="padding:8px 10px">' +
        '<button class="gss-ctrl' + (isMuted ? ' off' : '') + '" id="gss-b-mute" title="Mute">' + (isMuted ? '🔇' : '🎙️') + '</button>' +
        '<button class="gss-ctrl' + (isCamOff ? ' off' : '') + '" id="gss-b-cam" title="Camera">' + (isCamOff ? '🚫' : '🎥') + '</button>' +
        '<button class="gss-ctrl end" id="gss-b-end">Leave</button></div>';
      document.getElementById('gss-unmini').onclick = function () { isMini = false; renderMeet(); };
      document.getElementById('gss-b-mute').onclick = toggleMute;
      document.getElementById('gss-b-cam').onclick = toggleCam;
      document.getElementById('gss-b-end').onclick = function () { leaveMeeting(false); };
      return;
    }

    root.className = 'open';
    var tiles = [{ key: 'self', data: Object.assign(myStatePayload(), { speaking: localSpeaking }) }];
    peers.forEach(function (p, gidN) { tiles.push({ key: gidN, data: p }); });

    var stageCls = 'gss-stage';
    var stageHtml = '';
    if (pinnedGid && tiles.some(function (t) { return t.key === pinnedGid; }) && tiles.length > 1) {
      stageCls += ' pinned';
      var mainTile = tiles.find(function (t) { return t.key === pinnedGid; });
      var others = tiles.filter(function (t) { return t.key !== pinnedGid; });
      stageHtml = tileHtml(mainTile.key, mainTile.data) + '<div class="gss-pin-sub">' + others.map(function (t) { return tileHtml(t.key, t.data); }).join('') + '</div>';
    } else {
      stageCls += ' n' + Math.min(9, tiles.length);
      stageHtml = tiles.map(function (t) { return tileHtml(t.key, t.data); }).join('');
    }

    var sideHtml = '';
    if (sideTab === 'people') {
      var hostSec = amHost
        ? '<div class="gss-host-sec"><div style="font-size:11.5px;font-weight:800;color:#fcd34d">👑 Host Controls</div>' +
          '<button class="gss-p-btn danger" id="gss-h-muteall" style="width:100%;padding:7px">🔇 Mute All Participants</button>' +
          '<label class="gss-toggle-row"><span>🔒 Lock Meeting (Waiting Room)</span><input type="checkbox" id="gss-h-lock"' + (meeting.locked ? ' checked' : '') + '></label>' +
          '<label class="gss-toggle-row"><span>🎙️ Allow Unmute</span><input type="checkbox" id="gss-h-unmute"' + (meeting.allowUnmute !== false ? ' checked' : '') + '></label>' +
          '<label class="gss-toggle-row"><span>🖥️ Allow Screen Share</span><input type="checkbox" id="gss-h-screen"' + (meeting.allowScreen !== false ? ' checked' : '') + '></label>' +
          '</div>'
        : '';
      var waitHtml = (amHost && waitingList.size)
        ? '<div style="font-size:11px;font-weight:700;color:#f59e0b;margin:4px 0">Waiting Room (' + waitingList.size + ')</div>' +
          Array.from(waitingList.values()).map(function (w) {
            return '<div class="gss-p-row"><div class="gss-p-info"><div class="gss-p-name">' + esc(w.name) + '</div><div class="gss-p-sub">' + esc(roleLabel(w.role, w.department)) + '</div></div>' +
              '<div class="gss-p-acts"><button class="gss-p-btn ok" data-admit="' + esc(normGid(w.gid)) + '">Admit</button><button class="gss-p-btn danger" data-deny="' + esc(normGid(w.gid)) + '">Deny</button></div></div>';
          }).join('')
        : '';
      var pRows = tiles.map(function (t) {
        var d = t.data, isSelf = t.key === 'self', isTHost = normGid(d.gid) === normGid(meeting.hostGid);
        var acts = '';
        if (amHost && !isSelf) {
          acts = '<button class="gss-p-btn" data-hmute="' + esc(t.key) + '" title="Mute">🔇</button>' +
                 '<button class="gss-p-btn" data-hcam="' + esc(t.key) + '" title="Turn off camera">📷</button>' +
                 '<button class="gss-p-btn danger" data-hkick="' + esc(t.key) + '" title="Remove">✖</button>';
        }
        return '<div class="gss-p-row"><div class="gss-p-info"><div class="gss-p-name">' + esc(d.name) + (isSelf ? ' (You)' : '') +
          (isTHost ? ' <span class="gss-host-badge">👑 Host</span>' : '') + (d.handRaised ? ' ✋' : '') + '</div>' +
          '<div class="gss-p-sub">' + esc(roleLabel(d.role, d.department)) + ' • ' + (d.muted ? 'Muted' : 'Mic On') + '</div></div>' +
          '<div class="gss-p-acts">' + acts + '</div></div>';
      }).join('');
      sideHtml = '<div class="gss-side"><div class="gss-side-head"><span>Participants (' + totalCount + ')</span><button class="gss-cd-close" id="gss-side-x">×</button></div>' +
        '<div class="gss-side-body">' + hostSec + waitHtml + pRows + '</div></div>';
    } else if (sideTab === 'chat') {
      var mHtml = chatMsgs.length
        ? chatMsgs.map(function (m) {
            var mine = normGid(m.fromGid) === myGidNorm;
            return '<div class="gss-msg' + (mine ? ' me' : '') + '"><div class="gss-msg-meta"><b>' + esc(mine ? 'You' : m.name) + '</b><span>' + esc(fmtTime(m.ts)) + '</span></div>' + esc(m.text) + '</div>';
          }).join('')
        : '<div class="gss-cd-empty">Messages මෙතනින් යවන්න පුළුවන්.</div>';
      sideHtml = '<div class="gss-side"><div class="gss-side-head"><span>In-Call Messages</span><button class="gss-cd-close" id="gss-side-x">×</button></div>' +
        '<div class="gss-side-body" id="gss-chat-scroll">' + mHtml + '</div>' +
        '<div class="gss-side-foot"><input class="gss-cd-input" id="gss-chat-input" placeholder="Send a message..."><button class="gss-cd-qbtn gss-cd-qbtn-new" id="gss-chat-send" style="flex:0">Send</button></div></div>';
    } else if (sideTab === 'invite' && amHost) {
      var invList = scopedPeers().filter(function (p) { return !peers.has(normGid(p.gid)); });
      var invHtml = invList.length
        ? invList.map(function (p, i) {
            return '<div class="gss-p-row"><div class="gss-p-info"><div class="gss-p-name">' + esc(p.name) + '</div><div class="gss-p-sub">' + esc(roleLabel(p.role, p.department)) + ' • ' + esc(p.gid) + '</div></div>' +
              '<button class="gss-p-btn ok" data-inv="' + i + '">+ Invite</button></div>';
          }).join('')
        : '<div class="gss-cd-empty">වෙනත් online සාමාජිකයින් නොමැත. පහත link එක share කරන්න.</div>';
      sideHtml = '<div class="gss-side"><div class="gss-side-head"><span>Add People</span><button class="gss-cd-close" id="gss-side-x">×</button></div>' +
        '<div class="gss-side-body">' +
        '<button class="gss-cd-qbtn gss-cd-qbtn-new" id="gss-copy-link" style="flex:0;width:100%;padding:9px">🔗 Copy Meeting Link</button>' +
        invHtml + '</div></div>';
    }

    var reactPop = showReacts
      ? '<div class="gss-react-bar">' + ['👍', '❤️', '👏', '😂', '🎉', '🔥'].map(function (e) { return '<button data-react="' + e + '">' + e + '</button>'; }).join('') + '</div>'
      : '';
    var endPop = showEndMenu && amHost
      ? '<div class="gss-end-menu">' +
        '<button id="gss-end-all" style="background:#e11d48">🛑 End meeting for everyone</button>' +
        '<button id="gss-end-leave" style="background:#334155">🚪 Just leave call</button>' +
        '<button id="gss-end-cancel" style="background:rgba(255,255,255,.1)">Cancel</button></div>'
      : '';

    var _prevChat = document.getElementById('gss-chat-input');
    var _chatDraft = _prevChat ? _prevChat.value : '';
    var _chatFocused = _prevChat && document.activeElement === _prevChat;
    root.innerHTML =
      '<div class="gss-meet-top">' +
      '<div class="gss-meet-title"><span style="font-size:13.5px;font-weight:700">' + esc(meeting.title) + '</span>' +
      (amHost ? '<span class="gss-host-badge">👑 Host</span>' : '') +
      '<button class="gss-meet-code" id="gss-copy-code" title="Copy meeting code">📋 ' + esc(meeting.code) + '</button>' +
      '<span class="gss-meet-timer" id="gss-meet-timer">' + durTxt + '</span></div>' +
      '<div class="gss-meet-top-r">' +
      (amHost ? '<button class="gss-mini-btn" id="gss-top-inv">➕ Add</button>' : '') +
      '<button class="gss-mini-btn" id="gss-top-mini">Minimize</button></div></div>' +
      '<div class="gss-meet-main"><div class="' + stageCls + '">' + stageHtml + '</div>' + sideHtml +
      '<div class="gss-react-layer" id="gss-react-layer"></div>' + reactPop + endPop + '</div>' +
      '<div class="gss-bar">' +
      '<button class="gss-ctrl' + (isMuted ? ' off' : '') + '" id="gss-b-mute" title="Mute / Unmute">' + (isMuted ? '🔇' : '🎙️') + '</button>' +
      '<button class="gss-ctrl' + (isCamOff ? ' off' : '') + '" id="gss-b-cam" title="Camera On / Off">' + (isCamOff ? '🚫' : '🎥') + '</button>' +
      '<button class="gss-ctrl' + (isScreenSharing ? ' active' : '') + '" id="gss-b-scr" title="Share Screen">🖥️</button>' +
      '<button class="gss-ctrl' + (myHandRaised ? ' active' : '') + '" id="gss-b-hand" title="Raise Hand">✋</button>' +
      '<button class="gss-ctrl' + (showReacts ? ' active' : '') + '" id="gss-b-react" title="Reactions">😊</button>' +
      '<button class="gss-ctrl' + (sideTab === 'chat' ? ' active' : '') + '" id="gss-b-chat" title="Chat">💬' + (unreadChat ? '<span class="gss-ctrl-dot">' + unreadChat + '</span>' : '') + '</button>' +
      '<button class="gss-ctrl' + (sideTab === 'people' ? ' active' : '') + '" id="gss-b-ppl" title="Participants">👥<span style="font-size:11.5px">' + totalCount + '</span>' + (amHost && waitingList.size ? '<span class="gss-ctrl-dot">' + waitingList.size + '</span>' : '') + '</button>' +
      '<button class="gss-ctrl end" id="gss-b-end">📵 ' + (amHost ? 'End' : 'Leave') + '</button></div>';

    bindMediaElements();
    document.getElementById('gss-copy-code').onclick = function () { copyText(getMeetingUrl(meeting.code), 'Meeting link copied!'); };
    document.getElementById('gss-top-mini').onclick = function () { isMini = true; renderMeet(); };
    if (document.getElementById('gss-top-inv')) document.getElementById('gss-top-inv').onclick = function () { sideTab = sideTab === 'invite' ? null : 'invite'; renderMeet(); };
    document.getElementById('gss-b-mute').onclick = toggleMute;
    document.getElementById('gss-b-cam').onclick = toggleCam;
    document.getElementById('gss-b-scr').onclick = toggleScreenShare;
    document.getElementById('gss-b-hand').onclick = toggleHand;
    document.getElementById('gss-b-react').onclick = function () { showReacts = !showReacts; showEndMenu = false; renderMeet(); };
    document.getElementById('gss-b-chat').onclick = function () { sideTab = sideTab === 'chat' ? null : 'chat'; if (sideTab === 'chat') unreadChat = 0; renderMeet(); var b = document.getElementById('gss-chat-scroll'); if (b) b.scrollTop = b.scrollHeight; };
    document.getElementById('gss-b-ppl').onclick = function () { sideTab = sideTab === 'people' ? null : 'people'; renderMeet(); };
    document.getElementById('gss-b-end').onclick = function () {
      if (amHost) { showEndMenu = !showEndMenu; showReacts = false; renderMeet(); }
      else leaveMeeting(false);
    };
    if (document.getElementById('gss-end-all')) document.getElementById('gss-end-all').onclick = function () { leaveMeeting(true); };
    if (document.getElementById('gss-end-leave')) document.getElementById('gss-end-leave').onclick = function () { leaveMeeting(false); };
    if (document.getElementById('gss-end-cancel')) document.getElementById('gss-end-cancel').onclick = function () { showEndMenu = false; renderMeet(); };
    if (document.getElementById('gss-side-x')) document.getElementById('gss-side-x').onclick = function () { sideTab = null; renderMeet(); };
    if (document.getElementById('gss-copy-link')) document.getElementById('gss-copy-link').onclick = function () { copyText(getMeetingUrl(meeting.code), 'Meeting link copied!'); };
    if (document.getElementById('gss-chat-send')) document.getElementById('gss-chat-send').onclick = sendChat;
    var _newChat = document.getElementById('gss-chat-input');
    if (_newChat) {
      if (_chatDraft) _newChat.value = _chatDraft;
      if (_chatFocused) _newChat.focus();
      _newChat.onkeydown = function (e) { if (e.key === 'Enter') sendChat(); };
    }

    root.querySelectorAll('[data-pin]').forEach(function (b) {
      b.onclick = function () { var k = b.getAttribute('data-pin'); pinnedGid = (pinnedGid === k) ? null : k; renderMeet(); };
    });
    root.querySelectorAll('[data-react]').forEach(function (b) { b.onclick = function () { sendReaction(b.getAttribute('data-react')); }; });

    if (amHost) {
      if (document.getElementById('gss-h-muteall')) document.getElementById('gss-h-muteall').onclick = function () {
        sendRoom('host:mute', { code: meeting.code, fromGid: myGidNorm, toGid: 'all' }); toast('සියලු දෙනා Mute කරන ලදී.');
      };
      if (document.getElementById('gss-h-lock')) document.getElementById('gss-h-lock').onchange = function (e) { meeting.locked = e.target.checked; broadcastPolicy(); };
      if (document.getElementById('gss-h-unmute')) document.getElementById('gss-h-unmute').onchange = function (e) { meeting.allowUnmute = e.target.checked; broadcastPolicy(); };
      if (document.getElementById('gss-h-screen')) document.getElementById('gss-h-screen').onchange = function (e) { meeting.allowScreen = e.target.checked; broadcastPolicy(); };
      root.querySelectorAll('[data-hmute]').forEach(function (b) {
        b.onclick = function () { sendRoom('host:mute', { code: meeting.code, fromGid: myGidNorm, toGid: b.getAttribute('data-hmute') }); };
      });
      root.querySelectorAll('[data-hcam]').forEach(function (b) {
        b.onclick = function () { sendRoom('host:cam-off', { code: meeting.code, fromGid: myGidNorm, toGid: b.getAttribute('data-hcam') }); };
      });
      root.querySelectorAll('[data-hkick]').forEach(function (b) {
        b.onclick = function () { sendRoom('host:remove', { code: meeting.code, fromGid: myGidNorm, toGid: b.getAttribute('data-hkick') }); };
      });
      root.querySelectorAll('[data-admit]').forEach(function (b) {
        b.onclick = function () {
          var g = b.getAttribute('data-admit'); waitingList.delete(g);
          sendRoom('host:admit', { code: meeting.code, fromGid: myGidNorm, toGid: g, meta: { hostGid: meeting.hostGid, hostName: meeting.hostName, title: meeting.title, mode: meeting.mode, allowUnmute: meeting.allowUnmute, allowScreen: meeting.allowScreen } });
          renderMeet();
        };
      });
      root.querySelectorAll('[data-deny]').forEach(function (b) {
        b.onclick = function () {
          var g = b.getAttribute('data-deny'); waitingList.delete(g);
          sendRoom('host:deny', { code: meeting.code, fromGid: myGidNorm, toGid: g });
          renderMeet();
        };
      });
      var invPool = scopedPeers().filter(function (p) { return !peers.has(normGid(p.gid)); });
      root.querySelectorAll('[data-inv]').forEach(function (b) {
        b.onclick = function () { var peer = invPool[Number(b.getAttribute('data-inv'))]; if (peer) invitePeerLive(peer); };
      });
    }
  }

  function mountUI() {
    injectStyles();
    if (!document.getElementById('gss-meet')) {
      var m = document.createElement('div'); m.id = 'gss-meet'; document.body.appendChild(m);
    }
    if (canInitiate && !document.getElementById('gss-call-fab')) {
      var fab = document.createElement('button');
      fab.id = 'gss-call-fab'; fab.type = 'button';
      fab.innerHTML = '🎥 Meet / Calls <span id="gss-call-badge">0</span>';
      document.body.appendChild(fab);

      var dr = document.createElement('div');
      dr.id = 'gss-call-drawer';
      dr.innerHTML =
        '<div class="gss-cd-head"><h4><span class="gss-cd-dot"></span> GSS Meet &amp; Calls</h4>' +
        '<button class="gss-cd-close" id="gss-cd-close" type="button">×</button></div>' +
        '<div class="gss-cd-quick">' +
        '<div class="gss-cd-qrow">' +
        '<button class="gss-cd-qbtn gss-cd-qbtn-new" id="gss-new-vid">🎥 New Video Meet</button>' +
        '<button class="gss-cd-qbtn gss-cd-qbtn-aud" id="gss-new-aud">📞 Audio Room</button>' +
        '</div>' +
        '<div class="gss-cd-qrow">' +
        '<input class="gss-cd-input" id="gss-join-code" placeholder="Enter meeting code (e.g. gss-ab12-x9k)">' +
        '<button class="gss-cd-qbtn gss-cd-qbtn-join" id="gss-join-btn">Join</button>' +
        '</div></div>' +
        '<div class="gss-cd-body" id="gss-cd-body"></div>' +
        '<div class="gss-cd-foot" id="gss-cd-foot" style="display:none"></div>';
      document.body.appendChild(dr);

      fab.onclick = function () { dr.classList.toggle('open'); renderDrawer(); };
      document.getElementById('gss-cd-close').onclick = function () { dr.classList.remove('open'); };
      document.getElementById('gss-new-vid').onclick = function () { startMeeting([], 'video'); };
      document.getElementById('gss-new-aud').onclick = function () { startMeeting([], 'audio'); };
      document.getElementById('gss-join-btn').onclick = function () { joinByCode(document.getElementById('gss-join-code').value, 'video'); };
      renderDrawer();
    }
  }

  /* ---------- Realtime Presence + Inbox Init ---------- */
  function startRealtime(client) {
    sb = client;
    mountUI();

    var pSubscribed = false, pPollTimer = null, existingOnline = null;
    try {
      existingOnline = typeof sb.getChannels === 'function'
        ? sb.getChannels().find(function (c) { return c && (c.topic === 'realtime:lms-online' || c.topic === 'lms-online'); })
        : null;
    } catch (e) {}
    var reusingShared = !!existingOnline;
    var pCh = reusingShared ? existingOnline : sb.channel('lms-call-presence', { config: { presence: { key: myGidNorm } } });

    function applyPresence(show) {
      session.showOnline = !!show;
      if (reusingShared || !pCh || !pSubscribed) return;
      try {
        if (session.showOnline) pCh.track({ gid: session.gid, name: session.name, role: session.role, department: session.department, since: Date.now() });
        else if (typeof pCh.untrack === 'function') pCh.untrack();
      } catch (e) {}
    }
    function syncPeers() {
      try {
        var st = pCh.presenceState(), seen = new Set(), list = [];
        Object.keys(st).forEach(function (k) {
          (st[k] || []).forEach(function (m) {
            if (!m || !m.gid || m.leaving) return;
            var ng = normGid(m.gid);
            if (!ng || ng === myGidNorm || seen.has(ng)) return;
            seen.add(ng);
            list.push({ gid: m.gid, name: m.name || m.gid, role: m.role || 'qat', department: m.department || 'General' });
          });
        });
        onlinePeers = list;
        renderDrawer();
      } catch (e) {}
    }

    if (reusingShared) {
      pSubscribed = true;
      var already = pCh.state === 'joined' || pCh.state === 'joining';
      if (!already) {
        try { pCh.on('presence', { event: 'sync' }, syncPeers).on('presence', { event: 'join' }, syncPeers).on('presence', { event: 'leave' }, syncPeers); } catch (e) {}
      }
      syncPeers();
      pPollTimer = setInterval(syncPeers, 4000);
    } else {
      pCh.on('presence', { event: 'sync' }, syncPeers).on('presence', { event: 'join' }, syncPeers).on('presence', { event: 'leave' }, syncPeers)
        .subscribe(function (st) {
          if (st === 'SUBSCRIBED') {
            pSubscribed = true;
            var latest = getSession();
            applyPresence(latest ? latest.showOnline !== false : session.showOnline !== false);
          }
        });
    }

    window.addEventListener('lms:presence-changed', function (e) {
      var latest = getSession();
      var next = (e && e.detail && typeof e.detail.showOnline === 'boolean') ? e.detail.showOnline : (latest ? latest.showOnline !== false : true);
      applyPresence(next);
      if (reusingShared) syncPeers();
    });

    var inbox = sb.channel('lms-call-inbox:' + myGidNorm, { config: { broadcast: { self: false } } });
    inbox.on('broadcast', { event: 'call:invite' }, function (msg) {
      var d = msg && msg.payload;
      var code = sanitizeCode(d && (d.code || d.callId));
      if (!d || !code || !d.from || !d.from.gid) return;
      if (normGid(d.toGid) !== myGidNorm) return;
      if (handledInvites.has(code)) return;
      if (Date.now() - (d.sentAt || Date.now()) > 90000) return;
      handledInvites.add(code);
      if (status !== 'idle') { toast((d.from.name || 'Host') + ' ඔබව meeting (' + code + ') එකකට ආරාධනා කළේය.'); return; }
      meeting = {
        code: code, mode: d.mode === 'video' ? 'video' : 'audio',
        hostGid: d.hostGid || d.from.gid, hostName: d.hostName || d.from.name,
        title: d.title || d.from.name, locked: false, allowUnmute: true, allowScreen: true, direction: 'incoming',
      };
      status = 'ringing';
      startIncomingRing();
      renderMeet();
      ringTimeout = setTimeout(function () {
        if (status === 'ringing' && meeting && meeting.code === code) {
          stopRing(); toast('මග හැරුණු ඇමතුම (Missed): ' + meeting.hostName); cleanupMeeting();
        }
      }, 45000);
    }).subscribe();

    /* Auto-join via ?meet=CODE */
    try {
      var mParam = new URLSearchParams(window.location.search).get('meet');
      if (mParam) {
        var clean = sanitizeCode(mParam);
        if (clean) setTimeout(function () { if (status === 'idle') joinByCode(clean, 'video'); }, 900);
      }
    } catch (e) {}

    var ctrlCh = null;
    try {
      var existingCtrl = typeof sb.getChannels === 'function'
        ? sb.getChannels().find(function (c) { return c && (c.topic === 'realtime:lms-control' || c.topic === 'lms-control'); })
        : null;
      if (!existingCtrl && (!window.LMS || session.role === 'super_admin')) {
        ctrlCh = sb.channel('lms-control');
        ctrlCh.on('broadcast', { event: 'kick' }, function (msg) {
          var g = msg && msg.payload ? msg.payload.gid : '';
          if (!g || normGid(g) !== myGidNorm) return;
          if (meeting) { sendRoom(isHost() ? 'host:end-all' : 'meet:leave', { code: meeting.code, fromGid: myGidNorm }); toast('ඔබේ ගිණුම disable/delete කර ඇත.', true); }
          cleanupMeeting();
          if (pPollTimer) { clearInterval(pPollTimer); pPollTimer = null; }
          applyPresence(false);
          if (!reusingShared) try { sb.removeChannel(pCh); } catch (e) {}
          try { sb.removeChannel(inbox); } catch (e) {}
          try { if (ctrlCh) sb.removeChannel(ctrlCh); } catch (e) {}
        }).subscribe();
      }
    } catch (e) {}

    function onExit() {
      if (pPollTimer) { clearInterval(pPollTimer); pPollTimer = null; }
      if (meeting) {
        if (isHost() && peers.size > 0) { var nx = pickNextHost(); if (nx) sendRoom('host:transfer', { code: meeting.code, fromGid: myGidNorm, newHostGid: nx.gid, newHostName: nx.name }); }
        sendRoom('meet:leave', { code: meeting.code, fromGid: myGidNorm });
      }
      if (!reusingShared) try { if (pCh && typeof pCh.untrack === 'function') pCh.untrack(); } catch (e) {}
      cleanupMeeting();
    }
    window.addEventListener('pagehide', onExit);
    window.addEventListener('beforeunload', onExit);
  }

  function boot() { getOrLoadSupabase(startRealtime); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
   
