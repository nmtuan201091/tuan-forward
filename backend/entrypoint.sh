#!/bin/sh
set -eu
echo "[entrypoint] alembic upgrade head"
alembic upgrade head
echo "[entrypoint] start: $*"
exec "$@"
