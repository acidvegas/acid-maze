#!/bin/sh
# acid-maze - (re)start the server detached on a local address
cd "$(dirname "$0")" || exit 1
HOST="${MAZE_HOST:-127.0.0.1}"
PORT="${MAZE_PORT:-20004}"
mkdir -p data
[ -f data/gunicorn.pid ] && kill "$(cat data/gunicorn.pid)" 2>/dev/null && sleep 1
setsid nohup .venv/bin/gunicorn --worker-class gevent --workers 1 --timeout 60 --bind "$HOST:$PORT" --pid data/gunicorn.pid app:app >> data/server.log 2>&1 < /dev/null &
echo "acid-maze starting on http://$HOST:$PORT/ (log: data/server.log)"
