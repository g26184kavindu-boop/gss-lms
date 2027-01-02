/* GSS LMS - Forgot Password & Password Reset Requests (v3 - with General Admin Personal Recovery Codes) */
(function () {
  'use strict';
  if (window.__GSS_LMS_FP_V3__) return;
  window.__GSS_LMS_FP_V3__ = true;

  var SUPABASE_URL = 'https://vdglyvehezapesbrovqp.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_t0AeLmN1tQkQLaH5s968eA_KSeFdTGl';
  var SUPPORT_SCRIPT_URL =
    'https://script.google.com/macros/s/AKfycbySGYavrYriNmbs1OHIvtkCaP2y2-a3exXY9Bm0X8gvGgr9T405PzRRoWLTzUvTgvU/exec';

  function sbRpc(fnName, bodyObj) {
    return fetch(SUPABASE_URL + '/rest/v1/rpc/' + encodeURIComponent(fnName), {
      method: 'POST',
      headers: sbHeaders(),
      body: JSON.stringify(bodyObj || {}),
    }).then(function (res) {
      return res.text().then(function (txt) {
        var json = null;
        try { json = txt ? JSON.parse(txt) : null; } catch (e) { json = null; }
        if (!res.ok) {
          var err = new Error((json && (json.message || json.error)) || 'HTTP ' + res.status);
          err.status = res.status;
          throw err;
        }
        return json;
      });
    });
  }

  function sbHeaders(extra) {
    var h = {
      apikey: SUPABASE_KEY,
      Authorization: 'Bearer ' + SUPABASE_KEY,
      'Content-Type': 'application/json',
    };
    if (extra) {
      Object.keys(extra).forEach(function (k) { h[k] = extra[k]; });
    }
    return h;
  }

  function sbFetch(path, opts) {
    var o = opts || {};
    return fetch(SUPABASE_URL + '/rest/v1/' + path, {
      method: o.method || 'GET',
      headers: sbHeaders(o.headers),
      body: o.body !== undefined ? JSON.stringify(o.body) : undefined,
    }).then(function (res) {
      return res.text().then(function (txt) {
        var json = null;
        try { json = txt ? JSON.parse(txt) : null; } catch (e) { json = null; }
        if (!res.ok) {
          var err = new Error((json && (json.message || json.error)) || 'HTTP ' + res.status);
          err.status = res.status;
          err.code = json && json.code;
          throw err;
        }
        return json;
      });
    });
  }

  function isMissingTable(err) {
    if (!err) return false;
    var msg = String(err.message || '').toLowerCase();
    return err.code === '42P01' || err.code === 'PGRST205' || err.status === 404 ||
      msg.indexOf('does not exist') !== -1 || msg.indexOf('could not find') !== -1;
  }

  function escLike(s) { return String(s || '').replace(/[\\%_]/g, '\\$&'); }

  function normalizePhone(v) {
    var d = String(v || '').replace(/\D/g, '');
    return d.length >= 9 ? d.slice(-9) : d;
  }

  function isGeneralAdmin(role, dept) {
    if (String(role || '').toLowerCase() !== 'super_admin') return false;
    var d = String(dept || '').trim().toLowerCase();
    return d === 'general' || d === 'all';
  }

  function normalizeCode(input) {
    return String(input || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  function sha256Hex(text) {
    var enc = new TextEncoder().encode(text);
    return crypto.subtle.digest('SHA-256', enc).then(function (buf) {
      return Array.from(new Uint8Array(buf)).map(function (b) {
        return b.toString(16).padStart(2, '0');
      }).join('');
    });
  }

  function hashRecoveryCode(gid, rawCode) {
    return sha256Hex('gss-ga-recovery:' + String(gid || '').trim().toLowerCase() + ':' + normalizeCode(rawCode));
  }

  function genTempPassword() {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    var buf = new Uint32Array(4);
    crypto.getRandomValues(buf);
    var suffix = '';
    for (var i = 0; i < 4; i++) suffix += chars[buf[i] % chars.length];
    return 'Gss@' + suffix + String(1000 + (buf[0] % 9000));
  }

  function readJsonLS(key) {
    try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'className') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'style' && typeof attrs[k] === 'object') Object.assign(node.style, attrs[k]);
        else if (k.indexOf('on') === 0 && typeof attrs[k] === 'function') node.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
        else if (attrs[k] !== false && attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k] === true ? '' : String(attrs[k]));
      });
    }
    if (children) {
      children.forEach(function (ch) {
        if (ch === null || ch === undefined || ch === false) return;
        node.appendChild(typeof ch === 'string' ? document.createTextNode(ch) : ch);
      });
    }
    return node;
  }

  function showToast(msg, type) {
    var color = type === 'error' ? '#be123c' : type === 'info' ? '#1d4ed8' : '#047857';
    var toast = el('div', {
      text: msg,
      style: {
        position: 'fixed', top: '18px', right: '18px', zIndex: '99999', maxWidth: '340px',
        background: color, color: '#fff', padding: '12px 16px', borderRadius: '12px',
        fontSize: '13px', fontWeight: '600', boxShadow: '0 10px 25px rgba(0,0,0,0.28)',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      },
    });
    document.body.appendChild(toast);
    setTimeout(function () { if (toast.parentNode) toast.parentNode.removeChild(toast); }, 3600);
  }

  function findAccount(gid) {
    var tables = [
      { role: 'super_admin', table: 'super_admin', idCol: 'super_admin_g_id', emailCol: 'biz_mail', nameCol: 'super_admin_name' },
      { role: 'admin', table: 'admins', idCol: 'admin_g_id', emailCol: 'email', nameCol: 'admin_name' },
      { role: 'qat', table: 'qats', idCol: 'qat_g_id', emailCol: 'email', nameCol: 'name' },
    ];
    var i = 0;
    function next() {
      if (i >= tables.length) return Promise.resolve(null);
      var t = tables[i++];
      var cols = t.idCol + ',' + t.emailCol + ',' + t.nameCol + ',user_name,department,contact' + (t.role === 'qat' ? ',registered_via_admin' : '');
      var q = t.table + '?select=' + encodeURIComponent(cols) + '&' + encodeURIComponent(t.idCol) + '=ilike.' + encodeURIComponent(escLike(gid)) + '&limit=1';
      return sbFetch(q).then(function (rows) {
        if (rows && rows.length > 0) return { meta: t, row: rows[0] };
        return next();
      });
    }
    return next();
  }

  function patchLoginModal() {
    var modal = document.getElementById('login-modal');
    if (!modal || modal.dataset.gssFpPatched === '1') return;
    var form = modal.querySelector('#login-form') || modal.querySelector('form');
    if (!form) return;
    modal.dataset.gssFpPatched = '1';

    var cur = form.nextElementSibling;
    while (cur) {
      var nxt = cur.nextElementSibling;
      var txt = (cur.textContent || '').toLowerCase();
      var isClose = cur.id === 'close-login-modal' ||
        cur.getAttribute('aria-label') === 'Close login modal' ||
        (cur.tagName === 'BUTTON' && (cur.textContent || '').trim() === '×');
      if (!isClose && (txt.indexOf('create an account') !== -1 || txt.indexOf('new qat') !== -1 ||
          txt.indexOf('continue with google') !== -1 || txt.trim() === 'or')) {
        cur.remove();
      }
      cur = nxt;
    }

    form.insertAdjacentElement('afterend', el('div', { style: { marginTop: '14px', textAlign: 'center' } }, [
      el('button', {
        type: 'button', id: 'gss-forgot-password-btn', text: 'Forgot Password?',
        style: { background: 'transparent', border: 'none', color: '#3b82f6', fontSize: '12px', fontWeight: '600', cursor: 'pointer' },
        onClick: function () {
          modal.classList.add('hidden');
          modal.style.display = 'none';
          openForgotModal();
        },
      }),
    ]));

    var loginBtn = document.getElementById('login-btn');
    if (loginBtn) {
      loginBtn.addEventListener('click', function () {
        modal.style.display = '';
        modal.classList.remove('hidden');
      });
    }
  }

  function makeInput(type, placeholder, extraStyle) {
    return el('input', {
      type: type, placeholder: placeholder, required: true,
      style: Object.assign({
        width: '100%', boxSizing: 'border-box', padding: '10px 12px', fontSize: '13px',
        borderRadius: '10px', border: '1px solid rgba(255,255,255,0.22)',
        background: 'rgba(15,23,42,0.55)', color: '#fff', outline: 'none',
      }, extraStyle || {}),
    });
  }

  function makeLabel(text) {
    return el('label', {
      text: text,
      style: {
        display: 'block', fontSize: '11px', fontWeight: '700', letterSpacing: '0.05em',
        textTransform: 'uppercase', color: 'rgba(255,255,255,0.75)', marginBottom: '5px',
      },
    });
  }

  function openForgotModal() {
    var existing = document.getElementById('gss-fp-modal');
    if (existing) existing.remove();

    var state = { tab: 'verify', step: 'verify', verified: null, busy: false, err: '' };

    var overlay = el('div', {
      id: 'gss-fp-modal', role: 'dialog', 'aria-modal': 'true',
      style: {
        position: 'fixed', inset: '0', background: 'rgba(0,0,0,0.58)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: '99990',
        padding: '16px', fontFamily: 'system-ui, -apple-system, sans-serif',
      },
    });
    var card = el('div', {
      style: {
        position: 'relative', width: '100%', maxWidth: '390px', borderRadius: '24px', padding: '28px',
        background: 'rgba(15,23,42,0.92)', border: '1px solid rgba(255,255,255,0.16)',
        boxShadow: '0 24px 60px rgba(0,0,0,0.55)', color: '#fff',
      },
    });
    var body = el('div');

    function closeAndBack(prefillGid) {
      overlay.remove();
      var loginModal = document.getElementById('login-modal');
      if (loginModal) {
        loginModal.style.display = '';
        loginModal.classList.remove('hidden');
        if (prefillGid) {
          var idInput = loginModal.querySelector('#login-username') || loginModal.querySelector('input[type="text"]');
          if (idInput) idInput.value = prefillGid;
        }
      }
    }

    function setErr(msg) { state.err = msg || ''; render(); }

    function render() {
      while (body.firstChild) body.removeChild(body.firstChild);

      body.appendChild(el('div', { style: { textAlign: 'center', marginBottom: '14px' } }, [
        el('h3', { text: 'Forgot Password?', style: { margin: '0', fontSize: '20px', fontWeight: '700' } }),
        el('p', { text: 'ඔබගේ ගිණුම තහවුරු කර නව මුරපදයක් සකසා ගන්න.', style: { margin: '6px 0 0', fontSize: '12px', color: 'rgba(255,255,255,0.72)' } }),
      ]));

      if (state.step === 'verify') {
        body.appendChild(el('div', {
          style: {
            display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', padding: '4px',
            borderRadius: '12px', background: 'rgba(255,255,255,0.08)',
            border: '1px solid rgba(255,255,255,0.14)', marginBottom: '14px',
          },
        }, [
          el('button', {
            type: 'button', text: 'Verify & Reset',
            style: { padding: '7px 8px', borderRadius: '9px', border: 'none', fontSize: '12px', fontWeight: '600', cursor: 'pointer',
              background: state.tab === 'verify' ? '#2563eb' : 'transparent', color: state.tab === 'verify' ? '#fff' : 'rgba(255,255,255,0.75)' },
            onClick: function () { state.tab = 'verify'; setErr(''); },
          }),
          el('button', {
            type: 'button', text: 'Request Admin Help',
            style: { padding: '7px 8px', borderRadius: '9px', border: 'none', fontSize: '12px', fontWeight: '600', cursor: 'pointer',
              background: state.tab === 'help' ? '#2563eb' : 'transparent', color: state.tab === 'help' ? '#fff' : 'rgba(255,255,255,0.75)' },
            onClick: function () { state.tab = 'help'; setErr(''); },
          }),
        ]));
      }

      if (state.err) {
        body.appendChild(el('div', {
          text: state.err,
          style: {
            padding: '10px 12px', marginBottom: '12px', borderRadius: '10px',
            background: '#fff1f2', border: '1px solid #fecdd3', color: '#9f1239',
            fontSize: '12px', fontWeight: '600', lineHeight: '1.45',
          },
        }));
      }

      if (state.step === 'verify' && state.tab === 'verify') {
        var gidIn = makeInput('text', 'e.g. G26184');
        var emailIn = makeInput('email', 'Enter your registered email');
        var telIn = makeInput('tel', '07XXXXXXXX');
        body.appendChild(el('form', {
          style: { display: 'flex', flexDirection: 'column', gap: '12px' },
          onSubmit: function (e) {
            e.preventDefault();
            var gid = gidIn.value.trim();
            var email = emailIn.value.trim().toLowerCase();
            var phone = normalizePhone(telIn.value);
            if (!gid || !email || phone.length < 9) {
              setErr('කරුණාකර නිවැරදි G ID, Email සහ Contact අංකය ඇතුළත් කරන්න.');
              return;
            }
            state.busy = true; state.err = ''; render();
            findAccount(gid).then(function (found) {
              if (!found) {
                state.busy = false;
                setErr('ලබා දුන් විස්තර ගැලපෙන්නේ නැත. කරුණාකර G ID, Email සහ Contact අංකය නිවැරදිව පරීක්ෂා කරන්න.');
                return;
              }
              var row = found.row, m = found.meta;
              var rowEmail = String(row[m.emailCol] || '').trim().toLowerCase();
              var rowPhone = normalizePhone(row.contact || '');
              if (rowEmail !== email || rowPhone.length < 9 || rowPhone !== phone) {
                state.busy = false;
                setErr('ලබා දුන් විස්තර ගැලපෙන්නේ නැත. කරුණාකර G ID, Email සහ Contact අංකය නිවැරදිව පරීක්ෂා කරන්න.');
                return;
              }
              state.verified = {
                role: m.role, table: m.table, idCol: m.idCol,
                gid: String(row[m.idCol] || gid),
                name: String(row[m.nameCol] || row.user_name || gid),
                department: String(row.department || ''),
              };
              state.busy = false;
              if (isGeneralAdmin(m.role, row.department)) {
                state.step = 'ga_code';
                render();
              } else {
                state.tab = 'help';
                state.step = 'verify';
                setErr('ආරක්ෂාව සඳහා "Request Admin Help" tab එකෙන් ඔබගේ Trainer / Department Head / General Admin වෙත Password Reset ඉල්ලීමක් යවන්න.');
              }
            }).catch(function (err) {
              state.busy = false;
              setErr(err.message || 'Unable to verify account right now.');
            });
          },
        }, [
          el('div', null, [makeLabel('G ID'), gidIn]),
          el('div', null, [makeLabel('Registered Email'), emailIn]),
          el('div', null, [makeLabel('Contact Number'), telIn]),
          el('button', {
            type: 'submit', text: state.busy ? 'Verifying...' : 'Verify Account', disabled: state.busy,
            style: { width: '100%', padding: '11px', borderRadius: '10px', border: 'none', background: '#2563eb', color: '#fff', fontSize: '13px', fontWeight: '600', cursor: 'pointer' },
          }),
        ]));
      } else if (state.step === 'ga_code' && state.verified) {
        var codeIn = makeInput('text', 'GSS-XXXX-XXXX', {
          fontFamily: 'ui-monospace, SFMono-Regular, monospace', textTransform: 'uppercase', letterSpacing: '0.06em',
        });
        codeIn.setAttribute('autocomplete', 'off');
        body.appendChild(el('form', {
          style: { display: 'flex', flexDirection: 'column', gap: '12px' },
          onSubmit: function (e) {
            e.preventDefault();
            var rawCode = codeIn.value.trim();
            if (normalizeCode(rawCode).length < 8) {
              setErr('කරුණාකර ඔබගේ One-Time Recovery Code එක ඇතුළත් කරන්න.');
              return;
            }
            state.busy = true; state.err = ''; render();
            var cleanGid = state.verified.gid.trim();
            sbFetch('general_admin_recovery_codes?select=id,code_hash,used_at&user_gid=ilike.' + encodeURIComponent(escLike(cleanGid)))
              .then(function (rows) {
                var unused = (rows || []).filter(function (r) { return !r.used_at; });
                if (unused.length === 0) {
                  state.busy = false;
                  setErr('මෙම General Admin ගිණුමට භාවිත කළ හැකි Recovery Codes නොමැත. කරුණාකර "Request Admin Help" භාවිත කරන්න හෝ Login වූ පසු Settings හි Recovery Codes සකසා ගන්න.');
                  return;
                }
                return hashRecoveryCode(cleanGid, rawCode).then(function (expectedHash) {
                  var match = unused.find(function (r) { return r.code_hash === expectedHash; });
                  state.busy = false;
                  if (!match) {
                    setErr('මෙම Recovery Code එක වැරදියි හෝ දැනටමත් භාවිත කර ඇත. කරුණාකර වෙනත් code එකක් උත්සාහ කරන්න.');
                    return;
                  }
                  state.verified.recoveryCodeHash = expectedHash;
                  state.step = 'reset';
                  render();
                });
              })
              .catch(function (err) {
                state.busy = false;
                if (isMissingTable(err)) setErr('Recovery Codes පහසුකම තවම සකස් කර නැත. කරුණාකර Developer හරහා 1-time SQL එක run කරන්න.');
                else setErr(err.message || 'Unable to verify recovery code.');
              });
          },
        }, [
          el('div', {
            style: { padding: '10px 12px', borderRadius: '10px', background: '#fffbeb', border: '1px solid #fde68a', color: '#78350f', fontSize: '12px', lineHeight: '1.45' },
          }, [
            el('div', { text: 'General Admin Verification', style: { fontWeight: '700', marginBottom: '2px' } }),
            el('div', { text: state.verified.name + ' (' + state.verified.gid + ') ගිණුමේ ආරක්ෂාව සඳහා Settings හි සුරකින ලද ඔබගේ One-Time Recovery Code එකක් ඇතුළත් කරන්න.' }),
          ]),
          el('div', null, [makeLabel('One-Time Recovery Code'), codeIn]),
          el('button', {
            type: 'submit', text: state.busy ? 'Checking...' : 'Verify Recovery Code', disabled: state.busy,
            style: { width: '100%', padding: '11px', borderRadius: '10px', border: 'none', background: '#d97706', color: '#fff', fontSize: '13px', fontWeight: '600', cursor: 'pointer' },
          }),
          el('button', {
            type: 'button', text: 'Lost your recovery codes? Request help',
            style: { background: 'transparent', border: 'none', color: '#60a5fa', fontSize: '11px', fontWeight: '600', cursor: 'pointer', textAlign: 'center' },
            onClick: function () { state.err = ''; state.tab = 'help'; state.step = 'verify'; render(); },
          }),
        ]));
      } else if (state.step === 'reset' && state.verified) {
        var pw1 = makeInput('password', 'At least 8 characters');
        var pw2 = makeInput('password', 'Re-enter new password');
        body.appendChild(el('form', {
          style: { display: 'flex', flexDirection: 'column', gap: '12px' },
          onSubmit: function (e) {
            e.preventDefault();
            var n1 = pw1.value.trim(), n2 = pw2.value.trim();
            if (n1.length < 8) { setErr('නව මුරපදය අවම වශයෙන් අකුරු 8ක් විය යුතුය.'); return; }
            if (n1 !== n2) { setErr('මුරපද දෙක ගැලපෙන්නේ නැත (Passwords do not match).'); return; }
            state.busy = true; state.err = ''; render();

            var consumePromise = Promise.resolve(true);
            if (state.verified.role === 'super_admin' && state.verified.recoveryCodeId) {
              consumePromise = sbFetch(
                'general_admin_recovery_codes?id=eq.' + encodeURIComponent(state.verified.recoveryCodeId) + '&used_at=is.null',
                { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: { used_at: new Date().toISOString() } }
              ).then(function (updated) { return Boolean(updated && updated.length > 0); });
            }

            consumePromise.then(function (ok) {
              if (!ok) {
                state.busy = false; state.step = 'ga_code';
                setErr('මෙම Recovery Code එක දැනටමත් භාවිත කර ඇත. කරුණාකර වෙනත් code එකක් භාවිත කරන්න.');
                return;
              }
              var patchPath = state.verified.table + '?' + encodeURIComponent(state.verified.idCol) + '=eq.' + encodeURIComponent(state.verified.gid);
              return sbFetch(patchPath, { method: 'PATCH', body: { password: n1, confirm_password: n1 } }).then(function () {
                showToast('Password සාර්ථකව වෙනස් කරන ලදී! දැන් නව Password එකෙන් Login වන්න.', 'success');
                closeAndBack(state.verified.gid);
              });
            }).catch(function (err) {
              state.busy = false;
              setErr(err.message || 'Failed to update password.');
            });
          },
        }, [
          el('div', {
            text: 'Verified: ' + state.verified.name + ' (' + state.verified.gid + ')',
            style: { padding: '9px 12px', borderRadius: '10px', background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', fontSize: '12px', fontWeight: '700' },
          }),
          el('div', null, [makeLabel('New Password'), pw1]),
          el('div', null, [makeLabel('Confirm New Password'), pw2]),
          el('button', {
            type: 'submit', text: state.busy ? 'Updating...' : 'Update Password', disabled: state.busy,
            style: { width: '100%', padding: '11px', borderRadius: '10px', border: 'none', background: '#059669', color: '#fff', fontSize: '13px', fontWeight: '600', cursor: 'pointer' },
          }),
        ]));
      } else {
        var hGid = makeInput('text', 'e.g. G26184');
        var hTel = makeInput('tel', '07XXXXXXXX');
        var hNote = el('textarea', {
          rows: '2', placeholder: 'Any helpful details...',
          style: {
            width: '100%', boxSizing: 'border-box', padding: '10px 12px', fontSize: '13px', borderRadius: '10px',
            border: '1px solid rgba(255,255,255,0.22)', background: 'rgba(15,23,42,0.55)', color: '#fff', resize: 'none', outline: 'none',
          },
        });
        body.appendChild(el('form', {
          style: { display: 'flex', flexDirection: 'column', gap: '12px' },
          onSubmit: function (e) {
            e.preventDefault();
            var gid = hGid.value.trim(), contact = hTel.value.trim(), note = hNote.value.trim();
            if (!gid || !contact) { setErr('කරුණාකර ඔබගේ G ID සහ Contact අංකය ඇතුළත් කරන්න.'); return; }
            state.busy = true; state.err = ''; render();
            findAccount(gid).catch(function () { return null; }).then(function (found) {
              var role = found ? found.meta.role : 'unknown';
              var name = found ? String(found.row[found.meta.nameCol] || found.row.user_name || gid) : gid;
              var dept = found ? String(found.row.department || (role === 'super_admin' ? 'General' : 'Training')) : 'General';
              var email = found ? String(found.row[found.meta.emailCol] || '') : '';
              var targetAdmin = found && role === 'qat' ? String(found.row.registered_via_admin || '') : '';
              return sbFetch('password_reset_requests', {
                method: 'POST',
                body: { user_gid: gid, user_name: name, user_role: role, department: dept, contact: contact, email: email || null, note: note || null, target_admin_gid: targetAdmin || null, status: 'pending' },
              }).then(function () { return { saved: true, role: role, dept: dept }; })
                .catch(function () { return { saved: false, role: role, dept: dept }; });
            }).then(function (res) {
              return fetch(SUPPORT_SCRIPT_URL, {
                method: 'POST',
                body: JSON.stringify({
                  form_type: 'support_ticket', issue_type: 'Password Reset Request',
                  support_message: 'Password Reset Request\nG ID: ' + gid + '\nRole: ' + res.role + '\nDepartment: ' + res.dept + '\nContact: ' + contact + '\nNote: ' + (note || '-') + '\nSaved to Dashboard: ' + (res.saved ? 'Yes' : 'No'),
                  file_data: '', file_name: '',
                }),
              }).catch(function () {});
            }).then(function () {
              showToast('ඔබගේ Password Reset ඉල්ලීම අදාළ Trainer / Department Head / General Admin වෙත යවන ලදී!', 'success');
              closeAndBack(gid);
            });
          },
        }, [
          el('p', { text: 'Email හෝ Contact අංකය මතක නැත්නම්, ඔබගේ විස්තර Admin වෙත යවා Password Reset ඉල්ලීමක් කරන්න.', style: { margin: '0', fontSize: '12px', color: 'rgba(255,255,255,0.75)', lineHeight: '1.45' } }),
          el('div', null, [makeLabel('G ID'), hGid]),
          el('div', null, [makeLabel('Contact Number'), hTel]),
          el('div', null, [makeLabel('Note (Optional)'), hNote]),
          el('button', {
            type: 'submit', text: state.busy ? 'Sending...' : 'Send Reset Request', disabled: state.busy,
            style: { width: '100%', padding: '11px', borderRadius: '10px', border: 'none', background: '#2563eb', color: '#fff', fontSize: '13px', fontWeight: '600', cursor: 'pointer' },
          }),
        ]));
      }

      body.appendChild(el('div', { style: { marginTop: '14px', textAlign: 'center' } }, [
        el('button', {
          type: 'button', text: '← Back to Login',
          style: { background: 'transparent', border: 'none', color: '#60a5fa', fontSize: '12px', fontWeight: '600', cursor: 'pointer' },
          onClick: function () { closeAndBack(); },
        }),
      ]));
    }

    card.appendChild(el('button', {
      type: 'button', 'aria-label': 'Close forgot password modal', text: '×',
      style: { position: 'absolute', top: '12px', right: '14px', background: 'transparent', border: 'none', color: 'rgba(255,255,255,0.65)', fontSize: '22px', fontWeight: '700', cursor: 'pointer' },
      onClick: function () { overlay.remove(); },
    }));
    card.appendChild(body);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
    render();
  }

  function initRequestsPanel() {
    var isSaPage = location.pathname.indexOf('super-admin-dashboard') !== -1;
    var isAdPage = location.pathname.indexOf('admin-dashboard') !== -1;
    if (!isSaPage && !isAdPage) return;

    var user = isSaPage ? readJsonLS('currentSuperAdmin') : readJsonLS('currentAdmin');
    if (!user) return;
    var role = isSaPage ? 'super_admin' : 'admin';
    var myGid = String(user.super_admin_g_id || user.admin_g_id || user.user_name || '').trim();
    var myName = String(user.super_admin_name || user.admin_name || user.user_name || 'Admin');
    var myDept = String(user.department || (isSaPage ? 'General' : 'Training'));
    var amGeneral = isGeneralAdmin(role, myDept);

    var container = el('div', { id: 'gss-pw-reset-panel' });
    var anchor = document.querySelector('main') || document.querySelector('body > div.flex-1') || document.body;
    if (anchor.firstChild) anchor.insertBefore(container, anchor.firstChild);
    else anchor.appendChild(container);

    function openResetDialog(req, refreshFn) {
      var dlg = el('div', {
        style: { position: 'fixed', inset: '0', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: '99995', padding: '16px', fontFamily: 'system-ui, -apple-system, sans-serif' },
      });
      var box = el('div', {
        style: { width: '100%', maxWidth: '420px', borderRadius: '20px', padding: '24px', background: '#0f172a', color: '#fff', border: '1px solid rgba(255,255,255,0.18)', boxShadow: '0 20px 50px rgba(0,0,0,0.5)' },
      });
      var pwIn = el('input', {
        type: 'text', value: genTempPassword(),
        style: { flex: '1', padding: '9px 12px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.25)', background: 'rgba(255,255,255,0.08)', color: '#fff', fontFamily: 'ui-monospace, SFMono-Regular, monospace', fontSize: '13px' },
      });
      box.appendChild(el('h3', { text: 'Reset User Password', style: { margin: '0 0 6px', fontSize: '18px' } }));
      box.appendChild(el('p', { text: (req.user_name || req.user_gid) + ' (' + req.user_gid + ') • Contact: ' + (req.contact || '-'), style: { margin: '0 0 14px', fontSize: '12px', color: 'rgba(255,255,255,0.75)' } }));
      box.appendChild(el('div', { style: { display: 'flex', gap: '8px', marginBottom: '16px' } }, [
        pwIn,
        el('button', { type: 'button', text: 'New', style: { padding: '9px 12px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.1)', color: '#fff', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }, onClick: function () { pwIn.value = genTempPassword(); } }),
      ]));
      box.appendChild(el('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '8px' } }, [
        el('button', { type: 'button', text: 'Cancel', style: { padding: '9px 14px', borderRadius: '10px', border: 'none', background: 'rgba(255,255,255,0.14)', color: '#fff', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }, onClick: function () { dlg.remove(); } }),
        el('button', {
          type: 'button', text: 'Update Password',
          style: { padding: '9px 16px', borderRadius: '10px', border: 'none', background: '#059669', color: '#fff', fontSize: '12px', fontWeight: '600', cursor: 'pointer' },
          onClick: function () {
            var pwd = pwIn.value.trim();
            if (pwd.length < 8) { showToast('New password must be at least 8 characters.', 'error'); return; }
            findAccount(req.user_gid).then(function (found) {
              if (!found) throw new Error('Account not found.');
              var path = found.meta.table + '?' + encodeURIComponent(found.meta.idCol) + '=eq.' + encodeURIComponent(found.row[found.meta.idCol]);
              return sbFetch(path, { method: 'PATCH', body: { password: pwd, confirm_password: pwd } });
            }).then(function () {
              return sbFetch('password_reset_requests?id=eq.' + encodeURIComponent(req.id), {
                method: 'PATCH',
                body: { status: 'resolved', resolved_by: myGid, resolved_by_name: myName, resolved_at: new Date().toISOString() },
              });
            }).then(function () {
              var msg = 'GSS LMS Password Reset\nG ID: ' + req.user_gid + '\nNew Password: ' + pwd + '\n\nකරුණාකර මෙම මුරපදයෙන් Login වී Settings හරහා මුරපදය වෙනස් කරගන්න.';
              if (navigator.clipboard) navigator.clipboard.writeText(msg).catch(function () {});
              showToast('Password updated & copied to clipboard!', 'success');
              dlg.remove();
              refreshFn();
            }).catch(function (err) { showToast(err.message || 'Failed to update password.', 'error'); });
          },
        }),
      ]));
      dlg.appendChild(box);
      document.body.appendChild(dlg);
    }

    function load() {
      sbFetch('password_reset_requests?select=*&status=eq.pending&order=created_at.desc&limit=50')
        .then(function (all) {
          var myGidLow = myGid.toLowerCase(), myDeptLow = myDept.trim().toLowerCase();
          var scoped = (all || []).filter(function (req) {
            var rRole = String(req.user_role || '').toLowerCase();
            var rDept = String(req.department || '').trim().toLowerCase();
            var tAdm = String(req.target_admin_gid || '').trim().toLowerCase();
            if (amGeneral) return true;
            if (role === 'super_admin') return rRole !== 'super_admin' && (rDept === myDeptLow || (!rDept && rRole === 'qat'));
            if (role === 'admin') return rRole === 'qat' && (tAdm ? tAdm === myGidLow : rDept === myDeptLow);
            return false;
          });
          while (container.firstChild) container.removeChild(container.firstChild);
          if (scoped.length === 0) return;
          var section = el('section', { style: { background: '#fffbeb', border: '2px solid #fcd34d', borderRadius: '16px', padding: '20px', marginBottom: '24px', fontFamily: 'system-ui, -apple-system, sans-serif' } });
          section.appendChild(el('div', { style: { marginBottom: '12px' } }, [
            el('h2', { text: 'Password Reset Requests (' + scoped.length + ')', style: { margin: '0', fontSize: '17px', fontWeight: '700', color: '#78350f' } }),
            el('p', { text: 'Contact අංකයෙන් තහවුරු කර නව මුරපදයක් ලබා දෙන්න.', style: { margin: '4px 0 0', fontSize: '12px', color: '#92400e' } }),
          ]));
          scoped.forEach(function (req) {
            section.appendChild(el('div', {
              style: { background: '#fff', border: '1px solid #fde68a', borderRadius: '12px', padding: '12px 14px', marginBottom: '8px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' },
            }, [
              el('div', { style: { fontSize: '12px', color: '#44403c' } }, [
                el('div', { text: (req.user_name || req.user_gid) + ' (' + req.user_gid + ') • ' + (req.department || ''), style: { fontWeight: '700', fontSize: '13px', color: '#1c1917' } }),
                el('div', { text: 'Contact: ' + (req.contact || '-') + (req.note ? ' • Note: ' + req.note : '') }),
              ]),
              el('div', { style: { display: 'flex', gap: '8px' } }, [
                el('button', { type: 'button', text: 'Reset Password', style: { padding: '7px 14px', borderRadius: '10px', border: 'none', background: '#059669', color: '#fff', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }, onClick: function () { openResetDialog(req, load); } }),
                el('button', { type: 'button', text: 'Reject', style: { padding: '7px 12px', borderRadius: '10px', border: '1px solid #fecdd3', background: '#fff1f2', color: '#be123c', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }, onClick: function () {
                  sbFetch('password_reset_requests?id=eq.' + encodeURIComponent(req.id), {
                    method: 'PATCH', body: { status: 'rejected', resolved_by: myGid, resolved_by_name: myName, resolved_at: new Date().toISOString() },
                  }).then(function () { showToast('Request rejected.', 'info'); load(); }).catch(function () {});
                } }),
              ]),
            ]));
          });
          container.appendChild(section);
        }).catch(function () {});
    }

    load();
    setInterval(load, 15000);
  }

  function boot() { patchLoginModal(); initRequestsPanel(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
