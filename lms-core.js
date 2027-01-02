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
    if (!s || !s.gid || (s.role !== 'admin' && s.role !== 'qat')) return;
    presenceStarted = true;
    const run = async () => {
      if (!window.supabase) return;
      const db = window.LMS.db;
      const since = Number(sessionStorage.getItem('lms_online_since')) || Date.now();
      sessionStorage.setItem('lms_online_since', String(since));
      const showOnline = !(s.user && s.user.show_online_status === false);
      presenceMeta = { role: s.role, gid: s.gid, name: s.name, department: s.user?.department || 'Training', since };
      if (showOnline) {
        await sendDbPresencePing(s, true);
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
      if (showOnline) {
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
  function logout() {
    Promise.race([stopPresence(), new Promise(r => setTimeout(r, 800))]).then(() => {
      Object.values(SESSION_KEYS).forEach(k => localStorage.removeItem(k));
      localStorage.removeItem('currentLmsUserRole');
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

  function ensureMobileDrawerCss() {
    if (!document.head || document.getElementById('gss-mobile-drawer-css')) return;
    const st = document.createElement('style');
    st.id = 'gss-mobile-drawer-css';
    st.textContent = `
      #gss-mobile-topbar, #gss-drawer-close { display: none; }
      #gss-mobile-backdrop {
        display: block;
        position: fixed;
        inset: 0;
        z-index: 70;
        background: rgba(2, 6, 23, 0.56);
        backdrop-filter: blur(4px);
        -webkit-backdrop-filter: blur(4px);
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.24s ease;
      }
      body.gss-drawer-open #gss-mobile-backdrop {
        opacity: 1;
        pointer-events: auto;
      }
      body.gss-drawer-open {
        overflow: hidden !important;
      }
      #gss-drawer-close {
        position: absolute;
        top: 16px;
        right: 12px;
        width: 34px;
        height: 34px;
        align-items: center;
        justify-content: center;
        border-radius: 10px;
        border: 1px solid rgba(148, 163, 184, 0.35);
        background: rgba(241, 245, 249, 0.9);
        color: #334155;
        cursor: pointer;
        z-index: 5;
      }
      body.glass-theme #gss-drawer-close {
        background: rgba(255, 255, 255, 0.1);
        border-color: rgba(126, 224, 220, 0.3);
        color: #e2e8f0;
      }
      body.gss-has-drawer.gss-drawer-open #gss-drawer-close {
        display: inline-flex;
      }
      /* Desktop & large tablet (>= 1024px): clean icon rail + click-to-open Drawer (no accidental hover overlap) */
      @media (min-width: 1024px) {
        #gss-desktop-menu-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 44px;
          height: 40px;
          margin: 0 auto 14px auto;
          border-radius: 12px;
          border: 1px solid rgba(148, 163, 184, 0.35);
          background: rgba(241, 245, 249, 0.9);
          color: #0f172a;
          cursor: pointer;
          flex-shrink: 0;
          transition: background 0.18s ease, border-color 0.18s ease;
        }
        body.glass-theme #gss-desktop-menu-btn {
          background: rgba(71, 181, 178, 0.18);
          border-color: rgba(126, 224, 220, 0.36);
          color: #9be8e4;
        }
        #gss-desktop-menu-btn:hover {
          background: rgba(71, 181, 178, 0.3);
        }
        body.gss-has-drawer aside.fixed {
          width: 5rem !important;
          transition: width 0.24s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.2s ease !important;
          z-index: 80 !important;
        }
        body.gss-has-drawer:not(.gss-drawer-open) aside.fixed .opacity-0 {
          opacity: 0 !important;
          pointer-events: none !important;
        }
        body.gss-has-drawer:not(.gss-drawer-open) aside.fixed > div > div:first-of-type {
          justify-content: center;
        }
        body.gss-has-drawer:not(.gss-drawer-open) aside.fixed > div > div:first-of-type span {
          display: none !important;
        }
        body.gss-has-drawer:not(.gss-drawer-open) aside.fixed nav a {
          justify-content: center;
          padding-left: 0.5rem;
          padding-right: 0.5rem;
        }
        body.gss-has-drawer:not(.gss-drawer-open) aside.fixed nav a span {
          display: none !important;
        }
        body.gss-has-drawer.gss-drawer-open aside.fixed {
          width: 17.5rem !important;
        }
        body.gss-has-drawer.gss-drawer-open.glass-theme aside.fixed {
          background: rgba(10, 18, 29, 0.95) !important;
          border-color: rgba(126, 224, 220, 0.28) !important;
          box-shadow: 18px 0 48px rgba(2, 6, 23, 0.58) !important;
        }
        body.gss-has-drawer.gss-drawer-open aside.fixed .opacity-0 {
          opacity: 1 !important;
          pointer-events: auto !important;
        }
        body.gss-has-drawer.gss-drawer-open #gss-desktop-menu-btn {
          display: none !important;
        }
      }
      /* Mobile & small tablet (< 1024px): fixed top bar + slide-in Drawer */
      @media (max-width: 1023px) {
        #gss-desktop-menu-btn { display: none !important; }
        #gss-mobile-topbar {
          display: flex;
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          height: 56px;
          padding: 0 14px;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          z-index: 60;
          background: rgba(255, 255, 255, 0.94);
          backdrop-filter: blur(18px) saturate(135%);
          -webkit-backdrop-filter: blur(18px) saturate(135%);
          border-bottom: 1px solid rgba(203, 213, 225, 0.7);
          box-shadow: 0 4px 18px rgba(15, 23, 42, 0.08);
        }
        body.glass-theme #gss-mobile-topbar {
          background: rgba(12, 19, 30, 0.8);
          border-bottom: 1px solid rgba(126, 224, 220, 0.24);
          box-shadow: 0 8px 26px rgba(4, 10, 20, 0.36);
          color: #f1f5f9;
        }
        #gss-mobile-menu-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 40px;
          height: 40px;
          border-radius: 10px;
          border: 1px solid rgba(148, 163, 184, 0.35);
          background: rgba(241, 245, 249, 0.9);
          color: #0f172a;
          cursor: pointer;
          flex-shrink: 0;
          -webkit-tap-highlight-color: transparent;
        }
        body.glass-theme #gss-mobile-menu-btn {
          background: rgba(71, 181, 178, 0.18);
          border-color: rgba(126, 224, 220, 0.38);
          color: #e2f5f4;
        }
        #gss-mobile-brand {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
          flex: 1;
        }
        #gss-mobile-brand img {
          width: 30px;
          height: 30px;
          object-fit: contain;
          border-radius: 8px;
          background: rgba(255, 255, 255, 0.96);
          padding: 2px;
          flex-shrink: 0;
        }
        #gss-mobile-brand span {
          font-weight: 700;
          font-size: 15px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          color: #0f172a;
        }
        body.glass-theme #gss-mobile-brand span {
          color: #f8fafc;
        }
        #gss-mobile-role-badge {
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 0.03em;
          text-transform: uppercase;
          padding: 4px 9px;
          border-radius: 9999px;
          background: rgba(59, 130, 246, 0.12);
          color: #1d4ed8;
          border: 1px solid rgba(59, 130, 246, 0.25);
          white-space: nowrap;
          flex-shrink: 0;
        }
        body.glass-theme #gss-mobile-role-badge {
          background: rgba(71, 181, 178, 0.2);
          color: #8eeae6;
          border-color: rgba(126, 224, 220, 0.36);
        }
        body.gss-has-drawer aside.fixed {
          position: fixed !important;
          left: 0 !important;
          top: 0 !important;
          bottom: 0 !important;
          height: 100vh !important;
          height: 100dvh !important;
          width: 17.5rem !important;
          max-width: 84vw !important;
          border-radius: 0 1.25rem 1.25rem 0 !important;
          z-index: 80 !important;
          padding: 18px 16px !important;
          transform: translateX(-105%);
          transition: transform 0.26s cubic-bezier(0.22, 1, 0.36, 1) !important;
          overflow: hidden;
        }
        body.gss-has-drawer.glass-theme aside.fixed {
          background: rgba(10, 18, 29, 0.95) !important;
          border-right: 1px solid rgba(126, 224, 220, 0.24) !important;
          box-shadow: 16px 0 44px rgba(2, 6, 23, 0.58) !important;
        }
        body.gss-has-drawer.gss-drawer-open aside.fixed {
          transform: translateX(0) !important;
        }
        body.gss-has-drawer aside.fixed .opacity-0 {
          opacity: 1 !important;
          pointer-events: auto !important;
        }
        body.gss-has-drawer .ml-20,
        body.glass-theme.gss-has-drawer .ml-20 {
          margin-left: 0 !important;
          width: 100% !important;
          max-width: 100vw !important;
          padding-top: 4.5rem !important;
          padding-left: 1rem !important;
          padding-right: 1rem !important;
          padding-bottom: 1.5rem !important;
        }
      }
    `;
    document.head.appendChild(st);
  }
  function getMobileRoleLabel(s) {
    if (!s) return '';
    if (s.role === 'super_admin') {
      const dept = s.user?.department;
      return (!dept || dept === 'General' || dept === 'All') ? 'General Admin' : String(dept) + ' Head';
    }
    if (s.role === 'admin') return 'Trainer';
    return 'QAT';
  }
  function setMobileDrawerOpen(open) {
    const isOpen = Boolean(open);
    document.body.classList.toggle('gss-drawer-open', isOpen);
    const mBtn = document.getElementById('gss-mobile-menu-btn');
    const dBtn = document.getElementById('gss-desktop-menu-btn');
    if (mBtn) mBtn.setAttribute('aria-expanded', String(isOpen));
    if (dBtn) dBtn.setAttribute('aria-expanded', String(isOpen));
  }
  function openMobileDrawer() { setMobileDrawerOpen(true); }
  function closeMobileDrawer() { setMobileDrawerOpen(false); }
  function toggleMobileDrawer() { setMobileDrawerOpen(!document.body.classList.contains('gss-drawer-open')); }
  function initMobileDrawer(s) {
    const nav = document.getElementById('sidebar-nav');
    const aside = nav ? nav.closest('aside') : null;
    if (!aside || !nav || !document.body) return;
    ensureMobileDrawerCss();
    document.body.classList.add('gss-has-drawer');
    aside.classList.remove('hover:w-64');

    if (!document.getElementById('gss-mobile-topbar')) {
      const bar = document.createElement('div');
      bar.id = 'gss-mobile-topbar';
      bar.className = 'fixed';
      bar.innerHTML = `
        <button type="button" id="gss-mobile-menu-btn" aria-label="Open menu" aria-expanded="false">
          <svg width="22" height="22" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="M4 6h16M4 12h16M4 18h16"/>
          </svg>
        </button>
        <div id="gss-mobile-brand">
          <img src="gsspicture.jpg" alt="GSS Logo">
          <span>GSS LMS</span>
        </div>
        <span id="gss-mobile-role-badge"></span>
      `;
      document.body.insertBefore(bar, document.body.firstChild);
      bar.querySelector('#gss-mobile-menu-btn').addEventListener('click', toggleMobileDrawer);
    }
    const badge = document.getElementById('gss-mobile-role-badge');
    if (badge) badge.textContent = getMobileRoleLabel(s);

    if (!document.getElementById('gss-desktop-menu-btn')) {
      const dBtn = document.createElement('button');
      dBtn.id = 'gss-desktop-menu-btn';
      dBtn.type = 'button';
      dBtn.title = 'Open Menu';
      dBtn.setAttribute('aria-label', 'Open menu');
      dBtn.setAttribute('aria-expanded', 'false');
      dBtn.innerHTML = `<svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="M4 6h16M4 12h16M4 18h16"/></svg>`;
      dBtn.addEventListener('click', toggleMobileDrawer);
      aside.insertBefore(dBtn, aside.firstChild);
    }

    if (!document.getElementById('gss-mobile-backdrop')) {
      const bd = document.createElement('div');
      bd.id = 'gss-mobile-backdrop';
      bd.className = 'fixed';
      bd.setAttribute('aria-hidden', 'true');
      bd.addEventListener('click', closeMobileDrawer);
      document.body.appendChild(bd);
    }

    if (!document.getElementById('gss-drawer-close')) {
      const closeBtn = document.createElement('button');
      closeBtn.id = 'gss-drawer-close';
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', 'Close menu');
      closeBtn.innerHTML = `<svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="M6 18L18 6M6 6l12 12"/></svg>`;
      closeBtn.addEventListener('click', closeMobileDrawer);
      aside.appendChild(closeBtn);
    }

    if (!window._gssDrawerBound) {
      window._gssDrawerBound = true;
      let lastIsDesktop = window.innerWidth >= 1024;
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && document.body.classList.contains('gss-drawer-open')) closeMobileDrawer();
      });
      window.addEventListener('resize', () => {
        const nowIsDesktop = window.innerWidth >= 1024;
        if (nowIsDesktop !== lastIsDesktop) {
          lastIsDesktop = nowIsDesktop;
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
    const label = txt => `<span class="font-medium text-sm opacity-0 group-hover:opacity-100 transition-opacity duration-300 whitespace-nowrap">${esc(txt)}</span>`;
    const row = (attrs, icon, txt, cls) => `<a ${attrs} title="${esc(txt)}" class="flex items-center space-x-4 p-2.5 rounded-lg transition cursor-pointer ${cls}">${svg(icon)}${label(txt)}</a>`;
    let html = menuFor(s.role).map(([href, key, icon]) => row(`href="${href}"`, icon, t(key), href.toLowerCase() === here ? 'gss-nav-active' : 'gss-nav-link')).join('');
    html += (opts.extra || []).map((x, i) => row(`data-extra="${i}"`, x.icon, x.label, 'gss-nav-link')).join('');
    html += row('data-act="lang" data-lang-toggle', I.globe, t('language'), 'gss-nav-link');
    html += row('data-act="logout"', I.out, t('logout'), 'gss-nav-logout');
    nav.innerHTML = html;
    nav._lmsExtra = opts.extra || [];
    initMobileDrawer(s);
    if (!nav.dataset.lmsBound) {
      nav.dataset.lmsBound = '1';
      nav.addEventListener('click', e => {
        const a = e.target.closest('a'); if (!a) return;
        closeMobileDrawer();
        if (a.dataset.act === 'logout') { e.preventDefault(); logout(); }
        if (a.dataset.act === 'lang') {
          e.preventDefault();
          if (window.GSS_LANG && typeof window.GSS_LANG.toggle === 'function') window.GSS_LANG.toggle();
          else { localStorage.setItem('lms_lang', getLang() === 'en' ? 'si' : 'en'); location.reload(); }
        }
        if (a.dataset.extra !== undefined && nav._lmsExtra[a.dataset.extra]) { e.preventDefault(); nav._lmsExtra[a.dataset.extra].onClick(); }
      });
    }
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
    getSession, hasRole, atLeast, guard, logout, startPresence, stopPresence, kick, renderSidebar, openMobileDrawer, closeMobileDrawer, toggleMobileDrawer, t, getLang, esc, round2,
    postgrestVal, purgeOrphanedDataForFreshAccount, cleanupAccountResidue, parseAnswerMap, parseBreakdown, resolveOptionKey,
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
    } catch (err) { console.warn('glass theme error:', err); }
  }
  ensureStylesheet();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', applyGlassTheme); else applyGlassTheme();
})();
/* END OF lms-core.js */
