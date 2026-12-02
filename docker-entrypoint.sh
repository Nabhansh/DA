#!/bin/sh
set -eu

mkdir -p /app/data /app/data/downloads /app/data/chunks /app/data/huggingface
chown vss:vss /app/data /app/data/downloads /app/data/chunks /app/data/huggingface

exec gosu vss "$@"
