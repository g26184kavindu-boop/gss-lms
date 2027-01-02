(function () {
  const SUPABASE_URL = 'https://vdglyvehezapesbrovqp.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_t0AeLmN1tQkQLaH5s968eA_KSeFdTGl';
  const LEVEL = { super_admin: 3, admin: 2, qat: 1 };
  const HOME = { super_admin: 'super-admin-dashboard.html', admin: 'admin-dashboard.html', qat: 'qat-dashboard.html' };
  const SESSION_KEYS = { super_admin: 'currentSuperAdmin', admin: 'currentAdmin', qat: 'currentQat' };
  const DICT = {
    en: { dashboard: 'Dashboard', superDash: 'Head Portal', adminDash: 'Trainer Dashboard', qatDash: 'QAT Dashboard', adminRegister: 'Trainer Register', adminDetails: 'Trainer Details', qatDetails: 'QAT Details', qatRegister: 'QAT Register', addCourse: 'Add Course', courses: 'Courses', dataMgmt: 'Data Management', profile: 'Profile', settings: 'Settings', logout: 'Logout', welcome: 'Welcome back', language: 'සිංහල' },
    si: { dashboard: 'උපකරණ පුවරුව', superDash: 'ප්‍රධානී පුවරුව', adminDash: 'පුහුණුකරු පුවරුව', qatDash: 'QAT පුවරුව', adminRegister: 'පුහුණුකරු ලියාපදිංචිය', adminDetails: 'පුහුණුකරු විස්තර', qatDetails: 'QAT විස්තර', qatRegister: 'QAT ලියාපදිංචිය', addCourse: 'පාඨමාලාව එක් කරන්න', courses: 'පාඨමාලා', dataMgmt: 'දත්ත කළමනාකරණය', profile: 'පැතිකඩ', settings: 'සැකසුම්', logout: 'ඉවත් වන්න', welcome: 'නැවත සාදරයෙන් පිළිගනිමු', language: 'English' }
  };
  const getLang = () => (localStorage.getItem('lms_lang') === 'si' ? 'si' : 'en');
  const t = key => (DICT[getLang()][key] ?? DICT.en[key] ?? key);
  function read(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } }
  function build(role, user) {
    const gid = user.super_admin_g_id || user.admin_g_id || user.qat_g_id || user.gid || user.qatId || user.adminId || user.user_name || null;
    return { role, user, gid, name: user.super_admin_name || user.admin_name || user.name || user.user_name || 'User' };
  }
  function getSession() {
    const sa = read(SESSION_KEYS.super_admin);
    if (sa && sa.user_name && sa.bootstrap !== true) return build('super_admin', sa);
    const ad = read(SESSION_KEYS.admin);
    if (ad) return build('admin', ad);
    const qt = read(SESSION_KEYS.qat);
    if (qt) return build('qat', qt);
    return null;
  }
  const hasRole = (session, roles) => !!session && roles.includes(session.role);
  const atLeast = (session, minRole) => !!session && LEVEL[session.role] >= LEVEL[minRole];
  let presenceCh = null, controlCh = null, presenceMeta = null, presenceStarted = false, heartbeatTimer = null, pagehideBound = false;
  async function sendDbPresencePing(s, isOnline = true) {
    if (!window.supabase || !s || !s.gid) return;
    const db = window.LMS.db;
    try {
      if (isOnline) await db.from('user_presence').upsert({ gid: String(s.gid).trim(), name: s.name, role: s.role, department: s.user?.department || 'Training', last_seen: new Date().toISOString() }, { onConflict: 'gid' });
      else await db.from('user_presence').delete().eq('gid', String(s.gid).trim());
    } catch (err) { console.warn('DB Presence error:', err); }
  }
  function startPresence() {
    if (presenceStarted) return;
    const s = getSession();
    if (!s || !s.gid) return;
    presenceStarted = true;
    const run = async () => {
      if (!window.supabase) return;
      const db = window.LMS.db;
      const since = Number(sessionStorage.getItem('lms_online_since')) || Date.now();
      sessionStorage.setItem('lms_online_since', String(since));
      const showOnline = !(s.user && s.user.show_online_status === false);
      presenceMeta = { role: s.role, gid: s.gid, name: s.name, department: s.user?.department || 'Training', since };
      if (showOnline) {
        if (s.role === 'admin' || s.role === 'qat') await sendDbPresencePing(s, true);
        presenceCh = db.channel('lms-online', { config: { presence: { key: `${s.role}_${s.gid}` } } });
        presenceCh.subscribe(async st => { if (st === 'SUBSCRIBED') await presenceCh.track(presenceMeta); });
      } else {
        await sendDbPresencePing(s, false);
      }
      controlCh = db.channel('lms-control');
      controlCh.on('broadcast', { event: 'kick' }, msg => {
        if (msg && msg.payload && msg.payload.gid === s.gid) { alert('ඔබේ account එක disable / delete කර ඇත. නැවත login වෙන්න.'); logout(); }
      }).subscribe(async st => { if (st === 'SUBSCRIBED' && showOnline) await controlCh.send({ type: 'broadcast', event: 'user_online', payload: presenceMeta }); });
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      if (showOnline && (s.role === 'admin' || s.role === 'qat')) {
        heartbeatTimer = setInterval(() => sendDbPresencePing(s, true), 25000);
      }
      window.dispatchEvent(new CustomEvent('lms:presence-changed', { detail: { showOnline } }));
      if (!pagehideBound) {
        pagehideBound = true;
        window.addEventListener('pagehide', () => {
          const cur = getSession();
          if (!cur || !cur.gid) return;
          try {
            if (controlCh) controlCh.send({ type: 'broadcast', event: 'user_offline', payload: { gid: cur.gid, role: cur.role } });
            if (presenceCh) db.removeChannel(presenceCh);
          } catch (e) {}
          try {
            fetch(`${SUPABASE_URL}/rest/v1/user_presence?gid=eq.${encodeURIComponent(String(cur.gid).trim())}`, {
              method: 'DELETE',
              keepalive: true,
              headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY }
            }).catch(() => {});
          } catch (e) {}
        });
      }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
  }
  async function stopPresence() {
    if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
    presenceStarted = false;
    const s = getSession();
    if (s && s.gid) await sendDbPresencePing(s, false);
    if (!window.supabase) {
      window.dispatchEvent(new CustomEvent('lms:presence-changed', { detail: { showOnline: false } }));
      return;
    }
    const db = window.LMS.db;
    if (controlCh) { try { await controlCh.send({ type: 'broadcast', event: 'user_offline', payload: { gid: s ? s.gid : '', role: s ? s.role : '' } }); await db.removeChannel(controlCh); } catch (e) {} controlCh = null; }
    if (presenceCh) { try { if (presenceMeta) await presenceCh.track({ ...presenceMeta, leaving: true }); await db.removeChannel(presenceCh); } catch (e) {} presenceCh = null; }
    window.dispatchEvent(new CustomEvent('lms:presence-changed', { detail: { showOnline: false } }));
  }
  async function kick(gid) {
    if (!window.supabase || !gid) return;
    const db = window.LMS.db;
    try {
      if (controlCh) {
        await controlCh.send({ type: 'broadcast', event: 'kick', payload: { gid } });
      } else {
        const tmp = db.channel('lms-control');
        await new Promise((resolve) => {
          const done = setTimeout(resolve, 1500);
          tmp.subscribe(async st => {
            if (st === 'SUBSCRIBED') {
              clearTimeout(done);
              try { await tmp.send({ type: 'broadcast', event: 'kick', payload: { gid } }); } catch (e) {}
              try { await db.removeChannel(tmp); } catch (e) {}
              resolve();
            }
          });
        });
      }
      await db.from('user_presence').delete().eq('gid', gid);
    } catch (e) { console.warn('kick:', e); }
  }
  function getSessionToken() { return localStorage.getItem('lms_session_token') || ''; }
  function logout() {
    const tok = getSessionToken();
    const revokeP = (tok && window.supabase) ? Promise.resolve(window.LMS.db.rpc('lms_sign_out', { p_token: tok })).catch(() => {}) : Promise.resolve();
    Promise.race([Promise.all([stopPresence(), revokeP]), new Promise(r => setTimeout(r, 900))]).then(() => {
      Object.values(SESSION_KEYS).forEach(k => localStorage.removeItem(k));
      localStorage.removeItem('currentLmsUserRole');
      localStorage.removeItem('lms_session_token');
      sessionStorage.removeItem('lms_online_since');
      window.location.replace('index.html');
    });
  }
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href="index.html"].text-rose-600');
    if (a && getSession()) { e.preventDefault(); logout(); }
  }, true);
  function guard(allowed) {
    document.documentElement.style.visibility = 'hidden';
    const s = getSession();
    if (!s) { window.location.replace('index.html?redirect=' + encodeURIComponent(location.pathname.split('/').pop() + location.search)); return null; }
    if (allowed && !allowed.includes(s.role)) { window.location.replace(HOME[s.role]); return null; }
    document.documentElement.style.visibility = 'visible';
    startPresence();
    return s;
  }
  const I = {
    home: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6',
    userAdd: 'M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z',
    users: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z',
    clip: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4',
    plus: 'M12 4v16m8-8H4',
    book: 'M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253',
    data: 'M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4',
    user: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
    cog: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065zM15 12a3 3 0 11-6 0 3 3 0 016 0z',
    out: 'M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1',
    globe: 'M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z'
  };
  function menuFor(role) {
    const all = [
      ['super-admin-dashboard.html', 'superDash', I.home, ['super_admin']],
      ['admin-dashboard.html', 'adminDash', I.home, ['admin']],
      ['qat-dashboard.html', 'dashboard', I.home, ['qat']],
      ['admin-register.html', 'adminRegister', I.userAdd, ['super_admin']],
      ['admin-details.html', 'adminDetails', I.users, ['super_admin']],
      ['qat-register.html', 'qatRegister', I.userAdd, ['super_admin', 'admin']],
      ['qat-details.html', 'qatDetails', I.clip, ['super_admin', 'admin']],
      ['course-add.html', 'addCourse', I.plus, ['super_admin', 'admin']],
      ['course-view.html', 'courses', I.book, ['super_admin', 'admin', 'qat']],
      ['data-management.html', 'dataMgmt', I.data, ['super_admin']],
      ['profile.html', 'profile', I.user, ['super_admin', 'admin', 'qat']],
      ['setting.html', 'settings', I.cog, ['super_admin', 'admin', 'qat']]
    ];
    return all.filter(m => m[3].includes(role));
  }
  /* ---- Unified Drawer Sidebar (Desktop >= 1024px + Mobile/Tablet < 1024px) ---- */
  const DRAWER_BP = 1024;
  function getDrawerElements() {
    return {
      aside: document.querySelector('aside.fixed'),
      backdrop: document.getElementById('gss-mobile-backdrop'),
      topbar: document.getElementById('gss-mobile-topbar'),
      desktopBtn: document.getElementById('gss-desktop-menu-btn'),
      closeBtn: document.getElementById('gss-drawer-close')
    };
  }
  function isDrawerOpen() {
    return document.body.classList.contains('gss-drawer-open');
  }
  function openMobileDrawer() {
    const { aside, desktopBtn } = getDrawerElements();
    if (!aside) return;
    document.body.classList.add('gss-drawer-open');
    aside.setAttribute('aria-expanded', 'true');
    if (desktopBtn) desktopBtn.setAttribute('aria-expanded', 'true');
  }
  function closeMobileDrawer() {
    const { aside, desktopBtn } = getDrawerElements();
    document.body.classList.remove('gss-drawer-open');
    if (aside) aside.setAttribute('aria-expanded', 'false');
    if (desktopBtn) desktopBtn.setAttribute('aria-expanded', 'false');
  }
  function toggleMobileDrawer() {
    if (isDrawerOpen()) closeMobileDrawer(); else openMobileDrawer();
  }
  function getRoleBadgeText(s) {
    if (!s) return '';
    if (s.role === 'super_admin') return t('superDash');
    if (s.role === 'admin') return s.user && s.user.is_general_admin ? 'General Admin' : 'Trainer';
    return 'QAT';
  }
  function injectDrawerStyles() {
    if (!document.head || document.getElementById('gss-mobile-drawer-css')) return;
    const style = document.createElement('style');
    style.id = 'gss-mobile-drawer-css';
    style.textContent = [
      '#gss-mobile-backdrop{position:fixed;inset:0;z-index:70;background:rgba(3,8,16,0.56);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);opacity:0;pointer-events:none;transition:opacity 0.25s ease;}',
      'body.gss-drawer-open #gss-mobile-backdrop{opacity:1;pointer-events:auto;}',
      '#gss-mobile-topbar{display:none;position:fixed;top:0;left:0;right:0;height:56px;z-index:60;padding:0 12px;align-items:center;justify-content:space-between;gap:10px;background:rgba(11,18,30,0.84);backdrop-filter:blur(18px) saturate(140%);-webkit-backdrop-filter:blur(18px) saturate(140%);border-bottom:1px solid rgba(255,255,255,0.16);box-shadow:0 8px 24px rgba(4,10,20,0.34);}',
      '#gss-mobile-topbar .gss-tb-left{display:flex;align-items:center;gap:10px;min-width:0;}',
      '#gss-mobile-topbar .gss-tb-menu{width:38px;height:38px;border-radius:10px;display:inline-flex;align-items:center;justify-content:center;color:rgba(240,250,252,0.96);background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.16);cursor:pointer;flex-shrink:0;transition:background 0.2s ease,border-color 0.2s ease;}',
      '#gss-mobile-topbar .gss-tb-menu:hover,#gss-mobile-topbar .gss-tb-menu:active{background:rgba(71,181,178,0.24);border-color:rgba(126,224,220,0.45);}',
      '#gss-mobile-topbar .gss-tb-logo{height:32px;width:32px;object-fit:contain;border-radius:8px;background:rgba(255,255,255,0.96);padding:2px;flex-shrink:0;}',
      '#gss-mobile-topbar .gss-tb-title{font-weight:700;font-size:0.98rem;color:#fff;white-space:nowrap;letter-spacing:-0.01em;}',
      '#gss-mobile-topbar .gss-tb-badge{font-size:0.68rem;font-weight:600;color:#8eeae6;background:rgba(71,181,178,0.2);border:1px solid rgba(126,224,220,0.35);padding:4px 9px;border-radius:9999px;white-space:nowrap;flex-shrink:0;}',
      '#gss-desktop-menu-btn{display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;margin:0 auto;border-radius:12px;color:rgba(240,250,252,0.94);background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.16);cursor:pointer;flex-shrink:0;transition:background 0.2s ease,border-color 0.2s ease,color 0.2s ease,transform 0.15s ease;}',
      '#gss-desktop-menu-btn:hover{background:rgba(71,181,178,0.24);border-color:rgba(126,224,220,0.45);color:#fff;}',
      '#gss-desktop-menu-btn:active{transform:scale(0.95);}',
      '#gss-drawer-close{display:none;width:34px;height:34px;border-radius:10px;align-items:center;justify-content:center;color:rgba(226,238,246,0.9);background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.16);cursor:pointer;flex-shrink:0;margin-left:auto!important;transition:background 0.2s ease,border-color 0.2s ease,color 0.2s ease;}',
      '#gss-drawer-close:hover{background:rgba(244,63,94,0.22);border-color:rgba(253,164,175,0.45);color:#fecdd3;}',
      'body.gss-has-drawer aside.fixed > .gss-sidebar-main{display:flex!important;flex-direction:column!important;gap:0.75rem!important;}',
      'body.gss-has-drawer aside.fixed > .gss-sidebar-main > *{margin-top:0!important;margin-bottom:0!important;}',
      'body.gss-has-drawer #sidebar-nav{border-top:1px solid rgba(255,255,255,0.12);padding-top:0.75rem;}',
      'body.gss-has-drawer aside.fixed{z-index:80!important;transition:width 0.26s cubic-bezier(0.22,1,0.36,1),transform 0.28s cubic-bezier(0.22,1,0.36,1),box-shadow 0.25s ease!important;}',
      'body.gss-has-drawer.gss-drawer-open{overflow:hidden;}',
      'body.gss-has-drawer.gss-drawer-open aside.fixed{width:17.5rem!important;max-width:84vw!important;box-shadow:0 24px 64px rgba(0,0,0,0.58),inset 0 1px 0 rgba(255,255,255,0.22)!important;background:rgba(11,18,30,0.94)!important;}',
      'body.gss-has-drawer.gss-drawer-open #gss-drawer-close{display:inline-flex;}',
      'body.gss-has-drawer.gss-drawer-open #gss-desktop-menu-btn{display:none!important;}',
      'body.gss-has-drawer.gss-drawer-open aside.fixed .gss-sidebar-logo-row{justify-content:flex-start!important;}',
      'body.gss-has-drawer.gss-drawer-open aside.fixed .gss-sidebar-logo-row > span,body.gss-has-drawer.gss-drawer-open #sidebar-nav a > span,body.gss-has-drawer.gss-drawer-open aside.fixed .gss-sidebar-footer{opacity:1!important;display:block!important;}',
      'body.gss-has-drawer.gss-drawer-open #sidebar-nav a{justify-content:flex-start!important;padding-left:0.75rem!important;padding-right:0.75rem!important;}',
      'body.gss-has-drawer.gss-drawer-open #sidebar-nav a > span{margin-left:0.9rem!important;}',
      '@media (min-width:1024px){',
      '  body.gss-has-drawer:not(.gss-drawer-open) aside.fixed{width:5rem!important;padding-left:0.65rem!important;padding-right:0.65rem!important;}',
      '  body.gss-has-drawer:not(.gss-drawer-open) aside.fixed .gss-sidebar-logo-row{justify-content:center!important;gap:0!important;}',
      '  body.gss-has-drawer:not(.gss-drawer-open) aside.fixed .gss-sidebar-logo-row > span{display:none!important;}',
      '  body.gss-has-drawer:not(.gss-drawer-open) aside.fixed .gss-sidebar-logo-row > *{margin-left:0!important;margin-right:0!important;}',
      '  body.gss-has-drawer:not(.gss-drawer-open) aside.fixed .gss-sidebar-footer{opacity:0!important;display:none!important;}',
      '  body.gss-has-drawer:not(.gss-drawer-open) #sidebar-nav a{justify-content:center!important;padding-left:0!important;padding-right:0!important;}',
      '  body.gss-has-drawer:not(.gss-drawer-open) #sidebar-nav a > span{display:none!important;opacity:0!important;}',
      '  body.gss-has-drawer:not(.gss-drawer-open) #sidebar-nav a > svg{margin:0!important;}',
      '}',
      '@media (max-width:1023px){',
      '  body.gss-has-drawer #gss-mobile-topbar{display:flex;}',
      '  body.gss-has-drawer #gss-desktop-menu-btn{display:none!important;}',
      '  body.gss-has-drawer aside.fixed{top:8px!important;bottom:8px!important;left:8px!important;height:calc(100dvh - 16px)!important;width:min(17.5rem,84vw)!important;transform:translateX(calc(-100% - 24px))!important;pointer-events:none;}',
      '  body.gss-has-drawer.gss-drawer-open aside.fixed{transform:translateX(0)!important;pointer-events:auto;}',
      '  body.gss-has-drawer .ml-20{margin-left:0!important;padding-top:4.5rem!important;padding-left:0.9rem!important;padding-right:0.9rem!important;padding-bottom:1.5rem!important;}',
      '  body.gss-has-drawer #sidebar-nav a{justify-content:flex-start!important;}',
      '  body.gss-has-drawer #sidebar-nav a > span{opacity:1!important;display:block!important;}',
      '  body.gss-has-drawer aside.fixed .gss-sidebar-logo-row > span,body.gss-has-drawer aside.fixed .gss-sidebar-footer{opacity:1!important;display:block!important;}',
      '}'
    ].join('\n');
    document.head.appendChild(style);
  }
  function initDrawerSidebar() {
    const aside = document.querySelector('aside.fixed');
    const nav = document.getElementById('sidebar-nav');
    if (!aside || !nav) return;
    const s = getSession();
    document.body.classList.add('gss-has-drawer');
    injectDrawerStyles();

    aside.classList.remove('hover:w-64', 'group');

    const mainWrap = nav.parentElement;
    if (mainWrap && mainWrap !== aside) mainWrap.classList.add('gss-sidebar-main');
    const logoImg = aside.querySelector('img[src*="gsspicture"]');
    const logoRow = logoImg ? logoImg.parentElement : (mainWrap ? mainWrap.firstElementChild : null);
    if (logoRow && logoRow !== nav) logoRow.classList.add('gss-sidebar-logo-row');
    Array.from(aside.children).forEach(ch => {
      if (ch !== mainWrap) ch.classList.add('gss-sidebar-footer');
    });

    if (!document.getElementById('gss-mobile-backdrop')) {
      const backdrop = document.createElement('div');
      backdrop.id = 'gss-mobile-backdrop';
      backdrop.className = 'fixed';
      backdrop.setAttribute('aria-hidden', 'true');
      backdrop.addEventListener('click', closeMobileDrawer);
      document.body.appendChild(backdrop);
    }

    if (!document.getElementById('gss-mobile-topbar')) {
      const topbar = document.createElement('header');
      topbar.id = 'gss-mobile-topbar';
      topbar.className = 'fixed';
      const badge = getRoleBadgeText(s);
      topbar.innerHTML =
        '<div class="gss-tb-left">' +
          '<button type="button" class="gss-tb-menu" aria-label="Open menu">' +
            '<svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"/></svg>' +
          '</button>' +
          '<img src="gsspicture.jpg" alt="GSS Logo" class="gss-tb-logo">' +
          '<span class="gss-tb-title">GSS LMS</span>' +
        '</div>' +
        (badge ? '<span class="gss-tb-badge">' + esc(badge) + '</span>' : '');
      topbar.querySelector('.gss-tb-menu').addEventListener('click', toggleMobileDrawer);
      document.body.appendChild(topbar);
    }

    if (!document.getElementById('gss-desktop-menu-btn')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'gss-desktop-menu-btn';
      btn.setAttribute('aria-label', 'Open menu');
      btn.setAttribute('aria-expanded', 'false');
      btn.title = 'Open Menu';
      btn.innerHTML = '<svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"/></svg>';
      btn.addEventListener('click', toggleMobileDrawer);
      if (logoRow && logoRow.parentNode === mainWrap) {
        logoRow.insertAdjacentElement('afterend', btn);
      } else if (nav.parentNode) {
        nav.parentNode.insertBefore(btn, nav);
      } else {
        aside.prepend(btn);
      }
    }

    if (logoRow && !document.getElementById('gss-drawer-close')) {
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.id = 'gss-drawer-close';
      closeBtn.setAttribute('aria-label', 'Close menu');
      closeBtn.title = 'Close Menu';
      closeBtn.innerHTML = '<svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>';
      closeBtn.addEventListener('click', closeMobileDrawer);
      logoRow.appendChild(closeBtn);
    }

    if (!document.body.dataset.gssDrawerKeysBound) {
      document.body.dataset.gssDrawerKeysBound = '1';
      let wasDesktop = window.innerWidth >= DRAWER_BP;
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && isDrawerOpen()) closeMobileDrawer();
      });
      window.addEventListener('resize', () => {
        const nowDesktop = window.innerWidth >= DRAWER_BP;
        if (nowDesktop !== wasDesktop) {
          wasDesktop = nowDesktop;
          closeMobileDrawer();
        }
      });
    }
  }
  function renderSidebar(opts = {}) {
    const s = getSession(); const nav = document.getElementById('sidebar-nav');
    if (!s || !nav) return;
    const here = location.pathname.split('/').pop().toLowerCase();
    const svg = d => `<svg class="w-6 h-6 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="${d}"/></svg>`;
    const label = txt => `<span class="font-medium text-sm transition-opacity duration-200 whitespace-nowrap">${esc(txt)}</span>`;
    const row = (attrs, icon, txt, cls) => `<a ${attrs} title="${esc(txt)}" class="flex items-center space-x-4 p-2.5 rounded-lg transition cursor-pointer ${cls}">${svg(icon)}${label(txt)}</a>`;
    let html = menuFor(s.role).map(([href, key, icon]) => row(`href="${href}"`, icon, t(key), href.toLowerCase() === here ? 'gss-nav-active' : 'gss-nav-link')).join('');
    html += (opts.extra || []).map((x, i) => row(`data-extra="${i}"`, x.icon, x.label, 'gss-nav-link')).join('');
    html += row('data-act="lang" data-lang-toggle', I.globe, t('language'), 'gss-nav-link');
    html += row('data-act="logout"', I.out, t('logout'), 'gss-nav-logout');
    nav.innerHTML = html;
    nav._lmsExtra = opts.extra || [];
    if (!nav.dataset.lmsBound) {
      nav.dataset.lmsBound = '1';
      nav.addEventListener('click', e => {
        const a = e.target.closest('a'); if (!a) return;
        if (a.dataset.act === 'logout') { e.preventDefault(); logout(); }
        if (a.dataset.act === 'lang') {
          e.preventDefault();
          if (window.GSS_LANG && typeof window.GSS_LANG.toggle === 'function') window.GSS_LANG.toggle();
          else { localStorage.setItem('lms_lang', getLang() === 'en' ? 'si' : 'en'); location.reload(); }
        }
        if (a.dataset.extra !== undefined && nav._lmsExtra[a.dataset.extra]) { e.preventDefault(); nav._lmsExtra[a.dataset.extra].onClick(); }
        if (isDrawerOpen()) closeMobileDrawer();
      });
    }
    initDrawerSidebar();
  }
  function postgrestVal(v) {
    const cleaned = String(v ?? '').trim();
    return /[,()."']/.test(cleaned) ? `"${cleaned.replace(/"/g, '\\"')}"` : cleaned;
  }
  async function purgeOrphanedDataForFreshAccount(gid) {
    const cleanGid = String(gid ?? '').trim();
    if (!cleanGid || !window.supabase) return;
    const db = window.LMS.db;
    const ops = [
      db.from('qat_completed_courses').delete().ilike('gid', cleanGid),
      db.from('qat_quiz_attempts').delete().ilike('gid', cleanGid),
      db.from('retake_audit_logs').delete().ilike('qat_gid', cleanGid),
      db.from('password_reset_requests').delete().ilike('user_gid', cleanGid),
      db.from('user_presence').delete().ilike('gid', cleanGid)
    ];
    const results = await Promise.allSettled(ops);
    results.forEach(r => {
      if (r.status === 'rejected') console.warn('purgeOrphanedData warning:', r.reason);
      else if (r.value && r.value.error) console.warn('purgeOrphanedData error:', r.value.error.message);
    });
  }
  async function cleanupAccountResidue(role, gid) {
    const cleanGid = String(gid ?? '').trim();
    if (!cleanGid || !window.supabase) return;
    try { await kick(cleanGid); } catch (e) {}
    if (role === 'qat') {
      await purgeOrphanedDataForFreshAccount(cleanGid);
    } else {
      try { await window.LMS.db.from('user_presence').delete().ilike('gid', cleanGid); } catch (e) {}
    }
  }
  function parseAnswerMap(raw) {
    if (!raw) return {};
    let obj = raw;
    if (typeof obj === 'string') {
      try { obj = JSON.parse(obj); } catch (e) { return {}; }
    }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
    if (obj.answers && typeof obj.answers === 'object' && !Array.isArray(obj.answers)) {
      return parseAnswerMap(obj.answers);
    }
    const out = {};
    Object.entries(obj).forEach(([k, v]) => {
      if (k === 'savedAt') return;
      if (v != null && String(v).trim() !== '') out[k] = String(v).trim();
    });
    return out;
  }
  function parseBreakdown(raw) {
    if (!raw) return [];
    let val = raw;
    if (typeof val === 'string') {
      try { val = JSON.parse(val); } catch (e) { return []; }
    }
    return Array.isArray(val) ? val : [];
  }
  function resolveOptionKey(rawVal, options) {
    const val = String(rawVal ?? '').trim();
    if (!val) return '';
    const upper = val.toUpperCase();
    if (['A', 'B', 'C', 'D'].includes(upper)) return upper;
    if (options) {
      const low = val.toLowerCase();
      for (const k of ['A', 'B', 'C', 'D']) {
        if (options[k] != null && String(options[k]).trim().toLowerCase() === low) return k;
      }
    }
    return upper;
  }
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const round2 = n => Math.round(n * 100) / 100;
  window.LMS = {
    config: { driveApiKey: '' },
    getSession, getSessionToken, hasRole, atLeast, guard, logout, startPresence, stopPresence, kick, renderSidebar, t, getLang, esc, round2,
    postgrestVal, purgeOrphanedDataForFreshAccount, cleanupAccountResidue, parseAnswerMap, parseBreakdown, resolveOptionKey,
    openMobileDrawer, closeMobileDrawer, toggleMobileDrawer,
    HOME, LEVEL,
    get db() { return this._db || (this._db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)); }
  };
  function ensureStylesheet() {
    try {
      if (!document.head) return;
      if (!document.getElementById('gss-fonts')) {
        const f = document.createElement('link'); f.id = 'gss-fonts'; f.rel = 'stylesheet';
        f.href = 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap';
        document.head.appendChild(f);
      }
      let css = document.getElementById('gss-glass-theme-css');
      if (!css) { css = document.createElement('link'); css.id = 'gss-glass-theme-css'; css.rel = 'stylesheet'; css.href = 'glass-theme.css?v=7'; }
      document.head.appendChild(css);
    } catch (err) { console.warn('glass stylesheet error:', err); }
  }
  function appendAnimatedChars(container, text, startIndex, isLms) {
    let idx = startIndex;
    const words = text.split(/\s+/).filter(Boolean);
    words.forEach((word, wIdx) => {
      const group = document.createElement('span'); group.className = 'hero-word-group';
      for (const ch of word) {
        const span = document.createElement('span');
        span.className = isLms ? 'hero-char hero-char-lms' : 'hero-char';
        span.textContent = ch;
        span.style.animationDelay = (1.2 + idx * 0.08).toFixed(2) + 's';
        group.appendChild(span); idx++;
      }
      container.appendChild(group);
      if (wIdx < words.length - 1) { const sp = document.createElement('span'); sp.className = 'hero-space'; sp.textContent = ' '; container.appendChild(sp); }
    });
    return idx;
  }
  function applyGlassTheme() {
    try {
      if (!document.body) return;
      ensureStylesheet();
      document.body.classList.add('glass-theme');
      if (!document.querySelector('.glass-backdrop-layer')) {
        const b = document.createElement('div'); b.className = 'glass-backdrop-layer'; b.setAttribute('aria-hidden', 'true'); b.innerHTML = '<img src="wallpaper.jpg" alt="">';
        document.body.insertBefore(b, document.body.firstChild);
      }
      if (!document.querySelector('.glass-scrim-layer')) {
        const s = document.createElement('div'); s.className = 'glass-scrim-layer'; s.setAttribute('aria-hidden', 'true');
        const b = document.querySelector('.glass-backdrop-layer');
        if (b && b.nextSibling) document.body.insertBefore(s, b.nextSibling); else document.body.appendChild(s);
      }
      const hero = document.querySelector('.hero-content');
      if (hero) {
        document.body.classList.add('gss-landing');
        const lm = hero.closest('main'); if (lm) lm.classList.add('gss-landing-main');
        if (!hero.querySelector('.gss-hero-dots')) {
          const dots = document.createElement('div'); dots.className = 'gss-hero-dots'; dots.setAttribute('aria-hidden', 'true');
          ['#47b5b2', '#358e9b', '#2e6a85', '#224e70', '#153a63', '#0d2645'].forEach(c => { const sp = document.createElement('span'); sp.style.backgroundColor = c; dots.appendChild(sp); });
          hero.insertBefore(dots, hero.firstChild);
        }
        const title = hero.querySelector('h1.slide-text');
        if (title && !title.querySelector('.hero-word-left')) {
          const raw = (title.textContent || '').trim();
          const match = raw.match(/^(.*?)\s+(LMS)$/i);
          if (match) {
            const left = document.createElement('span'); left.className = 'hero-word-left'; left.setAttribute('aria-hidden', 'true');
            const right = document.createElement('span'); right.className = 'hero-word-right'; right.setAttribute('aria-hidden', 'true');
            const nextIdx = appendAnimatedChars(left, match[1], 0, false);
            appendAnimatedChars(right, match[2], nextIdx, true);
            title.setAttribute('aria-label', raw); title.textContent = ''; title.appendChild(left); title.appendChild(right);
          }
        }
      }
      initDrawerSidebar();
    } catch (err) { console.warn('glass theme error:', err); }
  }
  ensureStylesheet();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', applyGlassTheme); else applyGlassTheme();
})();
/* END OF lms-core.js */
