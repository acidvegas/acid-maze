#!/bin/sh
# acid-maze - Developed by acidvegas in Python (https://github.com/acidvegas)
# setup.sh

set -e
docker build -t acidmaze .
docker rm -f acidmaze 2>/dev/null || true
ARCADE_ARGS=''
if [ -n "$ARCADE_URL" ]; then
	ARCADE_ARGS="--network arcade -e ARCADE_URL -e ARCADE_PUBLIC_URL=${ARCADE_PUBLIC_URL:-https://arcade.{domain\}} -e ARCADE_GAME=maze -e ARCADE_KEY"
fi
PUBLIC_ARGS=''
if [ -n "$MAZE_PUBLIC_URL" ]; then
	PUBLIC_ARGS='-e MAZE_PUBLIC_URL'
fi
docker run -d \
	--name acidmaze \
	--restart unless-stopped \
	--cap-drop ALL \
	--security-opt no-new-privileges \
	--memory 512m \
	--pids-limit 128 \
	--read-only \
	--tmpfs /tmp \
	--tmpfs /home/app:uid=10104,gid=10104 \
	-p ${MAZE_BIND:-127.0.0.1}:20022:20022 \
	-e MAZE_PROXIES=${MAZE_PROXIES:-1} \
	-v acidmaze_data:/data \
	$ARCADE_ARGS \
	$PUBLIC_ARGS \
	acidmaze
