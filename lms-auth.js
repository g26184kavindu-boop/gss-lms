/* ==========================================================================
   lms-auth.js : Secure server-side login via Supabase RPC (lms_sign_in).
   Load order (index.html): supabase-js CDN -> lms-core.js -> lms-auth.js -> login.js
   ========================================================================== */
(function () {
    'use strict';

    const KEYS = { super_admin: 'currentSuperAdmin', admin: 'currentAdmin', qat: 'currentQat' };

    function stripSecrets(obj) {
        if (!obj || typeof obj !== 'object') return obj;
        const clean = Object.assign({}, obj);
        delete clean.password;
        delete clean.confirm_password;
        delete clean.password_hash;
        return clean;
    }

    function remember(role, userData, sessionToken) {
        Object.values(KEYS).forEach(k => localStorage.removeItem(k));
        localStorage.setItem(KEYS[role], JSON.stringify(stripSecrets(userData)));
        localStorage.setItem('currentLmsUserRole', role);
        if (sessionToken) localStorage.setItem('lms_session_token', String(sessionToken));
        sessionStorage.setItem('lms_online_since', String(Date.now()));
    }

    async function signIn(identifier, password) {
        const id = String(identifier || '').trim();
        const pwd = String(password || '').trim();
        if (!id || !pwd) throw new Error('Username සහ password ඇතුල් කරන්න.');

        const { data, error } = await LMS.db.rpc('lms_sign_in', {
            p_identifier: id,
            p_password: pwd
        });
        if (error) throw new Error(error.message || 'Invalid username/email or password.');
        if (!data || !data.role || !data.user || !data.session_token) {
            throw new Error('Invalid username/email or password.');
        }
        const safeUser = stripSecrets(data.user);
        remember(data.role, safeUser, data.session_token);
        return { role: data.role, user: safeUser };
    }

    window.addEventListener('pageshow', e => { if (e.persisted) window.location.reload(); });
    Object.assign(window.LMS, { signIn });
})();
