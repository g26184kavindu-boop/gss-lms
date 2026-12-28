/* GSS LMS - General Admin Personal Recovery Codes (for setting.html) */
(function () {
  'use strict';
  if (window.__GSS_GA_RECOVERY__) return;
  window.__GSS_GA_RECOVERY__ = true;

  var SUPABASE_URL = 'https://vdglyvehezapesbrovqp.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_t0AeLmN1tQkQLaH5s968eA_KSeFdTGl';
  var CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  function readGeneralAdmin() {
    try {
      var raw = localStorage.getItem('currentSuperAdmin');
      if (!raw) return null;
      var sa = JSON.parse(raw);
      if (!sa || sa.bootstrap === true) return null;
      var dept = String(sa.department || '').trim().toLowerCase();
      if (dept !== 'general' && dept !== 'all') return null;
      var gid = String(sa.super_admin_g_id || sa.user_name || '').trim();
      return gid ? { gid: gid, name: String(sa.super_admin_name || gid) } : null;
    } catch (e) { return null; }
  }

  var ga = readGeneralAdmin();
  if (!ga) return; // General Admin ට පමණක් පෙනේ

  function sbFetch(path, opts) {
    var o = opts || {};
    var headers = Object.assign({ apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY, 'Content-Type': 'application/json' }, o.headers || {});
    return fetch(SUPABASE_URL + '/rest/v1/' + path, {
      method: o.method || 'GET', headers: headers,
      body: o.body !== undefined ? JSON.stringify(o.body) : undefined,
    }).then(function (res) {
      return res.text().then(function (txt) {
        var json = null;
        try { json = txt ? JSON.parse(txt) : null; } catch (e) { json = null; }
        if (!res.ok) {
          var err = new Error((json && (json.message || json.error)) || 'HTTP ' + res.status);
          err.status = res.status; err.code = json && json.code;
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
  function normalizeCode(input) { return String(input || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }

  function hashRecoveryCode(gid, rawCode) {
    var str = 'gss-ga-recovery:' + gid.trim().toLowerCase() + ':' + normalizeCode(rawCode);
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(str)).then(function (buf) {
      return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    });
  }

  function generateCodes(count) {
    var out = [], seen = {};
    while (out.length < count) {
      var buf = new Uint32Array(8);
      crypto.getRandomValues(buf);
      var body = '';
      for (var i = 0; i < 8; i++) body += CODE_ALPHABET[buf[i] % CODE_ALPHABET.length];
      var code = 'GSS-' + body.slice(0, 4) + '-' + body.slice(4, 8);
      if (!seen[code]) { seen[code] = true; out.push(code); }
    }
    return out;
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'text') node.textContent = attrs[k];
        else if (k === 'style') Object.assign(node.style, attrs[k]);
        else if (k.indexOf('on') === 0 && typeof attrs[k] === 'function') node.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
        else if (attrs[k] !== false && attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k] === true ? '' : String(attrs[k]));
      });
    }
    if (children) children.forEach(function (ch) { if (ch) node.appendChild(typeof ch === 'string' ? document.createTextNode(ch) : ch); });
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
    setTimeout(function () { if (toast.parentNode) toast.parentNode.removeChild(toast); }, 3400);
  }

  function mount() {
    if (document.getElementById('gss-ga-recovery-card')) return;
    var state = { tableMissing: false, total: 0, unused: 0, codes: null, busy: false, confirming: false };

    var card = el('section', {
      id: 'gss-ga-recovery-card',
      style: {
        maxWidth: '36rem', margin: '0 auto 2rem', background: '#fffbeb',
        border: '2px solid #fde68a', borderRadius: '14px', padding: '24px',
        fontFamily: 'system-ui, -apple-system, sans-serif', boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
      },
    });

    function loadStatus() {
      sbFetch('general_admin_recovery_codes?select=id,used_at,created_at&user_gid=ilike.' + encodeURIComponent(escLike(ga.gid)))
        .then(function (rows) {
          state.tableMissing = false;
          var arr = rows || [];
          state.total = arr.length;
          state.unused = arr.filter(function (r) { return !r.used_at; }).length;
          render();
        })
        .catch(function (err) {
          if (isMissingTable(err)) state.tableMissing = true;
          render();
        });
    }

    function doGenerate() {
      state.busy = true; state.confirming = false; render();
      var fresh = generateCodes(6);
      Promise.all(fresh.map(function (c) { return hashRecoveryCode(ga.gid, c); }))
        .then(function (hashes) {
          return sbFetch('general_admin_recovery_codes?user_gid=ilike.' + encodeURIComponent(escLike(ga.gid)), { method: 'DELETE' })
            .then(function () { return hashes; });
        })
        .then(function (hashes) {
          return sbFetch('general_admin_recovery_codes', {
            method: 'POST',
            body: hashes.map(function (h) { return { user_gid: ga.gid, code_hash: h, used_at: null }; }),
          });
        })
        .then(function () {
          state.codes = fresh; state.busy = false;
          showToast('Personal Recovery Codes 6ක් සාර්ථකව සෑදුවා!', 'success');
          loadStatus();
        })
        .catch(function (err) {
          state.busy = false;
          if (isMissingTable(err)) {
            state.tableMissing = true;
            showToast('general_admin_recovery_codes SQL table එක තවම සකස් කර නැත.', 'info');
          } else showToast(err.message || 'Failed to generate recovery codes.', 'error');
          render();
        });
    }

    function render() {
      while (card.firstChild) card.removeChild(card.firstChild);

      card.appendChild(el('div', { style: { marginBottom: '14px' } }, [
        el('h2', { text: 'Personal Recovery Codes (General Admin Only)', style: { margin: '0', fontSize: '13px', fontWeight: '800', letterSpacing: '0.05em', textTransform: 'uppercase', color: '#451a03' } }),
        el('p', { text: 'Password අමතක වුවහොත් Developer ව සම්බන්ධ නොකර, Login → Forgot Password? හරහා තනියම reset කරගැනීමට මෙම one-time codes 6ක් භාවිත කළ හැක.', style: { margin: '6px 0 0', fontSize: '12px', color: '#78350f', lineHeight: '1.45' } }),
      ]));

      if (state.tableMissing) {
        card.appendChild(el('div', {
          text: 'මෙම පහසුකම සක්‍රිය කිරීමට Developer විසින් general_admin_recovery_codes SQL table එක එක් වරක් Supabase හි run කළ යුතුය.',
          style: { padding: '12px', borderRadius: '10px', background: '#fff', border: '1px solid #fcd34d', fontSize: '12px', color: '#78350f' },
        }));
        return;
      }

      card.appendChild(el('div', {
        style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '12px 14px', background: '#fff', border: '1px solid #fde68a', borderRadius: '10px', fontSize: '12px' },
      }, [
        el('div', null, [
          el('span', { text: 'Available Unused Codes: ', style: { color: '#57534e' } }),
          el('strong', { text: state.unused + ' / ' + state.total, style: { color: state.unused > 0 ? '#047857' : '#be123c' } }),
        ]),
        el('button', {
          type: 'button',
          text: state.busy ? 'Generating...' : (state.total > 0 ? 'Regenerate Codes' : 'Generate Recovery Codes'),
          disabled: state.busy,
          style: { padding: '8px 14px', borderRadius: '9px', border: 'none', background: '#d97706', color: '#fff', fontSize: '12px', fontWeight: '600', cursor: 'pointer' },
          onClick: function () { if (state.total > 0) { state.confirming = true; render(); } else doGenerate(); },
        }),
      ]));

      if (state.confirming) {
        card.appendChild(el('div', {
          style: { marginTop: '12px', padding: '12px', borderRadius: '10px', background: '#fff1f2', border: '1px solid #fecdd3', fontSize: '12px', color: '#881337' },
        }, [
          el('div', { text: 'අලුත් Recovery Codes සෑදුවහොත් පැරණි codes සියල්ලම අවලංගු වේ. ඉදිරියට යාමට සහතිකද?', style: { marginBottom: '8px', fontWeight: '600' } }),
          el('div', { style: { display: 'flex', gap: '8px' } }, [
            el('button', { type: 'button', text: 'Yes, Generate New Codes', style: { padding: '6px 12px', borderRadius: '8px', border: 'none', background: '#be123c', color: '#fff', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }, onClick: doGenerate }),
            el('button', { type: 'button', text: 'Cancel', style: { padding: '6px 12px', borderRadius: '8px', border: 'none', background: '#e7e5e4', color: '#292524', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }, onClick: function () { state.confirming = false; render(); } }),
          ]),
        ]));
      }

      if (state.codes) {
        var grid = el('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', margin: '10px 0' } });
        state.codes.forEach(function (c) {
          grid.appendChild(el('div', {
            text: c,
            style: { padding: '8px', background: '#fafaf9', border: '1px solid #e7e5e4', borderRadius: '8px', fontFamily: 'ui-monospace, SFMono-Regular, monospace', fontSize: '13px', fontWeight: '700', textAlign: 'center', color: '#1c1917' },
          }));
        });
        card.appendChild(el('div', { style: { marginTop: '14px', padding: '14px', background: '#fff', border: '2px solid #6ee7b7', borderRadius: '12px' } }, [
          el('p', { text: 'මේ codes නැවත පෙන්වන්නේ නැත! දැන්ම Copy හෝ Download කර ආරක්ෂිත පෞද්ගලික තැනක සුරකින්න.', style: { margin: '0', fontSize: '12px', fontWeight: '600', color: '#065f46' } }),
          grid,
          el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px' } }, [
            el('button', { type: 'button', text: 'Copy All', style: { padding: '7px 12px', borderRadius: '8px', border: 'none', background: '#2563eb', color: '#fff', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }, onClick: function () {
              if (navigator.clipboard) navigator.clipboard.writeText('GSS LMS - General Admin Recovery Codes (' + ga.gid + ')\n\n' + state.codes.join('\n')).then(function () { showToast('Copied!', 'success'); });
            } }),
            el('button', { type: 'button', text: 'Download (.txt)', style: { padding: '7px 12px', borderRadius: '8px', border: 'none', background: '#059669', color: '#fff', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }, onClick: function () {
              var txt = ['GSS LMS - General Admin Personal Recovery Codes', 'G ID: ' + ga.gid, 'Generated: ' + new Date().toLocaleString(), ''].concat(state.codes.map(function (c, i) { return (i + 1) + '. ' + c; })).join('\n');
              var url = URL.createObjectURL(new Blob([txt], { type: 'text/plain;charset=utf-8' }));
              var a = document.createElement('a'); a.href = url; a.download = 'GSS-General-Admin-Recovery-Codes-' + ga.gid + '.txt';
              document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
            } }),
            el('button', { type: 'button', text: 'I Saved Them', style: { padding: '7px 12px', borderRadius: '8px', border: 'none', background: '#e7e5e4', color: '#292524', fontSize: '12px', fontWeight: '600', cursor: 'pointer', marginLeft: 'auto' }, onClick: function () { state.codes = null; render(); } }),
          ]),
        ]));
      }
    }

    var mainEl = document.querySelector('main');
    if (mainEl && mainEl.parentNode) mainEl.insertAdjacentElement('afterend', card);
    else document.body.appendChild(card);
    loadStatus();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
