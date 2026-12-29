/* login.js : index.html login logic (including superman bootstrap & safe redirect handling) */
(function () {
    'use strict';

    const PENDING_STORAGE_KEY = 'pendingQatApproval';
    const $ = id => document.getElementById(id);
    const toggle = (el, show) => { if (el) el.classList.toggle('hidden', !show); };
    const isSafe = u => !!u && !/^[a-z][a-z0-9+.-]*:/i.test(u) && !u.startsWith('//');
    const rawRedirect = new URLSearchParams(location.search).get('redirect');
    let decodedRedirect = '';
    if (rawRedirect) {
        try { decodedRedirect = decodeURIComponent(rawRedirect); } catch (_) { decodedRedirect = rawRedirect; }
    }
    const cleanInput = v => String(v ?? '').replace(/[\u00A0\u200B-\u200D\uFEFF]/g, '').trim();

    function targetFor(role) {
        if (isSafe(decodedRedirect) && role === 'qat') return decodedRedirect;
        if (isSafe(decodedRedirect) && decodedRedirect.toLowerCase().includes('course-learning-flow')) return decodedRedirect;
        return LMS.HOME[role] || 'admin-dashboard.html';
    }

    function redirectIfLoggedIn() {
        const s = window.LMS && LMS.getSession && LMS.getSession();
        if (s) {
            document.documentElement.style.visibility = 'hidden';
            window.location.replace(targetFor(s.role));
            return true;
        }
        return false;
    }

    window.addEventListener('pageshow', () => { redirectIfLoggedIn(); });
    if (redirectIfLoggedIn()) return;

    $('login-btn')?.addEventListener('click', () => toggle($('login-modal'), true));
    $('close-login-modal')?.addEventListener('click', () => toggle($('login-modal'), false));
    $('signup-btn')?.addEventListener('click', () => toggle($('signup-modal'), true));
    $('close-modal')?.addEventListener('click', () => toggle($('signup-modal'), false));

    window.addEventListener('click', e => {
        if (e.target === $('login-modal')) toggle($('login-modal'), false);
        if (e.target === $('signup-modal')) toggle($('signup-modal'), false);
    });

    if (rawRedirect !== null) {
        toggle($('login-modal'), true);
        const qatLink = $('signup-qat-link');
        if (qatLink && isSafe(decodedRedirect)) {
            qatLink.href = `qat-register.html?redirect=${encodeURIComponent(rawRedirect)}`;
        }
    }

    const googleBtn = $('google-login-btn');
    if (googleBtn) {
        googleBtn.addEventListener('click', e => {
            e.preventDefault();
            alert('Please sign in using your assigned GSS Username / Email / G ID and Password.');
        });
    }

    $('login-form')?.addEventListener('submit', async e => {
        e.preventDefault();
        const btn = $('login-submit-btn') || e.target.querySelector('button[type="submit"]');
        const alertBox = $('login-inline-alert');
        const cleanId = cleanInput($('login-username')?.value);
        const cleanPassword = cleanInput($('login-password')?.value);
        if (alertBox) alertBox.classList.add('hidden');
        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Verifying...';
        }
        try {
            if (cleanId.toLowerCase() === 'superman') {
                const { data: ok, error } = await LMS.db.rpc('check_bootstrap', { p_user: 'superman', p_pass: cleanPassword });
                if (error) throw error;
                if (ok === true) {
                    sessionStorage.setItem('lms_bootstrap', JSON.stringify({ u: 'superman', p: cleanPassword }));
                    window.location.replace('super-admin-register.html');
                    return;
                }
                throw new Error('Invalid username/email or password.');
            }

            const { role } = await LMS.signIn(cleanId, cleanPassword);
            if (role === 'qat') localStorage.removeItem(PENDING_STORAGE_KEY);
            window.location.replace(targetFor(role));
        } catch (err) {
            const msg = err.message || 'Login failed.';
            const isPending = msg.toLowerCase().includes('pending') || msg.includes('අනුමත');
            if (alertBox) {
                alertBox.className = isPending
                    ? 'p-3 rounded-lg text-xs font-medium border bg-amber-50 border-amber-200 text-amber-900'
                    : 'p-3 rounded-lg text-xs font-medium border bg-rose-50 border-rose-200 text-rose-800';
                alertBox.textContent = msg;
                alertBox.classList.remove('hidden');
            } else {
                alert('Login Error: ' + msg);
            }
            if (btn) {
                btn.disabled = false;
                btn.textContent = 'Login';
            }
        }
    });
})();
