// acid-maze - Developed by acidvegas in JavaScript (https://github.com/acidvegas)
// static/page.js

/* acid-maze - page chrome: fits the cabinet to the viewport, picks the touch layout, and the arcade account button */

const Page = (function () {
	'use strict';

	const ARCADE = document.body.dataset.arcade || ''; // acid-arcade-db public site, empty in standalone mode
	const coarse = window.matchMedia('(hover: none) and (pointer: coarse)');
	const $ = function (id) { return document.getElementById(id); };
	let token = store('maze_auth') || '', me = null, ssoTried = false, ready = Promise.resolve();

	function store(key, value) {
		try {
			if (value === undefined) return localStorage.getItem(key);
			if (value === null) localStorage.removeItem(key);
			else localStorage.setItem(key, value);
		} catch (e) { /* storage blocked */ }
		return null;
	}

	/* ---------- layout ---------- */

	function fit() {
		const b = document.body, W = window.innerWidth, H = window.innerHeight;
		const touch = coarse.matches || W <= 640;
		b.classList.toggle('touch', touch);
		b.classList.toggle('land', touch && W > H && H < 600);
		b.classList.toggle('side-boards', !touch && W >= 960);
		const room = document.querySelector('.room'), cab = document.querySelector('.cabinet'), wrap = $('screen-wrap');
		const cs = getComputedStyle(room);
		let availW = room.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
		const availH = room.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
		if (b.classList.contains('side-boards')) availW -= $('boards').offsetWidth + parseFloat(cs.columnGap || 0);
		let w = Math.floor(Math.min(availW, availH * 7 / 9));
		for (let i = 0; i < 5; i++) {
			wrap.style.width = w + 'px';
			const r = cab.getBoundingClientRect();
			const over = Math.max((r.height - availH) * 7 / 9, r.width - availW);
			if (over <= 0) break;
			w = Math.floor(w - over - 1);
		}
		const k = w / 224;
		if (k >= 2 && Math.floor(k) / k >= 0.9) w = Math.floor(k) * 224; // whole pixel scaling when it costs little
		wrap.style.width = Math.max(120, w) + 'px';
		Render.resize();
	}

	/* ---------- arcade account ---------- */

	function call(path, post) {
		return fetch(path, { method: post ? 'POST' : 'GET', headers: { 'X-Auth-Token': token } }).then(function (r) {
			return r.json().catch(function () { return {}; }).then(function (data) { return { ok: r.ok, status: r.status, data: data }; });
		});
	}

	function loadMe() {
		if (!ARCADE) return Promise.resolve();
		let chain = Promise.resolve();
		if (!token && !ssoTried) { // signed in on another site of this domain? swap the shared cookie for a session here
			ssoTried = true;
			chain = call('/auth/sso').then(function (r) { if (r.ok && r.data.token) { token = r.data.token; store('maze_auth', token); } });
		}
		return chain.then(function () {
			if (!token) { me = null; return null; }
			return call('/auth/me').then(function (r) {
				if (!r.ok) return null; // keep the token through a 503
				me = r.data.user || null;
				if (!me) {
					token = '';
					store('maze_auth', null);
					if (!ssoTried) return loadMe();
				}
				return null;
			});
		}).catch(function () { return null; }).then(render);
	}

	function logout() {
		call('/auth/logout', true).catch(function () { return null; });
		token = '';
		me = null;
		store('maze_auth', null);
		$('account-menu').hidden = true;
		render();
	}

	function render() {
		$('arcade-link').hidden = !ARCADE;
		$('account-signin').hidden = !ARCADE || !!me;
		$('account-chip').hidden = !me;
		$('board-legend').hidden = !ARCADE;
		if (!ARCADE) return;
		$('arcade-link').href = ARCADE;
		$('account-signin').href = ARCADE + '/account';
		$('account-signin').target = '_blank';
		$('account-settings').href = ARCADE + '/account';
		if (me) {
			$('account-avatar').src = ARCADE + '/avatar/' + me.user_id;
			$('account-name').textContent = me.username;
			$('account-menu-name').textContent = me.username;
		} else $('account-menu').hidden = true;
	}

	function init() {
		fit();
		window.addEventListener('resize', fit);
		window.addEventListener('orientationchange', function () { setTimeout(fit, 250); });
		coarse.addEventListener('change', fit);
		render();
		if (!ARCADE) return;
		$('account-chip').addEventListener('click', function (e) { e.stopPropagation(); $('account-menu').hidden = !$('account-menu').hidden; });
		$('account-logout').addEventListener('click', logout);
		document.addEventListener('click', function (e) { if (!$('account-menu').hidden && !$('account-menu').contains(e.target)) $('account-menu').hidden = true; });
		document.addEventListener('visibilitychange', function () { // back from signing in on the arcade in another tab
			if (document.visibilityState === 'visible' && !me) { ssoTried = false; loadMe(); }
		});
		setInterval(function () { if (me && document.visibilityState === 'visible') loadMe(); }, 30000); // keeps a signed in player online on the arcade
		ready = loadMe();
	}

	return {
		arcade: ARCADE, fit: fit, init: init,
		ready: function () { return ready; }, // the first sign-in check, so a run started right away still counts for the account
		token: function () { return token; },
		touch: function () { return document.body.classList.contains('touch'); },
		user: function () { return me; }
	};
})();
