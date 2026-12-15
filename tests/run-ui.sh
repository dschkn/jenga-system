set -eu
export DATA=$(mktemp -d)
export TZ_SCHOOL=${TZ_SCHOOL:-$(python -c "import time;print('Etc/GMT%+d'%((time.gmtime().tm_hour-18+12)%24-12))")}
node apps/api/server.js &
pid=$!
trap 'kill "$pid"; wait "$pid" || true' EXIT
for n in $(seq 1 50);do if curl -sf http://127.0.0.1:3300/health;then break;fi;sleep .3;done
python "tests/${SUITE:-ui}.py" "$@"
