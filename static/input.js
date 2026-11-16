// acid-maze - Developed by acidvegas in JavaScript (https://github.com/acidvegas)
// static/input.js

/* acid-maze - keyboard, swipe and on-screen d-pad input with a sticky direction buffer */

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
			else if (e.code === 'Escape') emit('back');
			else if (e.code === 'Backspace') { e.preventDefault(); emit('erase'); }
			else if (/^Key[A-Z]$|^Digit[0-9]$/.test(e.code)) emit('char', e.code.slice(-1));
		});
		let sx = 0, sy = 0, tracking = false;
		screen.addEventListener('touchstart', function (e) {
			const t = e.changedTouches[0];
			sx = t.clientX;
			sy = t.clientY;
			tracking = true;
		}, { passive: true });
		screen.addEventListener('touchmove', function (e) {
			if (!tracking) return;
			const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
			if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
			press(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 2 : 4) : (dy < 0 ? 1 : 3));
			sx = t.clientX;
			sy = t.clientY;
			e.preventDefault();
		}, { passive: false });
		screen.addEventListener('touchend', function (e) {
			if (!tracking) return;
			tracking = false;
			const t = e.changedTouches[0];
			if (Math.abs(t.clientX - sx) < 10 && Math.abs(t.clientY - sy) < 10) emit('tap');
		});
		document.querySelectorAll('[data-dir]').forEach(function (b) {
			b.addEventListener('pointerdown', function (e) { e.preventDefault(); press(+b.dataset.dir); });
		});
		document.querySelectorAll('[data-act]').forEach(function (b) {
			b.addEventListener('click', function (e) { e.preventDefault(); emit(b.dataset.act); });
		});
	}

	return {
		current: function () { return dir; },
		drain: function () { return queue.splice(0, queue.length); },
		init: init, on: on, press: press,
		reset: function () { dir = 0; queue.length = 0; }
	};
})();
