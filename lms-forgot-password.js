/* =========================================================
   GSS LMS — Login Modal "Forgot Password?" (Standalone JS)
   Automatically removes "New QAT? Create an account", "OR",
   and "Continue with Google" from the Login modal and adds
   a working "Forgot Password?" flow (Verify & Reset +
   Request Admin Help).
   ========================================================= */
(function () {
  if (window.__GSS_FORGOT_PW_LOADED__) return;
  window.__GSS_FORGOT_PW_LOADED__ = true;

  var SUPABASE_URL = 'https://vdglyvehezapesbrovqp.supabase.co';
  var SUPABASE_ANON_KEY = 'sb_publishable_t0AeLmN1tQkQLaH5s968eA_KSeFdTGl';
  var SUPPORT_SCRIPT_URL =
    'https://script.google.com/macros/s/AKfycbySGYavrYriNmbs1OHIvtkCaP2y2-a3exXY9Bm0X8gvGgr9T405PzRRoWLTzUvTgvU/exec';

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
      '.gss-fp-titem{background:rgba(6,78,59,.94);color:#ecfdf5;border:1px solid rgba(52,211,153,.45);backdrop-filter:blur(12px);padding:11px 16px;border-radius:12px;font-size:13px;font-weight:600;box-shadow:0 12px 30px rgba(0,0,0,.4);max-width:340px}',
      '.gss-fp-titem.err{background:rgba(136,19,55,.94);border-color:rgba(251,113,133,.5);color:#fff1f2}',
      '#gss-forgot-link-wrap{margin-top:14px;text-align:center}',
      '#gss-forgot-open-btn{background:none;border:none;color:#60a5fa;font-size:12px;font-weight:600;cursor:pointer;padding:4px 8px}',
      '#gss-forgot-open-btn:hover{text-decoration:underline;color:#93c5fd}',
      '#gss-fp-modal{position:fixed;inset:0;z-index:2147483645;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.58);backdrop-filter:blur(6px);padding:16px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
      '#gss-fp-modal.open{display:flex}',
      '.gss-fp-card{position:relative;width:100%;max-width:380px;background:rgba(12,18,28,.92);border:1px solid rgba(255,255,255,.2);border-radius:24px;padding:28px;color:#fff;box-shadow:0 24px 60px rgba(0,0,0,.58)}',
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
      '.gss-fp-submit{width:100%;padding:10px;border:none;border-radius:10px;background:#2563eb;color:#fff;font-size:13px;font-weight:700;cursor:pointer}',
      '.gss-fp-submit.green{background:#059669}',
      '.gss-fp-submit:disabled{opacity:.6;cursor:not-allowed}',
      '.gss-fp-back{margin-top:12px;text-align:center}',
      '.gss-fp-back button{background:none;border:none;color:#60a5fa;font-size:12px;font-weight:600;cursor:pointer}',
      '.gss-fp-back button:hover{text-decoration:underline}',
    ].join('');
    var st = document.createElement('style');
    st.id = 'gss-fp-style';
    st.textContent = css;
    document.head.appendChild(st);
  }

  /* ---------- Patch Login Modal ---------- */
  function patchLoginModal() {
    var modal = document.getElementById('login-modal');
    if (!modal || modal.dataset.gssFpPatched === '1') return;

    var form = modal.querySelector('#login-form') || modal.querySelector('form');
    if (!form) return;

    var candidates = modal.querySelectorAll('a, button, p, span, div');
    candidates.forEach(function (el) {
      if (el.closest('#login-form') || el.id === 'gss-forgot-open-btn' || el.id === 'gss-forgot-link-wrap') {
        return;
      }
      var txt = (el.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
      var isTarget =
        txt === 'new qat? create an account' ||
        txt === 'or' ||
        txt === 'continue with google';
      if (isTarget) {
        var box = el.closest('div');
        if (box && box !== modal && !box.querySelector('#login-form') && !box.querySelector('form') && box.parentNode) {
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

  /* ---------- Forgot Password Modal ---------- */
  var state = { tab: 'verify', step: 'verify', verified: null, busy: false, error: '' };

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
    ensureModalEl();
    var lm = document.getElementById('login-modal');
    var prefill = '';
    if (lm) {
      var uIn = lm.querySelector('#login-username, input[type="text"], input[type="email"]');
      if (uIn && uIn.value) prefill = uIn.value.trim();
    }
    setLoginVisible(false);
    state = { tab: 'verify', step: 'verify', verified: null, busy: false, error: '' };
    renderModal(prefill);
    document.getElementById('gss-fp-modal').classList.add('open');
  }

  function closeForgotModal() {
    var m = document.getElementById('gss-fp-modal');
    if (m) m.classList.remove('open');
  }

  function backToLogin(prefillId) {
    closeForgotModal();
    setLoginVisible(true, prefillId);
  }

  function ensureModalEl() {
    if (document.getElementById('gss-fp-modal')) return;
    var el = document.createElement('div');
    el.id = 'gss-fp-modal';
    el.innerHTML = '<div class="gss-fp-card" id="gss-fp-card"></div>';
    document.body.appendChild(el);
  }

  function renderModal(prefill) {
    var card = document.getElementById('gss-fp-card');
    if (!card) return;
    var preGid = prefill && prefill.indexOf('@') === -1 ? prefill : '';
    var preEmail = prefill && prefill.indexOf('@') !== -1 ? prefill : '';

    var tabsHtml =
      state.step === 'verify'
        ? '<div class="gss-fp-tabs">' +
          '<button type="button" class="gss-fp-tab' + (state.tab === 'verify' ? ' active' : '') + '" id="gss-tab-verify">Verify &amp; Reset</button>' +
          '<button type="button" class="gss-fp-tab' + (state.tab === 'help' ? ' active' : '') + '" id="gss-tab-help">Request Admin Help</button>' +
          '</div>'
        : '';

    var errHtml =
      '<div class="gss-fp-err' + (state.error ? ' show' : '') + '" id="gss-fp-err">' + esc(state.error) + '</div>';

    var bodyHtml = '';
    if (state.step === 'reset' && state.verified) {
      bodyHtml =
        '<div class="gss-fp-ok">Verified: ' + esc(state.verified.name) + ' (' + esc(state.verified.gid) + ')</div>' +
        '<form id="gss-fp-reset-form">' +
        '<div class="gss-fp-field"><label>New Password</label><input type="password" id="gss-fp-npw" minlength="8" placeholder="At least 8 characters" required></div>' +
        '<div class="gss-fp-field"><label>Confirm New Password</label><input type="password" id="gss-fp-cpw" minlength="8" placeholder="Re-enter new password" required></div>' +
        '<button type="submit" class="gss-fp-submit green" id="gss-fp-sub">Update Password</button>' +
        '</form>';
    } else if (state.tab === 'verify') {
      bodyHtml =
        '<form id="gss-fp-verify-form">' +
        '<div class="gss-fp-field"><label>G ID</label><input type="text" id="gss-fp-gid" value="' + esc(preGid) + '" placeholder="e.g. G26184" required></div>' +
        '<div class="gss-fp-field"><label>Registered Email</label><input type="email" id="gss-fp-email" value="' + esc(preEmail) + '" placeholder="Enter your registered email" required></div>' +
        '<div class="gss-fp-field"><label>Contact Number</label><input type="tel" id="gss-fp-phone" placeholder="07XXXXXXXX" required></div>' +
        '<button type="submit" class="gss-fp-submit" id="gss-fp-sub">Verify Account</button>' +
        '</form>';
    } else {
      bodyHtml =
        '<p class="gss-fp-sub" style="text-align:left;margin-top:0">Email හෝ Contact අංකය මතක නැත්නම්, ඔබගේ විස්තර Admin වෙත යවා Password Reset ඉල්ලීමක් කරන්න.</p>' +
        '<form id="gss-fp-help-form">' +
        '<div class="gss-fp-field"><label>G ID</label><input type="text" id="gss-fp-gid" value="' + esc(preGid) + '" placeholder="e.g. G26184" required></div>' +
        '<div class="gss-fp-field"><label>Contact Number</label><input type="tel" id="gss-fp-phone" placeholder="07XXXXXXXX" required></div>' +
        '<div class="gss-fp-field"><label>Note (Optional)</label><textarea id="gss-fp-note" rows="2" placeholder="Any helpful details..."></textarea></div>' +
        '<button type="submit" class="gss-fp-submit" id="gss-fp-sub">Send Reset Request</button>' +
        '</form>';
    }

    card.innerHTML =
      '<button type="button" class="gss-fp-close" id="gss-fp-close" aria-label="Close">&times;</button>' +
      '<h3 class="gss-fp-title">Forgot Password?</h3>' +
      '<p class="gss-fp-sub">ඔබගේ ගිණුම තහවුරු කර නව මුරපදයක් සකසා ගන්න.</p>' +
      tabsHtml +
      errHtml +
      bodyHtml +
      '<div class="gss-fp-back"><button type="button" id="gss-fp-back">&larr; Back to Login</button></div>';

    document.getElementById('gss-fp-close').onclick = closeForgotModal;
    document.getElementById('gss-fp-back').onclick = function () { backToLogin(); };

    var tv = document.getElementById('gss-tab-verify');
    if (tv) tv.onclick = function () { state.tab = 'verify'; state.error = ''; renderModal(); };
    var th = document.getElementById('gss-tab-help');
    if (th) th.onclick = function () { state.tab = 'help'; state.error = ''; renderModal(); };

    var vf = document.getElementById('gss-fp-verify-form');
    if (vf) vf.onsubmit = handleVerify;
    var rf = document.getElementById('gss-fp-reset-form');
    if (rf) rf.onsubmit = handleReset;
    var hf = document.getElementById('gss-fp-help-form');
    if (hf) hf.onsubmit = handleHelp;
  }

  function showErr(msg) {
    state.error = msg;
    var el = document.getElementById('gss-fp-err');
    if (el) {
      el.textContent = msg;
      el.classList.toggle('show', Boolean(msg));
    }
  }

  function handleVerify(e) {
    e.preventDefault();
    showErr('');
    var gid = document.getElementById('gss-fp-gid').value.trim();
    var email = document.getElementById('gss-fp-email').value.trim().toLowerCase();
    var phone = normPhone(document.getElementById('gss-fp-phone').value);
    if (!gid || !email || phone.length < 9) {
      showErr('කරුණාකර නිවැරදි G ID, Email සහ Contact අංකය ඇතුළත් කරන්න.');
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
          var rowEmail = String(row[t.emailCol] || '').trim().toLowerCase();
          var rowPhone = normPhone(row.contact || '');
          if (rowEmail === email && rowPhone.length >= 9 && rowPhone === phone) {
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
          showErr('ලබා දුන් විස්තර ගැලපෙන්නේ නැත. කරුණාකර G ID, Email සහ Contact අංකය නිවැරදිව පරීක්ෂා කරන්න.');
          btn.disabled = false;
          btn.textContent = 'Verify Account';
          return;
        }
        state.verified = matched;
        state.step = 'reset';
        state.error = '';
        renderModal();
      } catch (err) {
        showErr((err && err.message) || 'Unable to verify account right now.');
        btn.disabled = false;
        btn.textContent = 'Verify Account';
      }
    });
  }

  function handleReset(e) {
    e.preventDefault();
    if (!state.verified) return;
    showErr('');
    var npw = document.getElementById('gss-fp-npw').value.trim();
    var cpw = document.getElementById('gss-fp-cpw').value.trim();
    if (npw.length < 8) {
      showErr('නව මුරපදය අවම වශයෙන් අකුරු 8ක් විය යුතුය.');
      return;
    }
    if (npw !== cpw) {
      showErr('මුරපද දෙක ගැලපෙන්නේ නැත (Passwords do not match).');
      return;
    }
    var btn = document.getElementById('gss-fp-sub');
    btn.disabled = true;
    btn.textContent = 'Updating...';

    getClient(async function (sb) {
      try {
        var upd = await sb
          .from(state.verified.table)
          .update({ password: npw, confirm_password: npw })
          .eq(state.verified.idCol, state.verified.gid);
        if (upd.error) throw upd.error;
        toast('Password සාර්ථකව වෙනස් කරන ලදී! දැන් නව Password එකෙන් Login වන්න.');
        backToLogin(state.verified.gid);
      } catch (err) {
        showErr((err && err.message) || 'Failed to update password.');
        btn.disabled = false;
        btn.textContent = 'Update Password';
      }
    });
  }

  function handleHelp(e) {
    e.preventDefault();
    showErr('');
    var gid = document.getElementById('gss-fp-gid').value.trim();
    var phone = document.getElementById('gss-fp-phone').value.trim();
    var note = document.getElementById('gss-fp-note').value.trim();
    if (!gid || !phone) {
      showErr('කරුණාකර ඔබගේ G ID සහ Contact අංකය ඇතුළත් කරන්න.');
      return;
    }
    var btn = document.getElementById('gss-fp-sub');
    btn.disabled = true;
    btn.textContent = 'Sending...';

    fetch(SUPPORT_SCRIPT_URL, {
      method: 'POST',
      body: JSON.stringify({
        form_type: 'support_ticket',
        issue_type: 'Password Reset Request',
        support_message:
          'Password Reset Request\nG ID: ' + gid + '\nContact: ' + phone + '\nNote: ' + (note || '-'),
        file_data: '',
        file_name: '',
      }),
    })
      .then(function () {
        toast('Password Reset ඉල්ලීම Admin වෙත සාර්ථකව යවන ලදී!');
        backToLogin(gid);
      })
      .catch(function () {
        showErr('Connection error. Please check your internet connection.');
        btn.disabled = false;
        btn.textContent = 'Send Reset Request';
      });
  }

  function init() {
    injectStyles();
    patchLoginModal();
    var obs = new MutationObserver(patchLoginModal);
    obs.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
