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

	/* the d-pad reads the angle from its center, so a thumb can roll between directions without lifting */
	function initPad(pad) {
		let held = 0, id = null;
		const light = function (d) { pad.querySelectorAll('[data-dir]').forEach(function (p) { p.classList.toggle('on', +p.dataset.dir === d); }); };
		const read = function (e) {
			const r = pad.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
			if (Math.max(Math.abs(dx), Math.abs(dy)) < r.width * 0.1) return;
			const d = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 2 : 4) : (dy < 0 ? 1 : 3);
			if (d !== held) { held = d; light(d); press(d); }
		};
		pad.addEventListener('pointerdown', function (e) {
			e.preventDefault();
			id = e.pointerId;
			held = 0;
			try { pad.setPointerCapture(id); } catch (err) { /* pointer already gone */ }
			read(e);
		});
		pad.addEventListener('pointermove', function (e) { if (e.pointerId === id) read(e); });
		const up = function (e) { if (e.pointerId === id) { id = null; held = 0; light(0); } };
		pad.addEventListener('pointerup', up);
		pad.addEventListener('pointercancel', up);
	}

	/* swipe anywhere on the cabinet outside the buttons, tap on the screen to start */
	function initSwipe(area, screen) {
		let sx = 0, sy = 0, tracking = false, onScreen = false;
		area.addEventListener('touchstart', function (e) {
			if (e.target.closest('button, a, .dpad')) return;
			const t = e.changedTouches[0];
			sx = t.clientX;
			sy = t.clientY;
			tracking = true;
			onScreen = screen.contains(e.target);
		}, { passive: true });
		area.addEventListener('touchmove', function (e) {
			if (!tracking) return;
			e.preventDefault();
			const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
			if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
			press(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 2 : 4) : (dy < 0 ? 1 : 3));
			sx = t.clientX;
			sy = t.clientY;
			onScreen = false;
		}, { passive: false });
		area.addEventListener('touchend', function (e) {
			if (!tracking) return;
			tracking = false;
			const t = e.changedTouches[0];
			if (onScreen && Math.abs(t.clientX - sx) < 10 && Math.abs(t.clientY - sy) < 10) { e.preventDefault(); emit('tap'); }
		});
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
		initSwipe(document.querySelector('.cabinet'), screen);
		initPad(document.getElementById('dpad'));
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
