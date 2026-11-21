// acid-maze - Developed by acidvegas in JavaScript (https://github.com/acidvegas)
// static/core.js

/* acid-maze - deterministic game core (developed by acidvegas)
 *
 * Shared by the browser and the server replay (QuickJS). Fixed 60 Hz timestep,
 * integer fixed-point positions (1 tile = 8 px = 2048 units), seeded PRNG.
 * Never use Date, Math.random or floating point trig in here. */

(function (root) {
'use strict';

const TILE = 2048, HALF = 1024, PX = 256;
const COLS = 28, ROWS = 31;
const TPS = 60, MAX_TICKS = TPS * 60 * 60;
const NONE = 0, UP = 1, LEFT = 2, DOWN = 3, RIGHT = 4;
const DX = [0, 0, -1, 0, 1], DY = [0, -1, 0, 1, 0], OPP = [0, 3, 4, 1, 2];
const C_PATH = 0, C_WALL = 1, C_HOUSE = 2, C_DOOR = 3;
const HIT = 6 * PX;
const SIGHT = 64; // escape: squared tile distance at which a patrolling chaser spots BYTE

const MODES = ['classic', 'pack', 'shifting', 'procedural', 'mayhem', 'darkness', 'escape', 'survival', 'hunter', 'daily', 'custom'];
const TWISTS = ['pack', 'procedural', 'shifting', 'mayhem', 'darkness', 'escape'];
const GANG = ['razor', 'vex', 'murk', 'fizz'];
const SPECIALS = ['shard', 'warp', 'phaze', 'echo', 'dozer', 'lurk', 'munch'];
const PICKUPS = ['boots', 'freeze', 'magnet', 'phase', 'decoy', 'shield', 'bomb', 'double', 'teleport'];
const BONUS = [['chip', 100], ['battery', 300], ['floppy', 500], ['floppy', 500], ['cassette', 700], ['cassette', 700], ['joystick', 1000], ['joystick', 1000], ['gem', 2000], ['gem', 2000], ['rocket', 3000], ['rocket', 3000], ['key', 5000]];
const FRIGHT = [0, 360, 300, 260, 220, 200, 240, 180, 150, 120, 240, 150, 90, 90, 180, 60, 60, 0, 60, 0];
const INTERMISSIONS = { 2: 1, 5: 2, 9: 3, 13: 1, 17: 2 };

/* Hand designed mazes. Each is the left half (14 columns) and gets mirrored.
 * # wall  . dot  o power pill  (space) empty path  t tunnel  H house  - door */
const MAZES = {
	classic: { name: 'NEON ALLEY', wall: 0, rows: [
		'##############',
		'#......##.....',
		'#.####.##.##.#',
		'#o####.##.##.#',
		'#.####.##.##.#',
		'#............#',
		'#.####.#####.#',
		'#.####.#####.#',
		'#......##....#',
		'######.##.####',
		'######.##.####',
		'######.##     ',
		'######.## ###-',
		'######.## #HHH',
		'tttttt.   #HHH',
		'######.## #HHH',
		'######.## ####',
		'######.##     ',
		'######.##.####',
		'######.##.####',
		'#.............',
		'#.####.##.##.#',
		'#.####.##.##.#',
		'#o............',
		'###.##.#####.#',
		'###.##.#####.#',
		'#............#',
		'#.####.#####.#',
		'#.####.#####.#',
		'#.............',
		'##############'
	] },
	zigzag: { name: 'ZIGZAG CITY', wall: 1, rows: [
		'##############',
		'#o...#.......#',
		'#.##.#.#####.#',
		'#.##...#####.#',
		'#.####.#.....#',
		'#......#.###.#',
		'#.####.#.###.#',
		'#.####...###..',
		'#......#.#####',
		'###.##.#.#####',
		'###.##.#..####',
		'###.##.##     ',
		'###.##.## ###-',
		'###.##.## #HHH',
		'ttt...... #HHH',
		'###.##.## #HHH',
		'###.##.## ####',
		'###.##.##     ',
		'###.##.#..####',
		'#......#.#####',
		'#.####.#.#####',
		'#.####.#.....#',
		'#o.....#.###.#',
		'###.##........',
		'#...##.#####.#',
		'#.####.#####.#',
		'#............#',
		'#.##.####.##.#',
		'#.##.####.##.#',
		'#.............',
		'##############'
	] },
	chambers: { name: 'THE CHAMBERS', wall: 2, rows: [
		'##############',
		'#............#',
		'#.###.####.#.#',
		'#o###.####.#.#',
		'#.....#....#..',
		'#.###.#.####.#',
		'#.###...####.#',
		'#.#####.####.#',
		'#.......#....#',
		'#####.#.#.####',
		'#####.#.#.####',
		'#####...#     ',
		'#####.### ###-',
		'#####.### #HHH',
		'tttt..... #HHH',
		'#####.### #HHH',
		'#####.### ####',
		'#####...#     ',
		'#####.#.#.####',
		'#.....#...####',
		'#.###.#.#.....',
		'#.###...#.##.#',
		'#o#####.#.##.#',
		'#.......#.....',
		'###.###.####.#',
		'#............#',
		'#.##.#####.#.#',
		'#.##.#####.#.#',
		'#.............',
		'##############',
		'##############'
	] },
	arena: { name: 'CIRCUIT ARENA', wall: 3, rows: [
		'##############',
		'#.....#......#',
		'#.###.#.####.#',
		'#o#...#...##.#',
		'#.#.#####.##.#',
		'#...#.....#...',
		'###.#.###.#.##',
		'#.......#...##',
		'#.###.#.#.####',
		'#.###.#.#.####',
		'#.....#.#.####',
		'###.###.#     ',
		'###.###.# ###-',
		'###.###.# #HHH',
		'ttt.....  #HHH',
		'###.###.# #HHH',
		'###.###.# ####',
		'###.###.#     ',
		'###.###.#.####',
		'#.....#.#.####',
		'#.###.#.......',
		'#.###.#.##.#.#',
		'#o..#...##.#.#',
		'###.#.#.......',
		'#...#.#.####.#',
		'#.###.#......#',
		'#.###.#.####.#',
		'#.....#......#',
		'#.###.#.####.#',
		'#.............',
		'##############'
	] }
};
const PACK = ['zigzag', 'chambers', 'arena', 'classic'];


/* ---------- PRNG (mulberry32) ---------- */

function Rng(seed) {
	this.s = seed >>> 0;
}
Rng.prototype.next = function () {
	this.s = (this.s + 0x6D2B79F5) >>> 0;
	let t = this.s;
	t = Math.imul(t ^ (t >>> 15), t | 1);
	t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
	return (t ^ (t >>> 14)) >>> 0;
};
Rng.prototype.int = function (n) {
	return this.next() % n;
};


/* ---------- config ---------- */

function resolveConfig(mode, seed, twists) {
	const cfg = { mode: mode, maze: 'classic', shifting: false, mayhem: false, darkness: false, escape: false, survival: false, hunter: false, member: '' };
	if (mode === 'pack') cfg.maze = 'pack';
	else if (mode === 'shifting') { cfg.maze = 'pack'; cfg.shifting = true; }
	else if (mode === 'procedural') cfg.maze = 'procedural';
	else if (mode === 'mayhem') cfg.mayhem = true;
	else if (mode === 'darkness') { cfg.maze = 'pack'; cfg.darkness = true; }
	else if (mode === 'escape') { cfg.maze = 'escape'; cfg.escape = true; }
	else if (mode === 'survival') cfg.survival = true;
	else if (mode === 'hunter') { cfg.maze = 'pack'; cfg.hunter = true; cfg.member = GANG.indexOf(twists) >= 0 ? twists : 'razor'; }
	else if (mode === 'daily') {
		const r = new Rng(seed ^ 0x5EED);
		cfg.maze = ['classic', 'pack', 'procedural'][r.int(3)];
		cfg.shifting = r.int(2) === 1;
		cfg.mayhem = r.int(2) === 1;
		cfg.darkness = r.int(5) < 2;
		if (!cfg.shifting && !cfg.mayhem && !cfg.darkness) cfg.mayhem = true;
		if (cfg.maze === 'classic' && !(cfg.shifting && cfg.mayhem)) cfg.shifting = true;
		if (r.int(4) === 0) { cfg.maze = 'escape'; cfg.escape = true; cfg.shifting = false; }
	} else if (mode === 'custom') {
		const list = (twists || '').split('+');
		if (list.indexOf('pack') >= 0) cfg.maze = 'pack';
		if (list.indexOf('procedural') >= 0) cfg.maze = 'procedural';
		cfg.shifting = list.indexOf('shifting') >= 0;
		cfg.mayhem = list.indexOf('mayhem') >= 0;
		cfg.darkness = list.indexOf('darkness') >= 0;
		if (list.indexOf('escape') >= 0) { cfg.maze = 'escape'; cfg.escape = true; cfg.shifting = false; }
	}
	return cfg;
}

function normalizeTwists(twists) {
	const list = (twists || '').split('+');
	return TWISTS.filter(function (t) { return list.indexOf(t) >= 0; }).join('+');
}


/* ---------- maze building ---------- */

function emptyMaze(name, wall, w, h) {
	w = w || COLS;
	h = h || ROWS;
	return {
		name: name, wall: wall, w: w, h: h,
		cells: new Uint8Array(w * h),
		dots: new Uint8Array(w * h),
		tunnel: new Uint8Array(w * h),
		dotCount: 0
	};
}

function inHouseBox(x, y) {
	return y >= 12 && y <= 16 && x >= 10 && x <= 17;
}

function parseMaze(def) {
	const m = emptyMaze(def.name, def.wall);
	for (let y = 0; y < ROWS; y++) {
		const half = def.rows[y];
		const row = half + half.split('').reverse().join('');
		for (let x = 0; x < COLS; x++) {
			const ch = row[x], i = y * COLS + x;
			if (ch === '#') m.cells[i] = C_WALL;
			else if (ch === 'H') m.cells[i] = C_HOUSE;
			else if (ch === '-') m.cells[i] = C_DOOR;
			else {
				m.cells[i] = C_PATH;
				if (ch === '.') m.dots[i] = 1;
				else if (ch === 'o') m.dots[i] = 2;
				else if (ch === 't') m.tunnel[i] = 1;
			}
			if (inHouseBox(x, y) && m.cells[i] === C_WALL) m.cells[i] = C_HOUSE;
		}
	}
	finishMaze(m);
	return m;
}

function finishMaze(m) {
	m.dotCount = 0;
	for (let i = 0; i < m.dots.length; i++) if (m.dots[i]) m.dotCount++;
}

/* Procedural maze: a symmetric lattice graph with edges removed at random while
 * every node keeps degree >= 2 (no dead ends) and the graph stays connected. */
function proceduralMaze(seed, level) {
	const r = new Rng((seed ^ Math.imul(level, 0x9E3779B1)) >>> 0);
	const XS = [1, 5, 9, 18, 22, 26], YS = [1, 5, 8, 11, 14, 17, 20, 23, 26, 29];
	const nodes = [], index = {};
	for (let j = 0; j < YS.length; j++) for (let i = 0; i < XS.length; i++) {
		index[XS[i] + ',' + YS[j]] = nodes.length;
		nodes.push([XS[i], YS[j]]);
	}
	const edges = [];
	const key = function (a, b) { return a < b ? a + ':' + b : b + ':' + a; };
	const alive = {};
	for (let j = 0; j < YS.length; j++) for (let i = 0; i < XS.length; i++) {
		const a = index[XS[i] + ',' + YS[j]];
		if (i + 1 < XS.length && !(XS[i] === 9 && YS[j] === 14)) edges.push([a, index[XS[i + 1] + ',' + YS[j]]]);
		if (j + 1 < YS.length) edges.push([a, index[XS[i] + ',' + YS[j + 1]]]);
	}
	edges.forEach(function (e) { alive[key(e[0], e[1])] = true; });
	const mirrorNode = function (n) { return index[(27 - nodes[n][0]) + ',' + nodes[n][1]]; };
	const required = {};
	[[9, 11, 18, 11], [9, 17, 18, 17], [9, 23, 18, 23], [9, 11, 9, 14], [9, 14, 9, 17], [18, 11, 18, 14], [18, 14, 18, 17]].forEach(function (q) {
		required[key(index[q[0] + ',' + q[1]], index[q[2] + ',' + q[3]])] = true;
	});
	const adj = nodes.map(function () { return []; });
	edges.forEach(function (e) { adj[e[0]].push(e[1]); adj[e[1]].push(e[0]); });
	const degree = function (n) {
		let d = 0;
		adj[n].forEach(function (o) { if (alive[key(n, o)]) d++; });
		return d;
	};
	const connected = function () {
		const seen = new Uint8Array(nodes.length), stack = [0];
		seen[0] = 1;
		let count = 1;
		while (stack.length) {
			const n = stack.pop();
			adj[n].forEach(function (o) {
				if (!seen[o] && alive[key(n, o)]) { seen[o] = 1; count++; stack.push(o); }
			});
		}
		return count === nodes.length;
	};
	const order = edges.filter(function (e) { return nodes[e[0]][0] <= 13 || nodes[e[1]][0] <= 13; });
	for (let i = order.length - 1; i > 0; i--) {
		const k = r.int(i + 1), t = order[i];
		order[i] = order[k];
		order[k] = t;
	}
	const target = 14 + r.int(8);
	let removed = 0;
	for (let i = 0; i < order.length && removed < target; i++) {
		const e = order[i], k1 = key(e[0], e[1]), k2 = key(mirrorNode(e[0]), mirrorNode(e[1]));
		if (required[k1] || !alive[k1]) continue;
		alive[k1] = false;
		alive[k2] = false;
		const touched = [e[0], e[1], mirrorNode(e[0]), mirrorNode(e[1])];
		if (touched.some(function (n) { return degree(n) < 2; }) || !connected()) {
			alive[k1] = true;
			alive[k2] = true;
		} else removed++;
	}
	const m = emptyMaze('SECTOR ' + level, 4 + (level % 4));
	m.cells.fill(C_WALL);
	const carve = function (x, y) { m.cells[y * COLS + x] = C_PATH; m.dots[y * COLS + x] = 1; };
	edges.forEach(function (e) {
		if (!alive[key(e[0], e[1])]) return;
		const a = nodes[e[0]], b = nodes[e[1]];
		for (let x = Math.min(a[0], b[0]); x <= Math.max(a[0], b[0]); x++) for (let y = Math.min(a[1], b[1]); y <= Math.max(a[1], b[1]); y++) carve(x, y);
	});
	const ty = [8, 14, 20][r.int(3)];
	for (let x = 0; x < COLS; x++) {
		if (x <= 1 || x >= 26) {
			const i = ty * COLS + x;
			m.cells[i] = C_PATH;
			if (x === 0 || x === 27) { m.dots[i] = 0; m.tunnel[i] = 1; }
		}
	}
	for (let y = 10; y <= 18; y++) for (let x = 8; x <= 19; x++) {
		const i = y * COLS + x;
		if (y >= 11 && y <= 17 && x >= 9 && x <= 18) m.dots[i] = 0;
		if (inHouseBox(x, y)) { m.cells[i] = C_HOUSE; m.dots[i] = 0; }
	}
	m.cells[12 * COLS + 13] = C_DOOR;
	m.cells[12 * COLS + 14] = C_DOOR;
	[[1, 5], [26, 5], [1, 23], [26, 23]].forEach(function (p) { m.dots[p[1] * COLS + p[0]] = 2; });
	finishMaze(m);
	return m;
}

/* Escape maze: a labyrinth several screens big that grows every level, carved by a seeded depth first walk with
 * extra walls knocked out for loops. The exit is a random cell far (by path) from the start, the gang patrols
 * from spawn points away from the start, and dots and pills are sparse. */
function escapeMaze(seed, level) {
	const r = new Rng((seed ^ Math.imul(level, 0x85EBCA6B) ^ 0xE5CA9E) >>> 0);
	const cw = Math.min(55, 20 + 7 * level), ch = Math.min(61, 22 + 8 * level);
	const w = cw * 2 + 1, h = ch * 2 + 1;
	const m = emptyMaze('ESCAPE ' + level, level % 8, w, h);
	m.cells.fill(C_WALL);
	const seen = new Uint8Array(cw * ch), stack = [r.int(cw * ch)];
	seen[stack[0]] = 1;
	m.cells[(((stack[0] / cw) | 0) * 2 + 1) * w + (stack[0] % cw) * 2 + 1] = C_PATH;
	while (stack.length) {
		const c = stack[stack.length - 1], cx = c % cw, cy = (c / cw) | 0, next = [];
		for (let d = 1; d <= 4; d++) {
			const nx = cx + DX[d], ny = cy + DY[d];
			if (nx >= 0 && ny >= 0 && nx < cw && ny < ch && !seen[ny * cw + nx]) next.push(d);
		}
		if (!next.length) { stack.pop(); continue; }
		const d = next[r.int(next.length)], n = (cy + DY[d]) * cw + cx + DX[d];
		seen[n] = 1;
		m.cells[(cy * 2 + 1 + DY[d]) * w + cx * 2 + 1 + DX[d]] = C_PATH;
		m.cells[(cy * 2 + 1 + DY[d] * 2) * w + cx * 2 + 1 + DX[d] * 2] = C_PATH;
		stack.push(n);
	}
	for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
		if ((x + y) % 2 === 0 || m.cells[y * w + x] !== C_WALL) continue;
		if (r.int(7) === 0) m.cells[y * w + x] = C_PATH;
	}
	const sx = r.int(cw) * 2 + 1, sy = r.int(ch) * 2 + 1;
	const dist = new Int32Array(w * h).fill(-1), q = [sy * w + sx];
	dist[q[0]] = 0;
	let far = 0;
	for (let qi = 0; qi < q.length; qi++) {
		const i = q[qi];
		far = Math.max(far, dist[i]);
		for (let d = 1; d <= 4; d++) {
			const j = i + DX[d] + DY[d] * w;
			if (m.cells[j] === C_PATH && dist[j] < 0) { dist[j] = dist[i] + 1; q.push(j); }
		}
	}
	const exits = [], spawns = [];
	for (let i = 0; i < q.length; i++) {
		const t = q[i], x = t % w, y = (t / w) | 0;
		if (x % 2 === 0 || y % 2 === 0) continue;
		if (dist[t] * 5 >= far * 4) exits.push(t);
		if (dist[t] >= 24 && dist2(x, y, sx, sy) >= 144) spawns.push(t);
	}
	const exit = exits[r.int(exits.length)];
	m.start = [sx, sy];
	m.exit = [exit % w, (exit / w) | 0];
	m.par = Math.floor(w * h / 20);
	for (let i = spawns.length - 1; i > 0; i--) {
		const k = r.int(i + 1), t = spawns[i];
		spawns[i] = spawns[k];
		spawns[k] = t;
	}
	m.spawns = spawns.filter(function (t) { return t !== exit; }).slice(0, Math.min(24, Math.floor(w * h / 400))).map(function (t) { return [t % w, (t / w) | 0]; });
	for (let i = 0; i < q.length; i++) if (q[i] !== q[0] && q[i] !== exit && r.int(10) === 0) m.dots[q[i]] = 1;
	for (let k = 0; k < Math.min(8, 3 + level); k++) {
		const t = q[1 + r.int(q.length - 1)];
		if (t !== exit) m.dots[t] = 2;
	}
	finishMaze(m);
	return m;
}

function mazeFor(cfg, seed, level) {
	if (cfg.maze === 'escape') return escapeMaze(seed, level);
	if (cfg.maze === 'procedural') return proceduralMaze(seed, level);
	if (cfg.maze === 'pack') return parseMaze(MAZES[PACK[(level - 1) % PACK.length]]);
	return parseMaze(MAZES.classic);
}

/* Shifting walls: single thickness interior wall tiles between two corridors
 * become gates in two alternating groups. Opening a gate only adds paths. */
function findGates(g) {
	const m = g.maze, list = [];
	for (let y = 2; y < ROWS - 2; y++) for (let x = 2; x <= 12; x++) {
		if (m.cells[y * COLS + x] !== C_WALL) continue;
		if (y >= 9 && y <= 19 && x >= 7) continue;
		const open = function (dx, dy) { return m.cells[(y + dy) * COLS + x + dx] === C_PATH; };
		const h = open(-1, 0) && open(1, 0) && !open(0, -1) && !open(0, 1);
		const v = open(0, -1) && open(0, 1) && !open(-1, 0) && !open(1, 0);
		if (h || v) list.push([x, y]);
	}
	for (let i = list.length - 1; i > 0; i--) {
		const k = g.rng.int(i + 1), t = list[i];
		list[i] = list[k];
		list[k] = t;
	}
	g.gates = [];
	list.slice(0, 8).forEach(function (p, n) {
		const group = n % 2;
		g.gates.push({ x: p[0], y: p[1], group: group, closed: true });
		g.gates.push({ x: 27 - p[0], y: p[1], group: group, closed: true });
	});
	g.gateGroup = 0;
	g.gateT = 420;
	applyGates(g, true);
}

function applyGates(g, force) {
	g.gates.forEach(function (gt) {
		const want = gt.group !== g.gateGroup;
		if (want === gt.closed) return;
		if (want && !force && occupied(g, gt.x, gt.y)) return;
		gt.closed = want;
		g.maze.cells[gt.y * COLS + gt.x] = want ? C_WALL : C_PATH;
	});
}

function occupied(g, tx, ty) {
	const cx = tx * TILE + HALF, cy = ty * TILE + HALF;
	const near = function (e) { return Math.abs(wrapDelta(g.maze, e.x - cx)) < TILE && Math.abs(e.y - cy) < TILE; };
	if (near(g.hero)) return true;
	return g.chasers.some(near);
}


/* ---------- geometry helpers ---------- */

function cellAt(m, tx, ty) {
	if (ty < 0 || ty >= m.h) return C_WALL;
	tx = ((tx % m.w) + m.w) % m.w;
	return m.cells[ty * m.w + tx];
}

function centerOff(v) {
	return (((v - HALF) % TILE) + TILE) % TILE;
}

function interiorWall(m, tx, ty) {
	if (tx < 1 || tx > m.w - 2 || ty < 1 || ty > m.h - 2) return false;
	return m.cells[ty * m.w + tx] === C_WALL;
}

function tileOf(v) {
	return Math.floor(v / TILE);
}

function wrapDelta(m, d) {
	const wrap = m.w * TILE;
	if (d > wrap / 2) return d - wrap;
	if (d < -wrap / 2) return d + wrap;
	return d;
}

function wrapX(m, x) {
	const wrap = m.w * TILE;
	return ((x % wrap) + wrap) % wrap;
}

function dist2(ax, ay, bx, by) {
	return (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
}

function heroCan(g, tx, ty) {
	const c = cellAt(g.maze, tx, ty);
	if (c === C_PATH) return true;
	return g.fx.phase > 0 && interiorWall(g.maze, ((tx % g.maze.w) + g.maze.w) % g.maze.w, ty);
}

function chaserCan(g, c, tx, ty) {
	const cell = cellAt(g.maze, tx, ty);
	if (cell === C_PATH) return true;
	return c.kind === 'phaze' && (c.state === 'active' || c.state === 'eyes') && interiorWall(g.maze, ((tx % g.maze.w) + g.maze.w) % g.maze.w, ty);
}

function moveGrid(m, e, dist, decide) {
	let guard = 0;
	while (dist > 0 && guard++ < 8) {
		const ox = centerOff(e.x), oy = centerOff(e.y);
		if (ox === 0 && oy === 0) decide(e);
		if (e.dir === NONE) return;
		const horiz = e.dir === LEFT || e.dir === RIGHT;
		const off = horiz ? ox : oy;
		const forward = e.dir === RIGHT || e.dir === DOWN;
		const to = off === 0 ? TILE : (forward ? TILE - off : off);
		const s = Math.min(dist, to);
		e.x = wrapX(m, e.x + DX[e.dir] * s);
		e.y += DY[e.dir] * s;
		dist -= s;
	}
}

function randomOpenTile(g, minFrom, tries) {
	let best = null, bestD = -1;
	for (let i = 0; i < tries; i++) {
		const m = g.maze, tx = 1 + g.rng.int(m.w - 2), ty = 1 + g.rng.int(m.h - 2);
		if (m.cells[ty * m.w + tx] !== C_PATH || m.tunnel[ty * m.w + tx]) continue;
		if (!g.cfg.escape && ty >= 11 && ty <= 17 && tx >= 9 && tx <= 18) continue;
		let d = 1e9;
		minFrom.forEach(function (e) { d = Math.min(d, dist2(tx, ty, tileOf(e.x), tileOf(e.y))); });
		if (d > bestD) { bestD = d; best = [tx, ty]; }
	}
	return best;
}


/* ---------- game setup ---------- */

function create(opts) {
	const seed = opts.seed >>> 0;
	const g = {
		mode: opts.mode, twists: normalizeTwists(opts.twists), seed: seed,
		cfg: resolveConfig(opts.mode, seed, opts.twists),
		rng: new Rng(seed ^ 0xA5C1D),
		tick: 0, score: 0, lives: 3, level: 1, extra: false, over: false,
		phase: 'start', phaseT: 240, events: [], popups: [],
		maze: null, hero: null, chasers: [], gates: [], gateGroup: 0, gateT: 0,
		dotsLeft: 0, dotsEaten: 0, lifeDots: 0, frightT: 0, combo: 0, freezeT: 0, escT: 0, survT: 0, survAdded: 0, prey: [], blocks: [], abil: 0, abilityIn: false, huntT: 0, clean: true,
		feats: { escLeft: 0, survSecs: 0, catches: 0, fastClear: 0, combo: 0, flawless: 0 }, // for arcade achievements
		modeIdx: 0, modeT: 0, fruit: null, fruitsSpawned: 0,
		pickup: null, pickupT: 600, fx: null, decoy: null, interKind: 0, nextId: 1
	};
	loadLevel(g);
	return g;
}

function loadLevel(g) {
	g.maze = mazeFor(g.cfg, g.seed, g.level);
	g.dotsLeft = g.maze.dotCount;
	g.dotsEaten = 0;
	g.fruitsSpawned = 0;
	g.escT = 0;
	g.clean = true;
	g.gates = [];
	if (g.cfg.shifting) findGates(g);
	resetActors(g);
}

function modeTable(level) {
	if (level === 1) return [420, 1200, 420, 1200, 300, 1200, 300, -1];
	if (level < 5) return [420, 1200, 420, 1200, 300, -1];
	return [300, 1200, 300, 1200, 300, -1];
}

function newChaser(g, kind, slot, release) {
	const xs = [14 * TILE, 12 * TILE, 16 * TILE];
	const c = {
		id: g.nextId++, kind: kind, x: xs[slot], y: 14 * TILE + HALF, dir: UP,
		state: 'house', fright: false, release: release, temp: false, ttl: 0,
		wx: 1, wy: 1, timer: 0, awake: 0, warn: 0, scx: 0, scy: 0
	};
	const corners = { razor: [25, -3], vex: [2, -3], murk: [27, 31], fizz: [0, 31] };
	const k = corners[kind] || [[0, -3], [27, -3], [0, 31], [27, 31]][g.rng.int(4)];
	c.scx = k[0];
	c.scy = k[1];
	return c;
}

function resetActors(g) {
	if (g.cfg.hunter) { resetHunt(g); return; }
	g.hero = { x: 14 * TILE, y: 23 * TILE + HALF, dir: LEFT, want: NONE };
	if (g.cfg.escape) g.hero = { x: g.maze.start[0] * TILE + HALF, y: g.maze.start[1] * TILE + HALF, dir: NONE, want: NONE };
	g.fx = { boots: 0, freeze: 0, magnet: 0, phase: 0, double: 0, shield: false };
	g.decoy = null;
	g.frightT = 0;
	g.freezeT = 0;
	g.fruit = null;
	g.pickup = null;
	g.pickupT = 600;
	g.modeIdx = 0;
	g.modeT = modeTable(g.level)[0];
	g.lifeDots = 0;
	const f = Math.max(30, 100 - (g.level - 1) * 10);
	if (g.cfg.escape) {
		g.chasers = g.maze.spawns.map(function (p, i) {
			const c = newChaser(g, g.cfg.mayhem && i % 3 === 2 ? SPECIALS[g.rng.int(SPECIALS.length)] : GANG[i % GANG.length], 0, 0);
			c.state = 'active';
			c.x = p[0] * TILE + HALF;
			c.y = p[1] * TILE + HALF;
			c.dir = NONE;
			c.hx = c.wx = p[0];
			c.hy = c.wy = p[1];
			c.alert = 0;
			return c;
		});
		return;
	}
	g.chasers = [
		newChaser(g, 'razor', 0, 0),
		newChaser(g, 'vex', 0, (60 * f / 100) | 0),
		newChaser(g, 'murk', 1, (300 * f / 100) | 0),
		newChaser(g, 'fizz', 2, (540 * f / 100) | 0)
	];
	const r0 = g.chasers[0];
	r0.state = 'active';
	r0.y = 11 * TILE + HALF;
	r0.dir = LEFT;
	if (g.cfg.mayhem) {
		const pool = SPECIALS.slice(), count = Math.min(3, g.level);
		for (let i = 0; i < count; i++) {
			const kind = pool.splice(g.rng.int(pool.length), 1)[0];
			const c = newChaser(g, kind, i % 3, ((720 + i * 240) * f / 100) | 0);
			if (kind === 'dozer') {
				const t = randomOpenTile(g, [g.hero], 40);
				c.state = 'active';
				c.x = t[0] * TILE + HALF;
				c.y = t[1] * TILE + HALF;
				c.dir = NONE;
			}
			g.chasers.push(c);
		}
	}
	for (let i = 0; i < g.survAdded; i++) g.chasers.push(survivor(g, (240 + i * 120) * f / 100 | 0));
}

/* survival: one more chaser from the whole cast, released from the house */
function survivor(g, release) {
	const pool = GANG.concat(SPECIALS);
	return newChaser(g, pool[g.rng.int(pool.length)], g.rng.int(3), release);
}


/* ---------- speeds ---------- */

function speeds(level) {
	if (level === 1) return { hero: 256, heroF: 288, chaser: 240, fright: 160, tunnel: 128 };
	if (level < 5) return { hero: 288, heroF: 304, chaser: 272, fright: 176, tunnel: 144 };
	if (level < 21) return { hero: 320, heroF: 320, chaser: 304, fright: 192, tunnel: 160 };
	return { hero: 288, heroF: 288, chaser: 304, fright: 192, tunnel: 160 };
}

function chaserSpeed(g, c) {
	const sp = speeds(g.level);
	if (c.state === 'eyes') return 480;
	if (c.state === 'entering') return 384;
	if (c.state !== 'active') return 128;
	if (c.fright) return sp.fright;
	const i = tileOf(c.y) * g.maze.w + ((tileOf(c.x) % g.maze.w) + g.maze.w) % g.maze.w;
	if (g.maze.tunnel[i]) return sp.tunnel;
	let s = sp.chaser;
	if (c.kind === 'razor' && !g.cfg.escape) {
		const od = Math.min(80, 20 + 5 * g.level);
		if (g.dotsLeft <= od / 2) s += 32;
		else if (g.dotsLeft <= od) s += 16;
	}
	if (c.kind === 'mini') s += 48;
	if (c.kind === 'phaze') s = (s * 85 / 100) | 0;
	if (c.kind === 'dozer') s = c.awake > 0 ? (s * 115 / 100) | 0 : 0;
	if (c.kind === 'lurk' && dist2(tileOf(c.x), tileOf(c.y), tileOf(g.hero.x), tileOf(g.hero.y)) <= 36) s = (s * 125 / 100) | 0;
	if (g.cfg.escape && c.alert === 0) s = (s * 75 / 100) | 0;
	return s;
}


/* ---------- chaser AI ---------- */

function chaseTarget(g, c) {
	const h = g.hero;
	let hx = tileOf(h.x), hy = tileOf(h.y), hd = h.dir;
	if (g.decoy) { hx = g.decoy.tx; hy = g.decoy.ty; hd = NONE; }
	const cx = tileOf(c.x), cy = tileOf(c.y);
	switch (c.kind) {
		case 'vex': return [hx + 4 * DX[hd], hy + 4 * DY[hd]];
		case 'lurk': return [hx + 8 * DX[hd], hy + 8 * DY[hd]];
		case 'murk': {
			let best = null, bd = 1e9;
			g.chasers.forEach(function (o) {
				if (o === c || o.state !== 'active') return;
				const d = dist2(cx, cy, tileOf(o.x), tileOf(o.y));
				if (d < bd) { bd = d; best = o; }
			});
			if (!best) return [hx, hy];
			return [2 * hx - tileOf(best.x), 2 * hy - tileOf(best.y)];
		}
		case 'fizz':
			if (dist2(cx, cy, hx, hy) <= 36) return [hx, hy];
			return [c.wx, c.wy];
		case 'munch': {
			let best = null, bd = 1e9;
			const m = g.maze;
			for (let i = 0; i < m.dots.length; i++) {
				if (m.dots[i] !== 1) continue;
				const d = dist2(cx, cy, i % m.w, (i / m.w) | 0);
				if (d < bd) { bd = d; best = [i % m.w, (i / m.w) | 0]; }
			}
			return best || [hx, hy];
		}
		default: return [hx, hy];
	}
}

function chaserDecide(g, c) {
	const tx = tileOf(c.x), ty = tileOf(c.y);
	if (c.state === 'eyes' && g.cfg.escape && tx === c.hx && ty === c.hy) {
		c.state = 'active';
		c.fright = false;
		c.alert = 0;
	}
	if (c.state === 'eyes' && !g.cfg.escape && ty === 11 && (tx === 13 || tx === 14)) {
		c.state = 'entering';
		c.dir = NONE;
		return;
	}
	const opts = [];
	for (let d = 1; d <= 4; d++) if (d !== OPP[c.dir] && chaserCan(g, c, tx + DX[d], ty + DY[d])) opts.push(d);
	if (!opts.length) {
		const r = OPP[c.dir];
		c.dir = r && chaserCan(g, c, tx + DX[r], ty + DY[r]) ? r : NONE;
		return;
	}
	if (c.fright && c.state === 'active') {
		c.dir = opts[g.rng.int(opts.length)];
		return;
	}
	if (c.kind === 'echo' && c.state === 'active' && opts.indexOf(g.hero.dir) >= 0) {
		c.dir = g.hero.dir;
		return;
	}
	let t;
	if (g.cfg.escape) t = c.state === 'eyes' ? [c.hx, c.hy] : (c.alert > 0 ? chaseTarget(g, c) : [c.wx, c.wy]);
	else if (c.state === 'eyes') t = [13, 11];
	else if (g.modeIdx % 2 === 0 && c.kind !== 'munch' && c.kind !== 'dozer') t = [c.scx, c.scy];
	else t = chaseTarget(g, c);
	let best = opts[0], bd = Infinity;
	opts.forEach(function (d) {
		const dd = dist2(tx + DX[d], ty + DY[d], t[0], t[1]);
		if (dd < bd) { bd = dd; best = d; }
	});
	c.dir = best;
}

function moveDirect(c, tx, ty, s) {
	const dx = tx - c.x, dy = ty - c.y;
	if (dx !== 0) { c.x += Math.sign(dx) * Math.min(s, Math.abs(dx)); return false; }
	if (dy !== 0) { c.y += Math.sign(dy) * Math.min(s, Math.abs(dy)); return false; }
	return true;
}

function updateChaser(g, c) {
	const s = chaserSpeed(g, c);
	if (c.state === 'house') {
		const base = 14 * TILE + HALF;
		c.y += c.dir === UP ? -64 : 64;
		if (c.y <= base - 3 * PX) c.dir = DOWN;
		if (c.y >= base + 3 * PX) c.dir = UP;
		const thresholds = { murk: 30, fizz: 60 };
		if (c.release > 0) c.release--;
		if (c.release <= 0 || (thresholds[c.kind] && g.lifeDots >= thresholds[c.kind] && g.level > 1)) c.state = 'leaving';
		return;
	}
	if (c.state === 'leaving') {
		if (c.x !== 14 * TILE) { moveDirect(c, 14 * TILE, c.y, s); return; }
		if (moveDirect(c, 14 * TILE, 11 * TILE + HALF, s)) {
			c.state = 'active';
			c.dir = g.rng.int(2) ? LEFT : RIGHT;
			if (c.kind === 'dozer') c.awake = 240;
		}
		return;
	}
	if (c.state === 'entering') {
		if (moveDirect(c, 14 * TILE, 14 * TILE + HALF, s)) {
			if (c.temp) { c.dead = true; return; }
			c.state = 'leaving';
			c.fright = false;
			c.release = 0;
		}
		return;
	}
	if (g.cfg.escape && c.state === 'active') {
		// patrol around the spawn point, hunt for a while after spotting BYTE
		if (dist2(tileOf(c.x), tileOf(c.y), tileOf(g.hero.x), tileOf(g.hero.y)) <= SIGHT) c.alert = 180;
		else if (c.alert > 0) c.alert--;
		if (--c.timer <= 0) {
			c.timer = 240;
			c.wx = c.hx - 10 + g.rng.int(21);
			c.wy = c.hy - 10 + g.rng.int(21);
		}
	} else if (c.kind === 'fizz' && --c.timer <= 0) {
		c.timer = 180;
		c.wx = g.rng.int(COLS);
		c.wy = g.rng.int(ROWS);
	}
	if (c.state === 'active' && c.kind === 'dozer') {
		if (c.awake > 0) c.awake--;
		else if (dist2(tileOf(c.x), tileOf(c.y), tileOf(g.hero.x), tileOf(g.hero.y)) <= 25) { c.awake = 480; g.events.push('wake'); }
		if (c.awake === 0 && centerOff(c.x) === 0 && centerOff(c.y) === 0) { c.dir = NONE; return; }
	}
	if (c.state === 'active' && c.kind === 'warp' && !c.fright) {
		c.timer++;
		c.warn = c.timer >= 300 ? 1 : 0;
		if (c.timer >= 360) {
			c.timer = 0;
			const t = randomOpenTile(g, g.chasers.filter(function (o) { return o !== c; }), 12);
			const hx = tileOf(g.hero.x), hy = tileOf(g.hero.y);
			if (t && dist2(t[0], t[1], hx, hy) >= 36) {
				c.x = t[0] * TILE + HALF;
				c.y = t[1] * TILE + HALF;
				c.dir = NONE;
				g.events.push('warp');
			}
		}
	}
	if (c.temp && c.state === 'active' && --c.ttl <= 0) { c.dead = true; return; }
	moveGrid(g.maze, c, s, function (e) { chaserDecide(g, e); });
	if (c.kind === 'munch' && c.state === 'active' && !c.fright) {
		const i = tileOf(c.y) * COLS + ((tileOf(c.x) % COLS) + COLS) % COLS;
		if (g.maze.dots[i] === 1) {
			g.maze.dots[i] = 0;
			g.dotsLeft--;
			g.score = Math.max(0, g.score - 10);
			g.events.push('steal');
		}
	}
}

function reverseAll(g) {
	g.chasers.forEach(function (c) { if (c.state === 'active' && c.dir) c.dir = OPP[c.dir]; });
}


/* ---------- scoring and pickups ---------- */

function addScore(g, pts) {
	g.score += g.fx.double > 0 ? pts * 2 : pts;
	if (!g.extra && g.score >= 10000) {
		g.extra = true;
		g.lives++;
		g.events.push('extra');
	}
}

function popup(g, x, y, text) {
	g.popups.push({ x: x, y: y, text: String(text), t: 90 });
}

function eatAt(g, tx, ty) {
	if (ty < 0 || ty >= g.maze.h || tx < 0 || tx >= g.maze.w) return;
	const i = ty * g.maze.w + tx, d = g.maze.dots[i];
	if (!d) return;
	g.maze.dots[i] = 0;
	g.dotsLeft--;
	g.dotsEaten++;
	g.lifeDots++;
	if (d === 1) {
		addScore(g, 10);
		g.events.push('dot');
	} else {
		addScore(g, 50);
		g.events.push('pill');
		const ft = g.level < FRIGHT.length ? FRIGHT[g.level] : 0;
		g.combo = 0;
		reverseAll(g);
		if (ft > 0) {
			g.frightT = ft;
			g.chasers.forEach(function (c) { if (c.state !== 'eyes' && c.state !== 'entering') c.fright = true; });
		}
	}
	if (!g.cfg.escape && (g.dotsEaten === 70 || g.dotsEaten === 170)) {
		const b = BONUS[Math.min(g.level, BONUS.length) - 1];
		g.fruit = { kind: b[0], value: b[1], x: 14 * TILE, y: 17 * TILE + HALF, t: 570 };
		g.events.push('fruitspawn');
	}
}

function eatChaser(g, c) {
	const pts = 200 * Math.pow(2, Math.min(g.combo, 4));
	g.combo++;
	g.feats.combo = Math.max(g.feats.combo, g.combo);
	addScore(g, pts);
	popup(g, c.x, c.y, g.fx.double > 0 ? pts * 2 : pts);
	c.state = 'eyes';
	c.fright = false;
	g.freezeT = 45;
	g.events.push('eat');
	if (c.kind === 'shard') {
		for (let k = 0; k < 2; k++) {
			const m = newChaser(g, 'mini', 0, 0);
			m.state = 'active';
			m.temp = true;
			m.ttl = 900;
			m.x = c.x - centerOff(c.x);
			m.y = c.y - centerOff(c.y);
			m.dir = k ? LEFT : RIGHT;
			m.scx = k ? 0 : 27;
			if (g.cfg.escape) { m.hx = m.wx = c.hx; m.hy = m.wy = c.hy; m.alert = 180; }
			g.chasers.push(m);
		}
		g.events.push('split');
	}
}

function spawnPickup(g) {
	let t = null;
	if (g.cfg.escape) {
		// escape: somewhere on BYTE's screen, not on top of him
		const hx = tileOf(g.hero.x), hy = tileOf(g.hero.y), m = g.maze;
		for (let i = 0; i < 20 && !t; i++) {
			const tx = hx - 12 + g.rng.int(25), ty = hy - 14 + g.rng.int(29);
			if (tx > 0 && ty > 0 && tx < m.w - 1 && ty < m.h - 1 && m.cells[ty * m.w + tx] === C_PATH && dist2(tx, ty, hx, hy) >= 16) t = [tx, ty];
		}
	} else t = randomOpenTile(g, [g.hero].concat(g.chasers), 20);
	if (!t) return;
	g.pickup = { type: PICKUPS[g.rng.int(PICKUPS.length)], x: t[0] * TILE + HALF, y: t[1] * TILE + HALF, t: 600 };
}

function usePickup(g, type) {
	const fx = g.fx, h = g.hero;
	g.events.push('power:' + type);
	popup(g, h.x, h.y, type.toUpperCase());
	if (type === 'boots') fx.boots = 480;
	else if (type === 'freeze') fx.freeze = 240;
	else if (type === 'magnet') fx.magnet = 480;
	else if (type === 'phase') fx.phase = 300;
	else if (type === 'double') fx.double = 600;
	else if (type === 'shield') fx.shield = true;
	else if (type === 'decoy') g.decoy = { tx: tileOf(h.x), ty: tileOf(h.y), x: h.x, y: h.y, t: 360 };
	else if (type === 'bomb') {
		g.chasers.forEach(function (c) {
			if (c.state !== 'active') return;
			if (dist2(tileOf(c.x), tileOf(c.y), tileOf(h.x), tileOf(h.y)) <= 36) {
				c.state = 'eyes';
				c.fright = false;
				addScore(g, 200);
				popup(g, c.x, c.y, 200);
			}
		});
	} else if (type === 'teleport') {
		const t = randomOpenTile(g, g.chasers.filter(function (c) { return c.state === 'active'; }), 30);
		if (t) {
			h.x = t[0] * TILE + HALF;
			h.y = t[1] * TILE + HALF;
			h.dir = NONE;
		}
	}
}


/* ---------- hunter: the player is one of the gang, four AI BYTEs eat the dots ---------- */

const ABILITY_CD = { razor: 0, vex: 360, murk: 480, fizz: 600 };
const PREY_SPEED = 75, MUNCH = 8; // hunter balance: BYTE speed as % of the hunter's (+1 per level, up to 95), ticks a BYTE stops on each dot

function resetHunt(g) {
	g.blocks.forEach(function (b) { g.maze.cells[b.y * g.maze.w + b.x] = C_PATH; });
	g.blocks = [];
	g.hero = { x: 14 * TILE, y: 11 * TILE + HALF, dir: LEFT, want: NONE, eyes: false, immune: false };
	g.fx = { boots: 0, freeze: 0, magnet: 0, phase: 0, double: 0, shield: false };
	g.chasers = [];
	g.hdKey = '';
	g.homeD = null;
	g.halfKey = -1;
	g.frightT = 0;
	g.abil = 0;
	g.huntT = 0;
	g.prey = [];
	for (let i = 0; i < 4; i++) {
		const t = randomOpenTile(g, [g.hero].concat(g.prey), 30);
		g.prey.push({ id: i, x: t[0] * TILE + HALF, y: t[1] * TILE + HALF, dir: NONE, caught: false, munch: 0 });
	}
}

/* breadth first walk over the open tiles from (sx, sy): steps to every tile, -1 where it can't reach */
function pathDist(g, sx, sy) {
	const m = g.maze, w = m.w, dist = new Int16Array(w * m.h).fill(-1);
	walkStart(w * m.h);
	const q = WALK.queue;
	let len = 1;
	q[0] = sy * w + sx;
	dist[q[0]] = 0;
	for (let qi = 0; qi < len; qi++) {
		const i = q[qi], x = i % w, y = (i / w) | 0;
		for (let d = 1; d <= 4; d++) {
			const ny = y + DY[d];
			if (ny < 0 || ny >= m.h) continue;
			const j = ny * w + (x + DX[d] + w) % w;
			if (dist[j] < 0 && m.cells[j] === C_PATH) { dist[j] = dist[i] + 1; q[len++] = j; }
		}
	}
	return dist;
}

/* the hunter's distance map, rebuilt only when the hunter changes tile or a wall block comes or goes */
function hunterDist(g) {
	const h = g.hero, key = tileOf(h.y) * g.maze.w + ((tileOf(h.x) % g.maze.w) + g.maze.w) % g.maze.w + ':' + g.blocks.length + ':' + g.level;
	if (g.hdKey !== key + ':' + h.dir) {
		g.hd = pathDist(g, ((tileOf(h.x) % g.maze.w) + g.maze.w) % g.maze.w, tileOf(h.y));
		g.hdNext = null;
		g.hdKey = key + ':' + h.dir;
	}
	return g.hd;
}

/* the same from the hunter's next tile, to tell who it's heading for; only built when a BYTE nearby asks */
function hunterNextDist(g) {
	if (!g.hdNext) {
		const next = hunterAhead(g, 1);
		g.hdNext = pathDist(g, next % g.maze.w, (next / g.maze.w) | 0);
	}
	return g.hdNext;
}

/* scratch buffers for the walks below, reused so a replay doesn't spend its time allocating: a tile is visited
 * this walk when its stamp matches the walk's number */
const WALK = { stamp: new Int32Array(0), first: new Int8Array(0), depth: new Int16Array(0), queue: new Int32Array(0), n: 0 };

function walkStart(size) {
	if (WALK.stamp.length < size) {
		WALK.stamp = new Int32Array(size);
		WALK.first = new Int8Array(size);
		WALK.depth = new Int16Array(size);
		WALK.queue = new Int32Array(size);
		WALK.n = 0;
	}
	return ++WALK.n;
}

/* walk from (tx, ty) toward the first tile goal() accepts, only through tiles ok(tile, steps) allows; returns the
 * first step or 0 */
function seek(g, tx, ty, goal, ok) {
	const m = g.maze, w = m.w, n = walkStart(w * m.h), stamp = WALK.stamp, first = WALK.first, depth = WALK.depth, q = WALK.queue;
	let len = 1;
	q[0] = ty * w + tx;
	stamp[q[0]] = n;
	depth[q[0]] = 0;
	for (let qi = 0; qi < len; qi++) {
		const i = q[qi], x = i % w, y = (i / w) | 0;
		if (qi > 0 && goal(i)) return first[i];
		for (let d = 1; d <= 4; d++) {
			const nx = (x + DX[d] + w) % w, ny = y + DY[d];
			if (ny < 0 || ny >= m.h) continue;
			const j = ny * w + nx;
			if (stamp[j] === n || m.cells[j] !== C_PATH || !ok(j, depth[i] + 1)) continue;
			stamp[j] = n;
			depth[j] = depth[i] + 1;
			first[j] = qi === 0 ? d : first[i];
			q[len++] = j;
		}
	}
	return 0;
}

/* room to run: tiles reachable from (nx, ny), one step away from the BYTE at `from`, that the BYTE gets to before
 * the hunter, up to 16 steps out. A dead end the hunter can close off has almost none */
function room(g, from, nx, ny, hd) {
	const m = g.maze, w = m.w, n = walkStart(w * m.h), stamp = WALK.stamp, depth = WALK.depth, q = WALK.queue;
	let len = 1, count = 0;
	q[0] = ny * w + nx;
	stamp[q[0]] = n;
	stamp[from] = n;
	depth[q[0]] = 1;
	for (let qi = 0; qi < len; qi++) {
		const i = q[qi], x = i % w, y = (i / w) | 0;
		count++;
		if (depth[i] >= 16) continue;
		for (let d = 1; d <= 4; d++) {
			const jx = (x + DX[d] + w) % w, jy = y + DY[d];
			if (jy < 0 || jy >= m.h) continue;
			const j = jy * w + jx;
			if (stamp[j] === n || m.cells[j] !== C_PATH || (hd[j] >= 0 && hd[j] <= depth[i] + 1)) continue;
			stamp[j] = n;
			depth[j] = depth[i] + 1;
			q[len++] = j;
		}
	}
	return count;
}

/* dots left in the left (0) or right (1) half of the maze, counted once per BYTE meal rather than per decision */
function halfDots(g, side) {
	if (g.halfKey !== g.dotsLeft) {
		const m = g.maze;
		g.halves = [0, 0];
		for (let i = 0; i < m.dots.length; i++) if (m.dots[i] === 1) g.halves[i % m.w < m.w / 2 ? 0 : 1]++;
		g.halfKey = g.dotsLeft;
	}
	return g.halves[side];
}

/* the tile up to n steps ahead of the hunter along its heading */
function hunterAhead(g, n) {
	const h = g.hero, w = g.maze.w;
	let x = ((tileOf(h.x) % w) + w) % w, y = tileOf(h.y);
	for (let k = 0; k < n && h.dir; k++) {
		const nx = (x + DX[h.dir] + w) % w, ny = y + DY[h.dir];
		if (!heroCan(g, nx, ny)) break;
		x = nx;
		y = ny;
	}
	return y * w + x;
}

/* BYTE roles: 0 and 1 gather opposite halves of the maze, 2 runs for a power pill when the hunter gets close to
 * anyone, 3 is bold and gathers right under the hunter's nose. Everyone flees toward the tiles they can reach
 * before the hunter (so never into a dead end the hunter can close), and grabs a pill instead when one is closer
 * to them than to the hunter. Powered up, they hunt the hunter together: two straight at it, two cutting it off. */
function preyDecide(g, p) {
	const m = g.maze, w = m.w, tx = ((tileOf(p.x) % w) + w) % w, ty = tileOf(p.y), here = ty * w + tx, h = g.hero;
	const hd = hunterDist(g), threat = !h.eyes, pills = function (i) { return m.dots[i] === 2; };
	const powered = g.frightT > 0 && !h.immune;
	let dir = 0;
	if (powered && threat) {
		const target = p.id === 1 ? hunterAhead(g, 4) : (p.id === 2 ? hunterAhead(g, 8) : hd.indexOf(0));
		dir = seek(g, tx, ty, function (i) { return i === target; }, function () { return true; });
	} else if (threat) {
		const near = hd[here], danger = p.id === 3 ? 5 : 9;
		let closing = near >= 0 && near <= 3;
		// the hunter is coming for us when its next step along its heading is closer to us than where it is now
		if (!closing && near >= 0 && near <= danger && h.dir) closing = hunterNextDist(g)[here] >= 0 && hunterNextDist(g)[here] < near;
		const teamNear = g.prey.some(function (o) { return !o.caught && hd[tileOf(o.y) * w + ((tileOf(o.x) % w) + w) % w] <= 12; });
		const first = function (i) { return hd[i] < 0 || near < 0; };
		if (near >= 0 && near <= danger && closing) {
			// beat the hunter to a pill if one is closer to us, otherwise run where the hunter can't cut us off
			dir = seek(g, tx, ty, pills, function (j, steps) { return first(j) || steps < hd[j]; });
			if (!dir) {
				let best = -1;
				for (let d = 1; d <= 4; d++) {
					const nx = (tx + DX[d] + w) % w, ny = ty + DY[d];
					if (ny < 0 || ny >= m.h || !heroCan(g, nx, ny)) continue;
					const n = ny * w + nx;
					if (hd[n] >= 0 && hd[n] <= 1) continue;
					const score = room(g, here, nx, ny, hd) * 64 + hd[n];
					if (score > best) { best = score; dir = d; }
				}
			}
		} else if (p.id === 2 && teamNear) {
			dir = seek(g, tx, ty, pills, function (j) { return hd[j] < 0 || hd[j] > 3; });
		}
		if (!dir) {
			// gather: nearest dot (in our half for the gatherers) along a path that keeps clear of the hunter
			const keep = p.id === 3 ? 2 : 5, half = function (i) { return p.id > 1 || (p.id === 0) === (i % w < w / 2); };
			const ok = function (j) { return m.dots[j] !== 2 && (hd[j] < 0 || hd[j] > keep); }; // pills are saved for emergencies
			if (p.id <= 1 && halfDots(g, p.id)) dir = seek(g, tx, ty, function (i) { return m.dots[i] && half(i); }, ok);
			dir = dir || seek(g, tx, ty, function (i) { return m.dots[i]; }, ok) ||
				seek(g, tx, ty, function (i) { return m.dots[i]; }, function (j) { return hd[j] < 0 || hd[j] > keep; }) || // only pills left
				seek(g, tx, ty, function (i) { return m.dots[i]; }, function () { return true; }); // only dots by the hunter left: risk it
		}
	} else dir = seek(g, tx, ty, function (i) { return m.dots[i] === 1; }, function (j) { return m.dots[j] !== 2; }) || seek(g, tx, ty, function (i) { return m.dots[i]; }, function () { return true; });
	if (dir) { p.dir = dir; return; }
	// nothing to do: keep going, or turn wherever is open
	if (p.dir && heroCan(g, tx + DX[p.dir], ty + DY[p.dir])) return;
	p.dir = NONE;
	for (let d = 1; d <= 4; d++) if (heroCan(g, tx + DX[d], ty + DY[d])) { p.dir = d; break; }
}

/* the hunter's eyes take the shortest way home to the house door */
function eyesDecide(g, h) {
	const w = g.maze.w, tx = ((tileOf(h.x) % w) + w) % w, ty = tileOf(h.y);
	if (!g.homeD) g.homeD = pathDist(g, 14, 11);
	let best = h.dir, bd = 1e9;
	for (let d = 1; d <= 4; d++) {
		const nx = (tx + DX[d] + w) % w, ny = ty + DY[d], v = ny >= 0 && ny < g.maze.h ? g.homeD[ny * w + nx] : -1;
		if (v >= 0 && v < bd && heroCan(g, nx, ny)) { bd = v; best = d; }
	}
	h.dir = best;
}

function useAbility(g) {
	const h = g.hero, k = g.cfg.member, tx = tileOf(h.x), ty = tileOf(h.y);
	if (k === 'vex') {
		// dash up to 4 tiles straight ahead
		if (!h.dir) return;
		let n = 0;
		while (n < 4 && heroCan(g, tx + DX[h.dir] * (n + 1), ty + DY[h.dir] * (n + 1))) n++;
		if (!n) return;
		h.x = wrapX(g.maze, (tx + DX[h.dir] * n) * TILE + HALF);
		h.y = (ty + DY[h.dir] * n) * TILE + HALF;
	} else if (k === 'murk') {
		// drop a wall block on the tile behind for 5 seconds
		const bx = ((tx - DX[h.dir] + g.maze.w) % g.maze.w), by = ty - DY[h.dir];
		if (!h.dir || cellAt(g.maze, bx, by) !== C_PATH || g.maze.tunnel[by * g.maze.w + bx]) return;
		const busy = g.prey.some(function (p) { return !p.caught && Math.abs(wrapDelta(g.maze, p.x - (bx * TILE + HALF))) < TILE && Math.abs(p.y - (by * TILE + HALF)) < TILE; });
		if (busy) return;
		g.maze.cells[by * g.maze.w + bx] = C_WALL;
		g.blocks.push({ x: bx, y: by, t: 300 });
	} else if (k === 'fizz') {
		const t = randomOpenTile(g, [h], 12);
		if (!t) return;
		h.x = t[0] * TILE + HALF;
		h.y = t[1] * TILE + HALF;
		h.dir = NONE;
	} else return;
	g.abil = ABILITY_CD[k];
	g.events.push(k === 'fizz' ? 'warp' : 'power:' + k);
}

function catchPrey(g) {
	const h = g.hero;
	if (h.eyes) return false;
	for (let i = 0; i < g.prey.length; i++) {
		const p = g.prey[i];
		if (p.caught || Math.abs(wrapDelta(g.maze, p.x - h.x)) >= HIT || Math.abs(p.y - h.y) >= HIT) continue;
		if (g.frightT > 0 && !h.immune) {
			// caught by a powered BYTE: costs a life, and the hunter's eyes race home while the BYTEs carry on
			if (g.lives <= 1) {
				g.phase = 'dying';
				g.phaseT = 150;
				g.events.push('death');
				return true;
			}
			g.lives--;
			g.clean = false;
			h.eyes = true;
			h.want = NONE;
			g.homeD = null;
			popup(g, p.x, p.y, 'GOTCHA');
			g.events.push('eat');
			return false;
		}
		const n = g.prey.filter(function (q) { return q.caught; }).length, pts = 200 << n;
		p.caught = true;
		g.feats.catches++;
		addScore(g, pts);
		popup(g, p.x, p.y, pts);
		g.events.push('eat');
	}
	return false;
}

function hunterTick(g) {
	const h = g.hero, sp = speeds(g.level), preyS = (sp.hero * Math.min(95, PREY_SPEED + g.level) / 100) | 0;
	g.huntT++;
	if (g.frightT > 0 && --g.frightT === 0) h.immune = false;
	if (g.abil > 0) g.abil--;
	g.blocks = g.blocks.filter(function (b) {
		if (--b.t > 0) return true;
		g.maze.cells[b.y * g.maze.w + b.x] = C_PATH;
		return false;
	});
	if (h.eyes) {
		moveGrid(g.maze, h, 480, function (e) { eyesDecide(g, e); });
		if (tileOf(h.y) === 11 && (tileOf(h.x) === 13 || tileOf(h.x) === 14)) {
			h.x = 14 * TILE;
			h.y = 11 * TILE + HALF;
			h.dir = LEFT;
			h.eyes = false;
			h.immune = g.frightT > 0; // back from the house the hunter is a threat again, like an eaten chaser
		}
	} else {
		if (g.abilityIn && g.abil === 0 && g.cfg.member !== 'razor') useAbility(g);
		if (h.want && h.want === OPP[h.dir]) h.dir = h.want;
		lateTurn(g, h);
		moveGrid(g.maze, h, g.cfg.member === 'razor' ? (sp.hero * 115 / 100) | 0 : sp.hero, function (e) { heroDecide(g, e); });
	}
	if (catchPrey(g)) return;
	for (let i = 0; i < g.prey.length; i++) {
		const p = g.prey[i];
		if (p.caught) continue;
		if (p.munch > 0) { p.munch--; continue; }
		const ti = tileOf(p.y) * g.maze.w + ((tileOf(p.x) % g.maze.w) + g.maze.w) % g.maze.w;
		moveGrid(g.maze, p, g.maze.tunnel[ti] ? sp.tunnel : preyS, function (e) { preyDecide(g, e); });
		const j = tileOf(p.y) * g.maze.w + ((tileOf(p.x) % g.maze.w) + g.maze.w) % g.maze.w, d = g.maze.dots[j];
		if (!d) continue;
		g.maze.dots[j] = 0;
		g.dotsLeft--;
		p.munch = MUNCH;
		if (d === 2) {
			g.frightT = Math.max(120, 360 - 30 * (g.level - 1));
			h.immune = false;
			g.events.push('pill');
		}
	}
	if (catchPrey(g)) return;
	if (g.prey.every(function (p) { return p.caught; })) {
		const secs = Math.floor(g.huntT / TPS), pts = 1000 + Math.max(0, 90 - secs) * 10;
		g.feats.fastClear = g.feats.fastClear ? Math.min(g.feats.fastClear, Math.max(1, secs)) : Math.max(1, secs);
		addScore(g, pts);
		popup(g, h.x, h.y, pts);
		g.phase = 'clear';
		g.phaseT = 150;
		g.events.push('clear');
	} else if (g.dotsLeft <= 0) {
		g.phase = 'dying';
		g.phaseT = 150;
		g.events.push('death');
	}
}


/* ---------- per tick ---------- */

function heroDecide(g, h) {
	const tx = tileOf(h.x), ty = tileOf(h.y);
	if (h.want && heroCan(g, tx + DX[h.want], ty + DY[h.want])) h.dir = h.want;
	else if (h.dir && !heroCan(g, tx + DX[h.dir], ty + DY[h.dir])) h.dir = NONE;
}

/* a turn pressed up to 3 pixels after passing a tile center snaps back and takes it */
function lateTurn(g, h) {
	if (!h.want || !h.dir || h.want === h.dir || h.want === OPP[h.dir]) return;
	const horiz = h.dir === LEFT || h.dir === RIGHT, off = centerOff(horiz ? h.x : h.y);
	const past = h.dir === RIGHT || h.dir === DOWN ? off : (off ? TILE - off : 0);
	if (past === 0 || past > 3 * PX) return;
	const tx = tileOf(h.x), ty = tileOf(h.y);
	if (!heroCan(g, tx + DX[h.want], ty + DY[h.want])) return;
	if (horiz) h.x = tx * TILE + HALF;
	else h.y = ty * TILE + HALF;
	h.dir = h.want;
}

function collide(g) {
	const h = g.hero;
	for (let i = 0; i < g.chasers.length; i++) {
		const c = g.chasers[i];
		if (c.state !== 'active') continue;
		if (Math.abs(wrapDelta(g.maze, c.x - h.x)) >= HIT || Math.abs(c.y - h.y) >= HIT) continue;
		if (c.fright) { eatChaser(g, c); continue; }
		if (g.fx.freeze > 0 || (c.kind === 'dozer' && c.awake === 0)) continue;
		if (g.fx.shield) {
			g.fx.shield = false;
			c.state = 'eyes';
			g.events.push('shield');
			continue;
		}
		g.phase = 'dying';
		g.phaseT = 150;
		g.events.push('death');
		return true;
	}
	return false;
}

function playTick(g) {
	const h = g.hero, fx = g.fx;
	if (g.freezeT > 0) {
		g.freezeT--;
		g.chasers.forEach(function (c) { if (c.state === 'eyes' || c.state === 'entering') updateChaser(g, c); });
		return;
	}
	if (g.frightT > 0) {
		if (--g.frightT === 0) g.chasers.forEach(function (c) { c.fright = false; });
	} else if (!g.cfg.escape) {
		const tbl = modeTable(g.level);
		if (g.modeT > 0 && --g.modeT === 0 && g.modeIdx + 1 < tbl.length) {
			g.modeIdx++;
			g.modeT = tbl[g.modeIdx];
			reverseAll(g);
		}
	}
	if (g.fruit && --g.fruit.t <= 0) g.fruit = null;
	if (fx.boots > 0) fx.boots--;
	if (fx.freeze > 0) fx.freeze--;
	if (fx.magnet > 0) fx.magnet--;
	if (fx.double > 0) fx.double--;
	if (fx.phase > 0) {
		fx.phase--;
		if (fx.phase === 0 && cellAt(g.maze, tileOf(h.x), tileOf(h.y)) !== C_PATH) fx.phase = 1;
	}
	if (g.decoy && --g.decoy.t <= 0) g.decoy = null;
	if (g.cfg.mayhem) {
		if (g.pickup) { if (--g.pickup.t <= 0) g.pickup = null; }
		else if (--g.pickupT <= 0) { g.pickupT = 600; spawnPickup(g); }
	}
	if (g.cfg.shifting && g.gates.length) {
		if (--g.gateT <= 0) {
			g.gateT = 420;
			g.gateGroup ^= 1;
			g.events.push('gate');
		}
		applyGates(g, false);
	}
	// hero
	if (h.want && h.want === OPP[h.dir]) h.dir = h.want;
	lateTurn(g, h);
	const sp = speeds(g.level);
	let hs = g.frightT > 0 ? sp.heroF : sp.hero;
	if (fx.boots > 0) hs += (hs * 3 / 10) | 0;
	moveGrid(g.maze, h, hs, function (e) { heroDecide(g, e); });
	const htx = ((tileOf(h.x) % g.maze.w) + g.maze.w) % g.maze.w, hty = tileOf(h.y);
	eatAt(g, htx, hty);
	if (fx.magnet > 0) for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) eatAt(g, htx + dx, hty + dy);
	if (g.fruit && Math.abs(g.fruit.x - h.x) < HIT && Math.abs(g.fruit.y - h.y) < HIT) {
		addScore(g, g.fruit.value);
		popup(g, g.fruit.x, g.fruit.y, g.fx.double > 0 ? g.fruit.value * 2 : g.fruit.value);
		g.events.push('fruit');
		g.fruit = null;
	}
	if (g.pickup && Math.abs(g.pickup.x - h.x) < HIT && Math.abs(g.pickup.y - h.y) < HIT) {
		const t = g.pickup.type;
		g.pickup = null;
		usePickup(g, t);
	}
	if (collide(g)) return;
	// chasers
	const frozen = fx.freeze > 0;
	for (let i = 0; i < g.chasers.length; i++) {
		const c = g.chasers[i];
		if (frozen && c.state === 'active') continue;
		updateChaser(g, c);
	}
	if (g.chasers.some(function (c) { return c.dead; })) g.chasers = g.chasers.filter(function (c) { return !c.dead; });
	if (collide(g)) return;
	if (g.cfg.escape) {
		g.escT++;
		if (htx === g.maze.exit[0] && hty === g.maze.exit[1]) {
			g.feats.escLeft = Math.max(g.feats.escLeft, escapeTime(g));
			const pts = 1000 * g.level + escapeBonus(g);
			addScore(g, pts);
			popup(g, h.x, h.y, pts);
			g.phase = 'clear';
			g.phaseT = 150;
			g.events.push('clear');
		}
	} else if (g.cfg.survival) {
		// survival: 10 points a second, one more chaser every 30s up to 10, a little faster every minute, dots refill
		g.survT++;
		if (g.survT % TPS === 0) { addScore(g, 10); g.feats.survSecs = g.survT / TPS; }
		if (g.survT % (TPS * 30) === 0 && 4 + g.survAdded < 10) {
			g.survAdded++;
			g.chasers.push(survivor(g, 0));
			g.events.push('wake');
		}
		if (g.survT % (TPS * 60) === 0 && g.level < 20) g.level++;
		if (g.dotsLeft <= 0) {
			const fresh = mazeFor(g.cfg, g.seed, 1);
			g.maze.dots.set(fresh.dots);
			g.dotsLeft = fresh.dotCount;
			g.dotsEaten = 0;
			g.events.push('clear');
		}
	} else if (g.dotsLeft <= 0) {
		g.phase = 'clear';
		g.phaseT = 150;
		g.events.push('clear');
	}
}

function step(g, input) {
	g.events = [];
	if (g.over) return;
	g.tick++;
	if ((input & 7) >= 1 && (input & 7) <= 4) g.hero.want = input & 7;
	g.abilityIn = (input & 8) !== 0;
	if (g.popups.length) g.popups = g.popups.filter(function (p) { return --p.t > 0; });
	if (g.tick >= MAX_TICKS) {
		g.over = true;
		g.phase = 'over';
		return;
	}
	if (g.phase === 'play') { if (g.cfg.hunter) hunterTick(g); else playTick(g); return; }
	if (--g.phaseT > 0) return;
	if (g.phase === 'start' || g.phase === 'ready') {
		g.phase = 'play';
	} else if (g.phase === 'dying') {
		g.clean = false;
		g.lives--;
		if (g.lives <= 0) {
			g.over = true;
			g.phase = 'over';
			g.events.push('gameover');
		} else {
			if (g.cfg.hunter) loadLevel(g); // the BYTEs start the level over with every dot back
			else resetActors(g);
			g.phase = 'ready';
			g.phaseT = 120;
		}
	} else if (g.phase === 'clear') {
		if (g.level >= 5 && g.clean) g.feats.flawless = 1;
		if (INTERMISSIONS[g.level]) {
			g.phase = 'intermission';
			g.interKind = INTERMISSIONS[g.level];
			g.phaseT = 480;
			g.events.push('intermission');
		} else nextLevel(g);
	} else if (g.phase === 'intermission') {
		nextLevel(g);
	}
}

function nextLevel(g) {
	g.level++;
	loadLevel(g);
	g.phase = 'ready';
	g.phaseT = 120;
	g.events.push('level');
}


/* ---------- replay and hashing ---------- */

function replay(opts, runs) {
	const g = create(opts);
	for (let i = 0; i < runs.length && !g.over; i++) {
		const dir = runs[i][0] | 0;
		let n = runs[i][1] | 0;
		while (n-- > 0 && !g.over) step(g, dir);
	}
	return { score: g.score, level: g.level, ticks: g.tick, over: g.over, feats: g.feats };
}

function hash(g) {
	let h = 2166136261 >>> 0;
	const mix = function (v) { h = Math.imul(h ^ (v | 0), 16777619) >>> 0; };
	mix(g.tick); mix(g.score); mix(g.lives); mix(g.level); mix(g.dotsLeft); mix(g.rng.s);
	mix(g.hero.x); mix(g.hero.y); mix(g.hero.dir);
	g.chasers.forEach(function (c) { mix(c.x); mix(c.y); mix(c.dir); mix(c.fright ? 1 : 0); });
	g.prey.forEach(function (p) { mix(p.x); mix(p.y); mix(p.caught ? 1 : 0); });
	return h >>> 0;
}

/* escape: seconds left on the level clock, worth 20 points each when BYTE reaches the exit */
function escapeTime(g) {
	return Math.max(0, g.maze.par - Math.floor(g.escT / TPS));
}

function escapeBonus(g) {
	return escapeTime(g) * 20;
}

function bonusFor(level) {
	return BONUS[Math.min(level, BONUS.length) - 1];
}

root.MazeCore = {
	TILE: TILE, HALF: HALF, PX: PX, COLS: COLS, ROWS: ROWS, TPS: TPS, MAX_TICKS: MAX_TICKS,
	NONE: NONE, UP: UP, LEFT: LEFT, DOWN: DOWN, RIGHT: RIGHT, DX: DX, DY: DY, OPP: OPP,
	C_PATH: C_PATH, C_WALL: C_WALL, C_HOUSE: C_HOUSE, C_DOOR: C_DOOR,
	ABILITY_CD: ABILITY_CD, MODES: MODES, TWISTS: TWISTS, GANG: GANG, SPECIALS: SPECIALS, PICKUPS: PICKUPS, MAZES: MAZES, PACK: PACK,
	Rng: Rng, bonusFor: bonusFor, cellAt: cellAt, create: create, escapeMaze: escapeMaze, escapeTime: escapeTime, hash: hash, heroCan: heroCan,
	mazeFor: mazeFor, normalizeTwists: normalizeTwists, parseMaze: parseMaze, proceduralMaze: proceduralMaze,
	replay: replay, resolveConfig: resolveConfig, step: step, tileOf: tileOf
};

})(typeof globalThis !== 'undefined' ? globalThis : this);
