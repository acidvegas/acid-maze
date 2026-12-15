// acid-maze - Developed by acidvegas in JavaScript (https://github.com/acidvegas)
// static/input.js

/* acid-maze - keyboard and floating touch joystick input with a sticky direction buffer */

const Input = (function () {
	'use strict';

	const KEYS = {
		ArrowUp: 1, KeyW: 1, ArrowLeft: 2, KeyA: 2, ArrowDown: 3, KeyS: 3, ArrowRight: 4, KeyD: 4
	};
	let dir = 0;
	const handlers = {};
	const queue = [];

	function emit(name, arg) {
		(handlers[name] || []).forEach(function (fn) { fn(arg); });
	}

	function on(name, fn) {
		(handlers[name] = handlers[name] || []).push(fn);
	}

	function press(d) {
		dir = d;
		queue.push(d);
		emit('dir', d);
	}

	/* floating joystick: wherever a thumb lands becomes the stick's center, sliding past a small dead zone steers,
	   and the center trails the thumb so it can roll straight into a new direction. A quick flick works as a swipe,
	   and a tap on the screen starts the game */
	function initStick(area, screen, ring) {
		const DEAD = 10, REACH = 34;
		let id = null, cx = 0, cy = 0, held = 0, moved = false, onScreen = false;
		const place = function (kx, ky) {
			ring.style.transform = 'translate(' + cx + 'px,' + cy + 'px)';
			ring.firstElementChild.style.transform = 'translate(' + kx + 'px,' + ky + 'px)';
		};
		area.addEventListener('touchstart', function (e) {
			if (id !== null || e.target.closest('button, a, input, select, .table-wrap, .boards, .account-menu')) return;
			const t = e.changedTouches[0];
			id = t.identifier;
			cx = t.clientX;
			cy = t.clientY;
			held = 0;
			moved = false;
			onScreen = screen.contains(e.target);
			place(0, 0);
			ring.hidden = false;
		}, { passive: true });
		area.addEventListener('touchmove', function (e) {
			const t = Array.prototype.find.call(e.changedTouches, function (c) { return c.identifier === id; });
			if (!t) return;
			e.preventDefault();
			let dx = t.clientX - cx, dy = t.clientY - cy;
			const len = Math.hypot(dx, dy);
			if (len > REACH) { cx += dx * (1 - REACH / len); cy += dy * (1 - REACH / len); dx = t.clientX - cx; dy = t.clientY - cy; }
			place(dx, dy);
			if (len < DEAD) return;
			moved = true;
			const ax = Math.abs(dx), ay = Math.abs(dy);
			if (held && Math.max(ax, ay) < Math.min(ax, ay) * 1.25) return; // near a diagonal keep the current direction
			const d = ax > ay ? (dx < 0 ? 2 : 4) : (dy < 0 ? 1 : 3);
			if (d !== held) { held = d; press(d); }
		}, { passive: false });
		const end = function (e) {
			if (!Array.prototype.some.call(e.changedTouches, function (c) { return c.identifier === id; })) return;
			id = null;
			ring.hidden = true;
			if (e.type === 'touchend' && onScreen && !moved) { e.preventDefault(); emit('tap'); }
		};
		area.addEventListener('touchend', end);
		area.addEventListener('touchcancel', end);
		area.addEventListener('contextmenu', function (e) { e.preventDefault(); });
		document.addEventListener('touchmove', function (e) { // no page pan or bounce, the score list still scrolls
			if (!e.target.closest('.table-wrap, .account-menu')) e.preventDefault();
		}, { passive: false });
	}

	function init(screen) {
		window.addEventListener('keydown', function (e) {
			if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
			if (KEYS[e.code]) {
				e.preventDefault();
				if (!e.repeat) press(KEYS[e.code]);
				return;
			}
			if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); emit('start'); }
			else if (e.code === 'KeyC' || e.code === 'Digit5') emit('coin');
			else if (e.code === 'KeyM') emit('mute');
			else if (e.code === 'KeyV') emit('crt');
			else if (e.code === 'KeyP') emit('pause');
			else if (e.code === 'Escape') emit('menu');
			else if (e.code === 'Backspace') { e.preventDefault(); emit('erase'); }
			else if (/^Key[A-Z]$|^Digit[0-9]$/.test(e.code)) emit('char', e.code.slice(-1));
		});
		initStick(document.querySelector('.room'), screen, document.getElementById('thumbstick'));
		const remote = new URLSearchParams(location.search).get('remote'); // TV remote mode, ?remote=1 turns it on and ?remote=0 off, remembered in this browser
		if (remote !== null) localStorage.setItem('acid-maze-remote', remote);
		if (localStorage.getItem('acid-maze-remote') === '1') { // An air mouse click anywhere off the buttons works like a tap on the screen
			document.addEventListener('click', function (e) {
				if (!e.target.closest('button, a, input, select, .table-wrap, .boards, .account-menu')) emit('tap');
			});
		}
		document.querySelectorAll('[data-act]').forEach(function (b) {
			b.addEventListener('click', function (e) { e.preventDefault(); b.blur(); emit(b.dataset.act); });
		});
	}

	return {
		current: function () { return dir; },
		drain: function () { return queue.splice(0, queue.length); },
		init: init, on: on, press: press,
		reset: function () { dir = 0; queue.length = 0; }
	};
})();
