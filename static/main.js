// acid-maze - Developed by acidvegas in JavaScript (https://github.com/acidvegas)
// static/main.js

/* acid-maze - app glue: attract mode, mode select, play loop, replay submit, initials, leaderboards */

(function () {
	'use strict';

	const M = MazeCore, R = Render, STEP = 1000 / 60;
	const params = new URLSearchParams(location.search);
	const BOT = params.get('bot') === '1';
	const BOT_DIE = +params.get('botdie') || 0;
	const MODE_INFO = {
		classic:    ['ONE MAZE. PURE RULES.', 'CLEAR THE DOTS, DODGE', 'THE STATIC GANG.'],
		pack:       ['FOUR HAND BUILT MAZES', 'ROTATE EVERY LEVEL.', ''],
		shifting:   ['WALL GATES SLIDE OPEN', 'AND SHUT ON A TIMER.', 'WATCH FOR THE FLASH.'],
		procedural: ['A FRESH SYMMETRIC MAZE', 'EVERY LEVEL. NO DEAD', 'ENDS, EVER.'],
		mayhem:     ['NINE POWER-UPS AND', 'SEVEN NEW CHASER TYPES', 'JOIN THE GANG.'],
		darkness:   ['ONLY YOUR LIGHT IS', 'SAFE. THE GANG GLOWS', 'FAINTLY IN THE DARK.'],
		escape:     ['A HUGE LABYRINTH. DODGE', 'THE GANG AND FIND THE', 'EXIT. FASTER PAYS MORE.'],
		survival:   ['ENDLESS DOTS. A NEW', 'CHASER EVERY 30 SECS.', 'HOW LONG CAN YOU LAST?'],
		hunter:     ['PLAY THE GANG. CATCH', 'ALL 4 BYTES BEFORE', 'THEY CLEAR THE DOTS.'],
		daily:      ['ONE SEED FOR EVERYONE', 'TODAY. TWISTS:', ''],
		custom:     ['STACK THE TWISTS.', 'LEFT/RIGHT PICKS,', 'START TOGGLES.']
	};
	const ABILITY_INFO = { razor: 'FASTEST OF THE GANG', vex: 'START: DASH AHEAD', murk: 'START: DROP A WALL', fizz: 'START: TELEPORT' };
	const TWIST_LABEL = { pack: 'PACK', procedural: 'PROC', shifting: 'SHIFT', mayhem: 'MAYHM', darkness: 'DARK', escape: 'ESC' };

	const app = {
		state: 'attract', t: 0, at: 0, credits: 0, paused: false,
		modeIdx: 0, customSel: 0, hunterSel: 0, ability: false, custom: { pack: false, procedural: false, shifting: true, mayhem: true, darkness: false, escape: false },
		game: null, run: null, runs: [], demo: null, demoMode: 0, result: null, error: '',
		initials: ['A', 'A', 'A'], initialsIdx: 0, initialsT: 0, boardMode: 'classic', boardT: 0, highlight: null,
		boards: {}, daily: null, crt: true, curve: true
	};
	window.__maze = app;

	/* ---------- server ---------- */

	function api(path, body) {
		const headers = { 'X-Auth-Token': Page.token() };
		const opt = body === undefined ? { headers: headers } : { method: 'POST', headers: Object.assign(headers, { 'Content-Type': 'application/json' }), body: JSON.stringify(body) };
		return fetch(path, opt).then(function (r) {
			return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || r.status); return j; });
		});
	}

	function loadBoard(mode, range) {
		return api('/api/scores?mode=' + mode + '&range=' + range).then(function (j) {
			app.boards[mode + ':' + range] = j.scores;
			return j.scores;
		}).catch(function () { return []; });
	}

	function hiFor(mode) {
		const b = app.boards[mode + ':all'];
		return b && b.length ? b[0].score : 0;
	}

	/* ---------- bot (attract demo and scripted checks) ---------- */

	/* die: walk into the gang on purpose so scripted runs end quickly */
	function botDir(g, die) {
		const h = g.hero, W = g.maze.w, Hh = g.maze.h;
		const hx = ((M.tileOf(h.x) % W) + W) % W, hy = M.tileOf(h.y);
		const danger = new Uint8Array(W * Hh);
		const threats = [];
		g.chasers.forEach(function (c) {
			if (c.state !== 'active' || c.fright || (c.kind === 'dozer' && c.awake === 0)) return;
			const cx = ((M.tileOf(c.x) % W) + W) % W, cy = M.tileOf(c.y);
			threats.push([cx, cy]);
			if (die) return;
			for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
				if (Math.abs(dx) + Math.abs(dy) > 2) continue;
				const x = (cx + dx + W) % W, y = cy + dy;
				if (y >= 0 && y < Hh) danger[y * W + x] = 1;
			}
			const ax = (cx + M.DX[c.dir] * 3 + W) % W, ay = cy + M.DY[c.dir] * 3;
			if (ay >= 0 && ay < Hh) danger[ay * W + ax] = 1;
		});
		const goal = new Uint8Array(W * Hh);
		if (die) threats.forEach(function (t) { goal[t[1] * W + t[0]] = 1; });
		else if (g.cfg.escape) goal[g.maze.exit[1] * W + g.maze.exit[0]] = 1;
		else for (let i = 0; i < goal.length; i++) if (g.maze.dots[i]) goal[i] = 1;
		if (!die) g.chasers.forEach(function (c) { if (c.fright && c.state === 'active') goal[M.tileOf(c.y) * W + ((M.tileOf(c.x) % W) + W) % W] = 2; });
		if (g.pickup) goal[M.tileOf(g.pickup.y) * W + M.tileOf(g.pickup.x)] = 2;
		if (g.fruit) goal[M.tileOf(g.fruit.y) * W + M.tileOf(g.fruit.x)] = 2;
		const first = new Int8Array(W * Hh).fill(-1), q = [hy * W + hx];
		first[hy * W + hx] = 0;
		for (let qi = 0; qi < q.length; qi++) {
			const i = q[qi], x = i % W, y = (i / W) | 0;
			if (qi > 0 && goal[i]) return first[i];
			for (let d = 1; d <= 4; d++) {
				const nx = (x + M.DX[d] + W) % W, ny = y + M.DY[d];
				if (ny < 0 || ny >= Hh || !M.heroCan(g, nx, ny)) continue;
				const n = ny * W + nx;
				if (first[n] >= 0 || danger[n]) continue;
				first[n] = qi === 0 ? d : first[i];
				q.push(n);
			}
		}
		let best = h.dir || M.LEFT, bd = -1;
		for (let d = 1; d <= 4; d++) {
			const nx = (hx + M.DX[d] + W) % W, ny = hy + M.DY[d];
			if (!M.heroCan(g, nx, ny)) continue;
			let md = 1e9;
			threats.forEach(function (t) { md = Math.min(md, Math.abs(t[0] - nx) + Math.abs(t[1] - ny)); });
			if (md > bd) { bd = md; best = d; }
		}
		return best;
	}

	/* ---------- runs ---------- */

	function currentMode() {
		return M.MODES[app.modeIdx];
	}

	function customTwists() {
		return M.TWISTS.filter(function (k) { return app.custom[k]; }).join('+');
	}

	function startRun() {
		const mode = currentMode();
		app.state = 'starting';
		app.error = '';
		Page.ready().then(function () { return api('/api/run', { mode: mode, twists: mode === 'custom' ? customTwists() : (mode === 'hunter' ? M.GANG[app.hunterSel] : '') }); }).then(function (j) {
			app.run = j;
			panelMode = j.mode; // the Hall of Fame follows the mode being played
			refreshPanel();
			app.game = M.create({ mode: j.mode, seed: j.seed, twists: j.twists });
			app.runs = [];
			app.result = null;
			app.paused = false;
			Input.reset();
			app.state = 'play';
			Sfx.play('start');
		}).catch(function (e) {
			app.error = String(e.message || e).toUpperCase().slice(0, 26);
			app.state = 'select';
		});
	}

	function logInput(d) {
		const last = app.runs[app.runs.length - 1];
		if (last && last[0] === d) last[1]++;
		else app.runs.push([d, 1]);
	}

	function finishRun() {
		app.state = 'verify';
		app.at = 0;
		Sfx.setSiren('off');
		const run = app.run, inputs = app.runs;
		window.__lastRun = { mode: run.mode, seed: run.seed, twists: run.twists, inputs: inputs, clientScore: app.game.score, clientLevel: app.game.level, ticks: app.game.tick };
		api('/api/run/' + run.run_id + '/submit', { inputs: inputs }).then(function (j) {
			app.result = j;
			window.__lastRun.server = j;
			loadBoard(run.mode, 'all');
			loadBoard(run.mode, 'today');
			refreshPanel();
		}).catch(function (e) {
			app.result = { error: String(e.message || e).toUpperCase().slice(0, 26) };
			window.__lastRun.server = app.result;
		});
	}

	function afterVerify() {
		if (app.result && app.result.account) showBoard(app.run.mode, { name: app.result.account, score: app.result.score });
		else if (app.result && app.result.qualifies) {
			app.state = 'initials';
			app.initials = ['A', 'A', 'A'];
			app.initialsIdx = 0;
			app.initialsT = 0;
		} else showBoard(app.run.mode, null);
	}

	function submitInitials() {
		const name = app.initials.join('');
		const run = app.run;
		api('/api/run/' + run.run_id + '/initials', { initials: name }).catch(function () { return null; }).then(function () {
			return Promise.all([loadBoard(run.mode, 'all'), loadBoard(run.mode, 'today')]);
		}).then(refreshPanel);
		showBoard(run.mode, { name: name, score: app.result.score });
	}

	function showBoard(mode, highlight) {
		app.state = 'board';
		app.boardMode = mode;
		app.boardT = 0;
		app.highlight = highlight;
		loadBoard(mode, 'all');
	}

	function toAttract() {
		app.state = 'attract';
		app.at = 0;
		app.game = null;
		app.paused = false;
		Sfx.setSiren('off');
	}

	/* MENU / Esc: pauses a run first, quits it on the second press (unsubmitted), and backs out of every other screen */
	function onMenu() {
		if (app.state === 'play') {
			if (!app.paused) setPaused(true);
			else { app.run = null; toAttract(); }
		} else if (app.state !== 'attract' && app.state !== 'starting') toAttract();
	}

	function setPaused(on) {
		if (app.state !== 'play') return;
		app.paused = on;
		Sfx.setSiren('off');
	}

	/* ---------- controls ---------- */

	const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789. ';

	function onCoin() {
		Sfx.unlock();
		if (app.state === 'attract' || app.state === 'board') {
			app.credits = Math.min(9, app.credits + 1);
			Sfx.play('coin');
			app.state = 'select';
		} else if (app.state === 'select') {
			app.credits = Math.min(9, app.credits + 1);
			Sfx.play('coin');
		}
	}

	function onStart() {
		Sfx.unlock();
		if (app.state === 'play' && app.paused) { setPaused(false); return; }
		if (app.state === 'play' && app.game && app.game.cfg.hunter) { app.ability = true; return; }
		if (app.state === 'attract' || app.state === 'board') { onCoin(); return; }
		if (app.state === 'select') {
			if (currentMode() === 'custom' && app.customSel > 0) {
				const k = M.TWISTS[app.customSel - 1];
				app.custom[k] = !app.custom[k];
				if (k === 'pack' && app.custom.pack) app.custom.procedural = false;
				if (k === 'procedural' && app.custom.procedural) app.custom.pack = false;
				if (k === 'escape' && app.custom.escape) app.custom.pack = app.custom.procedural = app.custom.shifting = false;
				if ((k === 'pack' || k === 'procedural' || k === 'shifting') && app.custom[k]) app.custom.escape = false;
				Sfx.play('select');
				return;
			}
			if (app.credits <= 0) app.credits = 1;
			app.credits--;
			startRun();
		} else if (app.state === 'initials') {
			advanceInitial();
		} else if (app.state === 'verify' && app.result) afterVerify();
	}

	function advanceInitial() {
		Sfx.play('select');
		app.initialsIdx++;
		if (app.initialsIdx >= 3) submitInitials();
	}

	function onDir(d) {
		if (app.state === 'select') {
			if (d === 1 || d === 3) {
				app.modeIdx = (app.modeIdx + (d === 1 ? -1 : 1) + M.MODES.length) % M.MODES.length;
				app.customSel = 0;
				Sfx.play('select');
			} else if (currentMode() === 'hunter') {
				app.hunterSel = (app.hunterSel + (d === 2 ? -1 : 1) + M.GANG.length) % M.GANG.length;
				Sfx.play('select');
			} else if (currentMode() === 'custom') {
				app.customSel = (app.customSel + (d === 2 ? -1 : 1) + M.TWISTS.length + 1) % (M.TWISTS.length + 1);
				Sfx.play('select');
			}
		} else if (app.state === 'initials') {
			const i = app.initialsIdx, c = CHARS.indexOf(app.initials[i]);
			if (d === 1 || d === 3) {
				app.initials[i] = CHARS[(c + (d === 1 ? 1 : -1) + CHARS.length) % CHARS.length];
				Sfx.play('select');
			} else if (d === 4) advanceInitial();
			else if (d === 2 && i > 0) app.initialsIdx--;
		}
	}

	function onChar(ch) {
		if (app.state !== 'initials' || CHARS.indexOf(ch) < 0) return;
		app.initials[app.initialsIdx] = ch;
		advanceInitial();
	}

	/* ---------- update ---------- */

	function playEvents(evs) {
		evs.forEach(function (e) { Sfx.play(e); });
	}

	function updateSiren(g) {
		if (g.phase !== 'play') { Sfx.setSiren('off'); return; }
		let mode = 'chase';
		if (g.chasers.some(function (c) { return c.state === 'eyes' || c.state === 'entering'; }) || (g.cfg.hunter && g.hero.eyes)) mode = 'eyes';
		else if (g.frightT > 0) mode = 'fright';
		let level = 1 - g.dotsLeft / Math.max(1, g.maze.dotCount);
		if (g.cfg.escape && mode === 'chase') {
			// escape: the siren only sounds while someone hunts BYTE, rising as the nearest hunter closes in
			let near = 1e9;
			g.chasers.forEach(function (c) {
				if (c.state === 'active' && c.alert > 0) near = Math.min(near, Math.hypot(M.tileOf(c.x) - M.tileOf(g.hero.x), M.tileOf(c.y) - M.tileOf(g.hero.y)));
			});
			if (near > 1e8) mode = 'off';
			level = Math.max(0, 1 - near / 12);
		}
		if (mode !== Sfx.sirenMode() || app.t % 30 === 0) Sfx.setSiren(mode, level);
	}

	function newDemo() {
		const modes = ['classic', 'mayhem', 'pack', 'procedural', 'shifting', 'escape'];
		const mode = modes[app.demoMode++ % modes.length];
		app.demo = M.create({ mode: mode, seed: 1000 + app.demoMode * 7, twists: '' });
		app.demo.phase = 'ready';
		app.demo.phaseT = 60;
	}

	function update() {
		app.t++;
		Input.drain().forEach(onDir);
		if (app.state === 'attract') {
			app.at++;
			if (app.at === 1360) newDemo();
			if (app.at > 1360 && app.demo) {
				M.step(app.demo, botDir(app.demo));
				if (app.demo.phase === 'dying' && app.demo.phaseT === 1) app.at = Math.max(app.at, 3000);
				if (app.demo.over || app.demo.phase === 'clear') app.at = Math.max(app.at, 3000);
			}
			if (app.at === 3000) { app.boardMode = M.MODES[(app.demoMode + 5) % M.MODES.length]; loadBoard(app.boardMode, 'all'); }
			if (app.at >= 3420) app.at = 0;
		} else if (app.state === 'play') {
			if (app.paused) return;
			const g = app.game;
			const d = BOT ? botDir(g, BOT_DIE > 0 && g.tick > BOT_DIE * 60) : Input.current();
			const v = d | (app.ability ? 8 : 0); // bit 8: hunter ability pressed this tick
			app.ability = false;
			logInput(v);
			M.step(g, v);
			playEvents(g.events);
			updateSiren(g);
			if (g.over) finishRun();
		} else if (app.state === 'preview') {
			if (app.game.phase === 'intermission') M.step(app.game, 0);
		} else if (app.state === 'verify') {
			app.at++;
			if (app.result && app.at > 240) afterVerify();
		} else if (app.state === 'initials') {
			if (++app.initialsT > 60 * 30) { app.initialsIdx = 3; submitInitials(); }
		} else if (app.state === 'board') {
			if (++app.boardT > 600) toAttract();
		}
	}

	/* ---------- scenes ---------- */

	function blink(rate) {
		return Math.floor(app.t / (rate || 30)) % 2 === 0;
	}

	function drawTitle(x) {
		R.drawHud(null, hiFor('classic'), app.t);
		Font.center(x, 'ACID', 56, '#2a0630', 4, 228);
		Font.center(x, 'ACID', 54, '#ff2fd6', 4);
		Font.center(x, 'MAZE', 94, '#032a33', 4, 228);
		Font.center(x, 'MAZE', 92, '#2fe6ff', 4);
		const k = app.at % 360;
		const px = -20 + k * 0.8;
		R.drawSprite(R.heroSprite(Math.floor(app.t / 4) % 4, M.RIGHT), Math.round(px + 60), 150, false);
		['fizz', 'murk', 'vex', 'razor'].forEach(function (kind, i) {
			R.drawSprite(R.chaserSprite(kind, Math.floor(app.t / 8) % 2, M.RIGHT, 'normal'), Math.round(px - i * 16), 150, false);
		});
		if (blink(30)) Font.center(x, 'INSERT COIN', 190, '#ffd34a');
		Font.center(x, 'PRESS START OR TAP', 206, '#888aa8');
		Font.center(x, 'CREDIT ' + app.credits, 238, '#ffffff');
		Font.center(x, '(C) 2026 ACIDVEGAS', 262, '#ff4fd8');
	}

	function drawCast(x) {
		R.drawHud(null, hiFor('classic'), app.t);
		const k = app.at - 360;
		Font.center(x, 'MEET THE STATIC GANG', 32, '#ffffff');
		M.GANG.forEach(function (kind, i) {
			const start = 40 + i * 110, y = 56 + i * 30;
			if (k < start) return;
			const c = R.CAST[kind];
			R.drawSprite(R.chaserSprite(kind, Math.floor(app.t / 8) % 2, M.RIGHT, 'normal'), 28, y - 3, false);
			if (k > start + 30) Font.draw(x, c.name, 48, y, c.color);
			if (k > start + 60) Font.draw(x, '- ' + c.title, 48 + (c.name.length + 1) * 8, y, c.color);
		});
		if (k > 500) {
			R.drawSprite(R.heroSprite(Math.floor(app.t / 6) % 4, M.RIGHT), 28, 173, false);
			Font.draw(x, 'AND OUR HERO', 48, 170, '#ffffff');
			Font.draw(x, 'BYTE', 48 + 13 * 8, 170, '#36f0c8');
		}
		if (k > 580) {
			x.fillStyle = '#ffe3c2';
			x.fillRect(75, 205, 2, 2);
			Font.draw(x, '10 PTS', 88, 202, '#ffffff');
			x.fillStyle = '#fff1dc';
			x.fillRect(73, 219, 6, 4);
			x.fillRect(74, 218, 4, 6);
			Font.draw(x, '50 PTS', 88, 217, '#ffffff');
		}
		if (k > 660) {
			const p = (k - 660) * 1.1;
			R.drawSprite(R.heroSprite(Math.floor(app.t / 4) % 4, M.LEFT), Math.round(240 - p), 238, true);
			M.GANG.forEach(function (kind, i) {
				const fr = p > 150;
				R.drawSprite(R.chaserSprite(kind, Math.floor(app.t / 8) % 2, M.LEFT, fr ? 'fright' : 'normal'), Math.round(270 - p + i * 16 + (fr ? (p - 150) * 0.6 : 0)), 238, false);
			});
		}
		if (blink(30)) Font.center(x, 'INSERT COIN', 268, '#ffd34a');
	}

	function drawDemo(x) {
		R.game(app.demo, app.t, hiFor(app.demo.mode), R.MODE_NAMES[app.demo.mode]);
		x.fillStyle = 'rgba(0,0,0,0.6)';
		x.fillRect(64, R.OY + 132, 96, 12);
		if (blink(30)) Font.center(x, 'INSERT COIN', R.OY + 134, '#ffd34a');
		Font.draw(x, 'DEMO', R.W - 36, 0, '#888aa8');
	}

	function drawScores(x, mode, highlight, title) {
		R.drawHud(null, hiFor(mode), app.t);
		Font.center(x, title || 'TOP SCORES', 32, '#ff4fd8');
		Font.center(x, R.MODE_NAMES[mode], 44, '#3ff0ff');
		Font.draw(x, 'RANK  SCORE  NAME', 8, 64, '#888aa8');
		const rows = (app.boards[mode + ':all'] || []).slice(0, 10);
		const colors = ['#ffd34a', '#c9c3e6', '#ff8a1e', '#ffffff'];
		const suf = ['ST', 'ND', 'RD'];
		if (!rows.length) Font.center(x, 'NO SCORES YET', 120, '#ffffff');
		rows.forEach(function (r, i) {
			const y = 82 + i * 16;
			const mine = highlight && r.name === highlight.name && r.score === highlight.score;
			const col = mine ? (blink(8) ? '#36f0c8' : '#ffffff') : (Page.arcade && r.guest ? '#6f6a90' : colors[Math.min(i, 3)]);
			const rank = (i + 1) + (suf[i] || 'TH');
			Font.draw(x, rank, 8 + (4 - rank.length) * 8, y, col);
			const s = String(r.score);
			Font.draw(x, s, 104 - s.length * 8, y, col);
			Font.draw(x, r.name.toUpperCase().slice(0, 13), 112, y, col);
		});
		if (Page.arcade && rows.length) Font.center(x, 'GREY = GUEST INITIALS', 244, '#6f6a90');
		if (app.state === 'attract' && blink(30)) Font.center(x, 'INSERT COIN', 260, '#ffd34a');
		if (app.state === 'board') Font.center(x, 'PRESS START', 260, blink(30) ? '#ffd34a' : '#888aa8');
	}

	function drawSelect(x) {
		const mode = currentMode();
		R.drawHud(null, hiFor(mode), app.t, R.MODE_NAMES[mode]);
		Font.center(x, 'SELECT GAME', 28, '#ff4fd8');
		M.MODES.forEach(function (m, i) {
			const y = 40 + i * 10, sel = i === app.modeIdx;
			if (sel && blink(15)) Font.draw(x, '>', 36, y, '#ffd34a');
			Font.draw(x, R.MODE_NAMES[m], 52, y, sel ? '#3ff0ff' : '#c9c3e6');
		});
		x.strokeStyle = '#2fe6ff';
		x.strokeRect(12.5, 156.5, 199, 56);
		const info = MODE_INFO[mode];
		info.forEach(function (line, i) { Font.draw(x, line, 20, 162 + i * 11, '#ffffff'); });
		if (mode === 'daily') {
			const cfg = app.daily ? M.resolveConfig('daily', app.daily.seed, '') : null;
			if (cfg) Font.draw(x, describe(cfg), 20, 184, '#ffd34a');
		}
		if (mode === 'custom') {
			const opts = ['PLAY'].concat(M.TWISTS.map(function (k) { return TWIST_LABEL[k]; }));
			opts.forEach(function (o, i) {
				const on = i > 0 && app.custom[M.TWISTS[i - 1]];
				const xx = 16 + (i % 4) * 50, yy = 220 + Math.floor(i / 4) * 12;
				Font.draw(x, (i === app.customSel ? '>' : ' ') + o, xx, yy, i === 0 ? '#ffd34a' : (on ? '#36f0c8' : '#55577a'));
			});
		}
		if (mode === 'hunter') {
			M.GANG.forEach(function (k, i) {
				const sel = i === app.hunterSel;
				Font.draw(x, (sel ? '>' : ' ') + R.CAST[k].name, 16 + i * 50, 220, sel ? R.CAST[k].color : '#55577a');
			});
			Font.center(x, ABILITY_INFO[M.GANG[app.hunterSel]], 233, '#ffffff');
		}
		if (app.error) Font.center(x, app.error, 246, '#ff3355');
		Font.center(x, app.state === 'starting' ? 'CONNECTING...' : 'PRESS START', 260, blink(30) ? '#ffd34a' : '#888aa8');
		Font.center(x, 'CREDIT ' + app.credits, 276, '#ffffff');
	}

	function describe(cfg) {
		const parts = [{ classic: 'CLASSIC', pack: 'PACK', procedural: 'PROC', escape: 'ESCAPE' }[cfg.maze]];
		if (cfg.shifting) parts.push('SHIFT');
		if (cfg.mayhem) parts.push('MAYHEM');
		if (cfg.darkness) parts.push('DARK');
		return parts.join('+');
	}

	function drawVerify(x) {
		R.game(app.game, app.t, hiFor(app.run.mode), R.MODE_NAMES[app.run.mode]);
		x.fillStyle = 'rgba(0,0,0,0.75)';
		x.fillRect(16, 96, 192, 84);
		x.strokeStyle = '#ff2fd6';
		x.strokeRect(16.5, 96.5, 191, 83);
		Font.center(x, 'GAME OVER', 104, '#ff3355');
		if (!app.result) Font.center(x, 'REPLAYING RUN' + '...'.slice(0, Math.floor(app.t / 15) % 4), 124, '#ffd34a');
		else if (app.result.error) {
			Font.center(x, 'NOT VERIFIED', 124, '#ff3355');
			Font.center(x, app.result.error, 138, '#ffffff');
		} else {
			Font.center(x, 'VERIFIED SCORE', 122, '#36f0c8');
			Font.center(x, String(app.result.score), 136, '#ffffff');
			Font.center(x, 'RANK ' + app.result.rank_all + ' / TODAY ' + app.result.rank_today, 152, '#c9c3e6');
			if (blink(20)) Font.center(x, 'PRESS START', 166, '#ffd34a');
		}
	}

	function drawInitials(x) {
		R.drawHud(app.game, hiFor(app.run.mode), app.t, R.MODE_NAMES[app.run.mode]);
		Font.center(x, 'NEW HIGH SCORE!', 40, blink(10) ? '#ffd34a' : '#ff8a1e');
		Font.center(x, String(app.result.score), 60, '#ffffff', 2);
		Font.center(x, 'RANK ' + Math.min(app.result.rank_all, app.result.rank_today) + (app.result.rank_all <= 100 ? ' ALL TIME' : ' TODAY'), 86, '#c9c3e6');
		Font.center(x, 'ENTER YOUR INITIALS', 116, '#3ff0ff');
		app.initials.forEach(function (ch, i) {
			const cx = 64 + i * 36, cur = i === app.initialsIdx;
			Font.draw(x, ch === ' ' ? '_' : ch, cx, 140, cur && blink(8) ? '#ffffff' : (cur ? '#ffd34a' : '#36f0c8'), 3);
			if (cur) { x.fillStyle = '#ff2fd6'; x.fillRect(cx, 168, 24, 2); }
		});
		Font.center(x, 'UP/DOWN  CHANGE', 192, '#888aa8');
		Font.center(x, 'RIGHT/START  NEXT', 204, '#888aa8');
		Font.center(x, 'OR JUST TYPE', 216, '#888aa8');
		Font.center(x, 'TIME ' + Math.max(0, 30 - Math.floor(app.initialsT / 60)), 240, '#ffffff');
	}

	function draw() {
		const x = R.ctx();
		R.clear();
		if (app.state === 'attract') {
			if (app.at < 360) drawTitle(x);
			else if (app.at < 1360) drawCast(x);
			else if (app.at < 3000 && app.demo) drawDemo(x);
			else drawScores(x, app.boardMode, null, 'TOP SCORES');
		} else if (app.state === 'select' || app.state === 'starting') drawSelect(x);
		else if (app.state === 'play' || app.state === 'preview') {
			R.game(app.game, app.t, hiFor(app.run.mode), R.MODE_NAMES[app.run.mode]);
			if (app.paused) {
				x.fillStyle = 'rgba(0,0,0,0.75)';
				x.fillRect(0, 112, 224, 52);
				Font.center(x, 'PAUSED', 118, '#ffd34a');
				Font.center(x, 'START TO RESUME', 134, '#ffffff');
				Font.center(x, 'MENU OR ESC TO QUIT', 148, '#ff4fd8');
			}
		} else if (app.state === 'verify') drawVerify(x);
		else if (app.state === 'initials') drawInitials(x);
		else if (app.state === 'board') drawScores(x, app.boardMode, app.highlight, 'HALL OF FAME');
		R.present();
	}

	/* ---------- page panel (leaderboards beside the cabinet) ---------- */

	let panelMode = 'classic', panelRange = 'all';

	function refreshPanel() {
		loadBoard(panelMode, panelRange).then(function (rows) {
			const body = document.getElementById('board-rows');
			if (!body) return;
			body.innerHTML = '';
			if (!rows.length) body.innerHTML = '<tr><td colspan="4" class="empty">no scores yet. be the first.</td></tr>';
			rows.forEach(function (r, i) {
				const tr = document.createElement('tr');
				[String(i + 1), r.name, String(r.score), String(r.level)].forEach(function (v, n) {
					const td = document.createElement('td');
					td.textContent = v;
					if (n === 1 && Page.arcade) {
						td.className = r.guest ? 'guest' : 'acct';
						if (r.guest) td.insertAdjacentHTML('beforeend', '<span class="tag">GUEST</span>');
					}
					tr.appendChild(td);
				});
				if (r.twists) tr.title = r.twists;
				body.appendChild(tr);
			});
		});
		document.querySelectorAll('[data-board-mode]').forEach(function (b) { b.classList.toggle('on', b.dataset.boardMode === panelMode); });
		document.querySelectorAll('[data-board-range]').forEach(function (b) { b.classList.toggle('on', b.dataset.boardRange === panelRange); });
	}

	function initPanel() {
		const tabs = document.getElementById('board-tabs');
		M.MODES.forEach(function (m) {
			const b = document.createElement('button');
			b.textContent = R.MODE_NAMES[m];
			b.dataset.boardMode = m;
			b.addEventListener('click', function () { panelMode = m; refreshPanel(); });
			tabs.appendChild(b);
		});
		document.querySelectorAll('[data-board-range]').forEach(function (b) {
			b.addEventListener('click', function () { panelRange = b.dataset.boardRange; refreshPanel(); });
		});
		document.getElementById('btn-scores').addEventListener('click', function () { // the board overlay on narrow screens
			setPaused(true);
			document.body.classList.add('show-boards');
			refreshPanel();
		});
		document.getElementById('boards-close').addEventListener('click', function () { document.body.classList.remove('show-boards'); });
		refreshPanel();
		setInterval(refreshPanel, 60000);
	}

	function syncToggles() {
		try {
			localStorage.setItem('acid-maze-crt', app.crt ? '1' : '0');
			localStorage.setItem('acid-maze-curve', app.curve ? '1' : '0');
		} catch (e) { /* storage blocked */ }
		R.setCrt(app.crt, app.curve);
		const set = function (key, on, label) { document.querySelectorAll('[data-toggle="' + key + '"]').forEach(function (el) { el.classList.toggle('on', on); el.textContent = label + (on ? ' ON' : ' OFF'); }); };
		set('mute', !Sfx.isMuted(), 'SOUND');
		set('crt', app.crt, 'CRT');
		set('curve', app.curve, 'CURVE');
	}

	/* ---------- marquee: the title drawn in our own bitmap font as SVG pixels ---------- */

	function buildMarquee() {
		const svg = document.getElementById('marquee-svg');
		if (!svg) return;
		const ns = 'http://www.w3.org/2000/svg', text = 'ACID MAZE', px = 7;
		const ox = (400 - (text.length * 6 - 1) * px) / 2, oy = 12;
		let rects = '';
		for (let i = 0; i < text.length; i++) {
			const rows = Font.glyph(text[i]);
			if (!rows) continue;
			rows.forEach(function (row, y) {
				for (let x = 0; x < 5; x++) if (row[x] === '#') rects += '<rect x="' + (ox + (i * 6 + x) * px) + '" y="' + (oy + y * px) + '" width="' + (px - 1) + '" height="' + (px - 1) + '"/>';
			});
		}
		svg.innerHTML = '<defs><linearGradient id="mq" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff2fd6"/><stop offset="0.5" stop-color="#ffd34a"/><stop offset="1" stop-color="#2fe6ff"/></linearGradient>' +
			'<filter id="neon" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>' +
			'<g fill="#3a0a38" transform="translate(3 3)">' + rects + '</g><g fill="url(#mq)" filter="url(#neon)">' + rects + '</g>';
		svg.setAttribute('xmlns', ns);
	}

	/* ---------- boot ---------- */

	function boot() {
		const screen = document.getElementById('screen');
		R.init(screen);
		Page.init();
		buildMarquee();
		app.crt = !Page.touch(); // the CRT pass is slow on phones, so it starts off there
		try {
			const crt = localStorage.getItem('acid-maze-crt'), curve = localStorage.getItem('acid-maze-curve');
			if (crt !== null) app.crt = crt !== '0';
			if (curve !== null) app.curve = curve !== '0';
		} catch (e) { /* storage blocked */ }
		Input.init(document.getElementById('screen-wrap'));
		Input.on('coin', onCoin);
		Input.on('start', onStart);
		Input.on('tap', onStart);
		Input.on('menu', onMenu);
		Input.on('char', onChar);
		Input.on('erase', function () { if (app.state === 'initials') { if (app.initialsIdx > 0) app.initialsIdx--; } else onMenu(); });
		Input.on('mute', function () { Sfx.setMuted(!Sfx.isMuted()); syncToggles(); });
		Input.on('crt', function () { app.crt = !app.crt; syncToggles(); });
		Input.on('curve', function () { app.curve = !app.curve; syncToggles(); });
		Input.on('pause', function () { setPaused(!app.paused); });
		document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') setPaused(true); });
		syncToggles();
		initPanel();
		M.MODES.forEach(function (m) { loadBoard(m, 'all'); });
		api('/api/daily').then(function (j) { app.daily = j; }).catch(function () { return null; });
		const scene = params.get('scene');
		if (scene === 'cast') app.at = 1100;
		else if (scene === 'scores') { app.at = 3001; app.boardMode = params.get('mode') || 'classic'; }
		else if (scene === 'demo') app.at = 1355;
		else if (scene === 'select') app.state = 'select';
		else if (scene === 'intermission') {
			app.state = 'preview';
			app.run = { mode: 'classic' };
			app.game = M.create({ mode: 'classic', seed: 1 });
			app.game.phase = 'intermission';
			app.game.interKind = +params.get('k') || 1;
			app.game.phaseT = 480 - (+params.get('at') || 120);
		}
		const auto = params.get('mode');
		if (params.get('autostart') === '1' && auto && M.MODES.indexOf(auto) >= 0) {
			app.modeIdx = M.MODES.indexOf(auto);
			if (auto === 'custom') {
				const tw = (params.get('twists') || '').split('+');
				M.TWISTS.forEach(function (k) { app.custom[k] = tw.indexOf(k) >= 0; });
			}
			app.credits = 1;
			startRun();
		}
		let last = performance.now(), acc = 0;
		const frame = function (now) {
			acc += Math.min(250, now - last);
			last = now;
			let n = 0;
			while (acc >= STEP && n < 12) { update(); acc -= STEP; n++; }
			if (n >= 12) acc = 0;
			draw();
			requestAnimationFrame(frame);
		};
		requestAnimationFrame(frame);
	}

	document.addEventListener('DOMContentLoaded', boot);
})();

/* ---------- keep the screen on ---------- */

(function () {
	if (!navigator.wakeLock) return;
	let lock = null;
	function hold() { // the browser lets go when the page is hidden, and some only allow it after a tap
		if (lock || document.hidden) return;
		navigator.wakeLock.request('screen').then(function (l) { lock = l; l.addEventListener('release', function () { lock = null; }); }).catch(function () {});
	}
	document.addEventListener('visibilitychange', hold);
	document.addEventListener('click', hold);
	document.addEventListener('touchend', hold);
	hold();
})();
