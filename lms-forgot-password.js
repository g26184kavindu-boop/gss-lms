/* =========================================================
   GSS LMS — Forgot Password + Live Admin Reset Panel (v2)
   1) On index.html:
      - Removes "New QAT? Create an account", "OR", "Continue with Google"
      - Adds "Forgot Password?" (Verify & Reset + Request Admin Help)
      - Saves requests to Supabase `password_reset_requests` (routed
        to assigned Trainer, Department Head & General Admin) +
        backup webhook.
   2) On super-admin-dashboard.html / admin-dashboard.html:
      - Shows live "Password Reset Requests" banner card ONLY when
        pending requests exist in the logged-in user's scope.
      - Allows Reset Password (with temp password generator + Copy)
        or Reject.
   ========================================================= */
(function () {
  if (window.__GSS_FORGOT_PW_V2__) return;
  window.__GSS_FORGOT_PW_V2__ = true;

  var SUPABASE_URL = 'https://vdglyvehezapesbrovqp.supabase.co';
  var SUPABASE_ANON_KEY = 'sb_publishable_t0AeLmN1tQkQLaH5s968eA_KSeFdTGl';
  var SUPPORT_SCRIPT_URL =
    'https://script.google.com/macros/s/AKfycbySGYavrYriNmbs1OHIvtkCaP2y2-a3exXY9Bm0X8gvGgr9T405PzRRoWLTzUvTgvU/exec';

  function readJson(k) {
    try {
      var r = localStorage.getItem(k);
      return r ? JSON.parse(r) : null;
    } catch (e) {
      return null;
    }
  }

  function getSession() {
    var sa = readJson('currentSuperAdmin');
    if (sa && sa.user_name && sa.bootstrap !== true) {
      var dept = String(sa.department || 'General');
      return {
        role: 'super_admin',
        gid: String(sa.super_admin_g_id || sa.gid || sa.user_name),
        name: String(sa.super_admin_name || sa.name || sa.user_name),
        department: dept,
        isGeneral: ['general', 'all'].indexOf(dept.toLowerCase()) !== -1,
      };
    }
    var ad = readJson('currentAdmin');
    if (ad) {
      return {
        role: 'admin',
        gid: String(ad.admin_g_id || ad.gid || ad.user_name),
        name: String(ad.admin_name || ad.name || ad.user_name),
        department: String(ad.department || 'Training'),
        isGeneral: false,
      };
    }
    return null;
  }

  function getClient(cb) {
    if (window.LMS && window.LMS.db && typeof window.LMS.db.from === 'function') {
      return cb(window.LMS.db);
    }
    if (window.supabaseClient && typeof window.supabaseClient.from === 'function') {
      return cb(window.supabaseClient);
    }
    if (window.supabase && typeof window.supabase.createClient === 'function') {
      window.__gssFpSb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      return cb(window.__gssFpSb);
    }
    var s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
    s.onload = function () {
      if (window.supabase && typeof window.supabase.createClient === 'function') {
        window.__gssFpSb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
        cb(window.__gssFpSb);
      }
    };
    document.head.appendChild(s);
  }

  function likeEsc(str) {
    return String(str || '').replace(/[\\%_]/g, '\\$&');
  }

  function normPhone(v) {
    var d = String(v || '').replace(/\D/g, '');
    return d.length >= 9 ? d.slice(-9) : d;
  }

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function genTempPw() {
    var letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    var a = letters[Math.floor(Math.random() * letters.length)];
    var b = letters[Math.floor(Math.random() * letters.length)];
    var n = Math.floor(1000 + Math.random() * 9000);
    return 'Gss' + a + b + '@' + n;
  }

  function roleLabel(r) {
    var low = String(r || '').toLowerCase();
    if (low === 'super_admin') return 'Head / Admin';
    if (low === 'admin') return 'Trainer';
    if (low === 'qat') return 'QAT';
    return 'User';
  }

  function toast(msg, isErr) {
    var box = document.getElementById('gss-fp-toast');
    if (!box) {
      box = document.createElement('div');
      box.id = 'gss-fp-toast';
      document.body.appendChild(box);
    }
    var el = document.createElement('div');
    el.className = 'gss-fp-titem' + (isErr ? ' err' : '');
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 4500);
  }

  function injectStyles() {
    if (document.getElementById('gss-fp-style')) return;
    var css = [
      '#gss-fp-toast{position:fixed;top:18px;right:18px;z-index:2147483646;display:flex;flex-direction:column;gap:8px;pointer-events:none;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
      '.gss-fp-titem{background:rgba(6,78,59,.94);color:#ecfdf5;border:1px solid rgba(52,211,153,.45);backdrop-filter:blur(12px);padding:11px 16px;border-radius:12px;font-size:13px;font-weight:600;box-shadow:0 12px 30px rgba(0,0,0,.4);max-width:360px}',
      '.gss-fp-titem.err{background:rgba(136,19,55,.94);border-color:rgba(251,113,133,.5);color:#fff1f2}',
      '#gss-forgot-link-wrap{margin-top:14px;text-align:center}',
      '#gss-forgot-open-btn{background:none;border:none;color:#60a5fa;font-size:12px;font-weight:600;cursor:pointer;padding:4px 8px}',
      '#gss-forgot-open-btn:hover{text-decoration:underline;color:#93c5fd}',
      '#gss-fp-modal,#gss-pr-modal{position:fixed;inset:0;z-index:2147483645;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.6);backdrop-filter:blur(6px);padding:16px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
      '#gss-fp-modal.open,#gss-pr-modal.open{display:flex}',
      '.gss-fp-card{position:relative;width:100%;max-width:400px;background:rgba(12,18,28,.93);border:1px solid rgba(255,255,255,.22);border-radius:24px;padding:28px;color:#fff;box-shadow:0 24px 60px rgba(0,0,0,.6)}',
      '.gss-fp-close{position:absolute;top:12px;right:14px;background:none;border:none;color:#94a3b8;font-size:22px;font-weight:700;cursor:pointer}',
      '.gss-fp-close:hover{color:#fff}',
      '.gss-fp-title{margin:0;text-align:center;font-size:20px;font-weight:800;color:#fff}',
      '.gss-fp-sub{margin:4px 0 14px;text-align:center;font-size:12px;color:rgba(255,255,255,.72)}',
      '.gss-fp-tabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:4px;border-radius:12px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);margin-bottom:14px}',
      '.gss-fp-tab{border:none;border-radius:9px;padding:7px 8px;font-size:12px;font-weight:600;cursor:pointer;background:transparent;color:rgba(255,255,255,.75)}',
      '.gss-fp-tab.active{background:#2563eb;color:#fff}',
      '.gss-fp-err{display:none;margin-bottom:12px;padding:10px 12px;border-radius:10px;background:#fff1f2;border:1px solid #fecdd3;color:#9f1239;font-size:12px;font-weight:600}',
      '.gss-fp-err.show{display:block}',
      '.gss-fp-ok{margin-bottom:12px;padding:10px 12px;border-radius:10px;background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;font-size:12px;font-weight:700}',
      '.gss-fp-field{margin-bottom:12px}',
      '.gss-fp-field label{display:block;font-size:11px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:#cbd5e1;margin-bottom:4px}',
      '.gss-fp-field input,.gss-fp-field textarea{width:100%;box-sizing:border-box;padding:9px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.22);background:rgba(15,23,42,.75);color:#fff;font-size:13px;outline:none}',
      '.gss-fp-field input:focus,.gss-fp-field textarea:focus{border-color:#3b82f6}',
      '.gss-fp-row-flex{display:flex;gap:8px}',
      '.gss-fp-submit{width:100%;padding:10px;border:none;border-radius:10px;background:#2563eb;color:#fff;font-size:13px;font-weight:700;cursor:pointer}',
      '.gss-fp-submit.green{background:#059669}',
      '.gss-fp-submit.ghost{background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.2)}',
      '.gss-fp-submit:disabled{opacity:.6;cursor:not-allowed}',
      '.gss-fp-back{margin-top:12px;text-align:center}',
      '.gss-fp-back button{background:none;border:none;color:#60a5fa;font-size:12px;font-weight:600;cursor:pointer}',
      '#gss-pr-panel{background:#fffbeb;border:2px solid #fcd34d;border-radius:16px;padding:18px;margin-bottom:24px;box-shadow:0 4px 16px rgba(0,0,0,.06);font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1c1917}',
      '#gss-pr-panel.hidden{display:none}',
      '.gss-pr-head{display:flex;justify-content:space-between;align-items:center;gap:10px;padding-bottom:10px;margin-bottom:12px;border-bottom:1px solid #fde68a;flex-wrap:wrap}',
      '.gss-pr-head h3{margin:0;font-size:16px;font-weight:800;color:#451a03}',
      '.gss-pr-head p{margin:2px 0 0;font-size:12px;color:#92400e}',
      '.gss-pr-badge{padding:4px 10px;border-radius:999px;background:#fde68a;color:#78350f;font-size:11px;font-weight:700}',
      '.gss-pr-item{background:#fff;border:1px solid #fde68a;border-radius:12px;padding:12px 14px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:8px}',
      '.gss-pr-item:last-child{margin-bottom:0}',
      '.gss-pr-meta{font-size:12px;color:#57534e;line-height:1.5}',
      '.gss-pr-role{display:inline-block;padding:1px 8px;border-radius:999px;background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe;font-size:10px;font-weight:700;margin-right:6px}',
      '.gss-pr-btns{display:flex;gap:8px;flex-shrink:0}',
      '.gss-pr-btn{border:none;border-radius:10px;padding:8px 13px;font-size:12px;font-weight:700;cursor:pointer}',
      '.gss-pr-btn-reset{background:#059669;color:#fff}',
      '.gss-pr-btn-reject{background:#fff1f2;color:#be123c;border:1px solid #fecdd3}',
      '.gss-pr-warn{margin-bottom:12px;padding:10px 12px;border-radius:10px;background:rgba(245,158,11,.18);border:1px solid rgba(251,191,36,.4);color:#fef3c7;font-size:12px}',
    ].join('');
    var st = document.createElement('style');
    st.id = 'gss-fp-style';
    st.textContent = css;
    document.head.appendChild(st);
  }

  /* =========================================================
     PART A: Login Modal Patch (index.html)
     ========================================================= */
  function patchLoginModal() {
    var modal = document.getElementById('login-modal');
    if (!modal || modal.dataset.gssFpPatched === '1') return;
    var form = modal.querySelector('#login-form') || modal.querySelector('form');
    if (!form) return;

    modal.querySelectorAll('a, button, p, span, div').forEach(function (el) {
      if (el.closest('#login-form') || el.id === 'gss-forgot-open-btn' || el.id === 'gss-forgot-link-wrap') return;
      var txt = (el.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
      if (txt === 'new qat? create an account' || txt === 'or' || txt === 'continue with google') {
        var box = el.closest('div');
        if (box && box !== modal && !box.querySelector('#login-form') && !box.querySelector('form')) {
          box.style.display = 'none';
        } else {
          el.style.display = 'none';
        }
      }
    });

    if (!document.getElementById('gss-forgot-link-wrap')) {
      var wrap = document.createElement('div');
      wrap.id = 'gss-forgot-link-wrap';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'gss-forgot-open-btn';
      btn.textContent = 'Forgot Password?';
      btn.onclick = openForgotModal;
      wrap.appendChild(btn);
      form.parentNode.insertBefore(wrap, form.nextSibling);
    }

    modal.dataset.gssFpPatched = '1';
  }

  var fpState = { tab: 'verify', step: 'verify', verified: null, error: '' };

  function setLoginVisible(show, prefillId) {
    var lm = document.getElementById('login-modal');
    if (!lm) return;
    if (show) {
      lm.classList.remove('hidden');
      lm.style.display = 'flex';
      if (prefillId) {
        var uIn = lm.querySelector('#login-username, input[type="text"], input[type="email"]');
        if (uIn) uIn.value = prefillId;
      }
    } else {
      lm.classList.add('hidden');
    }
  }

  function openForgotModal() {
    injectStyles();
    if (!document.getElementById('gss-fp-modal')) {
      var el = document.createElement('div');
      el.id = 'gss-fp-modal';
      el.innerHTML = '<div class="gss-fp-card" id="gss-fp-card"></div>';
      document.body.appendChild(el);
    }
    var prefill = '';
    var lm = document.getElementById('login-modal');
    if (lm) {
      var uIn = lm.querySelector('#login-username, input[type="text"], input[type="email"]');
      if (uIn && uIn.value) prefill = uIn.value.trim();
    }
    setLoginVisible(false);
    fpState = { tab: 'verify', step: 'verify', verified: null, error: '' };
    renderFpModal(prefill);
    document.getElementById('gss-fp-modal').classList.add('open');
  }

  function closeFpModal() {
    var m = document.getElementById('gss-fp-modal');
    if (m) m.classList.remove('open');
  }

  function backToLogin(prefill) {
    closeFpModal();
    setLoginVisible(true, prefill);
  }

  function showFpErr(msg) {
    fpState.error = msg;
    var el = document.getElementById('gss-fp-err');
    if (el) {
      el.textContent = msg;
      el.classList.toggle('show', Boolean(msg));
    }
  }

  function renderFpModal(prefill) {
    var card = document.getElementById('gss-fp-card');
    if (!card) return;
    var preGid = prefill && prefill.indexOf('@') === -1 ? prefill : '';
    var preEmail = prefill && prefill.indexOf('@') !== -1 ? prefill : '';

    var tabs =
      fpState.step === 'verify'
        ? '<div class="gss-fp-tabs">' +
          '<button type="button" class="gss-fp-tab' + (fpState.tab === 'verify' ? ' active' : '') + '" id="gss-tab-verify">Verify &amp; Reset</button>' +
          '<button type="button" class="gss-fp-tab' + (fpState.tab === 'help' ? ' active' : '') + '" id="gss-tab-help">Request Admin Help</button>' +
          '</div>'
        : '';

    var body = '';
    if (fpState.step === 'reset' && fpState.verified) {
      body =
        '<div class="gss-fp-ok">Verified: ' + esc(fpState.verified.name) + ' (' + esc(fpState.verified.gid) + ')</div>' +
        '<form id="gss-fp-reset-form">' +
        '<div class="gss-fp-field"><label>New Password</label><input type="password" id="gss-fp-npw" minlength="8" placeholder="At least 8 characters" required></div>' +
        '<div class="gss-fp-field"><label>Confirm New Password</label><input type="password" id="gss-fp-cpw" minlength="8" placeholder="Re-enter new password" required></div>' +
        '<button type="submit" class="gss-fp-submit green" id="gss-fp-sub">Update Password</button>' +
        '</form>';
    } else if (fpState.tab === 'verify') {
      body =
        '<form id="gss-fp-verify-form">' +
        '<div class="gss-fp-field"><label>G ID</label><input type="text" id="gss-fp-gid" value="' + esc(preGid) + '" placeholder="e.g. G26184" required></div>' +
        '<div class="gss-fp-field"><label>Registered Email</label><input type="email" id="gss-fp-email" value="' + esc(preEmail) + '" placeholder="Enter your registered email" required></div>' +
        '<div class="gss-fp-field"><label>Contact Number</label><input type="tel" id="gss-fp-phone" placeholder="07XXXXXXXX" required></div>' +
        '<button type="submit" class="gss-fp-submit" id="gss-fp-sub">Verify Account</button>' +
        '</form>';
    } else {
      body =
        '<p class="gss-fp-sub" style="text-align:left;margin-top:0">Email හෝ Contact අංකය මතක නැත්නම්, ඔබගේ විස්තර අදාළ Trainer / Department Head / General Admin වෙත යවන්න.</p>' +
        '<form id="gss-fp-help-form">' +
        '<div class="gss-fp-field"><label>G ID</label><input type="text" id="gss-fp-gid" value="' + esc(preGid) + '" placeholder="e.g. G26184" required></div>' +
        '<div class="gss-fp-field"><label>Contact Number</label><input type="tel" id="gss-fp-phone" placeholder="07XXXXXXXX" required></div>' +
        '<div class="gss-fp-field"><label>Note (Optional)</label><textarea id="gss-fp-note" rows="2" placeholder="Any helpful details..."></textarea></div>' +
        '<button type="submit" class="gss-fp-submit" id="gss-fp-sub">Send Reset Request</button>' +
        '</form>';
    }

    card.innerHTML =
      '<button type="button" class="gss-fp-close" id="gss-fp-close">&times;</button>' +
      '<h3 class="gss-fp-title">Forgot Password?</h3>' +
      '<p class="gss-fp-sub">ඔබගේ ගිණුම තහවුරු කර නව මුරපදයක් සකසා ගන්න.</p>' +
      tabs +
      '<div class="gss-fp-err' + (fpState.error ? ' show' : '') + '" id="gss-fp-err">' + esc(fpState.error) + '</div>' +
      body +
      '<div class="gss-fp-back"><button type="button" id="gss-fp-back">&larr; Back to Login</button></div>';

    document.getElementById('gss-fp-close').onclick = closeFpModal;
    document.getElementById('gss-fp-back').onclick = function () { backToLogin(); };
    var tv = document.getElementById('gss-tab-verify');
    if (tv) tv.onclick = function () { fpState.tab = 'verify'; fpState.error = ''; renderFpModal(); };
    var th = document.getElementById('gss-tab-help');
    if (th) th.onclick = function () { fpState.tab = 'help'; fpState.error = ''; renderFpModal(); };
    var vf = document.getElementById('gss-fp-verify-form');
    if (vf) vf.onsubmit = handleFpVerify;
    var rf = document.getElementById('gss-fp-reset-form');
    if (rf) rf.onsubmit = handleFpReset;
    var hf = document.getElementById('gss-fp-help-form');
    if (hf) hf.onsubmit = handleFpHelp;
  }

  function handleFpVerify(e) {
    e.preventDefault();
    showFpErr('');
    var gid = document.getElementById('gss-fp-gid').value.trim();
    var email = document.getElementById('gss-fp-email').value.trim().toLowerCase();
    var phone = normPhone(document.getElementById('gss-fp-phone').value);
    if (!gid || !email || phone.length < 9) {
      showFpErr('කරුණාකර නිවැරදි G ID, Email සහ Contact අංකය ඇතුළත් කරන්න.');
      return;
    }
    var btn = document.getElementById('gss-fp-sub');
    btn.disabled = true;
    btn.textContent = 'Verifying...';

    getClient(async function (sb) {
      try {
        var tables = [
          { table: 'super_admin', idCol: 'super_admin_g_id', emailCol: 'biz_mail', nameCol: 'super_admin_name' },
          { table: 'admins', idCol: 'admin_g_id', emailCol: 'email', nameCol: 'admin_name' },
          { table: 'qats', idCol: 'qat_g_id', emailCol: 'email', nameCol: 'name' },
        ];
        var matched = null;
        for (var i = 0; i < tables.length; i++) {
          var t = tables[i];
          var res = await sb.from(t.table).select('*').ilike(t.idCol, likeEsc(gid)).limit(1);
          if (res.error) throw res.error;
          var row = res.data && res.data[0];
          if (!row) continue;
          if (String(row[t.emailCol] || '').trim().toLowerCase() === email && normPhone(row.contact || '') === phone) {
            matched = {
              table: t.table,
              idCol: t.idCol,
              gid: String(row[t.idCol] || gid),
              name: String(row[t.nameCol] || row.user_name || gid),
            };
            break;
          }
        }
        if (!matched) {
          showFpErr('ලබා දුන් විස්තර ගැලපෙන්නේ නැත. කරුණාකර G ID, Email සහ Contact අංකය නිවැරදිව පරීක්ෂා කරන්න.');
          btn.disabled = false;
          btn.textContent = 'Verify Account';
          return;
        }
        fpState.verified = matched;
        fpState.step = 'reset';
        fpState.error = '';
        renderFpModal();
      } catch (err) {
        showFpErr((err && err.message) || 'Unable to verify account.');
        btn.disabled = false;
        btn.textContent = 'Verify Account';
      }
    });
  }

  function handleFpReset(e) {
    e.preventDefault();
    if (!fpState.verified) return;
    showFpErr('');
    var npw = document.getElementById('gss-fp-npw').value.trim();
    var cpw = document.getElementById('gss-fp-cpw').value.trim();
    if (npw.length < 8) return showFpErr('නව මුරපදය අවම වශයෙන් අකුරු 8ක් විය යුතුය.');
    if (npw !== cpw) return showFpErr('මුරපද දෙක ගැලපෙන්නේ නැත.');
    var btn = document.getElementById('gss-fp-sub');
    btn.disabled = true;
    btn.textContent = 'Updating...';

    getClient(async function (sb) {
      try {
        var upd = await sb
          .from(fpState.verified.table)
          .update({ password: npw, confirm_password: npw })
          .eq(fpState.verified.idCol, fpState.verified.gid);
        if (upd.error) throw upd.error;
        toast('Password සාර්ථකව වෙනස් කරන ලදී! දැන් නව Password එකෙන් Login වන්න.');
        backToLogin(fpState.verified.gid);
      } catch (err) {
        showFpErr((err && err.message) || 'Failed to update password.');
        btn.disabled = false;
        btn.textContent = 'Update Password';
      }
    });
  }

  function handleFpHelp(e) {
    e.preventDefault();
    showFpErr('');
    var gid = document.getElementById('gss-fp-gid').value.trim();
    var phone = document.getElementById('gss-fp-phone').value.trim();
    var note = document.getElementById('gss-fp-note').value.trim();
    if (!gid || !phone) return showFpErr('කරුණාකර G ID සහ Contact අංකය ඇතුළත් කරන්න.');
    var btn = document.getElementById('gss-fp-sub');
    btn.disabled = true;
    btn.textContent = 'Sending...';

    getClient(async function (sb) {
      try {
        var matchedRole = 'unknown';
        var matchedName = gid;
        var matchedDept = 'General';
        var matchedEmail = '';
        var targetAdmin = '';

        var tables = [
          { role: 'qat', table: 'qats', idCol: 'qat_g_id', emailCol: 'email', nameCol: 'name' },
          { role: 'admin', table: 'admins', idCol: 'admin_g_id', emailCol: 'email', nameCol: 'admin_name' },
          { role: 'super_admin', table: 'super_admin', idCol: 'super_admin_g_id', emailCol: 'biz_mail', nameCol: 'super_admin_name' },
        ];
        for (var i = 0; i < tables.length; i++) {
          var t = tables[i];
          var res = await sb.from(t.table).select('*').ilike(t.idCol, likeEsc(gid)).limit(1);
          var row = res.data && res.data[0];
          if (!row) continue;
          matchedRole = t.role;
          matchedName = String(row[t.nameCol] || row.user_name || gid);
          matchedDept = String(row.department || (t.role === 'super_admin' ? 'General' : 'Training'));
          matchedEmail = String(row[t.emailCol] || '');
          if (t.role === 'qat') targetAdmin = String(row.registered_via_admin || '');
          break;
        }

        var savedInDb = false;
        try {
          var ins = await sb.from('password_reset_requests').insert([
            {
              user_gid: gid,
              user_name: matchedName,
              user_role: matchedRole,
              department: matchedDept,
              contact: phone,
              email: matchedEmail || null,
              note: note || null,
              target_admin_gid: targetAdmin || null,
              status: 'pending',
            },
          ]);
          if (!ins.error) savedInDb = true;
        } catch (err) {}

        fetch(SUPPORT_SCRIPT_URL, {
          method: 'POST',
          body: JSON.stringify({
            form_type: 'support_ticket',
            issue_type: 'Password Reset Request',
            support_message:
              'Password Reset Request\nG ID: ' + gid +
              '\nRole: ' + matchedRole +
              '\nDepartment: ' + matchedDept +
              '\nContact: ' + phone +
              '\nNote: ' + (note || '-') +
              '\nSaved to Dashboard: ' + (savedInDb ? 'Yes' : 'No'),
            file_data: '',
            file_name: '',
          }),
        }).catch(function () {});

        toast('ඔබගේ Password Reset ඉල්ලීම අදාළ Trainer / Department Head / General Admin වෙත යවන ලදී!');
        backToLogin(gid);
      } catch (err) {
        showFpErr('Connection error. Please try again.');
        btn.disabled = false;
        btn.textContent = 'Send Reset Request';
      }
    });
  }

  /* =========================================================
     PART B: Live Admin / Dept Head / Trainer Reset Panel
     ========================================================= */
  function startAdminPanel(session) {
    getClient(function (sb) {
      var panel = document.getElementById('gss-pr-panel');
      if (!panel) {
        panel = document.createElement('div');
        panel.id = 'gss-pr-panel';
        panel.className = 'hidden';
        var header = document.querySelector('header');
        if (header && header.parentNode) {
          header.parentNode.insertBefore(panel, header.nextSibling);
        } else {
          document.body.insertBefore(panel, document.body.firstChild);
        }
      }

      if (!document.getElementById('gss-pr-modal')) {
        var m = document.createElement('div');
        m.id = 'gss-pr-modal';
        m.innerHTML = '<div class="gss-fp-card" id="gss-pr-card"></div>';
        document.body.appendChild(m);
      }

      async function load() {
        try {
          var res = await sb
            .from('password_reset_requests')
            .select('*')
            .eq('status', 'pending')
            .order('created_at', { ascending: false })
            .limit(50);
          if (res.error) {
            panel.classList.add('hidden');
            return;
          }
          var myGidLow = session.gid.trim().toLowerCase();
          var myDeptLow = session.department.trim().toLowerCase();
          var list = (res.data || []).filter(function (req) {
            var rRole = String(req.user_role || '').toLowerCase();
            var rDept = String(req.department || '').trim().toLowerCase();
            var tAdm = String(req.target_admin_gid || '').trim().toLowerCase();
            if (session.isGeneral) return true;
            if (session.role === 'super_admin') {
              if (rRole === 'super_admin') return false;
              return rDept === myDeptLow || (!rDept && rRole === 'qat');
            }
            if (session.role === 'admin') {
              if (rRole !== 'qat') return false;
              return tAdm ? tAdm === myGidLow : rDept === myDeptLow;
            }
            return false;
          });

          if (!list.length) {
            panel.classList.add('hidden');
            panel.innerHTML = '';
            return;
          }
          panel.classList.remove('hidden');
          panel.innerHTML =
            '<div class="gss-pr-head">' +
            '<div><h3>🔑 Password Reset Requests (' + list.length + ')</h3>' +
            '<p>Contact අංකයෙන් තහවුරු කර නව මුරපදයක් ලබා දෙන්න.</p></div>' +
            '<span class="gss-pr-badge">' + list.length + ' Pending</span></div>' +
            list.map(function (req, idx) {
              return (
                '<div class="gss-pr-item">' +
                '<div class="gss-pr-meta">' +
                '<div><span class="gss-pr-role">' + esc(roleLabel(req.user_role)) + '</span>' +
                '<strong>' + esc(req.user_name || req.user_gid) + '</strong> (' + esc(req.user_gid) + ')</div>' +
                '<div>Contact: <strong>' + esc(req.contact || '-') + '</strong>' +
                (req.department ? ' • ' + esc(req.department) : '') +
                (req.note ? ' • Note: ' + esc(req.note) : '') + '</div></div>' +
                '<div class="gss-pr-btns">' +
                '<button class="gss-pr-btn gss-pr-btn-reset" data-act="reset" data-i="' + idx + '">Reset Password</button>' +
                '<button class="gss-pr-btn gss-pr-btn-reject" data-act="reject" data-i="' + idx + '">Reject</button>' +
                '</div></div>'
              );
            }).join('');

          panel.querySelectorAll('button[data-act]').forEach(function (b) {
            b.onclick = function () {
              var req = list[Number(b.getAttribute('data-i'))];
              if (!req) return;
              if (b.getAttribute('data-act') === 'reset') openResetModal(req);
              else rejectReq(req);
            };
          });
        } catch (e) {}
      }

      async function rejectReq(req) {
        await sb
          .from('password_reset_requests')
          .update({
            status: 'rejected',
            resolved_by: session.gid,
            resolved_by_name: session.name,
            resolved_at: new Date().toISOString(),
          })
          .eq('id', req.id);
        toast('Request rejected: ' + req.user_gid);
        load();
      }

      function openResetModal(req) {
        var modal = document.getElementById('gss-pr-modal');
        var card = document.getElementById('gss-pr-card');
        var pwd = genTempPw();
        card.innerHTML =
          '<button type="button" class="gss-fp-close" id="gss-pr-close">&times;</button>' +
          '<h3 class="gss-fp-title">Reset User Password</h3>' +
          '<p class="gss-fp-sub">' + esc(req.user_name || req.user_gid) + ' (' + esc(req.user_gid) + ') • Contact: ' + esc(req.contact || '-') + '</p>' +
          '<div class="gss-pr-warn">Reset කිරීමට පෙර Contact අංකය හරහා අනන්‍යතාවය තහවුරු කරගන්න.</div>' +
          '<form id="gss-pr-form">' +
          '<div class="gss-fp-field"><label>New Temporary Password</label>' +
          '<div class="gss-fp-row-flex">' +
          '<input type="text" id="gss-pr-pw" value="' + esc(pwd) + '" minlength="8" required style="font-family:monospace">' +
          '<button type="button" class="gss-fp-submit ghost" id="gss-pr-gen" style="width:auto;padding:0 12px">New</button>' +
          '</div></div>' +
          '<button type="submit" class="gss-fp-submit green" id="gss-pr-save">Update Password</button>' +
          '</form>';
        modal.classList.add('open');

        document.getElementById('gss-pr-close').onclick = function () { modal.classList.remove('open'); };
        document.getElementById('gss-pr-gen').onclick = function () {
          document.getElementById('gss-pr-pw').value = genTempPw();
        };
        document.getElementById('gss-pr-form').onsubmit = async function (e) {
          e.preventDefault();
          var newPw = document.getElementById('gss-pr-pw').value.trim();
          if (newPw.length < 8) return toast('Password must be at least 8 characters.', true);
          var btn = document.getElementById('gss-pr-save');
          btn.disabled = true;
          btn.textContent = 'Updating...';

          var candidates = [
            { role: 'qat', table: 'qats', col: 'qat_g_id' },
            { role: 'admin', table: 'admins', col: 'admin_g_id' },
            { role: 'super_admin', table: 'super_admin', col: 'super_admin_g_id' },
          ];
          var ordered = candidates.sort(function (a, b) {
            return a.role === String(req.user_role || '').toLowerCase() ? -1 : b.role === String(req.user_role || '').toLowerCase() ? 1 : 0;
          });
          var updated = false;
          for (var i = 0; i < ordered.length; i++) {
            var c = ordered[i];
            var u = await sb.from(c.table).update({ password: newPw, confirm_password: newPw }).ilike(c.col, likeEsc(req.user_gid)).select(c.col);
            if (!u.error && u.data && u.data.length) {
              updated = true;
              break;
            }
          }
          if (!updated) {
            toast('Account not found for G ID: ' + req.user_gid, true);
            btn.disabled = false;
            btn.textContent = 'Update Password';
            return;
          }

          await sb
            .from('password_reset_requests')
            .update({
              status: 'resolved',
              resolved_by: session.gid,
              resolved_by_name: session.name,
              resolved_at: new Date().toISOString(),
            })
            .eq('id', req.id);

          var shareMsg =
            'GSS LMS Password Reset\nG ID: ' + req.user_gid +
            '\nNew Password: ' + newPw +
            '\n\nකරුණාකර මෙම මුරපදයෙන් Login වී Settings හරහා ඔබගේ මුරපදය වෙනස් කරගන්න.';

          card.innerHTML =
            '<button type="button" class="gss-fp-close" id="gss-pr-close2">&times;</button>' +
            '<h3 class="gss-fp-title" style="color:#6ee7b7">Password Updated!</h3>' +
            '<p class="gss-fp-sub">මෙම විස්තර පරිශීලකයාගේ Contact අංකයට (' + esc(req.contact || '-') + ') යවන්න.</p>' +
            '<div class="gss-fp-ok" style="font-family:monospace">G ID: ' + esc(req.user_gid) + '<br>Password: ' + esc(newPw) + '</div>' +
            '<div class="gss-fp-row-flex">' +
            '<button type="button" class="gss-fp-submit" id="gss-pr-copy">Copy Details</button>' +
            '<button type="button" class="gss-fp-submit ghost" id="gss-pr-done">Done</button>' +
            '</div>';
          document.getElementById('gss-pr-close2').onclick = function () { modal.classList.remove('open'); };
          document.getElementById('gss-pr-done').onclick = function () { modal.classList.remove('open'); };
          document.getElementById('gss-pr-copy').onclick = function () {
            navigator.clipboard.writeText(shareMsg).then(function () {
              toast('Copied! Send it to the user.');
            });
          };
          load();
        };
      }

      load();
      setInterval(load, 15000);
      sb.channel('gss-pw-resets-' + session.gid)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'password_reset_requests' }, load)
        .subscribe();
    });
  }

  function init() {
    injectStyles();
    if (document.getElementById('login-modal')) {
      patchLoginModal();
      new MutationObserver(patchLoginModal).observe(document.body, { childList: true, subtree: true });
    }
    var session = getSession();
    if (session) {
      startAdminPanel(session);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
