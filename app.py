#!/usr/bin/env python3
# acid-maze - Developed by acidvegas in Python (https://github.com/acidvegas)
# app.py

import datetime
import hashlib
import json
import os
import re
import secrets
import sqlite3
import subprocess
import time

try:
	from flask import Flask, g, jsonify, render_template, request
except ImportError:
	raise ImportError('missing flask library (pip install flask)')


BASE_DIR      = os.path.dirname(os.path.abspath(__file__))
DB_PATH       = os.environ.get('MAZE_DB', os.path.join(BASE_DIR, 'data', 'maze.db'))
QJS_PATH      = os.environ.get('MAZE_QJS', '/usr/bin/qjs')
REPLAY_JS     = os.path.join(BASE_DIR, 'replay.js')
MODES         = ('classic', 'pack', 'shifting', 'procedural', 'mayhem', 'darkness', 'daily', 'custom')
TWISTS        = ('pack', 'procedural', 'shifting', 'mayhem', 'darkness')
MAX_BODY      = 512 * 1024
MAX_RUNS      = 60_000
MAX_TICKS     = 60 * 60 * 60
RUN_LIFETIME  = 4 * 3600
REPLAY_LIMIT  = 30
CLOCK_SLACK   = 600
INITIALS_RE   = re.compile(r'^[A-Z0-9 .]{3}$')

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = MAX_BODY


def daily_seed(day: str) -> int:
	'''
	Seed shared by everyone for a given UTC day.

	:param day: the day as YYYY-MM-DD
	'''

	return int.from_bytes(hashlib.sha256(f'acid-maze-daily-{day}'.encode()).digest()[:4], 'big') & 0x7FFF_FFFF


def db() -> sqlite3.Connection:
	'''Return the request scoped SQLite connection, creating the schema on first use.'''

	if 'db' not in g:
		os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
		g.db = sqlite3.connect(DB_PATH, timeout=10)
		g.db.row_factory = sqlite3.Row
		g.db.execute('PRAGMA journal_mode=WAL')
		g.db.execute('CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, mode TEXT NOT NULL, twists TEXT NOT NULL, seed INTEGER NOT NULL, created REAL NOT NULL, used INTEGER NOT NULL DEFAULT 0, score INTEGER, level INTEGER, ticks INTEGER, initials TEXT, finished REAL, day TEXT)')
		g.db.execute('CREATE INDEX IF NOT EXISTS runs_board ON runs (mode, score DESC)')
	return g.db


@app.get('/api/daily')
def get_daily():
	'''Return today's daily challenge seed so the page can describe its twists.'''

	day = today()
	return jsonify(day=day, seed=daily_seed(day))


@app.get('/')
def get_index():
	'''Serve the arcade cabinet page.'''

	return render_template('index.html')


@app.get('/api/scores')
def get_scores():
	'''Return the top 100 replay verified scores for a mode, all time or today.'''

	mode = request.args.get('mode', 'classic')
	span = request.args.get('range', 'all')
	if mode not in MODES:
		return jsonify(error='unknown mode'), 400
	sql  = 'SELECT initials, score, level, twists, day FROM runs WHERE mode = ? AND score IS NOT NULL'
	args = [mode]
	if span == 'today':
		sql += ' AND day = ?'
		args.append(today())
	rows = db().execute(sql + ' ORDER BY score DESC, finished ASC LIMIT 100', args).fetchall()
	return jsonify(mode=mode, range=span, scores=[{'initials': r['initials'] or '???', 'score': r['score'], 'level': r['level'], 'twists': r['twists'], 'day': r['day']} for r in rows])


@app.post('/api/run/<run_id>/initials')
def post_initials(run_id: str):
	'''
	Attach arcade initials to a finished run, once.

	:param run_id: the run id returned by POST /api/run
	'''

	data     = request.get_json(silent=True) or {}
	initials = str(data.get('initials', '')).upper()
	if not INITIALS_RE.match(initials):
		return jsonify(error='initials must be 3 characters A-Z, 0-9, space or dot'), 400
	cur = db().execute('UPDATE runs SET initials = ? WHERE id = ? AND score IS NOT NULL AND initials IS NULL', (initials, run_id))
	db().commit()
	if not cur.rowcount:
		return jsonify(error='unknown run or initials already set'), 404
	return jsonify(ok=True)


@app.post('/api/run')
def post_run():
	'''Start a run: the server picks the seed and returns a single use run id.'''

	data   = request.get_json(silent=True) or {}
	mode   = data.get('mode', 'classic')
	twists = ''
	if mode not in MODES:
		return jsonify(error='unknown mode'), 400
	if mode == 'custom':
		parts = str(data.get('twists', '')).split('+')
		if any(p not in TWISTS for p in parts):
			return jsonify(error='unknown twist'), 400
		twists = '+'.join(t for t in TWISTS if t in parts)
	now    = time.time()
	run_id = secrets.token_hex(16)
	seed   = daily_seed(today()) if mode == 'daily' else secrets.randbelow(0x7FFF_FFFF)
	conn   = db()
	conn.execute('DELETE FROM runs WHERE used = 0 AND created < ?', (now - RUN_LIFETIME,))
	conn.execute('INSERT INTO runs (id, mode, twists, seed, created) VALUES (?, ?, ?, ?, ?)', (run_id, mode, twists, seed, now))
	conn.commit()
	return jsonify(run_id=run_id, seed=seed, mode=mode, twists=twists)


@app.post('/api/run/<run_id>/submit')
def post_submit(run_id: str):
	'''
	Submit the per tick input log of a finished run. The server replays it and
	stores the score the replay produced, ignoring anything the client claims.

	:param run_id: the run id returned by POST /api/run
	'''

	conn = db()
	data = request.get_json(silent=True)
	if not isinstance(data, dict) or not isinstance(data.get('inputs'), list):
		return jsonify(error='expected {"inputs": [[dir, count], ...]}'), 400
	inputs = data['inputs']
	if len(inputs) > MAX_RUNS:
		return jsonify(error='input log too large'), 413
	total = 0
	for item in inputs:
		if not (isinstance(item, list) and len(item) == 2 and all(type(v) is int for v in item) and 0 <= item[0] <= 4 and 1 <= item[1] <= MAX_TICKS):
			return jsonify(error='malformed input log'), 400
		total += item[1]
	if total > MAX_TICKS:
		return jsonify(error='input log too large'), 413
	row = conn.execute('SELECT * FROM runs WHERE id = ?', (run_id,)).fetchone()
	if not row:
		return jsonify(error='unknown run'), 404
	now = time.time()
	if row['used'] or now - row['created'] > RUN_LIFETIME:
		return jsonify(error='run already submitted or expired'), 409
	cur = conn.execute('UPDATE runs SET used = 1 WHERE id = ? AND used = 0', (run_id,))
	conn.commit()
	if not cur.rowcount:
		return jsonify(error='run already submitted or expired'), 409
	try:
		result = replay(row['mode'], row['seed'], row['twists'], inputs)
	except (subprocess.SubprocessError, ValueError) as exc:
		return jsonify(error=f'replay failed: {exc}'), 422
	if not result.get('over'):
		return jsonify(error='input log ends before game over'), 422
	if result['ticks'] > (now - row['created']) * 60 + CLOCK_SLACK:
		return jsonify(error='run is longer than the time since it started'), 422
	day = today()
	conn.execute('UPDATE runs SET score = ?, level = ?, ticks = ?, finished = ?, day = ? WHERE id = ?', (result['score'], result['level'], result['ticks'], now, day, run_id))
	conn.commit()
	rank_all   = conn.execute('SELECT COUNT(*) FROM runs WHERE mode = ? AND score > ?', (row['mode'], result['score'])).fetchone()[0] + 1
	rank_today = conn.execute('SELECT COUNT(*) FROM runs WHERE mode = ? AND day = ? AND score > ?', (row['mode'], day, result['score'])).fetchone()[0] + 1
	return jsonify(score=result['score'], level=result['level'], ticks=result['ticks'], rank_all=rank_all, rank_today=rank_today, qualifies=result['score'] > 0 and min(rank_all, rank_today) <= 100)


def replay(mode: str, seed: int, twists: str, inputs: list) -> dict:
	'''
	Replay an input log through the shared JS core with QuickJS.

	:param mode: game mode
	:param seed: server chosen seed
	:param twists: normalized twist list for custom mode
	:param inputs: run length encoded input log
	'''

	payload = json.dumps({'mode': mode, 'seed': seed, 'twists': twists, 'inputs': inputs})
	proc    = subprocess.run([QJS_PATH, '--std', '--memory-limit', str(256 * 1024 * 1024), '--stack-size', str(1024 * 1024), REPLAY_JS], input=payload, capture_output=True, text=True, timeout=REPLAY_LIMIT)
	if proc.returncode != 0:
		raise ValueError(proc.stderr.strip()[:200] or 'qjs exited with an error')
	return json.loads(proc.stdout.strip().splitlines()[-1][:4096])


@app.teardown_appcontext
def teardown(exc: BaseException | None):
	'''Close the request scoped database connection.'''

	conn = g.pop('db', None)
	if conn is not None:
		conn.close()


def today() -> str:
	'''Return the current UTC day as YYYY-MM-DD.'''

	return datetime.datetime.now(datetime.UTC).strftime('%Y-%m-%d')



if __name__ == '__main__':
	app.run(host='127.0.0.1', port=20004)
