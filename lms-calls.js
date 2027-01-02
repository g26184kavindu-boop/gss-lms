/* =========================================================
   GSS LMS — Real-Time Audio & Video Calling (Standalone JS)
   WebRTC + Supabase Realtime Broadcast Signaling
   Works on: super-admin-dashboard, admin-dashboard, qat-dashboard,
             and course pages.
   QAT users ONLY receive calls (no call launcher / buttons).
   ========================================================= */
(function () {
  if (window.__GSS_CALLS_LOADED__) return;
  window.__GSS_CALLS_LOADED__ = true;

  var SUPABASE_URL = 'https://vdglyvehezapesbrovqp.supabase.co';
  var SUPABASE_ANON_KEY = 'sb_publishable_t0AeLmN1tQkQLaH5s968eA_KSeFdTGl';
  var DEFAULT_STUN_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];
  function getIceConfig() {
    var customTurn = Array.isArray(window.GSS_TURN_SERVERS) ? window.GSS_TURN_SERVERS : [];
    return {
      iceServers: DEFAULT_STUN_SERVERS.concat(customTurn),
    };
  }

  /* ---------- Session Helpers ---------- */
  function readJson(key) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function normGid(v) {
    return String(v || '').trim().toLowerCase();
  }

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
  var isGeneralAdmin =
    session.role === 'super_admin' &&
    ['general', 'all'].indexOf(session.department.toLowerCase()) !== -1;

  function roleLabel(role, dept) {
    if (role === 'super_admin') {
      var d = String(dept || '').trim();
      if (!d || d.toLowerCase() === 'general' || d.toLowerCase() === 'all') {
        return 'General Admin';
      }
      return d + ' Head';
    }
    if (role === 'admin') return 'Trainer';
    return 'QAT';
  }

  function initials(name) {
    var parts = String(name || 'U').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'U';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function genCallId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'call_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
  }

  function fmtDur(sec) {
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  /* ---------- Supabase Client Resolver ---------- */
  function getOrLoadSupabase(cb) {
    if (window.LMS && window.LMS.db && typeof window.LMS.db.channel === 'function') {
      return cb(window.LMS.db);
    }
    if (window.supabaseClient && typeof window.supabaseClient.channel === 'function') {
      return cb(window.supabaseClient);
    }
    if (window._supabase && typeof window._supabase.channel === 'function') {
      return cb(window._supabase);
    }
    if (window.db && typeof window.db.channel === 'function') {
      return cb(window.db);
    }
    if (window.supabase && typeof window.supabase.createClient === 'function') {
      window.__gssCallSb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      return cb(window.__gssCallSb);
    }
    if (window.supabase && typeof window.supabase.channel === 'function') {
      return cb(window.supabase);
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

  /* ---------- Ringtone Synthesizer ---------- */
  var ringCtx = null;
  var ringTimer = null;

  function ensureRingCtx() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ringCtx || ringCtx.state === 'closed') ringCtx = new AC();
      if (ringCtx.state === 'suspended') ringCtx.resume().catch(function () {});
      return ringCtx;
    } catch (e) {
      return null;
    }
  }

  function playTone(freq, ms, vol, delayMs) {
    var ctx = ensureRingCtx();
    if (!ctx) return;
    try {
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      var t0 = ctx.currentTime + (delayMs || 0) / 1000;
      var t1 = t0 + ms / 1000;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(vol || 0.05, t0 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t1 + 0.02);
    } catch (e) {}
  }

  function stopRing() {
    if (ringTimer) {
      clearInterval(ringTimer);
      ringTimer = null;
    }
  }

  function startIncomingRing() {
    stopRing();
    var r = function () {
      playTone(587.33, 220, 0.065, 0);
      playTone(880, 320, 0.065, 200);
      playTone(587.33, 220, 0.055, 650);
      playTone(880, 320, 0.055, 850);
    };
    r();
    ringTimer = setInterval(r, 2400);
  }

  function startOutgoingRing() {
    stopRing();
    var b = function () {
      playTone(440, 480, 0.032, 0);
      playTone(480, 480, 0.025, 0);
    };
    b();
    ringTimer = setInterval(b, 2800);
  }

  function playChime(connected) {
    stopRing();
    if (connected) {
      playTone(523.25, 110, 0.045, 0);
      playTone(659.25, 160, 0.045, 90);
    } else {
      playTone(440, 120, 0.04, 0);
      playTone(329.63, 190, 0.04, 100);
    }
  }

  /* ---------- Styles ---------- */
  function injectStyles() {
    if (document.getElementById('gss-calls-style')) return;
    var css = [
      '#gss-call-toast{position:fixed;top:18px;right:18px;z-index:2147483645;display:flex;flex-direction:column;gap:8px;pointer-events:none;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
      '.gss-ct-item{background:rgba(15,23,42,.92);color:#f8fafc;border:1px solid rgba(255,255,255,.18);backdrop-filter:blur(14px);padding:11px 16px;border-radius:14px;font-size:13px;font-weight:600;box-shadow:0 12px 32px rgba(0,0,0,.4);max-width:340px}',
      '.gss-ct-err{border-color:rgba(244,63,94,.55);background:rgba(136,19,55,.92)}',
      '#gss-call-fab{position:fixed;bottom:22px;right:22px;z-index:2147483640;display:inline-flex;align-items:center;gap:8px;padding:12px 18px;border-radius:999px;border:1px solid rgba(255,255,255,.28);background:linear-gradient(135deg,#47b5b2,#153a63);color:#fff;font:600 13px system-ui,-apple-system,sans-serif;cursor:pointer;box-shadow:0 12px 28px rgba(0,0,0,.38);transition:transform .15s}',
      '#gss-call-fab:hover{transform:translateY(-2px)}',
      '#gss-call-badge{background:#10b981;color:#fff;font-size:11px;font-weight:700;padding:2px 7px;border-radius:999px;min-width:20px;text-align:center}',
      '#gss-call-drawer{position:fixed;bottom:78px;right:22px;z-index:2147483640;width:360px;max-width:calc(100vw - 28px);max-height:460px;display:none;flex-direction:column;border-radius:22px;background:rgba(12,18,28,.9);backdrop-filter:blur(20px);border:1px solid rgba(255,255,255,.2);color:#fff;box-shadow:0 24px 60px rgba(0,0,0,.55);overflow:hidden;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
      '#gss-call-drawer.open{display:flex}',
      '.gss-cd-head{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid rgba(255,255,255,.12)}',
      '.gss-cd-head h4{margin:0;font-size:14px;font-weight:700;display:flex;align-items:center;gap:8px}',
      '.gss-cd-dot{width:8px;height:8px;border-radius:50%;background:#10b981;display:inline-block;box-shadow:0 0 0 4px rgba(16,185,129,.2)}',
      '.gss-cd-close{background:rgba(255,255,255,.12);border:none;color:#fff;width:28px;height:28px;border-radius:8px;cursor:pointer;font-size:16px}',
      '.gss-cd-body{padding:10px 12px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:8px}',
      '.gss-cd-empty{text-align:center;color:rgba(255,255,255,.6);font-size:12px;padding:24px 12px}',
      '.gss-cd-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:14px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.1)}',
      '.gss-cd-meta{min-width:0;flex:1}',
      '.gss-cd-name{font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.gss-cd-sub{font-size:11px;color:rgba(255,255,255,.7);margin-top:2px}',
      '.gss-cd-btns{display:flex;gap:6px;flex-shrink:0}',
      '.gss-cbtn{border:none;border-radius:10px;padding:7px 10px;font-size:12px;font-weight:700;cursor:pointer;color:#fff;transition:opacity .15s}',
      '.gss-cbtn:hover{opacity:.9}',
      '.gss-cbtn-audio{background:#059669}',
      '.gss-cbtn-video{background:#2563eb}',
      '#gss-call-overlay{position:fixed;inset:0;z-index:2147483644;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.68);backdrop-filter:blur(8px);padding:16px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
      '#gss-call-overlay.open{display:flex}',
      '#gss-call-overlay.audio-mode{background:transparent;backdrop-filter:none;pointer-events:none;align-items:flex-end;justify-content:flex-end}',
      '.gss-card{pointer-events:auto;background:rgba(12,18,28,.92);border:1px solid rgba(255,255,255,.22);border-radius:26px;padding:28px;color:#fff;width:350px;max-width:100%;text-align:center;box-shadow:0 28px 70px rgba(0,0,0,.6)}',
      '.gss-avatar{width:84px;height:84px;border-radius:50%;margin:14px auto;background:linear-gradient(135deg,#47b5b2,#153a63);border:2px solid rgba(255,255,255,.32);display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:800}',
      '.gss-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:999px;background:rgba(71,181,178,.2);border:1px solid rgba(71,181,178,.45);color:#99f6e4;font-size:11px;font-weight:700}',
      '.gss-name{font-size:20px;font-weight:800;margin:6px 0 4px}',
      '.gss-sub{font-size:12px;color:rgba(255,255,255,.72);margin:0}',
      '.gss-timer{display:inline-block;margin-top:10px;padding:4px 12px;border-radius:999px;background:rgba(255,255,255,.1);color:#6ee7b7;font:700 12px ui-monospace,SFMono-Regular,monospace}',
      '.gss-actions{display:flex;justify-content:center;gap:18px;margin-top:22px}',
      '.gss-round{width:54px;height:54px;border-radius:50%;border:none;color:#fff;font-size:20px;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 10px 24px rgba(0,0,0,.35)}',
      '.gss-round-sm{width:46px;height:46px;font-size:17px}',
      '.gss-btn-accept{background:#059669}',
      '.gss-btn-end{background:#e11d48}',
      '.gss-btn-ctrl{background:rgba(255,255,255,.18);border:1px solid rgba(255,255,255,.2)}',
      '.gss-btn-ctrl.off{background:#e11d48;border-color:#e11d48}',
      '.gss-video-wrap{pointer-events:auto;position:relative;width:100%;max-width:900px;height:min(82vh,620px);border-radius:26px;overflow:hidden;background:#020617;border:1px solid rgba(255,255,255,.22);box-shadow:0 28px 80px rgba(0,0,0,.65)}',
      '#gss-remote-video{width:100%;height:100%;object-fit:cover;filter:none !important;backdrop-filter:none !important}',
      '#gss-local-video{position:absolute;right:16px;bottom:88px;width:168px;aspect-ratio:16/9;border-radius:14px;object-fit:cover;transform:scaleX(-1);border:2px solid rgba(255,255,255,.32);background:#0f172a;filter:none !important;backdrop-filter:none !important}',
      '.gss-vtop{position:absolute;top:0;left:0;right:0;padding:14px 18px;display:flex;justify-content:space-between;align-items:center;background:linear-gradient(to bottom,rgba(0,0,0,.78),transparent);color:#fff}',
      '.gss-vbot{position:absolute;bottom:0;left:0;right:0;padding:16px;display:flex;justify-content:center;gap:14px;background:linear-gradient(to top,rgba(0,0,0,.84),transparent)}',
      '.gss-vfallback{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;pointer-events:none}',
      '@media(max-width:600px){#gss-local-video{width:120px;bottom:86px;right:12px}}',
    ].join('');
    var s = document.createElement('style');
    s.id = 'gss-calls-style';
    s.textContent = css;
    document.head.appendChild(s);
  }

  function toast(msg, isErr) {
    var box = document.getElementById('gss-call-toast');
    if (!box) {
      box = document.createElement('div');
      box.id = 'gss-call-toast';
      document.body.appendChild(box);
    }
    var el = document.createElement('div');
    el.className = 'gss-ct-item' + (isErr ? ' gss-ct-err' : '');
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 4200);
  }

  /* ---------- Runtime State ---------- */
  var sb = null;
  var onlinePeers = [];
  var status = 'idle'; // idle | calling | ringing | connecting | connected
  var activeCall = null;
  var pc = null;
  var localStream = null;
  var remoteStream = null;
  var roomCh = null;
  var iceQueue = [];
  var handledInvites = new Set();
  var isMuted = false;
  var isCamOff = false;
  var remoteCamOff = false;
  var remoteMuted = false;
  var startedAt = null;
  var durTimer = null;
  var ringTimeout = null;
  var discTimer = null;
  var iceRestarted = false;

  var remoteAudioEl = null;

  function ensureAudioEl() {
    if (!remoteAudioEl) {
      remoteAudioEl = document.createElement('audio');
      remoteAudioEl.autoplay = true;
      remoteAudioEl.playsInline = true;
      remoteAudioEl.style.display = 'none';
      document.body.appendChild(remoteAudioEl);
    }
    return remoteAudioEl;
  }

  function waitSub(ch, ms) {
    return new Promise(function (resolve) {
      var done = false;
      function finish() {
        if (done) return;
        done = true;
        clearTimeout(t);
        resolve();
      }
      var t = setTimeout(finish, ms || 4000);
      ch.subscribe(function (st) {
        if (st === 'SUBSCRIBED' || st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') finish();
      });
    });
  }

  function sendInbox(targetGid, event, payload) {
    var norm = normGid(targetGid);
    if (!norm || !sb) return Promise.resolve(false);
    var ch = sb.channel('lms-call-inbox:' + norm);
    return waitSub(ch, 3500)
      .then(function () {
        return ch.send({ type: 'broadcast', event: event, payload: payload });
      })
      .then(function (res) {
        return res === 'ok';
      })
      .catch(function () {
        return false;
      })
      .finally(function () {
        setTimeout(function () {
          sb.removeChannel(ch);
        }, 500);
      });
  }

  function sendRoom(event, payload) {
    if (!roomCh) return;
    roomCh.send({ type: 'broadcast', event: event, payload: payload });
  }

  function clearAllTimers() {
    if (durTimer) { clearInterval(durTimer); durTimer = null; }
    if (ringTimeout) { clearTimeout(ringTimeout); ringTimeout = null; }
    if (discTimer) { clearTimeout(discTimer); discTimer = null; }
  }

  function cleanup() {
    clearAllTimers();
    stopRing();
    if (pc) {
      try {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.close();
      } catch (e) {}
      pc = null;
    }
    if (localStream) {
      localStream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
      localStream = null;
    }
    if (remoteStream) {
      remoteStream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
      remoteStream = null;
    }
    if (remoteAudioEl) remoteAudioEl.srcObject = null;
    if (roomCh && sb) {
      var prev = roomCh;
      roomCh = null;
      sb.removeChannel(prev);
    }
    iceQueue = [];
    status = 'idle';
    activeCall = null;
    isMuted = false;
    isCamOff = false;
    remoteCamOff = false;
    remoteMuted = false;
    startedAt = null;
    iceRestarted = false;
    renderOverlay();
  }

  function drainIce() {
    if (!pc || !pc.remoteDescription) return;
    var q = iceQueue.splice(0, iceQueue.length);
    q.forEach(function (cand) {
      pc.addIceCandidate(new RTCIceCandidate(cand)).catch(function () {});
    });
  }

  function setupPc(callId, stream) {
    if (pc) try { pc.close(); } catch (e) {}
    iceRestarted = false;
    pc = new RTCPeerConnection(getIceConfig());
    stream.getTracks().forEach(function (t) { pc.addTrack(t, stream); });
    remoteStream = new MediaStream();

    pc.onicecandidate = function (e) {
      if (!e.candidate) return;
      sendRoom('call:ice', {
        callId: callId,
        fromGid: myGidNorm,
        candidate: e.candidate.toJSON(),
      });
    };

    pc.ontrack = function (e) {
      if (!remoteStream) remoteStream = new MediaStream();
      if (e.streams && e.streams[0]) {
        e.streams[0].getTracks().forEach(function (t) {
          if (!remoteStream.getTracks().some(function (x) { return x.id === t.id; })) {
            remoteStream.addTrack(t);
          }
        });
      } else if (e.track) {
        if (!remoteStream.getTracks().some(function (x) { return x.id === e.track.id; })) {
          remoteStream.addTrack(e.track);
        }
      }
      var aEl = ensureAudioEl();
      aEl.srcObject = remoteStream;
      aEl.play().catch(function () {});
      var rv = document.getElementById('gss-remote-video');
      if (rv) {
        rv.srcObject = remoteStream;
        rv.play().catch(function () {});
      }
      renderOverlay();
    };

    pc.onconnectionstatechange = function () {
      if (!pc) return;
      var st = pc.connectionState;
      if (st === 'connected') {
        iceRestarted = false;
        if (discTimer) { clearTimeout(discTimer); discTimer = null; }
        if (ringTimeout) { clearTimeout(ringTimeout); ringTimeout = null; }
        if (status !== 'connected') {
          playChime(true);
          status = 'connected';
          startedAt = Date.now();
          if (durTimer) clearInterval(durTimer);
          durTimer = setInterval(function () {
            var tEl = document.getElementById('gss-call-timer');
            if (tEl && startedAt) {
              tEl.textContent = fmtDur(Math.floor((Date.now() - startedAt) / 1000));
            }
          }, 1000);
          renderOverlay();
        }
      } else if (st === 'disconnected') {
        if (!iceRestarted && typeof pc.restartIce === 'function') {
          iceRestarted = true;
          try { pc.restartIce(); } catch (e) {}
        }
        if (!discTimer) {
          discTimer = setTimeout(function () {
            if (pc && (pc.connectionState === 'disconnected' || pc.connectionState === 'failed')) {
              toast('Call connection lost.', true);
              cleanup();
            }
          }, 7000);
        }
      } else if (st === 'failed') {
        if (!iceRestarted && typeof pc.restartIce === 'function') {
          iceRestarted = true;
          try { pc.restartIce(); } catch (e) {}
          if (!discTimer) {
            discTimer = setTimeout(function () {
              if (pc && pc.connectionState !== 'connected') {
                toast('ඇමතුම සම්බන්ධ කිරීමට නොහැකි විය (Network/NAT block). TURN server (window.GSS_TURN_SERVERS) අවශ්‍ය විය හැක.', true);
                cleanup();
              }
            }, 7000);
          }
          return;
        }
        toast('ඇමතුම සම්බන්ධ කිරීමට නොහැකි විය (Network/NAT block). TURN server (window.GSS_TURN_SERVERS) අවශ්‍ය විය හැක.', true);
        cleanup();
      }
    };
  }

  function joinRoom(callId, isCaller) {
    if (roomCh && sb) {
      var prev = roomCh;
      roomCh = null;
      sb.removeChannel(prev);
    }
    var ch = sb.channel('lms-call-room:' + callId, {
      config: { broadcast: { self: false } },
    });

    ch.on('broadcast', { event: 'call:accept' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.callId !== callId || !isCaller || !activeCall || !pc) return;
      stopRing();
      if (ringTimeout) { clearTimeout(ringTimeout); ringTimeout = null; }
      status = 'connecting';
      renderOverlay();
      pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: activeCall.mode === 'video',
      })
        .then(function (offer) {
          return pc.setLocalDescription(offer).then(function () {
            sendRoom('call:offer', { callId: callId, fromGid: myGidNorm, sdp: offer });
            sendRoom('call:media-state', {
              callId: callId,
              fromGid: myGidNorm,
              muted: isMuted,
              cameraOff: isCamOff,
            });
          });
        })
        .catch(function () {
          toast('Failed to start call offer.', true);
          cleanup();
        });
    });

    ch.on('broadcast', { event: 'call:offer' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.callId !== callId || isCaller || !pc) return;
      pc.setRemoteDescription(new RTCSessionDescription(d.sdp))
        .then(function () {
          drainIce();
          return pc.createAnswer();
        })
        .then(function (ans) {
          return pc.setLocalDescription(ans).then(function () {
            sendRoom('call:answer', { callId: callId, fromGid: myGidNorm, sdp: ans });
            sendRoom('call:media-state', {
              callId: callId,
              fromGid: myGidNorm,
              muted: isMuted,
              cameraOff: isCamOff,
            });
          });
        })
        .catch(function () {
          toast('Failed to answer call.', true);
          cleanup();
        });
    });

    ch.on('broadcast', { event: 'call:answer' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.callId !== callId || !isCaller || !pc) return;
      pc.setRemoteDescription(new RTCSessionDescription(d.sdp))
        .then(drainIce)
        .catch(function () {
          toast('Failed to connect call.', true);
          cleanup();
        });
    });

    ch.on('broadcast', { event: 'call:ice' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.callId !== callId || !d.candidate) return;
      if (!pc || !pc.remoteDescription) {
        iceQueue.push(d.candidate);
        return;
      }
      pc.addIceCandidate(new RTCIceCandidate(d.candidate)).catch(function () {});
    });

    ch.on('broadcast', { event: 'call:reject' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.callId !== callId) return;
      playChime(false);
      toast(
        d.reason === 'permission_denied'
          ? 'අනෙක් පාර්ශ්වයේ කැමරා/මයික් අවසරය නොමැත.'
          : 'ඇමතුම ප්‍රතික්ෂේප කරන ලදී (Call declined).'
      );
      cleanup();
    });

    ch.on('broadcast', { event: 'call:busy' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.callId !== callId) return;
      playChime(false);
      toast('පරිශීලකයා දැනට වෙනත් ඇමතුමක සිටී (Busy).');
      cleanup();
    });

    ch.on('broadcast', { event: 'call:media-state' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.callId !== callId) return;
      remoteMuted = !!d.muted;
      remoteCamOff = !!d.cameraOff;
      renderOverlay();
    });

    ch.on('broadcast', { event: 'call:end' }, function (msg) {
      var d = msg && msg.payload;
      if (!d || d.callId !== callId) return;
      playChime(false);
      toast('ඇමතුම අවසන් විය (Call ended).');
      cleanup();
    });

    roomCh = ch;
    return waitSub(ch, 4500);
  }

  function mediaErrMsg(err, mode) {
    var n = err && err.name;
    if (n === 'NotAllowedError' || n === 'PermissionDeniedError') {
      return mode === 'video'
        ? 'කැමරාව සහ මයික්‍රොෆෝනය සඳහා බ්‍රවුසර අවසරය දී නැත.'
        : 'මයික්‍රොෆෝනය සඳහා බ්‍රවුසර අවසරය දී නැත.';
    }
    if (n === 'NotFoundError' || n === 'DevicesNotFoundError') {
      return mode === 'video' ? 'කැමරාවක් හෝ මයික්‍රොෆෝනයක් හමු නොවීය.' : 'මයික්‍රොෆෝනයක් හමු නොවීය.';
    }
    return 'Microphone/Camera access failed.';
  }

  /* ---------- Actions ---------- */
  function startCall(peer, mode) {
    if (!canInitiate) {
      toast('QAT ගිණුම් වලට ඇමතුම් ගැනීමට අවසර නැත.', true);
      return;
    }
    if (status !== 'idle') {
      toast('ඔබ දැනටමත් ඇමතුමක සිටී.');
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast('ඔබගේ බ්‍රවුසරය Audio/Video ඇමතුම් සඳහා සහය නොදක්වයි.', true);
      return;
    }
    navigator.mediaDevices
      .getUserMedia({
        audio: true,
        video: mode === 'video' ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : false,
      })
      .then(function (stream) {
        var callId = genCallId();
        localStream = stream;
        isMuted = false;
        isCamOff = mode !== 'video';
        activeCall = { callId: callId, peer: peer, mode: mode, direction: 'outgoing' };
        status = 'calling';
        startOutgoingRing();
        renderOverlay();
        var dr = document.getElementById('gss-call-drawer');
        if (dr) dr.classList.remove('open');

        return joinRoom(callId, true)
          .then(function () {
            setupPc(callId, stream);
            return sendInbox(peer.gid, 'call:invite', {
              callId: callId,
              mode: mode,
              from: session,
              toGid: peer.gid,
              sentAt: Date.now(),
            });
          })
          .then(function (ok) {
            if (!ok) {
              toast('ඇමතුම යැවීමට නොහැකි විය.', true);
              cleanup();
              return;
            }
            ringTimeout = setTimeout(function () {
              if (status === 'calling' && activeCall && activeCall.callId === callId) {
                sendInbox(peer.gid, 'call:cancel', { callId: callId, fromGid: myGidNorm, reason: 'timeout' });
                playChime(false);
                toast(peer.name + ' පිළිතුරු දුන්නේ නැත (No answer).');
                cleanup();
              }
            }, 40000);
          });
      })
      .catch(function (err) {
        toast(mediaErrMsg(err, mode), true);
      });
  }

  function acceptCall() {
    if (!activeCall || status !== 'ringing') return;
    var cur = activeCall;
    stopRing();
    if (ringTimeout) { clearTimeout(ringTimeout); ringTimeout = null; }
    navigator.mediaDevices
      .getUserMedia({
        audio: true,
        video: cur.mode === 'video' ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : false,
      })
      .then(function (stream) {
        localStream = stream;
        isMuted = false;
        isCamOff = cur.mode !== 'video';
        status = 'connecting';
        renderOverlay();
        return joinRoom(cur.callId, false).then(function () {
          setupPc(cur.callId, stream);
          sendRoom('call:accept', { callId: cur.callId, fromGid: myGidNorm });
        });
      })
      .catch(function (err) {
        toast(mediaErrMsg(err, cur.mode), true);
        var rej = sb.channel('lms-call-room:' + cur.callId);
        waitSub(rej, 2500).then(function () {
          rej.send({
            type: 'broadcast',
            event: 'call:reject',
            payload: { callId: cur.callId, fromGid: myGidNorm, reason: 'permission_denied' },
          });
          setTimeout(function () { sb.removeChannel(rej); }, 500);
        });
        cleanup();
      });
  }

  function rejectCall() {
    if (!activeCall) return;
    var cur = activeCall;
    stopRing();
    var rej = sb.channel('lms-call-room:' + cur.callId);
    waitSub(rej, 2500).then(function () {
      rej.send({ type: 'broadcast', event: 'call:reject', payload: { callId: cur.callId, fromGid: myGidNorm } });
      setTimeout(function () { sb.removeChannel(rej); }, 500);
    });
    cleanup();
  }

  function endCall() {
    if (!activeCall) return cleanup();
    var cur = activeCall;
    playChime(false);
    if (cur.direction === 'outgoing' && status === 'calling') {
      sendInbox(cur.peer.gid, 'call:cancel', { callId: cur.callId, fromGid: myGidNorm });
    }
    sendRoom('call:end', { callId: cur.callId, fromGid: myGidNorm });
    cleanup();
  }

  function toggleMute() {
    if (!localStream || !activeCall) return;
    isMuted = !isMuted;
    localStream.getAudioTracks().forEach(function (t) { t.enabled = !isMuted; });
    sendRoom('call:media-state', {
      callId: activeCall.callId,
      fromGid: myGidNorm,
      muted: isMuted,
      cameraOff: isCamOff,
    });
    renderOverlay();
  }

  function toggleCam() {
    if (!localStream || !activeCall) return;
    var vt = localStream.getVideoTracks();
    if (!vt.length) return;
    isCamOff = !isCamOff;
    vt.forEach(function (t) { t.enabled = !isCamOff; });
    sendRoom('call:media-state', {
      callId: activeCall.callId,
      fromGid: myGidNorm,
      muted: isMuted,
      cameraOff: isCamOff,
    });
    renderOverlay();
  }

  /* ---------- UI Rendering ---------- */
  function renderDrawer() {
    if (!canInitiate) return;
    var badge = document.getElementById('gss-call-badge');
    var body = document.getElementById('gss-cd-body');
    var deptLower = session.department.toLowerCase();
    var list = onlinePeers.filter(function (p) {
      if (isGeneralAdmin) return true;
      var pDept = String(p.department || 'General').toLowerCase();
      if (session.role === 'super_admin') {
        return pDept === deptLower || (p.role === 'super_admin' && (pDept === 'general' || pDept === 'all'));
      }
      if (p.role === 'qat') return pDept === deptLower || !p.department;
      if (p.role === 'super_admin') return pDept === deptLower || pDept === 'general' || pDept === 'all';
      return false;
    });

    if (badge) badge.textContent = String(list.length);
    if (!body) return;
    if (!list.length) {
      body.innerHTML = '<div class="gss-cd-empty">දැනට Online සිටින පරිශීලකයින් කිසිවෙකු නොමැත.</div>';
      return;
    }
    body.innerHTML = list
      .map(function (p, i) {
        return (
          '<div class="gss-cd-row">' +
          '<div class="gss-cd-meta">' +
          '<div class="gss-cd-name">' + esc(p.name) + '</div>' +
          '<div class="gss-cd-sub">' + esc(roleLabel(p.role, p.department)) + ' • ' + esc(p.gid) + '</div>' +
          '</div>' +
          '<div class="gss-cd-btns">' +
          '<button class="gss-cbtn gss-cbtn-audio" data-idx="' + i + '" data-mode="audio" title="Audio Call">📞</button>' +
          '<button class="gss-cbtn gss-cbtn-video" data-idx="' + i + '" data-mode="video" title="Video Call">🎥</button>' +
          '</div></div>'
        );
      })
      .join('');

    body.querySelectorAll('button[data-idx]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var peer = list[Number(btn.getAttribute('data-idx'))];
        var mode = btn.getAttribute('data-mode');
        if (peer) startCall(peer, mode);
      });
    });
  }

  function renderOverlay() {
    var ov = document.getElementById('gss-call-overlay');
    if (!ov) return;
    if (status === 'idle' || !activeCall) {
      ov.className = '';
      ov.innerHTML = '';
      return;
    }
    var peer = activeCall.peer;
    var isVideo = activeCall.mode === 'video';
    var statusText =
      status === 'calling'
        ? 'Calling...'
        : status === 'connecting'
        ? 'Connecting...'
        : startedAt
        ? fmtDur(Math.floor((Date.now() - startedAt) / 1000))
        : '00:00';

    if (status === 'ringing') {
      ov.className = 'open';
      ov.innerHTML =
        '<div class="gss-card">' +
        '<span class="gss-pill">' + (isVideo ? '🎥 Incoming Video Call' : '📞 Incoming Audio Call') + '</span>' +
        '<div class="gss-avatar">' + esc(initials(peer.name)) + '</div>' +
        '<div class="gss-name">' + esc(peer.name) + '</div>' +
        '<p class="gss-sub">' + esc(roleLabel(peer.role, peer.department)) + ' • ' + esc(peer.gid) + '</p>' +
        '<div class="gss-actions">' +
        '<button class="gss-round gss-btn-end" id="gss-act-decline" title="Decline">✖</button>' +
        '<button class="gss-round gss-btn-accept" id="gss-act-accept" title="Accept">' + (isVideo ? '🎥' : '📞') + '</button>' +
        '</div></div>';
      document.getElementById('gss-act-decline').onclick = rejectCall;
      document.getElementById('gss-act-accept').onclick = acceptCall;
      return;
    }

    if (!isVideo) {
      ov.className = 'open audio-mode';
      ov.innerHTML =
        '<div class="gss-card" style="width:310px;padding:22px">' +
        '<span class="gss-pill">📞 Audio Call</span>' +
        '<div class="gss-avatar" style="width:72px;height:72px;font-size:22px">' + esc(initials(peer.name)) + '</div>' +
        '<div class="gss-name" style="font-size:17px">' + esc(peer.name) + '</div>' +
        '<p class="gss-sub">' + esc(roleLabel(peer.role, peer.department)) + (remoteMuted ? ' • Muted' : '') + '</p>' +
        '<span class="gss-timer" id="gss-call-timer">' + statusText + '</span>' +
        '<div class="gss-actions">' +
        '<button class="gss-round gss-round-sm gss-btn-ctrl' + (isMuted ? ' off' : '') + '" id="gss-act-mute" title="Mute/Unmute">' + (isMuted ? '🔇' : '🎙️') + '</button>' +
        '<button class="gss-round gss-round-sm gss-btn-end" id="gss-act-end" title="End Call">📵</button>' +
        '</div></div>';
      document.getElementById('gss-act-mute').onclick = toggleMute;
      document.getElementById('gss-act-end').onclick = endCall;
      return;
    }

    var hasRemoteVid =
      remoteStream &&
      remoteStream.getVideoTracks().some(function (t) { return t.readyState === 'live'; }) &&
      !remoteCamOff &&
      status === 'connected';

    ov.className = 'open';
    ov.innerHTML =
      '<div class="gss-video-wrap">' +
      '<video id="gss-remote-video" autoplay playsinline style="opacity:' + (hasRemoteVid ? '1' : '0') + '"></video>' +
      (hasRemoteVid
        ? ''
        : '<div class="gss-vfallback"><div class="gss-avatar">' +
          esc(initials(peer.name)) +
          '</div><div class="gss-name">' +
          esc(peer.name) +
          '</div><p class="gss-sub">' +
          (remoteCamOff ? 'Camera is off' : statusText) +
          '</p></div>') +
      '<video id="gss-local-video" autoplay playsinline muted style="opacity:' + (isCamOff ? '0.2' : '1') + '"></video>' +
      '<div class="gss-vtop"><div><strong>' +
      esc(peer.name) +
      '</strong> <span style="opacity:.75;font-size:12px">• ' +
      esc(roleLabel(peer.role, peer.department)) +
      (remoteMuted ? ' • 🔇' : '') +
      '</span></div><span class="gss-timer" id="gss-call-timer" style="margin:0">' +
      statusText +
      '</span></div>' +
      '<div class="gss-vbot">' +
      '<button class="gss-round gss-round-sm gss-btn-ctrl' + (isMuted ? ' off' : '') + '" id="gss-act-mute" title="Mute">' + (isMuted ? '🔇' : '🎙️') + '</button>' +
      '<button class="gss-round gss-round-sm gss-btn-ctrl' + (isCamOff ? ' off' : '') + '" id="gss-act-cam" title="Camera">' + (isCamOff ? '🚫' : '🎥') + '</button>' +
      '<button class="gss-round gss-round-sm gss-btn-end" id="gss-act-end" title="End Call">📵</button>' +
      '</div></div>';

    var rv = document.getElementById('gss-remote-video');
    if (rv && remoteStream) {
      rv.srcObject = remoteStream;
      rv.play().catch(function () {});
    }
    var lv = document.getElementById('gss-local-video');
    if (lv && localStream) {
      lv.srcObject = localStream;
      lv.play().catch(function () {});
    }
    document.getElementById('gss-act-mute').onclick = toggleMute;
    document.getElementById('gss-act-cam').onclick = toggleCam;
    document.getElementById('gss-act-end').onclick = endCall;
  }

  function mountUI() {
    injectStyles();
    if (!document.getElementById('gss-call-overlay')) {
      var ov = document.createElement('div');
      ov.id = 'gss-call-overlay';
      document.body.appendChild(ov);
    }
    if (canInitiate && !document.getElementById('gss-call-fab')) {
      var fab = document.createElement('button');
      fab.id = 'gss-call-fab';
      fab.type = 'button';
      fab.innerHTML = '📞 Calls <span id="gss-call-badge">0</span>';
      document.body.appendChild(fab);

      var dr = document.createElement('div');
      dr.id = 'gss-call-drawer';
      dr.innerHTML =
        '<div class="gss-cd-head">' +
        '<h4><span class="gss-cd-dot"></span> Online Audio / Video Calls</h4>' +
        '<button class="gss-cd-close" id="gss-cd-close" type="button">×</button>' +
        '</div>' +
        '<div class="gss-cd-body" id="gss-cd-body"></div>';
      document.body.appendChild(dr);

      fab.onclick = function () {
        dr.classList.toggle('open');
        renderDrawer();
      };
      document.getElementById('gss-cd-close').onclick = function () {
        dr.classList.remove('open');
      };
      renderDrawer();
    }
  }

  /* ---------- Init Realtime Channels ---------- */
  function startRealtime(client) {
    sb = client;
    mountUI();

    var pSubscribed = false;
    var pPollTimer = null;
    var existingOnline = null;
    try {
      existingOnline =
        typeof sb.getChannels === 'function'
          ? sb.getChannels().find(function (c) {
              return c && (c.topic === 'realtime:lms-online' || c.topic === 'lms-online');
            })
          : null;
    } catch (e) {}
    var reusingSharedPresence = !!existingOnline;
    var pCh = reusingSharedPresence
      ? existingOnline
      : sb.channel('lms-call-presence', {
          config: { presence: { key: myGidNorm } },
        });

    function applyPresenceVisibility(showOnline) {
      session.showOnline = !!showOnline;
      if (reusingSharedPresence) return;
      if (!pCh || !pSubscribed) return;
      try {
        if (session.showOnline) {
          pCh.track({
            gid: session.gid,
            name: session.name,
            role: session.role,
            department: session.department,
            since: Date.now(),
          });
        } else if (typeof pCh.untrack === 'function') {
          pCh.untrack();
        } else {
          pCh.track({ gid: session.gid, leaving: true });
        }
      } catch (e) {}
    }

    function syncPeers() {
      try {
        var state = pCh.presenceState();
        var seen = new Set();
        var list = [];
        Object.keys(state).forEach(function (k) {
          (state[k] || []).forEach(function (m) {
            if (!m || !m.gid || m.leaving) return;
            var ng = normGid(m.gid);
            if (!ng || ng === myGidNorm || seen.has(ng)) return;
            seen.add(ng);
            list.push({
              gid: m.gid,
              name: m.name || m.gid,
              role: m.role || 'qat',
              department: m.department || 'General',
            });
          });
        });
        onlinePeers = list;
        renderDrawer();
      } catch (e) {}
    }

    if (reusingSharedPresence) {
      pSubscribed = true;
      var alreadySub = pCh.state === 'joined' || pCh.state === 'joining';
      if (!alreadySub) {
        try {
          pCh
            .on('presence', { event: 'sync' }, syncPeers)
            .on('presence', { event: 'join' }, syncPeers)
            .on('presence', { event: 'leave' }, syncPeers);
        } catch (e) {}
      }
      syncPeers();
      pPollTimer = setInterval(syncPeers, 4000);
    } else {
      pCh
        .on('presence', { event: 'sync' }, syncPeers)
        .on('presence', { event: 'join' }, syncPeers)
        .on('presence', { event: 'leave' }, syncPeers)
        .subscribe(function (st) {
          if (st === 'SUBSCRIBED') {
            pSubscribed = true;
            var latest = getSession();
            var visible = latest ? latest.showOnline !== false : session.showOnline !== false;
            applyPresenceVisibility(visible);
          }
        });
    }

    window.addEventListener('lms:presence-changed', function (e) {
      var latest = getSession();
      var next =
        e && e.detail && typeof e.detail.showOnline === 'boolean'
          ? e.detail.showOnline
          : latest
          ? latest.showOnline !== false
          : true;
      applyPresenceVisibility(next);
      if (reusingSharedPresence) syncPeers();
    });

    var inbox = sb.channel('lms-call-inbox:' + myGidNorm, {
      config: { broadcast: { self: false } },
    });

    inbox
      .on('broadcast', { event: 'call:invite' }, function (msg) {
        var d = msg && msg.payload;
        if (!d || !d.callId || !d.from || !d.from.gid) return;
        if (normGid(d.toGid) !== myGidNorm) return;
        if (handledInvites.has(d.callId)) return;
        if (Date.now() - (d.sentAt || Date.now()) > 60000) return;

        handledInvites.add(d.callId);
        if (status !== 'idle') {
          var bCh = sb.channel('lms-call-room:' + d.callId);
          waitSub(bCh, 3000).then(function () {
            bCh.send({ type: 'broadcast', event: 'call:busy', payload: { callId: d.callId, fromGid: myGidNorm } });
            setTimeout(function () { sb.removeChannel(bCh); }, 500);
          });
          return;
        }

        activeCall = {
          callId: d.callId,
          peer: d.from,
          mode: d.mode === 'video' ? 'video' : 'audio',
          direction: 'incoming',
        };
        status = 'ringing';
        startIncomingRing();
        renderOverlay();

        ringTimeout = setTimeout(function () {
          if (status === 'ringing' && activeCall && activeCall.callId === d.callId) {
            stopRing();
            toast('මග හැරුණු ඇමතුම (Missed call): ' + d.from.name);
            cleanup();
          }
        }, 45000);
      })
      .on('broadcast', { event: 'call:cancel' }, function (msg) {
        var d = msg && msg.payload;
        if (d && activeCall && activeCall.callId === d.callId && status === 'ringing') {
          playChime(false);
          toast('ඇමතුම අවලංගු කරන ලදී (Call cancelled).');
          cleanup();
        }
      })
      .subscribe();

    var ctrlCh = null;
    function handleKick(kickedGid) {
      if (!kickedGid || normGid(kickedGid) !== myGidNorm) return;
      try {
        if (activeCall) {
          if (activeCall.direction === 'outgoing' && status === 'calling') {
            sendInbox(activeCall.peer.gid, 'call:cancel', { callId: activeCall.callId, fromGid: myGidNorm });
          }
          if (roomCh) {
            roomCh.send({ type: 'broadcast', event: 'call:end', payload: { callId: activeCall.callId, fromGid: myGidNorm } });
          }
          toast('ඔබේ ගිණුම disable / delete කර ඇත. ඇමතුම විසන්ධි කරන ලදී.', true);
        }
      } catch (e) {}
      cleanup();
      if (pPollTimer) { clearInterval(pPollTimer); pPollTimer = null; }
      applyPresenceVisibility(false);
      if (!reusingSharedPresence) {
        try { sb.removeChannel(pCh); } catch (e) {}
      }
      try { sb.removeChannel(inbox); } catch (e) {}
      try { if (ctrlCh) sb.removeChannel(ctrlCh); } catch (e) {}
    }

    try {
      var existingCtrl =
        typeof sb.getChannels === 'function'
          ? sb.getChannels().find(function (c) {
              return c && (c.topic === 'realtime:lms-control' || c.topic === 'lms-control');
            })
          : null;
      if (!existingCtrl && (!window.LMS || session.role === 'super_admin')) {
        ctrlCh = sb.channel('lms-control');
        ctrlCh
          .on('broadcast', { event: 'kick' }, function (msg) {
            handleKick(msg && msg.payload ? msg.payload.gid : '');
          })
          .subscribe();
      }
    } catch (e) {
      console.warn('lms-calls kick listener skipped:', e);
    }

    window.addEventListener('pagehide', function () {
      if (pPollTimer) { clearInterval(pPollTimer); pPollTimer = null; }
      if (activeCall && roomCh) {
        roomCh.send({ type: 'broadcast', event: 'call:end', payload: { callId: activeCall.callId, fromGid: myGidNorm } });
      }
      if (!reusingSharedPresence) {
        try { if (pCh && typeof pCh.untrack === 'function') pCh.untrack(); } catch (e) {}
      }
      cleanup();
    });

    window.addEventListener('beforeunload', function () {
      if (pPollTimer) { clearInterval(pPollTimer); pPollTimer = null; }
      if (activeCall && roomCh) {
        roomCh.send({ type: 'broadcast', event: 'call:end', payload: { callId: activeCall.callId, fromGid: myGidNorm } });
      }
      if (!reusingSharedPresence) {
        try { if (pCh && typeof pCh.untrack === 'function') pCh.untrack(); } catch (e) {}
      }
      cleanup();
    });
  }

  function boot() {
    getOrLoadSupabase(startRealtime);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
