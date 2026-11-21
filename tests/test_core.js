// acid-maze - Developed by acidvegas in JavaScript (https://github.com/acidvegas)
// tests/test_core.js

/* acid-maze core tests for QuickJS: qjs --std tests/test_core.js (run from the repo root) */

std.evalScript(std.loadFile('static/core.js'));
const M = globalThis.MazeCore;
let failures = 0;

function check(name, ok, info) {
	if (!ok) failures++;
	print((ok ? 'ok   ' : 'FAIL ') + name + (ok || !info ? '' : '  ' + info));
}

function validateMaze(m) {
	const problems = [];
	const open = function (x, y) { return M.cellAt(m, x, y) === M.C_PATH; };
	let start = -1, total = 0;
	for (let y = 0; y < M.ROWS; y++) for (let x = 0; x < M.COLS; x++) {
		if (m.cells[y * M.COLS + x] !== m.cells[y * M.COLS + (M.COLS - 1 - x)]) problems.push('asym ' + x + ',' + y);
		if (!open(x, y)) continue;
		total++;
		if (start < 0) start = y * M.COLS + x;
		let n = 0;
		for (let d = 1; d <= 4; d++) if (open(x + M.DX[d], y + M.DY[d])) n++;
		if (n < 2) problems.push('deadend ' + x + ',' + y);
		if (x + 1 < M.COLS && y + 1 < M.ROWS && open(x + 1, y) && open(x, y + 1) && open(x + 1, y + 1)) problems.push('2x2 ' + x + ',' + y);
	}
	const seen = new Uint8Array(M.COLS * M.ROWS), stack = [start];
	seen[start] = 1;
	let count = 1;
	while (stack.length) {
		const i = stack.pop(), x = i % M.COLS, y = (i / M.COLS) | 0;
		for (let d = 1; d <= 4; d++) {
			const nx = ((x + M.DX[d]) + M.COLS) % M.COLS, ny = y + M.DY[d];
			if (!open(nx, ny) || seen[ny * M.COLS + nx]) continue;
			seen[ny * M.COLS + nx] = 1;
			count++;
			stack.push(ny * M.COLS + nx);
		}
	}
	if (count !== total) problems.push('disconnected ' + count + '/' + total);
	[[13, 11], [14, 11], [13, 23], [14, 23], [9, 14], [18, 14]].forEach(function (p) { if (!open(p[0], p[1])) problems.push('required ' + p); });
	if (M.cellAt(m, 13, 12) !== M.C_DOOR) problems.push('door');
	return problems;
}

function run(mode, seed, ticks, inputSeed, twists) {
	const g = M.create({ mode: mode, seed: seed, twists: twists });
	const r = new M.Rng(inputSeed);
	let dir = 2;
	for (let t = 0; t < ticks && !g.over; t++) {
		if (r.int(40) === 0) dir = 1 + r.int(4);
		M.step(g, dir);
	}
	return g;
}

Object.keys(M.MAZES).forEach(function (k) {
	const p = validateMaze(M.parseMaze(M.MAZES[k]));
	check('maze ' + k, p.length === 0, p.slice(0, 12).join(' | '));
});
let procBad = [];
for (let s = 1; s <= 60; s++) {
	const p = validateMaze(M.proceduralMaze(s * 7919, 1 + (s % 9)));
	if (p.length) procBad.push('seed ' + s + ': ' + p.slice(0, 4).join(' | '));
}
check('procedural mazes connected, symmetric, no dead ends (60 seeds)', procBad.length === 0, procBad.slice(0, 3).join(' || '));

function escapeProblems(m) {
	const problems = [], dist = new Int32Array(m.w * m.h).fill(-1), q = [m.start[1] * m.w + m.start[0]];
	dist[q[0]] = 0;
	for (let qi = 0; qi < q.length; qi++) for (let d = 1; d <= 4; d++) {
		const j = q[qi] + M.DX[d] + M.DY[d] * m.w;
		if (m.cells[j] === M.C_PATH && dist[j] < 0) { dist[j] = dist[q[qi]] + 1; q.push(j); }
	}
	for (let x = 0; x < m.w; x++) if (m.cells[x] !== M.C_WALL || m.cells[(m.h - 1) * m.w + x] !== M.C_WALL) problems.push('open border ' + x);
	for (let y = 0; y < m.h; y++) if (m.cells[y * m.w] !== M.C_WALL || m.cells[y * m.w + m.w - 1] !== M.C_WALL) problems.push('open border y ' + y);
	if (dist[m.exit[1] * m.w + m.exit[0]] < 40) problems.push('exit too close or unreachable');
	m.spawns.forEach(function (p) { if (dist[p[1] * m.w + p[0]] < 24) problems.push('spawn near start ' + p); });
	let open = 0;
	for (let i = 0; i < m.cells.length; i++) if (m.cells[i] === M.C_PATH) open++;
	if (open !== q.length) problems.push('disconnected ' + q.length + '/' + open);
	return problems;
}
let escBad = [];
for (let s = 1; s <= 30; s++) {
	const p = escapeProblems(M.escapeMaze(s * 7919, 1 + (s % 6)));
	if (p.length) escBad.push('seed ' + s + ': ' + p.slice(0, 4).join(' | '));
}
check('escape mazes connected, walled in, exit far from start (30 seeds)', escBad.length === 0, escBad.slice(0, 3).join(' || '));
const e1 = M.escapeMaze(5, 1), e2 = M.escapeMaze(5, 2);
check('escape maze grows and moves its exit', e2.w * e2.h > e1.w * e1.h && e1.exit.join() !== M.escapeMaze(6, 1).exit.join());

M.MODES.forEach(function (mode) {
	const a = run(mode, 12345, 20000, 99, 'pack+shifting+mayhem');
	const b = run(mode, 12345, 20000, 99, 'pack+shifting+mayhem');
	check('determinism ' + mode + ' (score ' + a.score + ', level ' + a.level + ', tick ' + a.tick + ')', M.hash(a) === M.hash(b) && a.score === b.score);
});
const x1 = run('custom', 4321, 30000, 7, 'escape+mayhem+darkness'), x2 = run('custom', 4321, 30000, 7, 'escape+mayhem+darkness');
check('determinism custom escape+mayhem+darkness (score ' + x1.score + ', level ' + x1.level + ', chasers ' + x1.chasers.length + ')', M.hash(x1) === M.hash(x2) && x1.cfg.escape && x1.cfg.mayhem);
['vex', 'murk', 'fizz'].forEach(function (k) {
	const go = function () {
		const g = M.create({ mode: 'hunter', seed: 99, twists: k }), r = new M.Rng(3);
		let d = 2, used = 0;
		for (let t = 0; t < 20000 && !g.over; t++) {
			if (r.int(40) === 0) d = 1 + r.int(4);
			const before = g.abil;
			M.step(g, d | (r.int(90) === 0 ? 8 : 0));
			if (g.abil > before) used++;
		}
		return [g, used];
	};
	const a = go(), b = go();
	check('determinism hunter ' + k + ' (ability used ' + a[1] + 'x, score ' + a[0].score + ')', a[1] > 0 && M.hash(a[0]) === M.hash(b[0]) && a[0].cfg.member === k);
});
const c1 = run('classic', 1, 6000, 5), c2 = run('classic', 1, 6000, 6);
check('different inputs diverge', M.hash(c1) !== M.hash(c2));
const p1 = M.proceduralMaze(111, 1), p2 = M.proceduralMaze(222, 1);
check('procedural differs by seed', p1.cells.join('') !== p2.cells.join(''));
const rp = M.replay({ mode: 'classic', seed: 77 }, [[2, 300], [1, 200], [4, 100000]]);
check('replay reaches game over', rp.over === true, JSON.stringify(rp));

print(failures ? failures + ' failure(s)' : 'all core tests passed');
std.exit(failures ? 1 : 0);
