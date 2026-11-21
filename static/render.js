// acid-maze - Developed by acidvegas in JavaScript (https://github.com/acidvegas)
// static/render.js

/* acid-maze - renderer: low resolution 224x288 pixel canvas, presented through a WebGL CRT pass */

const Render = (function () {
	'use strict';

	const W = 224, H = 288, OY = 24, SS = 4; // SS: supersampling, the low canvas is SS times the logical size
	const M = MazeCore;

	const CAST = {
		razor: { name: 'RAZOR', title: 'THE HUNTER',    color: '#ff3355', shape: 'razor' },
		vex:   { name: 'VEX',   title: 'THE CUTTER',    color: '#a6ff2e', shape: 'vex' },
		murk:  { name: 'MURK',  title: 'THE PINCER',    color: '#b06bff', shape: 'murk' },
		fizz:  { name: 'FIZZ',  title: 'THE PRANKSTER', color: '#ffc23a', shape: 'fizz' },
		shard: { name: 'SHARD', title: 'THE SPLITTER',  color: '#9ff6ff', shape: 'crystal' },
		mini:  { name: 'SHARD', title: 'FRAGMENT',      color: '#e2fdff', shape: 'crystal', alpha: 0.75 },
		warp:  { name: 'WARP',  title: 'THE BLINKER',   color: '#ff8a1e', shape: 'ring' },
		phaze: { name: 'PHAZE', title: 'THE WALLWALKER', color: '#7f9bff', shape: 'murk', alpha: 0.6 },
		echo:  { name: 'ECHO',  title: 'THE MIMIC',     color: '#c9c3e6', shape: 'hero' },
		dozer: { name: 'DOZER', title: 'THE SLEEPER',   color: '#d0965a', shape: 'vex' },
		lurk:  { name: 'LURK',  title: 'THE AMBUSHER',  color: '#4a4a66', shape: 'razor' },
		munch: { name: 'MUNCH', title: 'THE THIEF',     color: '#ff6a3a', shape: 'maw' }
	};

	const SHAPES = {
		razor: { eyes: [[3, 4, 2, 2], [8, 4, 2, 2]], map: [
			'......X......', '.....XXX.....', '.X..XXXXX..X.', '.XXXXXXXXXXX.', '..XXXXXXXXX..', '..XXXXXXXXX..', '.XXXXXXXXXXX.',
			'XXXXDDDDDXXXX', '.XXXXXXXXXXX.', '..XXXXXXXXX..', '.X.XXXXXXX.X.', 'X...X.X.X...X', '.............'],
			alt: { 10: 'X.XXXXXXXXX.X', 11: '.X..X...X..X.' } },
		vex: { eyes: [[3, 4, 2, 2], [8, 4, 2, 2]], map: [
			'..X.......X..', '...X.....X...', '...XXXXXXX...', '..XXXXXXXXX..', '.XXXXXXXXXXX.', '.XXXXXXXXXXX.', 'XXXXXXXXXXXXX',
			'XDXXXXXXXXXDX', 'X.XXDXDXDXX.X', '..XXXXXXXXX..', '..XX.....XX..', '.X.........X.', '.............'],
			alt: { 0: '.X.........X.', 10: '...XX...XX...', 11: '...X.....X...' } },
		murk: { eyes: [[4, 3, 5, 4]], big: true, map: [
			'...XX...XX...', '..XXXXXXXXX..', '.XXXXXXXXXXX.', 'XXXXXXXXXXXXX', 'XXXXXXXXXXXXX', 'XXXXXXXXXXXXX', 'XXXXXXXXXXXXX',
			'XXXXXXXXXXXXX', '.XXXXXXXXXXX.', 'XX.XXX.XXX.XX', 'X...X...X...X', '.............', '.............'],
			alt: { 9: '.XX.XXX.XXX.X', 10: '..X...X...X..' } },
		fizz: { eyes: [[3, 3, 2, 2], [8, 3, 2, 2]], map: [
			'X.....X.....X', '.X...XXX...X.', '..XXXXXXXXX..', '..XXXXXXXXX..', '.XXXXXXXXXXX.', 'XXXXXXXXXXXXX', '.XXXDDDDDXXX.',
			'..XXXXXXXXX..', '..XXXXXXXXX..', '.X...XXX...X.', 'X.....X.....X', '.............', '.............'],
			alt: { 0: '..X...X...X..', 1: 'X....XXX....X', 9: 'X....XXX....X', 10: '..X...X...X..' } },
		crystal: { eyes: [[3, 5, 2, 2], [8, 5, 2, 2]], map: [
			'......X......', '.....XXX.....', '....XXXXX....', '...XXDXXXX...', '..XXDXXXXXX..', '.XXXXXXXXXXX.', 'XXXXXXXXXXXXX',
			'.XXXXXXXXXXX.', '..XXXXXXXDX..', '...XXXXXDX...', '....XXXXX....', '.....XXX.....', '......X......'],
			alt: { 3: '...XXXXDXX...', 4: '..XXXXXXDXX..' } },
		ring: { eyes: [[3, 5, 2, 2], [8, 5, 2, 2]], map: [
			'....XXXXX....', '..XXXXXXXXX..', '.XXX.....XXX.', '.XX.......XX.', 'XX.........XX', 'XX.........XX', 'XX.........XX',
			'XX.........XX', 'XX.........XX', '.XX.......XX.', '.XXX.....XXX.', '..XXXXXXXXX..', '....XXXXX....'],
			alt: { 0: '....XDXDX....', 12: '....XDXDX....' } },
		maw: { eyes: [[3, 1, 2, 2], [8, 1, 2, 2]], map: [
			'..XXXXXXXXX..', '.XXXXXXXXXXX.', 'XXXXXXXXXXXXX', 'XXXXXXXXXXXXX', 'XXWDWDWDWDWXX', 'XDDDDDDDDDDDX', 'XDDDDDDDDDDDX',
			'XXWDWDWDWDWXX', 'XXXXXXXXXXXXX', '.XXXXXXXXXXX.', '..XX.....XX..', '.XX.......XX.', '.............'],
			alt: { 5: 'XXWDWDWDWDWXX', 6: 'XXDWDWDWDWDXX', 4: 'XXXXXXXXXXXXX', 7: 'XXXXXXXXXXXXX' } },
		hero: { eyes: [[5, 4, 2, 2], [9, 4, 2, 2]], map: [
			'......A......', '......D......', '..DDDDDDDDD..', '.DXXXXXXXXXD.', '.DXXXXXXXXXD.', '.DXXXXXXXXXD.', '.DXXXXXXXXXD.',
			'.DXXXXXXXXXD.', '.DXXXXXXXXXD.', '.DXXXXXXXXXD.', '.DXXXXXXXXXD.', '..DDDDDDDDD..', '..D.D...D.D..'],
			alt: { 12: '...D.D.D.D...' } }
	};

	const ITEMS = {
		chip:     { pal: { G: '#2ecc71', Y: '#ffd34a', K: '#0d3b22', W: '#e8fff0' }, map: ['.Y.Y.Y.Y..', 'YGGGGGGGGY', '.GKKKKKKG.', 'YGKGGGGKGY', '.GKGWWGKG.', 'YGKGWWGKGY', '.GKGGGGKG.', 'YGKKKKKKGY', '.GGGGGGGG.', '.Y.Y.Y.Y..'] },
		battery:  { pal: { S: '#c0c0d0', R: '#ff3b3b', W: '#ffffff', K: '#2a2a35' }, map: ['....SS....', '..RRRRRR..', '..RRWRRR..', '..RWWWRR..', '..RRWRRR..', '..KKKKKK..', '..KKKKKK..', '..KKWWKK..', '..KKKKKK..', '..RRRRRR..'] },
		floppy:   { pal: { B: '#3a6bff', S: '#c8d0e0', K: '#1a1a40', W: '#ffffff' }, map: ['BBBBBBBBB.', 'BBSSSSBBBB', 'BBSSKSBBBB', 'BBSSSSBBBB', 'BBBBBBBBBB', 'BWWWWWWWWB', 'BWKKKKKKWB', 'BWWWWWWWWB', 'BWKKKKWWWB', 'BBBBBBBBBB'] },
		cassette: { pal: { O: '#ff8a1e', W: '#fff2dd', K: '#2a1a10', S: '#888888' }, map: ['OOOOOOOOOO', 'OWWWWWWWWO', 'OWKKWWKKWO', 'OWKSWWSKWO', 'OWKKWWKKWO', 'OWWWWWWWWO', 'OOOOOOOOOO', 'OOKKKKKKOO', 'OKOOOOOOKO', 'OOOOOOOOOO'] },
		joystick: { pal: { R: '#ff2f5f', K: '#2b2b38', S: '#b0b0c0', W: '#ffffff' }, map: ['...RR.....', '..RWRR....', '..RRRR....', '...RR.....', '....S.....', '....S.....', '..KKKKKK..', '.KKKKKKKK.', '.KRKKKKKK.', '.KKKKKKKK.'] },
		gem:      { pal: { C: '#3ff0ff', W: '#ffffff', D: '#1a8fa0' }, map: ['..CCCCCC..', '.CWCCCCCC.', 'CWWCCCCCCC', 'CCCCCCCCCC', 'DCCCCCCCCD', '.DCCCCCCD.', '..DCCCCD..', '...DCCD...', '....DD....', '..........'] },
		rocket:   { pal: { W: '#f0f0ff', R: '#ff3355', B: '#3fa8ff', O: '#ffb02f' }, map: ['....W.....', '...WWW....', '...WRW....', '..WWWWW...', '..WBBBW...', '..WWWWW...', '..WWWWW...', '.RWWWWWR..', 'RR.OOO.RR.', '....O.....'] },
		key:      { pal: { Y: '#ffd34a', D: '#a07a10' }, map: ['..........', '.YYY......', 'Y...Y.....', 'Y...YYYYYY', 'Y...YD.Y.Y', '.YYY...Y..', '..........', '..........', '..........', '..........'] }
	};

	const PICK = {
		boots: ['B', '#ff8a1e'], freeze: ['F', '#8fe8ff'], magnet: ['M', '#ff3355'], phase: ['P', '#b06bff'], decoy: ['D', '#36f0c8'],
		shield: ['S', '#3fa8ff'], bomb: ['X', '#ff2f2f'], double: ['2', '#ffd34a'], teleport: ['T', '#ff4fd8']
	};

	const WALLS = [
		['#ff2fd6', '#1c0420'], ['#2fe6ff', '#03191f'], ['#ffb02f', '#1f1303'], ['#7cff4f', '#081c04'],
		['#ff4f6a', '#1f060a'], ['#9b7bff', '#0e0920'], ['#4fffc4', '#03190f'], ['#ffe94f', '#1c1a04']
	];

	const MODE_NAMES = { classic: 'CLASSIC', pack: 'MAZE PACK', shifting: 'SHIFTING', procedural: 'PROCEDURAL', mayhem: 'MAYHEM', darkness: 'DARKNESS', escape: 'ESCAPE', survival: 'SURVIVAL', hunter: 'HUNTER', daily: 'DAILY', custom: 'CUSTOM' };

	let low, lx, out, gl = null, glProg = null, glTex = null, ctx2d = null;
	let crt = true, curve = true;
	const cache = {};
	let mazeCache = null, mazeKey = '';
	let camX = 0, camY = 0; // escape: top left of the visible part of the maze, in pixels

	/* ---------- sprite building ---------- */

	function shade(hex, f) {
		const n = parseInt(hex.slice(1), 16);
		const r = Math.round(((n >> 16) & 255) * f), g = Math.round(((n >> 8) & 255) * f), b = Math.round((n & 255) * f);
		return 'rgb(' + Math.min(255, r) + ',' + Math.min(255, g) + ',' + Math.min(255, b) + ')';
	}

	function canvas(w, h) {
		const c = document.createElement('canvas');
		c.width = w;
		c.height = h;
		return c;
	}

	function plotMap(x, map, pal) {
		map.forEach(function (row, y) {
			for (let i = 0; i < row.length; i++) {
				const col = pal[row[i]];
				if (col) { x.fillStyle = col; x.fillRect(i, y, 1, 1); }
			}
		});
	}

	function pupils(x, eyes, look, big, pupilColor) {
		const dx = look === M.LEFT ? -1 : (look === M.RIGHT ? 1 : 0), dy = look === M.UP ? -1 : (look === M.DOWN ? 1 : 0);
		eyes.forEach(function (e) {
			x.fillStyle = '#ffffff';
			x.fillRect(e[0], e[1], e[2], e[3]);
			x.fillStyle = pupilColor;
			if (big) x.fillRect(e[0] + 1 + Math.max(0, dx + 1), e[1] + 1 + Math.max(0, dy), 2, 2);
			else x.fillRect(e[0] + (dx > 0 ? 1 : 0), e[1] + (dy < 0 ? 0 : 1), 1, 1);
		});
	}

	/* kind: cast key; mode: normal | fright | flash | eyes | sleep */
	function chaserSprite(kind, frame, look, mode) {
		const key = kind + frame + look + mode;
		if (cache[key]) return cache[key];
		const info = CAST[kind], shape = SHAPES[info.shape], c = canvas(13, 13), x = c.getContext('2d');
		const map = shape.map.map(function (row, i) { return frame && shape.alt[i] ? shape.alt[i] : row; });
		if (mode === 'eyes') {
			pupils(x, shape.eyes, look, shape.big, '#2a3cff');
		} else if (mode === 'fright' || mode === 'flash') {
			const body = mode === 'flash' ? '#f4f0ff' : '#5b49a8', ink = mode === 'flash' ? '#ff3355' : '#f4f0ff';
			plotMap(x, map, { X: body, D: body, A: body, W: body });
			x.fillStyle = ink;
			shape.eyes.forEach(function (e) { x.fillRect(e[0] + (e[2] >> 1), e[1] + 1, 1, 1); });
			for (let i = 3; i <= 9; i++) x.fillRect(i, 8 + (i % 2), 1, 1);
		} else {
			if (info.shape === 'hero') return heroSprite(frame, look, info.color);
			plotMap(x, map, { X: info.color, D: shade(info.color, 0.55), W: '#ffffff', A: info.color });
			if (mode === 'sleep') {
				x.fillStyle = shade(info.color, 0.4);
				shape.eyes.forEach(function (e) { x.fillRect(e[0], e[1] + e[3] - 1, e[2], 1); });
			} else pupils(x, shape.eyes, look, shape.big, kind === 'lurk' ? '#ff2020' : '#1a1430');
		}
		cache[key] = c;
		return c;
	}

	/* BYTE, our hero: static/hero.png, drawn at full detail on the supersampled canvas. The jaw (everything below
	   the mouth) slides up to chomp: frame 0 is shut, frame 2 is the picture as drawn. 16x16 logical, flipped for left */
	const FACE = new Image(), JAW_Y = 148, JAW = [23, 12, 0, 12];
	FACE.src = 'static/hero.png';

	function heroSprite(frame, look, tint) {
		const key = 'hero' + frame + (tint || '');
		if (cache[key]) return cache[key];
		const c = canvas(16 * SS, 16 * SS);
		c.logical = 16;
		if (!FACE.complete || !FACE.naturalWidth) return c;
		const n = FACE.naturalWidth, d = JAW[frame % 4], f = canvas(n, n), x = f.getContext('2d');
		x.drawImage(FACE, 0, 0, n, JAW_Y, 0, 0, n, JAW_Y);
		x.drawImage(FACE, 0, JAW_Y + d, n, n - JAW_Y - d, 0, JAW_Y, n, n - JAW_Y - d);
		if (tint) {
			const img = x.getImageData(0, 0, n, n), px = img.data, rgb = hexRgb(tint);
			for (let i = 0; i < px.length; i += 4) if (px[i] > 200 && px[i + 1] > 200 && px[i + 2] < 100) { px[i] = rgb[0]; px[i + 1] = rgb[1]; px[i + 2] = rgb[2]; }
			x.putImageData(img, 0, 0);
		}
		const cx = c.getContext('2d');
		cx.imageSmoothingEnabled = true;
		cx.imageSmoothingQuality = 'high';
		cx.drawImage(f, 0, 0, c.width, c.height);
		cache[key] = c;
		return c;
	}

	function itemSprite(name) {
		const key = 'item' + name;
		if (cache[key]) return cache[key];
		const it = ITEMS[name], c = canvas(10, 10);
		plotMap(c.getContext('2d'), it.map, it.pal);
		cache[key] = c;
		return c;
	}

	/* ---------- maze ---------- */

	function buildMaze(g) {
		const m = g.maze, mw = m.w * 8, mh = m.h * 8;
		const c = canvas(mw, mh), x = c.getContext('2d'), img = x.createImageData(mw, mh);
		const pal = WALLS[m.wall % WALLS.length];
		const line = hexRgb(g.cfg.darkness ? shade(pal[0], 0.8) : pal[0]), fill = hexRgb(pal[1]);
		const isWall = function (tx, ty) {
			if (ty < 0 || ty >= m.h) return true;
			if (tx < 0 || tx >= m.w) return M.cellAt(m, tx, ty) === M.C_WALL;
			return m.cells[ty * m.w + tx] === M.C_WALL;
		};
		const solid = new Uint8Array(mw * mh), INSET = 3;
		for (let ty = 0; ty < m.h; ty++) for (let tx = 0; tx < m.w; tx++) {
			if (!isWall(tx, ty)) continue;
			for (let py = 0; py < 8; py++) for (let px = 0; px < 8; px++) {
				let ok = true;
				for (let ny = -1; ny <= 1 && ok; ny++) for (let nx = -1; nx <= 1 && ok; nx++) {
					if ((nx || ny) && !isWall(tx + nx, ty + ny)) {
						const ddx = nx < 0 ? px + 1 : (nx > 0 ? 8 - px : 99), ddy = ny < 0 ? py + 1 : (ny > 0 ? 8 - py : 99);
						const d = nx && ny ? ddx + ddy - 1 : Math.min(ddx, ddy);
						if (d < INSET + (nx && ny ? 1 : 0)) ok = false;
					}
				}
				if (ok) solid[(ty * 8 + py) * mw + tx * 8 + px] = 1;
			}
		}
		for (let y = 0; y < mh; y++) for (let x2 = 0; x2 < mw; x2++) {
			const i = y * mw + x2;
			if (!solid[i]) continue;
			const edge = x2 === 0 || y === 0 || x2 === mw - 1 || y === mh - 1 ? false :
				!solid[i - 1] || !solid[i + 1] || !solid[i - mw] || !solid[i + mw];
			const edgeX = (x2 === 0 || x2 === mw - 1) && !solid[i - mw] !== !solid[i + mw];
			const col = edge || edgeX ? line : fill;
			img.data[i * 4] = col[0];
			img.data[i * 4 + 1] = col[1];
			img.data[i * 4 + 2] = col[2];
			img.data[i * 4 + 3] = 255;
		}
		x.putImageData(img, 0, 0);
		if (g.cfg.escape) return c;
		// house box with its door
		x.strokeStyle = pal[0];
		x.lineWidth = 1;
		x.strokeRect(10 * 8 + 3.5, 12 * 8 + 3.5, 8 * 8 - 7, 5 * 8 - 7);
		x.strokeRect(10 * 8 + 5.5, 12 * 8 + 5.5, 8 * 8 - 11, 5 * 8 - 11);
		x.clearRect(13 * 8, 12 * 8 + 2, 16, 5);
		x.fillStyle = '#ffb02f';
		x.fillRect(13 * 8, 12 * 8 + 4, 16, 2);
		return c;
	}

	function hexRgb(col) {
		if (col[0] === '#') { const n = parseInt(col.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
		return col.match(/\d+/g).map(Number);
	}

	function drawMaze(g, t, flash) {
		const key = g.level + ':' + g.maze.name + ':' + g.seed + ':' + g.gates.map(function (q) { return q.closed ? 1 : 0; }).join('') + (flash ? 'f' : '');
		if (key !== mazeKey || !mazeCache) {
			mazeCache = buildMaze(g);
			mazeKey = key;
		}
		if (flash && Math.floor(t / 12) % 2) {
			lx.globalCompositeOperation = 'source-over';
			lx.filter = 'grayscale(1) brightness(2.2)';
			lx.drawImage(mazeCache, 0, OY);
			lx.filter = 'none';
		} else lx.drawImage(mazeCache, 0, OY);
		// gates
		g.gates.forEach(function (q) {
			const px = q.x * 8, py = OY + q.y * 8, warn = g.gateT < 60 && Math.floor(t / 6) % 2;
			lx.fillStyle = q.closed ? (warn ? '#ffffff' : '#ff4fd8') : 'rgba(255,79,216,0.25)';
			if (q.closed) lx.fillRect(px + 1, py + 1, 6, 6);
			else { lx.fillRect(px + 1, py + 1, 1, 1); lx.fillRect(px + 6, py + 6, 1, 1); lx.fillRect(px + 6, py + 1, 1, 1); lx.fillRect(px + 1, py + 6, 1, 1); }
			if (q.closed) { lx.fillStyle = '#2a0630'; lx.fillRect(px + 2, py + 2 + (Math.floor(t / 8) % 4), 4, 1); }
		});
		// dots
		const dots = g.maze.dots;
		lx.fillStyle = '#ffe3c2';
		for (let i = 0; i < dots.length; i++) {
			if (dots[i] !== 1) continue;
			lx.fillRect((i % g.maze.w) * 8 + 3, OY + ((i / g.maze.w) | 0) * 8 + 3, 2, 2);
		}
		if (Math.floor(t / 10) % 2 === 0 || g.phase !== 'play') {
			lx.fillStyle = '#fff1dc';
			for (let i = 0; i < dots.length; i++) {
				if (dots[i] !== 2) continue;
				const px = (i % g.maze.w) * 8, py = OY + ((i / g.maze.w) | 0) * 8;
				lx.fillRect(px + 1, py + 2, 6, 4);
				lx.fillRect(px + 2, py + 1, 4, 6);
			}
		}
		if (g.cfg.escape) {
			// the exit: a pulsing portal
			const px = g.maze.exit[0] * 8, py = OY + g.maze.exit[1] * 8, k = Math.floor(t / 6) % 4;
			lx.fillStyle = '#2fe6ff';
			lx.fillRect(px - 1, py - 1, 10, 10);
			lx.fillStyle = '#000';
			lx.fillRect(px, py, 8, 8);
			lx.fillStyle = ['#ff2fd6', '#ffffff', '#2fe6ff', '#ffffff'][k];
			lx.fillRect(px + 3 - (k & 1), py + 3 - (k & 1), 2 + 2 * (k & 1), 2 + 2 * (k & 1));
		}
	}

	/* ---------- actors ---------- */

	function sx(v) { return Math.round(v / M.PX); }

	function drawSprite(img, x, y, flip, alpha) {
		lx.save();
		if (alpha !== undefined) lx.globalAlpha = alpha;
		const w = img.logical || img.width, o = w >> 1;
		y -= (w - 13) >> 1;
		if (flip) {
			lx.translate(x + o + 1, y);
			lx.scale(-1, 1);
			lx.drawImage(img, 0, 0, w, w);
		} else lx.drawImage(img, x - o, y, w, w);
		lx.restore();
	}

	function drawHero(g, t, x, y, dir, alpha) {
		const h = g.hero;
		const moving = g.phase === 'play' && h.dir !== M.NONE;
		const frame = moving ? Math.floor(t / 4) % 4 : 1;
		if (dir === M.LEFT || dir === M.RIGHT) h.face = dir;
		const img = heroSprite(frame, dir);
		drawSprite(img, x, y, (h.face || M.LEFT) === M.LEFT, alpha);
	}

	function drawDeath(g, x, y) {
		const k = 150 - g.phaseT;
		if (k < 30) { drawHero(g, 0, x, y - 6, g.hero.face || M.LEFT); return; }
		const p = (k - 30) / 90;
		if (p >= 1) return;
		const img = heroSprite(0, M.RIGHT);
		const S = img.width, ix = img.getContext('2d').getImageData(0, 0, S, S).data, q = (img.logical || S) / S, o = (img.logical || S) >> 1;
		for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
			const a = ix[(py * S + px) * 4 + 3];
			if (!a) continue;
			const n = ((px * 73 + py * 151 + 7) % 97) / 97;
			if (n < p) continue;
			const fall = Math.round(p * p * 18 * (0.5 + n));
			const i = (py * S + px) * 4;
			lx.fillStyle = n < p + 0.12 ? '#ffffff' : 'rgb(' + ix[i] + ',' + ix[i + 1] + ',' + ix[i + 2] + ')';
			lx.fillRect(x - o + px * q + (px * q - o) * p * 1.5, y - o + py * q + fall, q, q);
		}
	}

	function chaserMode(g, c) {
		if (c.state === 'eyes' || c.state === 'entering') return 'eyes';
		if (c.fright) return g.frightT < 120 && Math.floor(g.frightT / 12) % 2 ? 'flash' : 'fright';
		if (c.kind === 'dozer' && c.state === 'active' && c.awake === 0) return 'sleep';
		return 'normal';
	}

	function drawChaser(g, c, t, alphaOverride) {
		const info = CAST[c.kind], mode = chaserMode(g, c);
		const look = c.dir || M.DOWN;
		let alpha = info.alpha !== undefined && mode === 'normal' ? info.alpha : 1;
		if (alphaOverride !== undefined) alpha = alphaOverride;
		if (c.kind === 'warp' && c.warn && Math.floor(t / 3) % 2) alpha *= 0.3;
		if (c.kind === 'mini' && c.ttl < 120 && Math.floor(t / 4) % 2) alpha *= 0.3;
		const img = chaserSprite(c.kind, Math.floor(t / 8) % 2, look, mode);
		const x = sx(c.x), y = OY + sx(c.y) - 6;
		drawSprite(img, x, y, false, alpha);
		if (g.fx && g.fx.freeze > 0 && c.state === 'active') {
			lx.fillStyle = 'rgba(143,232,255,0.45)';
			lx.fillRect(x - 6, y, 13, 13);
		}
		if (mode === 'sleep' && Math.floor(t / 30) % 2) Font.draw(lx, 'Z', x + 3, y - 7, '#d0965a');
	}

	/* hunter: the player is a gang member, the BYTEs flee (and turn red and chase after a pill) */
	function drawHunt(g, t) {
		g.blocks.forEach(function (b) {
			const px = b.x * 8, py = OY + b.y * 8;
			lx.fillStyle = b.t < 60 && Math.floor(t / 4) % 2 ? '#ffffff' : '#b06bff';
			lx.fillRect(px, py, 8, 8);
			lx.fillStyle = '#1a0a2e';
			lx.fillRect(px + 2, py + 2, 4, 4);
		});
		const angry = g.frightT > 0 && !g.hero.immune && !(g.frightT < 120 && Math.floor(g.frightT / 12) % 2);
		g.prey.forEach(function (p) {
			if (p.caught) return;
			if (p.dir === M.LEFT || p.dir === M.RIGHT) p.face = p.dir;
			const frame = p.munch > 0 ? Math.floor(t / 3) % 4 : (p.dir ? Math.floor(t / 4) % 4 : 1);
			drawSprite(heroSprite(frame, p.dir, angry ? '#ff3355' : undefined), sx(p.x), OY + sx(p.y) - 6, (p.face || M.LEFT) === M.LEFT);
		});
		const h = g.hero, look = h.dir || M.LEFT;
		let mode = 'normal';
		if (g.phase === 'dying' || h.eyes) mode = 'eyes';
		else if (g.frightT > 0 && !h.immune) mode = g.frightT < 120 && Math.floor(g.frightT / 12) % 2 ? 'flash' : 'fright';
		drawSprite(chaserSprite(g.cfg.member, Math.floor(t / 8) % 2, look, mode), sx(h.x), OY + sx(h.y) - 6, false);
	}

	function drawActors(g, t) {
		if (g.cfg.hunter) { drawHunt(g, t); return; }
		const h = g.hero, hx = sx(h.x), hy = OY + sx(h.y);
		if (g.fruit) lx.drawImage(itemSprite(g.fruit.kind), sx(g.fruit.x) - 5, OY + sx(g.fruit.y) - 5);
		if (g.pickup) {
			const p = PICK[g.pickup.type], px = sx(g.pickup.x), py = OY + sx(g.pickup.y);
			const blink = g.pickup.t < 120 && Math.floor(t / 5) % 2;
			if (!blink) {
				lx.fillStyle = p[1];
				lx.fillRect(px - 5, py - 4, 11, 9);
				lx.fillRect(px - 4, py - 5, 9, 11);
				lx.fillStyle = '#000';
				lx.fillRect(px - 4, py - 3, 9, 7);
				Font.draw(lx, p[0], px - 4, py - 3, p[1]);
			}
		}
		if (g.decoy && Math.floor(t / 3) % 3) drawSprite(heroSprite(1, M.RIGHT, '#9fb0ff'), sx(g.decoy.x), OY + sx(g.decoy.y) - 6, false, 0.7);
		if (g.phase === 'dying') drawDeath(g, hx, hy);
		else {
			drawHero(g, t, hx, hy - 6, h.dir || h.face || M.LEFT, g.fx.phase > 0 ? 0.55 : undefined);
			if (g.fx.shield) {
				lx.strokeStyle = Math.floor(t / 4) % 2 ? '#3fa8ff' : '#bfe4ff';
				lx.beginPath();
				lx.arc(hx + 0.5, hy + 0.5, 9, 0, Math.PI * 2);
				lx.stroke();
			}
		}
		if (g.phase !== 'dying' || 150 - g.phaseT < 30) {
			if (g.phase !== 'clear') g.chasers.forEach(function (c) { drawChaser(g, c, t, g.cfg.darkness ? 0 : undefined); });
		}
	}

	function drawDarkness(g, t) {
		const h = g.hero, hx = sx(h.x), hy = OY + sx(h.y);
		const r = g.phase === 'dying' ? 70 : 44 + (g.fx.boots > 0 ? 6 : 0);
		const grad = lx.createRadialGradient(hx, hy, r * 0.35, hx, hy, r);
		grad.addColorStop(0, 'rgba(0,0,0,0)');
		grad.addColorStop(1, 'rgba(0,0,0,0.97)');
		lx.fillStyle = grad;
		lx.fillRect(camX, OY + camY, W, M.ROWS * 8);
		if (g.phase === 'clear' || (g.phase === 'dying' && 150 - g.phaseT >= 30)) return;
		g.chasers.forEach(function (c) {
			const x = sx(c.x), y = OY + sx(c.y);
			const near = Math.max(0, 1 - Math.hypot(x - hx, y - hy) / r);
			const glow = lx.createRadialGradient(x, y, 0, x, y, 10);
			glow.addColorStop(0, chaserMode(g, c) === 'normal' ? CAST[c.kind].color : '#8070ff');
			glow.addColorStop(1, 'rgba(0,0,0,0)');
			lx.globalAlpha = 0.28 + 0.1 * Math.sin(t / 9 + c.id);
			lx.fillStyle = glow;
			lx.fillRect(x - 10, y - 10, 20, 20);
			lx.globalAlpha = 1;
			drawChaser(g, c, t, 0.25 + near * 0.75);
		});
	}

	function drawPopups(g) {
		g.popups.forEach(function (p) {
			const txt = p.text, x = sx(p.x) - txt.length * 4, y = OY + sx(p.y) - 4 - Math.round((90 - p.t) / 10);
			Font.draw(lx, txt, Math.max(camX, Math.min(camX + W - txt.length * 8, x)), y, /^\d+$/.test(txt) ? '#3ff0ff' : '#ffd34a');
		});
	}

	/* ---------- HUD ---------- */

	function drawHud(g, hi, t, label) {
		if (Math.floor(t / 20) % 2 === 0 || !g || g.over) Font.draw(lx, '1UP', 24, 0, '#ff4fd8');
		Font.draw(lx, 'HIGH SCORE', 72, 0, '#ff4fd8');
		const score = g ? g.score : 0;
		Font.draw(lx, String(score || '00'), 56 - String(score || '00').length * 8, 9, '#ffffff');
		const his = String(Math.max(hi || 0, score) || '00');
		Font.draw(lx, his, 136 - his.length * 8, 9, '#ffffff');
		if (label) Font.draw(lx, label, W - 4 - label.length * 8, 9, '#3ff0ff');
		if (!g) return;
		for (let i = 0; i < Math.min(g.lives - 1, 5); i++) {
			if (g.cfg.hunter) lx.drawImage(chaserSprite(g.cfg.member, 0, M.RIGHT, 'normal'), 9 + i * 17, H - 15);
			else lx.drawImage(heroSprite(1, M.RIGHT), 8 + i * 17, H - 16, 16, 16);
		}
		let x = W - 14;
		for (let l = g.level; l >= Math.max(1, g.level - 6); l--) {
			lx.drawImage(itemSprite(M.bonusFor(l)[0]), x, H - 13);
			x -= 12;
		}
		if (g.cfg.escape && g.maze.exit) {
			const left = String(M.escapeTime(g));
			Font.draw(lx, 'T', 88, H - 12, '#ff4fd8');
			Font.draw(lx, left, 98, H - 12, M.escapeTime(g) < 20 && Math.floor(t / 15) % 2 ? '#ff3355' : '#ffd34a');
		}
		if (g.cfg.hunter && g.prey) {
			// ability: name when ready, seconds of cooldown otherwise. RAZOR's speed is always on
			const name = { razor: 'FAST', vex: 'DASH', murk: 'WALL', fizz: 'WARP' }[g.cfg.member];
			if (g.abil > 0) Font.draw(lx, String(Math.ceil(g.abil / M.TPS)), 88, H - 12, '#55577a');
			else Font.draw(lx, name, 88, H - 12, CAST[g.cfg.member].color);
		}
		if (g.cfg.survival) {
			const s = Math.floor(g.survT / M.TPS);
			Font.draw(lx, 'T', 88, H - 12, '#ff4fd8');
			Font.draw(lx, Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'), 98, H - 12, '#ffd34a');
		}
		if (g.cfg.mayhem && g.fx) {
			let fx = 88;
			['boots', 'freeze', 'magnet', 'phase', 'double'].forEach(function (k) {
				if (g.fx[k] > 0) { Font.draw(lx, PICK[k][0], fx, H - 12, PICK[k][1]); fx += 9; }
			});
			if (g.fx.shield) Font.draw(lx, 'S', fx, H - 12, PICK.shield[1]);
		}
	}

	function drawPhaseText(g, t) {
		if (g.phase === 'start') {
			Font.center(lx, 'PLAYER ONE', OY + 11 * 8, '#3ff0ff');
			Font.center(lx, 'GET SET!', OY + 17 * 8, '#ffd34a');
		} else if (g.phase === 'ready') Font.center(lx, 'GET SET!', OY + 17 * 8, '#ffd34a');
		if (g.phase === 'start' || (g.phase === 'ready' && g.phaseT > 90)) {
			const name = g.maze.name;
			Font.center(lx, name, OY + 23 * 8 + 1, '#ffffff');
		}
	}

	/* ---------- intermissions ---------- */

	function drawIntermission(g, t) {
		const k = 480 - g.phaseT, mid = OY + 15 * 8;
		const titles = { 1: 'THE HEIST', 2: 'TRAFFIC JAM', 3: 'NIGHT SHIFT' };
		Font.center(lx, 'INTERMISSION', OY + 4 * 8, '#ff4fd8');
		Font.center(lx, titles[g.interKind], OY + 6 * 8, '#3ff0ff');
		lx.fillStyle = '#2fe6ff';
		lx.fillRect(0, mid + 10, W, 1);
		const f = Math.floor(t / 4) % 4;
		if (g.interKind === 1) {
			// FIZZ grabs the bonus item and runs, BYTE gives chase, FIZZ trips and flees in a panic
			const stop = 60;
			if (k < 130) {
				const fx = W + 10 - k * 1.33;
				drawSprite(chaserSprite('fizz', f % 2, M.LEFT, 'normal'), Math.round(fx), mid - 6);
				lx.drawImage(itemSprite('gem'), Math.round(fx) - 18, mid - 4);
				drawSprite(heroSprite(f, M.LEFT), Math.round(fx + 44), mid - 6, true);
			} else if (k < 230) {
				const hop = k < 160 ? Math.abs(((k - 130) % 16) - 8) : 0;
				drawSprite(chaserSprite('fizz', 0, M.UP, 'normal'), stop, mid - 6 - hop);
				lx.drawImage(itemSprite('gem'), Math.round(stop - 30 - Math.min(20, (k - 130) * 0.5)), mid - 4);
				drawSprite(heroSprite(f, M.LEFT), Math.round(stop + 44 - (k - 130) * 0.25), mid - 6, true);
				if (k > 170) Font.draw(lx, '!', stop - 3, mid - 20, '#ffffff');
			} else {
				const fx = stop + (k - 230) * 1.6;
				drawSprite(chaserSprite('fizz', f % 2, M.RIGHT, 'fright'), Math.round(fx), mid - 6);
				drawSprite(heroSprite(f, M.RIGHT), Math.round(fx - 26), mid - 6);
				Font.center(lx, '+2000', mid - 26, '#3ff0ff');
			}
		} else if (g.interKind === 2) {
			// the gang marches in a conga line, VEX stalls, everybody piles up, BYTE strolls past
			const order = ['razor', 'vex', 'murk', 'fizz'];
			const stop = 112;
			order.forEach(function (kind, i) {
				let x = -10 + k * 0.9 - i * 18;
				if (k > 140) x = Math.min(x, stop - i * (k > 200 ? 9 : 18));
				drawSprite(chaserSprite(kind, f % 2, M.RIGHT, k > 220 && i > 0 ? 'fright' : 'normal'), Math.round(x), mid - 6);
			});
			if (k > 200) Font.draw(lx, '?!', stop - 8, mid - 20, '#ffffff');
			if (k > 260) drawSprite(heroSprite(f, M.LEFT), Math.round(W + 10 - (k - 260) * 1.1), mid - 22, true);
		} else {
			// lights out: only eyes are visible, then the lights snap back on
			const lit = k > 300;
			['razor', 'vex', 'murk', 'fizz'].forEach(function (kind, i) {
				const x = 30 + i * 46 + Math.round(Math.sin((k + i * 40) / 25) * 12), y = mid - 6 + Math.round(Math.cos((k + i * 30) / 30) * 8);
				drawSprite(chaserSprite(kind, f % 2, i % 2 ? M.LEFT : M.RIGHT, lit ? 'fright' : 'eyes'), x, y);
			});
			if (lit) {
				drawSprite(heroSprite(f, M.RIGHT), Math.round(-10 + (k - 300) * 1.6), mid + 14);
				Font.center(lx, 'BOO!', mid - 30, '#ffd34a');
			}
		}
	}

	/* ---------- public scenes ---------- */

	function game(g, t, hi, label) {
		clear();
		if (g.phase === 'intermission') {
			drawIntermission(g, t);
		} else {
			if (g.cfg.escape) {
				// the camera stays centered on BYTE, stopping at the edges of the maze
				const vh = M.ROWS * 8;
				camX = Math.max(0, Math.min(g.maze.w * 8 - W, sx(g.hero.x) - (W >> 1)));
				camY = Math.max(0, Math.min(g.maze.h * 8 - vh, sx(g.hero.y) - (vh >> 1)));
				lx.save();
				lx.beginPath();
				lx.rect(0, OY, W, vh);
				lx.clip();
				lx.translate(-camX, -camY);
			} else camX = camY = 0;
			drawMaze(g, t, g.phase === 'clear');
			drawActors(g, t);
			if (g.cfg.darkness) drawDarkness(g, t);
			drawPopups(g);
			if (g.cfg.escape) lx.restore();
			drawPhaseText(g, t);
		}
		drawHud(g, hi, t, label);
	}

	function clear() {
		lx.globalAlpha = 1;
		lx.fillStyle = '#000';
		lx.fillRect(0, 0, W, H);
	}

	function present() {
		if (gl) {
			const w = out.width, h = out.height;
			gl.viewport(0, 0, w, h);
			gl.bindTexture(gl.TEXTURE_2D, glTex);
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, low);
			gl.uniform2f(gl.getUniformLocation(glProg, 'res'), W, H);
			gl.uniform2f(gl.getUniformLocation(glProg, 'outRes'), w, h);
			gl.uniform1f(gl.getUniformLocation(glProg, 'crt'), crt ? 1 : 0);
			gl.uniform1f(gl.getUniformLocation(glProg, 'curve'), crt && curve ? 1 : 0);
			gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
		} else {
			ctx2d.imageSmoothingEnabled = false;
			ctx2d.drawImage(low, 0, 0, out.width, out.height);
			if (crt) {
				ctx2d.globalCompositeOperation = 'lighter';
				ctx2d.globalAlpha = 0.35;
				ctx2d.filter = 'blur(' + Math.round(out.width / 160) + 'px)';
				ctx2d.drawImage(low, 0, 0, out.width, out.height);
				ctx2d.filter = 'none';
				ctx2d.globalAlpha = 1;
				ctx2d.globalCompositeOperation = 'source-over';
			}
		}
		out.parentNode.classList.toggle('crt', crt);
	}

	function resize() {
		const r = out.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
		const k = Math.min(4, Math.max(1, r.width * dpr / W));
		const w = Math.round(W * k), h = Math.round(H * k);
		if (out.width !== w || out.height !== h) { out.width = w; out.height = h; }
	}

	function initGL() {
		try {
			gl = out.getContext('webgl', { antialias: false, preserveDrawingBuffer: true });
		} catch (e) { gl = null; }
		if (!gl) return false;
		const vs = 'attribute vec2 p; varying vec2 uv; void main() { uv = p * 0.5 + 0.5; uv.y = 1.0 - uv.y; gl_Position = vec4(p, 0.0, 1.0); }';
		const fs = [
			'precision mediump float;',
			'uniform sampler2D tex; uniform vec2 res; uniform vec2 outRes; uniform float crt; uniform float curve; varying vec2 uv;',
			'vec2 warp(vec2 q) { vec2 c = q * 2.0 - 1.0; c *= 1.0 + curve * vec2(c.y * c.y * 0.045, c.x * c.x * 0.06); return c * 0.5 + 0.5; }',
			'vec3 tap(vec2 q) { return texture2D(tex, q).rgb; }',
			'void main() {',
			'  vec2 q = warp(uv);',
			'  if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }',
			'  vec3 col = tap(q);',
			'  if (crt > 0.5) {',
			'    vec2 px = 1.0 / res; vec3 glow = vec3(0.0);',
			'    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { glow += tap(q + vec2(float(i), float(j)) * px * 1.6); }',
			'    glow /= 9.0;',
			'    float line = 0.62 + 0.38 * pow(abs(sin(q.y * res.y * 3.14159)), 0.6);',
			'    float mask = 0.9 + 0.1 * step(0.5, fract(uv.x * outRes.x / 3.0));',
			'    col = col * line * mask * 1.15 + glow * 0.65;',
			'    vec2 v = q * (1.0 - q.yx); float vig = pow(v.x * v.y * 18.0, 0.22);',
			'    col *= clamp(vig, 0.0, 1.0);',
			'  }',
			'  gl_FragColor = vec4(col, 1.0);',
			'}'
		].join('\n');
		const sh = function (type, src) {
			const s = gl.createShader(type);
			gl.shaderSource(s, src);
			gl.compileShader(s);
			if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
			return s;
		};
		try {
			glProg = gl.createProgram();
			gl.attachShader(glProg, sh(gl.VERTEX_SHADER, vs));
			gl.attachShader(glProg, sh(gl.FRAGMENT_SHADER, fs));
			gl.linkProgram(glProg);
			gl.useProgram(glProg);
		} catch (e) { gl = null; return false; }
		const buf = gl.createBuffer();
		gl.bindBuffer(gl.ARRAY_BUFFER, buf);
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
		const loc = gl.getAttribLocation(glProg, 'p');
		gl.enableVertexAttribArray(loc);
		gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
		glTex = gl.createTexture();
		gl.bindTexture(gl.TEXTURE_2D, glTex);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
		return true;
	}

	function init(display) {
		out = display;
		low = canvas(W * SS, H * SS);
		lx = low.getContext('2d');
		lx.scale(SS, SS);
		lx.imageSmoothingEnabled = false;
		if (!initGL()) ctx2d = out.getContext('2d');
		resize();
		window.addEventListener('resize', resize);
	}

	function setCrt(on, curved) {
		crt = on;
		curve = curved;
	}

	return {
		W: W, H: H, OY: OY, CAST: CAST, MODE_NAMES: MODE_NAMES, PICK: PICK,
		chaserSprite: chaserSprite, clear: clear, ctx: function () { return lx; }, drawHud: drawHud, drawSprite: drawSprite,
		game: game, heroSprite: heroSprite, init: init, itemSprite: itemSprite, present: present, resize: resize, setCrt: setCrt,
		usingGL: function () { return !!gl; }
	};
})();
