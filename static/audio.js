// acid-maze - Developed by acidvegas in JavaScript (https://github.com/acidvegas)
// static/audio.js

/* acid-maze - chiptune sound effects synthesised with Web Audio (all original) */

const Sfx = (function () {
	'use strict';

	let ac = null, master = null, muted = false, siren = null, sirenGain = null, lfo = null, lfoGain = null, sirenMode = 'off';
	let dotFlip = 0;

	try { muted = localStorage.getItem('acid-maze-mute') === '1'; } catch (e) { muted = false; }

	function ensure() {
		if (ac) return true;
		const AC = window.AudioContext || window.webkitAudioContext;
		if (!AC) return false;
		ac = new AC();
		master = ac.createGain();
		master.gain.value = muted ? 0 : 0.32;
		master.connect(ac.destination);
		return true;
	}

	function note(n) {
		return 440 * Math.pow(2, (n - 69) / 12);
	}

	function tone(freq, dur, type, vol, slideTo, delay) {
		if (!ac || muted) return;
		const t0 = ac.currentTime + (delay || 0);
		const o = ac.createOscillator(), g = ac.createGain();
		o.type = type || 'square';
		o.frequency.setValueAtTime(freq, t0);
		if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
		g.gain.setValueAtTime(vol || 0.2, t0);
		g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
		o.connect(g);
		g.connect(master);
		o.start(t0);
		o.stop(t0 + dur + 0.02);
	}

	function noise(dur, vol, delay, hp) {
		if (!ac || muted) return;
		const t0 = ac.currentTime + (delay || 0), len = Math.floor(ac.sampleRate * dur);
		const buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
		let v = 0;
		for (let i = 0; i < len; i++) { if (i % 6 === 0) v = Math.random() * 2 - 1; d[i] = v; }
		const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
		f.type = 'highpass';
		f.frequency.value = hp || 800;
		s.buffer = buf;
		g.gain.setValueAtTime(vol || 0.15, t0);
		g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
		s.connect(f);
		f.connect(g);
		g.connect(master);
		s.start(t0);
	}

	function melody(notes, step, type, vol, offset) {
		notes.forEach(function (n, i) {
			if (n === null) return;
			const len = Array.isArray(n) ? n[1] : 1, key = Array.isArray(n) ? n[0] : n;
			tone(note(key + (offset || 0)), step * len * 0.95, type, vol, null, i * step);
		});
	}

	/* the eating sound: a two tone "bip-bup" that alternates pitch each dot */
	function dot() {
		dotFlip ^= 1;
		if (dotFlip) tone(330, 0.07, 'triangle', 0.35, 520);
		else tone(520, 0.07, 'triangle', 0.35, 300);
	}

	function startSiren() {
		if (!ac || siren) return;
		siren = ac.createOscillator();
		sirenGain = ac.createGain();
		lfo = ac.createOscillator();
		lfoGain = ac.createGain();
		siren.type = 'sawtooth';
		lfo.type = 'triangle';
		lfo.connect(lfoGain);
		lfoGain.connect(siren.frequency);
		const f = ac.createBiquadFilter();
		f.type = 'lowpass';
		f.frequency.value = 1400;
		siren.connect(f);
		f.connect(sirenGain);
		sirenGain.connect(master);
		sirenGain.gain.value = 0;
		siren.start();
		lfo.start();
	}

	/* mode: off | chase | fright | eyes; level 0..1 rises as the maze empties */
	function setSiren(mode, level) {
		if (!ac) return;
		startSiren();
		const t = ac.currentTime;
		if (mode === 'off' || muted) { sirenGain.gain.setTargetAtTime(0, t, 0.03); sirenMode = mode; return; }
		if (mode === 'chase') {
			siren.frequency.setTargetAtTime(180 + level * 160, t, 0.1);
			lfo.frequency.setTargetAtTime(3.2 + level * 3, t, 0.1);
			lfoGain.gain.setTargetAtTime(40 + level * 30, t, 0.1);
			sirenGain.gain.setTargetAtTime(0.05, t, 0.05);
		} else if (mode === 'fright') {
			siren.frequency.setTargetAtTime(110, t, 0.05);
			lfo.frequency.setTargetAtTime(9, t, 0.05);
			lfoGain.gain.setTargetAtTime(60, t, 0.05);
			sirenGain.gain.setTargetAtTime(0.07, t, 0.05);
		} else if (mode === 'eyes') {
			siren.frequency.setTargetAtTime(700, t, 0.05);
			lfo.frequency.setTargetAtTime(14, t, 0.05);
			lfoGain.gain.setTargetAtTime(220, t, 0.05);
			sirenGain.gain.setTargetAtTime(0.04, t, 0.05);
		}
		sirenMode = mode;
	}

	function play(ev) {
		if (!ensure() || muted) return;
		if (ac.state === 'suspended') ac.resume();
		switch (ev) {
			case 'dot': dot(); break;
			case 'pill': tone(120, 0.25, 'square', 0.25, 60); tone(240, 0.25, 'square', 0.12, 960); break;
			case 'eat': tone(300, 0.35, 'square', 0.22, 1800); tone(150, 0.35, 'triangle', 0.25, 900); break;
			case 'death':
				for (let i = 0; i < 9; i++) tone(note(76 - i * 2), 0.11, 'square', 0.18, note(72 - i * 2), i * 0.11);
				noise(0.5, 0.2, 1.0, 400);
				break;
			case 'extra': melody([84, 88, 91, 96, 91, 96], 0.07, 'square', 0.16); break;
			case 'fruit': melody([79, 83, 86, 91], 0.05, 'triangle', 0.3); break;
			case 'fruitspawn': tone(1200, 0.08, 'triangle', 0.12, 1600); break;
			case 'start':
				melody([60, 67, 63, 67, 72, 70, 67, 63, 65, 68, 72, 75, [74, 2], [79, 2]], 0.15, 'square', 0.12);
				melody([36, null, 43, null, 39, null, 43, null, 41, null, 44, null, 43, null, [43, 2]], 0.15, 'triangle', 0.3);
				break;
			case 'intermission':
				melody([72, 76, 79, 76, 77, 81, 84, 81, 79, 76, 72, 74, [76, 2], null, 67, 72, 76, [79, 3]], 0.13, 'square', 0.11);
				melody([48, null, 55, null, 53, null, 57, null, 55, null, 52, null, 48, null, 55, null, [48, 3]], 0.13, 'triangle', 0.28);
				break;
			case 'clear': melody([72, 79, 84, 79, 84, 91], 0.06, 'square', 0.1); break;
			case 'coin': tone(988, 0.06, 'square', 0.15); tone(1319, 0.25, 'square', 0.15, null, 0.06); break;
			case 'select': tone(660, 0.04, 'square', 0.1); break;
			case 'gate': tone(90, 0.3, 'sawtooth', 0.15, 45); noise(0.2, 0.08, 0, 200); break;
			case 'warp': tone(1800, 0.2, 'sine', 0.2, 200); break;
			case 'wake': tone(200, 0.3, 'sawtooth', 0.15, 600); break;
			case 'split': noise(0.15, 0.2, 0, 2000); tone(900, 0.2, 'triangle', 0.2, 1800); break;
			case 'steal': tone(160, 0.06, 'square', 0.12, 120); break;
			case 'shield': tone(700, 0.3, 'triangle', 0.25, 200); noise(0.2, 0.1); break;
			case 'gameover': melody([67, 63, 60, [55, 3]], 0.2, 'triangle', 0.3); break;
			default:
				if (ev.indexOf('power:') === 0) {
					if (ev === 'power:bomb') { noise(0.6, 0.35, 0, 100); tone(80, 0.5, 'square', 0.3, 30); }
					else melody([72, 76, 79, 84], 0.045, 'square', 0.14);
				}
		}
	}

	function setMuted(m) {
		muted = m;
		try { localStorage.setItem('acid-maze-mute', m ? '1' : '0'); } catch (e) { /* storage blocked */ }
		if (master) master.gain.value = m ? 0 : 0.32;
	}

	return {
		isMuted: function () { return muted; }, play: play, setMuted: setMuted, setSiren: setSiren, unlock: ensure,
		sirenMode: function () { return sirenMode; }
	};
})();
