#!/usr/bin/env python3
# acid-maze - Developed by acidvegas in Python (https://github.com/acidvegas)
# tests/test_api.py

import json
import os
import sqlite3
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import unittest.mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import app as maze


ROOT    = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIXTURE = os.path.join(ROOT, 'tests', 'fixtures', 'classic_run.json')


class ApiTests(unittest.TestCase):
	'''API and server side replay tests against a throwaway database.'''

	def insert_run(self, run: dict, age: float = 3600) -> str:
		'''
		Insert a run row directly so a recorded seed can be replayed.

		:param run: recorded run with mode, seed and twists
		:param age: seconds since the run was created
		'''

		run_id = os.urandom(16).hex()
		conn   = sqlite3.connect(maze.DB_PATH)
		maze.connect().close()
		conn.execute('INSERT INTO runs (id, mode, twists, seed, created) VALUES (?, ?, ?, ?, ?)', (run_id, run['mode'], run.get('twists', ''), run['seed'], time.time() - age))
		conn.commit()
		conn.close()
		return run_id


	def setUp(self):
		'''Point the app at a fresh database inside the repo data dir.'''

		os.makedirs(os.path.join(ROOT, 'data'), exist_ok=True)
		self.tmp     = tempfile.TemporaryDirectory(dir=os.path.join(ROOT, 'data'))
		maze.DB_PATH = os.path.join(self.tmp.name, 'test.db')
		self.client  = maze.app.test_client()
		maze.HITS.clear()
		maze.SESSIONS.clear()
		with open(FIXTURE) as fh:
			self.recorded = json.load(fh)


	def submit(self, run_id: str, inputs: list):
		'''
		Submit an input log for a run.

		:param run_id: run id
		:param inputs: run length encoded input log
		'''

		return self.client.post(f'/api/run/{run_id}/submit', json={'inputs': inputs})


	def test_feats_stats(self):
		'''Replayed runs store their feats, and the arcade summary turns them into stats for achievements.'''

		run_id = self.insert_run(self.recorded)
		self.assertEqual(self.submit(run_id, self.recorded['inputs']).status_code, 200)
		conn = maze.connect()
		self.assertIn('combo', json.loads(conn.execute('SELECT feats FROM runs WHERE id = ?', (run_id,)).fetchone()['feats']))
		rows = [('escape', 3, {'escLeft': 120}), ('survival', 9, {'survSecs': 480}), ('hunter', 5, {'catches': 6, 'fastClear': 41}), ('hunter', 2, {'catches': 3, 'fastClear': 28}), ('classic', 6, {'combo': 4, 'flawless': 1})]
		for mode, level, feats in rows:
			conn.execute('INSERT INTO runs (id, mode, twists, seed, created, score, level, user_id, feats) VALUES (?, ?, ?, 1, 0, 100, ?, 5, ?)', (os.urandom(8).hex(), mode, '', level, json.dumps(feats)))
		conn.commit()
		conn.close()
		stats = maze.arcade_stats(5)[1]
		self.assertEqual((stats['Escape best level'], stats['Escape most time left'], stats['Survival longest secs']), (3, 120, 480))
		self.assertEqual((stats['Hunter catches'], stats['Hunter best level'], stats['Hunter fastest clear']), (9, 5, 28))
		self.assertEqual((stats['Most gang on one pill'], stats['Flawless levels'], stats['Highest level']), (4, 1, 6))


	def tearDown(self):
		'''Remove the throwaway database.'''

		self.tmp.cleanup()


	def test_account_run_named(self):
		'''In arcade mode a signed in player's run goes on the board under the account name, refuses initials and pushes stats.'''

		pushed  = []
		session = {'user_id': 7, 'username': 'alice', 'admin': False}
		with unittest.mock.patch.object(maze.arcade, 'enabled', return_value=True), unittest.mock.patch.object(maze.arcade, 'session', return_value=session), unittest.mock.patch.object(maze, 'push_stats', side_effect=pushed.append), unittest.mock.patch.object(maze, 'push_run'):
			run = self.client.post('/api/run', json={'mode': 'classic'}, headers={'X-Auth-Token': 'tok'}).get_json()
			self.assertEqual(run['account'], 'alice')
			conn = sqlite3.connect(maze.DB_PATH)
			conn.execute('UPDATE runs SET seed = ?, created = ? WHERE id = ?', (self.recorded['seed'], time.time() - 3600, run['run_id']))
			conn.commit()
			conn.close()
			body = self.submit(run['run_id'], self.recorded['inputs']).get_json()
		self.assertEqual(body['account'], 'alice')
		self.assertFalse(body['qualifies'])
		self.assertEqual(pushed, [7])
		self.assertEqual(self.client.post(f'/api/run/{run["run_id"]}/initials', json={'initials': 'ZZZ'}).status_code, 404)
		board = self.client.get('/api/scores?mode=classic').get_json()['scores']
		self.assertEqual((board[0]['name'], board[0]['guest']), ('alice', False))
		main, stats = maze.arcade_stats(7)
		self.assertEqual((main, stats['Games played'], stats['Highest level']), (self.recorded['clientScore'], 1, body['level']))
		maze.delete_user(7)
		self.assertEqual(self.client.get('/api/scores?mode=classic').get_json()['scores'], [])


	def test_account_run_reports_activity(self):
		'''A signed in player's replayed run is reported as a run activity with the server's score, a guest's is not and a failed report is only logged.'''

		reported = threading.Event()
		session  = {'user_id': 8, 'username': 'bob', 'admin': False}
		with unittest.mock.patch.object(maze.arcade, 'enabled', return_value=True), unittest.mock.patch.object(maze.arcade, 'session', return_value=session), unittest.mock.patch.object(maze, 'push_stats'), unittest.mock.patch.object(maze.arcade, 'activity', side_effect=lambda *a: reported.set()) as activity:
			run = self.client.post('/api/run', json={'mode': 'classic'}, headers={'X-Auth-Token': 'tok'}).get_json()
			conn = sqlite3.connect(maze.DB_PATH)
			conn.execute('UPDATE runs SET seed = ?, created = ? WHERE id = ?', (self.recorded['seed'], time.time() - 3600, run['run_id']))
			conn.commit()
			conn.close()
			body = self.submit(run['run_id'], self.recorded['inputs']).get_json()
			self.assertTrue(reported.wait(5))
			activity.assert_called_once_with(8, 'run', run['run_id'], '127.0.0.1', {'mode': 'classic', 'score': self.recorded['clientScore'], 'level': body['level']})
			activity.reset_mock()
			self.submit(self.insert_run(self.recorded), self.recorded['inputs'])
			activity.assert_not_called()
		with unittest.mock.patch.object(maze.arcade, 'enabled', return_value=True), unittest.mock.patch.object(maze.arcade, 'activity', side_effect=maze.arcade.ArcadeDown('refused')), unittest.mock.patch.object(maze.threading, 'Thread', side_effect=lambda target, daemon: unittest.mock.Mock(start=target)), unittest.mock.patch('builtins.print') as log:
			maze.push_run(8, 'r', 'classic', 10, 1, '127.0.0.1')
		self.assertIn('arcade activity failed', log.call_args.args[0])


	def test_clock_check(self):
		'''A log longer than the wall time since the run started is refused.'''

		run_id = self.insert_run(self.recorded, age=5)
		self.assertEqual(self.submit(run_id, self.recorded['inputs']).status_code, 422)


	def test_daily_seed_shared(self):
		'''Two daily runs on the same day get the same seed, other modes do not.'''

		a = self.client.post('/api/run', json={'mode': 'daily'}).get_json()
		b = self.client.post('/api/run', json={'mode': 'daily'}).get_json()
		self.assertEqual(a['seed'], b['seed'])
		self.assertNotEqual(a['run_id'], b['run_id'])
		c = self.client.post('/api/run', json={'mode': 'classic'}).get_json()
		d = self.client.post('/api/run', json={'mode': 'classic'}).get_json()
		self.assertNotEqual(c['seed'], d['seed'])


	def test_incomplete_log(self):
		'''A log that stops before game over is not scored.'''

		run_id = self.insert_run(self.recorded)
		self.assertEqual(self.submit(run_id, [[2, 120]]).status_code, 422)


	def test_initials_once(self):
		'''Initials can be set once, with arcade characters only.'''

		run_id = self.insert_run(self.recorded)
		self.assertEqual(self.submit(run_id, self.recorded['inputs']).status_code, 200)
		self.assertEqual(self.client.post(f'/api/run/{run_id}/initials', json={'initials': 'a$c'}).status_code, 400)
		self.assertEqual(self.client.post(f'/api/run/{run_id}/initials', json={'initials': 'acv'}).status_code, 200)
		self.assertEqual(self.client.post(f'/api/run/{run_id}/initials', json={'initials': 'ZZZ'}).status_code, 404)
		board = self.client.get('/api/scores?mode=classic&range=today').get_json()['scores']
		self.assertEqual(board[0]['name'], 'ACV')
		self.assertTrue(board[0]['guest'])
		self.assertEqual(board[0]['score'], self.recorded['clientScore'])


	def test_oversized_log(self):
		'''Too many runs, too many ticks, or too large a body are refused.'''

		run_id = self.insert_run(self.recorded)
		self.assertEqual(self.submit(run_id, [[1, 1], [2, 1]] * 30_001).status_code, 413)
		self.assertEqual(self.submit(run_id, [[1, maze.MAX_TICKS], [2, 5]]).status_code, 413)
		big = self.client.post(f'/api/run/{run_id}/submit', data='x' * (maze.MAX_BODY + 10), content_type='application/json')
		self.assertEqual(big.status_code, 413)
		self.assertEqual(self.submit(run_id, [[5, 1]]).status_code, 400)
		self.assertEqual(self.submit(run_id, [[13, 1]]).status_code, 400)


	def test_recorded_run_replays_to_same_score(self):
		'''A run recorded in the browser replays on the server to the same score.'''

		run_id = self.insert_run(self.recorded)
		res    = self.submit(run_id, self.recorded['inputs'])
		self.assertEqual(res.status_code, 200, res.get_json())
		body = res.get_json()
		self.assertEqual(body['score'], self.recorded['clientScore'])
		self.assertEqual(body['ticks'], self.recorded['ticks'])
		self.assertTrue(body['qualifies'])


	def test_reused_run_rejected(self):
		'''A run id can only be submitted once.'''

		run_id = self.insert_run(self.recorded)
		self.assertEqual(self.submit(run_id, self.recorded['inputs']).status_code, 200)
		self.assertEqual(self.submit(run_id, self.recorded['inputs']).status_code, 409)


	def test_run_rate_limit(self):
		'''Starting runs is limited per address.'''

		with unittest.mock.patch.dict(maze.LIMITS, {'run': (2, 600)}):
			codes = [self.client.post('/api/run', json={'mode': 'classic'}).status_code for _ in range(3)]
		self.assertEqual(codes, [200, 200, 429])


	def test_start_run_validation(self):
		'''Unknown modes and twists are refused, custom twists are normalized.'''

		self.assertEqual(self.client.post('/api/run', json={'mode': 'cheat'}).status_code, 400)
		self.assertEqual(self.client.post('/api/run', json={'mode': 'custom', 'twists': 'mayhem+godmode'}).status_code, 400)
		j = self.client.post('/api/run', json={'mode': 'custom', 'twists': 'darkness+mayhem'}).get_json()
		self.assertEqual(j['twists'], 'mayhem+darkness')
		self.assertEqual(self.client.post('/api/run', json={'mode': 'hunter', 'twists': 'byte'}).status_code, 400)
		self.assertEqual(self.client.post('/api/run', json={'mode': 'hunter', 'twists': 'vex'}).get_json()['twists'], 'vex')


	def test_tampered_log_scores_differently(self):
		'''Editing the input log changes the replayed score, whatever the client claims.'''

		tampered = [list(r) for r in self.recorded['inputs']]
		for i in range(min(6, len(tampered))):
			tampered[i][0] = (tampered[i][0] % 4) + 1
		tampered.append([3, 30_000])
		run_id = self.insert_run(self.recorded)
		res    = self.client.post(f'/api/run/{run_id}/submit', json={'inputs': tampered, 'score': 999_999})
		self.assertEqual(res.status_code, 200, res.get_json())
		self.assertNotEqual(res.get_json()['score'], self.recorded['clientScore'])
		self.assertNotEqual(res.get_json()['score'], 999_999)


	def test_unknown_run(self):
		'''Submitting to a run id the server never issued fails.'''

		self.assertEqual(self.submit('deadbeef' * 4, self.recorded['inputs']).status_code, 404)


class CoreTests(unittest.TestCase):
	'''Runs the QuickJS determinism and maze tests.'''

	def test_core_determinism(self):
		'''qjs tests/test_core.js passes.'''

		proc = subprocess.run([maze.QJS_PATH, '--std', 'tests/test_core.js'], cwd=ROOT, capture_output=True, text=True, timeout=60)
		self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)



if __name__ == '__main__':
	unittest.main()
