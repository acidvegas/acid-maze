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
import threading
import time

try:
	from flask import Flask, Response, abort, g, jsonify, render_template, request, send_from_directory
	from werkzeug.middleware.proxy_fix import ProxyFix
except ImportError:
	raise ImportError('missing flask library (pip install flask)')

import arcade


BASE_DIR      = os.path.dirname(os.path.abspath(__file__))
DB_PATH       = os.environ.get('MAZE_DB', os.path.join(BASE_DIR, 'data', 'maze.db'))
QJS_PATH      = os.environ.get('MAZE_QJS', '/usr/bin/qjs') # QuickJS binary used for the server side replay
PUBLIC_URL    = os.environ.get('MAZE_PUBLIC_URL', '').rstrip('/') # canonical site for crawlers and share cards, e.g. https://maze.acid.vegas
PROXIES       = int(os.environ.get('MAZE_PROXIES', '0')) # reverse proxies in front of the app, so the real client IP is used
REPLAY_JS     = os.path.join(BASE_DIR, 'replay.js')
CACHE_VERSION = int(time.time())
MODES         = ('classic', 'pack', 'shifting', 'procedural', 'mayhem', 'darkness', 'escape', 'survival', 'hunter', 'daily', 'custom')
MODE_NAMES    = {'classic': 'Classic', 'pack': 'Maze Pack', 'shifting': 'Shifting', 'procedural': 'Procedural', 'mayhem': 'Mayhem', 'darkness': 'Darkness', 'escape': 'Escape', 'survival': 'Survival', 'hunter': 'Hunter', 'daily': 'Daily', 'custom': 'Custom'}
GANG          = ('razor', 'vex', 'murk', 'fizz') # hunter mode: the gang member played
TWISTS        = ('pack', 'procedural', 'shifting', 'mayhem', 'darkness', 'escape')
MAX_BODY      = 512 * 1024
MAX_RUNS      = 60_000
MAX_TICKS     = 60 * 60 * 60
RUN_LIFETIME  = 4 * 3600
REPLAY_LIMIT  = 30
CLOCK_SLACK   = 600
INITIALS_RE   = re.compile(r'^[A-Z0-9 .]{3}$')
LIMITS        = {'run': (60, 600), 'submit': (40, 600)} # kind -> (requests, seconds) allowed per address
HITS          = {} # (kind, address) -> recent request times
HITS_LOCK     = threading.Lock()
ONLINE_SECS   = 60 # a signed in player counts as online for this long after their last request
SEEN          = {} # user id -> time of their last signed in request, for arcade presence
SESSIONS      = {} # token -> (acid-arcade-db session, expires at), so signed in requests don't all wait on acid-arcade-db
SESSIONS_LOCK = threading.Lock()
SESSIONS_MAX  = 10_000
SESSIONS_TTL  = 30

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = MAX_BODY

if PROXIES:
	app.wsgi_app = ProxyFix(app.wsgi_app, x_for=PROXIES, x_proto=PROXIES) # not x_host, so a forged X-Forwarded-Host can't change the canonical and share URLs


@app.errorhandler(arcade.ArcadeDown)
def arcade_down(e: arcade.ArcadeDown) -> tuple:
	'''Answer 503 when acid-arcade-db can't be reached.'''

	return jsonify(error='account server is down'), 503


@app.errorhandler(arcade.ArcadeError)
def arcade_error(e: arcade.ArcadeError) -> tuple:
	'''Pass an acid-arcade-db refusal on to the player.'''

	return jsonify(error=str(e)), e.status


def arcade_poll():
	'''Follow renames and deletions from acid-arcade-db forever. Runs in a daemon thread in arcade mode.'''

	since = 0
	while True:
		try:
			data = arcade.changes(since)
			for user in data['changed']:
				mirror_user(user['user_id'], user['username'])
			for user_id in data['deleted']:
				delete_user(user_id)
			since = data['now']
		except Exception as e:
			print(f'arcade changes poll failed: {e}')
		time.sleep(60)


def arcade_presence():
	'''Report players seen in the last minute to acid-arcade-db every 30 seconds. Runs in a daemon thread in arcade mode.'''

	while True:
		try:
			cutoff = time.time() - ONLINE_SECS
			for user_id in [u for u, t in SEEN.items() if t < cutoff]:
				SEEN.pop(user_id, None)
			arcade.presence(list(SEEN))
		except Exception as e:
			print(f'arcade presence failed: {e}')
		time.sleep(30)


def arcade_session(token: str) -> dict:
	'''Return acid-arcade-db's session for a token, or None. Good sessions are cached for SESSIONS_TTL seconds. Raises arcade.ArcadeDown when it can't be reached.'''

	now = time.time()
	with SESSIONS_LOCK:
		cached = SESSIONS.get(token)
	if cached and cached[1] > now:
		return cached[0]
	session = arcade.session(token)
	if not session:
		return None
	mirror_user(session['user_id'], session['username'])
	with SESSIONS_LOCK:
		for k in [k for k, (_, exp) in SESSIONS.items() if exp < now] + list(SESSIONS)[:max(0, len(SESSIONS) - SESSIONS_MAX + 1)]:
			SESSIONS.pop(k, None)
		SESSIONS[token] = (session, now + SESSIONS_TTL)
	return session


def arcade_stats(user_id: int) -> tuple:
	'''
	Return (main, stats) for a player's arcade summary: the best score in any mode is the main stat.

	:param user_id: acid-arcade-db user id
	'''

	conn = connect()
	try:
		rows  = conn.execute('SELECT mode, MAX(score) AS best, COUNT(*) AS played, MAX(level) AS level FROM runs WHERE user_id = ? AND score IS NOT NULL GROUP BY mode', (user_id,)).fetchall()
		feats = [json.loads(r['feats']) for r in conn.execute('SELECT feats FROM runs WHERE user_id = ? AND feats IS NOT NULL', (user_id,))]
	finally:
		conn.close()
	bests  = {r['mode']: r['best'] for r in rows}
	levels = {r['mode']: r['level'] for r in rows}
	stats  = {'Classic best': bests.get('classic', 0), 'Games played': sum(r['played'] for r in rows), 'Highest level': max((v for m, v in levels.items() if m != 'survival'), default=0)} # survival's level is just minutes survived
	for mode in MODES[1:]:
		if mode in bests:
			stats[f'{MODE_NAMES[mode]} best'] = bests[mode]
	fast  = [f['fastClear'] for f in feats if f.get('fastClear')]
	extra = {
		'Escape best level'    : levels.get('escape', 0),
		'Escape most time left': max((f.get('escLeft', 0) for f in feats), default=0),
		'Survival longest secs': max((f.get('survSecs', 0) for f in feats), default=0),
		'Hunter catches'       : sum(f.get('catches', 0) for f in feats),
		'Hunter best level'    : levels.get('hunter', 0),
		'Hunter fastest clear' : min(fast, default=0),
		'Most gang on one pill': max((f.get('combo', 0) for f in feats), default=0),
		'Flawless levels'      : sum(f.get('flawless', 0) for f in feats)
	}
	stats.update({k: v for k, v in extra.items() if v})
	return max(bests.values(), default=0), stats


@app.post('/auth/logout')
def auth_logout():
	'''End the current arcade session here and on every site of the domain. Arcade mode only.'''

	if not arcade.enabled():
		abort(404)
	token = request.headers.get('X-Auth-Token') or ''
	with SESSIONS_LOCK:
		SESSIONS.pop(token, None)
	resp = jsonify(ok=True)
	if token:
		arcade.logout(token)
	arcade.clear_cookie(resp, request.host)
	return resp


@app.get('/auth/me')
def auth_me():
	'''Return the signed in player, if any. Arcade mode only.'''

	if not arcade.enabled():
		abort(404)
	token = request.headers.get('X-Auth-Token') or ''
	session = arcade_session(token) if token else None
	if not session:
		return jsonify(user=None)
	SEEN[session['user_id']] = time.time()
	resp = jsonify(user={'user_id': session['user_id'], 'username': session['username']})
	if not request.cookies.get(arcade.COOKIE): # share a sign-in made before shared sign-in existed
		arcade.set_cookie(resp, request.host, token)
	return resp


@app.get('/auth/sso')
def auth_sso():
	'''Swap the shared sign-in cookie set by any site on this domain for a session here. Arcade mode only.'''

	if not arcade.enabled():
		abort(404)
	reply = arcade.sso(request.cookies.get(arcade.COOKIE))
	if not reply:
		resp = jsonify(error='not signed in')
		arcade.clear_cookie(resp, request.host)
		return resp, 401
	mirror_user(reply['user_id'], reply['username'])
	return jsonify(token=reply['token'], user_id=reply['user_id'], username=reply['username'])


def connect() -> sqlite3.Connection:
	'''Open a connection to the scores database, creating or upgrading the schema.'''

	os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
	conn = sqlite3.connect(DB_PATH, timeout=10)
	conn.row_factory = sqlite3.Row
	conn.execute('PRAGMA journal_mode=WAL')
	conn.execute('CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, mode TEXT NOT NULL, twists TEXT NOT NULL, seed INTEGER NOT NULL, created REAL NOT NULL, used INTEGER NOT NULL DEFAULT 0, score INTEGER, level INTEGER, ticks INTEGER, initials TEXT, finished REAL, day TEXT, user_id INTEGER)')
	if 'user_id' not in [r['name'] for r in conn.execute('PRAGMA table_info(runs)')]: # databases from before arcade accounts
		conn.execute('ALTER TABLE runs ADD COLUMN user_id INTEGER')
	if 'feats' not in [r['name'] for r in conn.execute('PRAGMA table_info(runs)')]: # per run feats from the replay, for arcade achievements
		conn.execute('ALTER TABLE runs ADD COLUMN feats TEXT')
	conn.execute('CREATE INDEX IF NOT EXISTS runs_board ON runs (mode, score DESC)')
	conn.execute('CREATE INDEX IF NOT EXISTS runs_user ON runs (user_id)')
	conn.execute('CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, username TEXT NOT NULL)') # mirror of acid-arcade-db accounts
	conn.commit()
	return conn


def daily_seed(day: str) -> int:
	'''
	Seed shared by everyone for a given UTC day.

	:param day: the day as YYYY-MM-DD
	'''

	return int.from_bytes(hashlib.sha256(f'acid-maze-daily-{day}'.encode()).digest()[:4], 'big') & 0x7FFF_FFFF


def db() -> sqlite3.Connection:
	'''Return the request scoped SQLite connection.'''

	if 'db' not in g:
		g.db = connect()
	return g.db


def delete_user(user_id: int):
	'''
	Delete every run and the mirror row of an account deleted on acid-arcade-db.

	:param user_id: acid-arcade-db user id
	'''

	with SESSIONS_LOCK:
		for token in [t for t, (session, _) in SESSIONS.items() if session['user_id'] == user_id]:
			del SESSIONS[token]
	SEEN.pop(user_id, None)
	conn = connect()
	try:
		conn.execute('DELETE FROM runs WHERE user_id = ?', (user_id,))
		conn.execute('DELETE FROM users WHERE id = ?', (user_id,))
		conn.commit()
	finally:
		conn.close()


@app.get('/favicon.ico')
def favicon():
	'''Serve the PNG icon for clients that only look for /favicon.ico.'''

	return send_from_directory(app.static_folder, 'icon-192.png', mimetype='image/png')


@app.get('/api/daily')
def get_daily():
	'''Return today's daily challenge seed so the page can describe its twists.'''

	day = today()
	return jsonify(day=day, seed=daily_seed(day))


@app.get('/')
def get_index():
	'''Serve the arcade cabinet page.'''

	url    = site_url()
	jsonld = {
		'@context'            : 'https://schema.org',
		'@type'               : ['VideoGame', 'WebApplication'],
		'name'                : 'ACID MAZE',
		'url'                 : url,
		'description'         : 'A retro maze chase arcade game. Eat every dot, dodge the Static Gang and get on the replay verified high score tables.',
		'image'               : f'{url}static/og.png',
		'applicationCategory' : 'GameApplication',
		'operatingSystem'     : 'Any',
		'genre'               : ['Arcade', 'Maze'],
		'gamePlatform'        : 'Web browser',
		'playMode'            : ['SinglePlayer'],
		'isAccessibleForFree' : True,
		'offers'              : {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD'},
		'author'              : {'@type': 'Person', 'name': 'acidvegas', 'url': 'https://github.com/acidvegas'}
	}
	return render_template('index.html', cache_v=CACHE_VERSION, url=url, jsonld=json.dumps(jsonld).replace('</', '<\\/'), arcade_public_url=arcade.public_url(request.host) if arcade.enabled() else '')


@app.get('/api/scores')
def get_scores():
	'''Return the top 100 replay verified scores for a mode, all time or today. Account runs carry the account name, guest runs their initials.'''

	mode = request.args.get('mode', 'classic')
	span = request.args.get('range', 'all')
	if mode not in MODES:
		return jsonify(error='unknown mode'), 400
	sql  = 'SELECT r.initials, r.user_id, u.username, r.score, r.level, r.twists, r.day FROM runs r LEFT JOIN users u ON u.id = r.user_id WHERE r.mode = ? AND r.score IS NOT NULL'
	args = [mode]
	if span == 'today':
		sql += ' AND r.day = ?'
		args.append(today())
	rows = db().execute(sql + ' ORDER BY r.score DESC, r.finished ASC LIMIT 100', args).fetchall()
	return jsonify(mode=mode, range=span, scores=[{'name': (r['username'] or '???') if r['user_id'] else (r['initials'] or '???'), 'guest': not r['user_id'], 'score': r['score'], 'level': r['level'], 'twists': r['twists'], 'day': r['day']} for r in rows])


@app.get('/healthz')
def healthz():
	'''Answer ok when the app and its database respond, for the Docker healthcheck and uptime monitors.'''

	db().execute('SELECT 1')
	return Response('ok\n', mimetype='text/plain')


def limited(kind: str, addr: str) -> bool:
	'''
	Count a request against a per address limit and return True if it is over the limit.

	:param kind: a key of LIMITS
	:param addr: the client address
	'''

	limit, window = LIMITS[kind]
	now = time.time()
	with HITS_LOCK:
		if len(HITS) > 20_000:
			for key in [k for k, times in HITS.items() if not times or now - times[-1] > LIMITS[k[0]][1]]:
				del HITS[key]
		times = [t for t in HITS.get((kind, addr), []) if now - t < window]
		over  = len(times) >= limit
		if not over:
			times.append(now)
		HITS[(kind, addr)] = times
	return over


def mirror_user(user_id: int, username: str):
	'''
	Create or update the local copy of an acid-arcade-db account name.

	:param user_id: acid-arcade-db user id
	:param username: current account name
	'''

	conn = connect()
	try:
		conn.execute('INSERT INTO users (id, username) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET username = excluded.username', (user_id, username))
		conn.commit()
	finally:
		conn.close()


@app.post('/api/run/<run_id>/initials')
def post_initials(run_id: str):
	'''
	Attach arcade initials to a finished guest run, once.

	:param run_id: the run id returned by POST /api/run
	'''

	data     = request.get_json(silent=True) or {}
	initials = str(data.get('initials', '')).upper()
	if not INITIALS_RE.match(initials):
		return jsonify(error='initials must be 3 characters A-Z, 0-9, space or dot'), 400
	cur = db().execute('UPDATE runs SET initials = ? WHERE id = ? AND score IS NOT NULL AND initials IS NULL AND user_id IS NULL', (initials, run_id))
	db().commit()
	if not cur.rowcount:
		return jsonify(error='unknown run or initials already set'), 404
	return jsonify(ok=True)


@app.post('/api/run')
def post_run():
	'''Start a run: the server picks the seed and returns a single use run id. Signed in players' runs are tied to their account.'''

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
	elif mode == 'hunter':
		twists = str(data.get('twists', ''))
		if twists not in GANG:
			return jsonify(error='unknown gang member'), 400
	if limited('run', request.remote_addr):
		return jsonify(error='too many runs, wait a few minutes'), 429
	user_id, username = None, None
	token = request.headers.get('X-Auth-Token') or ''
	if arcade.enabled() and token:
		try:
			session = arcade_session(token)
		except arcade.ArcadeDown:
			session = None # play on as a guest rather than not at all
		if session:
			user_id, username = session['user_id'], session['username']
			SEEN[user_id] = time.time()
	now    = time.time()
	run_id = secrets.token_hex(16)
	seed   = daily_seed(today()) if mode == 'daily' else secrets.randbelow(0x7FFF_FFFF)
	conn   = db()
	conn.execute('DELETE FROM runs WHERE score IS NULL AND created < ?', (now - RUN_LIFETIME,)) # unfinished, quit and failed runs
	conn.execute('INSERT INTO runs (id, mode, twists, seed, created, user_id) VALUES (?, ?, ?, ?, ?, ?)', (run_id, mode, twists, seed, now, user_id))
	conn.commit()
	return jsonify(run_id=run_id, seed=seed, mode=mode, twists=twists, account=username)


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
		if not (isinstance(item, list) and len(item) == 2 and all(type(v) is int for v in item) and (item[0] & 7) <= 4 and 0 <= item[0] <= 12 and 1 <= item[1] <= MAX_TICKS):
			return jsonify(error='malformed input log'), 400
		total += item[1]
	if total > MAX_TICKS:
		return jsonify(error='input log too large'), 413
	if limited('submit', request.remote_addr):
		return jsonify(error='too many submissions, wait a few minutes'), 429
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
	conn.execute('UPDATE runs SET score = ?, level = ?, ticks = ?, finished = ?, day = ?, feats = ? WHERE id = ?', (result['score'], result['level'], result['ticks'], now, day, json.dumps(result.get('feats') or {}), run_id))
	conn.commit()
	account = None
	if row['user_id']:
		account = (conn.execute('SELECT username FROM users WHERE id = ?', (row['user_id'],)).fetchone() or {'username': None})['username']
		push_stats(row['user_id'])
		push_run(row['user_id'], run_id, row['mode'], result['score'], result['level'], request.remote_addr)
	rank_all   = conn.execute('SELECT COUNT(*) FROM runs WHERE mode = ? AND score > ?', (row['mode'], result['score'])).fetchone()[0] + 1
	rank_today = conn.execute('SELECT COUNT(*) FROM runs WHERE mode = ? AND day = ? AND score > ?', (row['mode'], day, result['score'])).fetchone()[0] + 1
	return jsonify(score=result['score'], level=result['level'], ticks=result['ticks'], rank_all=rank_all, rank_today=rank_today, account=account, qualifies=not row['user_id'] and result['score'] > 0 and min(rank_all, rank_today) <= 100)


def push_run(user_id: int, run_id: str, mode: str, score: int, level: int, ip: str):
	'''
	Report a finished account run to acid-arcade-db for casino rewards in the background. Does nothing in standalone mode.

	:param user_id: acid-arcade-db user id
	:param run_id: the run id, so the run is only counted once
	:param mode: game mode
	:param score: the score the server replay produced
	:param level: the level the server replay reached
	:param ip: the player's address
	'''

	if not arcade.enabled():
		return

	def push():
		try:
			arcade.activity(user_id, 'run', run_id, ip, {'mode': mode, 'score': score, 'level': level})
		except Exception as e:
			print(f'arcade activity failed for user {user_id}: {e}')

	threading.Thread(target=push, daemon=True).start()


def push_stats(user_id: int):
	'''
	Send a player's summary stats to acid-arcade-db in the background. Does nothing in standalone mode.

	:param user_id: acid-arcade-db user id
	'''

	if not arcade.enabled():
		return

	def push():
		try:
			main, stats = arcade_stats(user_id)
			arcade.push_stats(user_id, main, stats)
		except Exception as e:
			print(f'arcade stats push failed for user {user_id}: {e}')

	threading.Thread(target=push, daemon=True).start()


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


@app.get('/robots.txt')
def robots():
	'''Let crawlers in and point them at the sitemap.'''

	return Response(f'User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /auth/\nSitemap: {site_url()}sitemap.xml\n', mimetype='text/plain')


def site_url() -> str:
	'''Return the site's root URL with a trailing slash: MAZE_PUBLIC_URL when set, otherwise the request host.'''

	return f'{PUBLIC_URL}/' if PUBLIC_URL else request.url_root


@app.get('/sitemap.xml')
def sitemap():
	'''List the home page, the only page worth indexing.'''

	return Response(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>{site_url()}</loc></url></urlset>\n', mimetype='application/xml')


@app.teardown_appcontext
def teardown(exc: BaseException | None):
	'''Close the request scoped database connection.'''

	conn = g.pop('db', None)
	if conn is not None:
		conn.close()


def today() -> str:
	'''Return the current UTC day as YYYY-MM-DD.'''

	return datetime.datetime.now(datetime.UTC).strftime('%Y-%m-%d')


if arcade.enabled():
	threading.Thread(target=arcade_poll, daemon=True).start()
	threading.Thread(target=arcade_presence, daemon=True).start()



if __name__ == '__main__':
	app.run(host='127.0.0.1', port=20004)
