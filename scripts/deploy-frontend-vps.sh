#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
ROOT=/var/www/chatflex-frontend
SERVICE=chatflex-frontend
PROBE_PORT=13001
RELEASE=$1
[[ "$RELEASE" =~ ^[0-9a-f]{40}$ ]]
cd "$ROOT"
[[ "$(pwd -P)" == "$ROOT" && $(git rev-parse FETCH_HEAD) == "$RELEASE" ]]
exec 9>"$ROOT/.frontend-deploy.lock"
flock -n 9
stage=
backup=
probe_pid=
phase=PREFLIGHT
done_switch=0

http() {
  curl --noproxy '*' -fsS --max-time 5 -H 'Host: chatbotflex.com.br' "$1"
}
is_healthy() {
  http http://127.0.0.1:3001/ >/dev/null
}
is_expected() {
  is_healthy && [[ $(http http://127.0.0.1:3001/deploy-version.json) == "{\"commit\":\"$RELEASE\"}" ]]
}
wait_until() {
  local attempt
  for ((attempt=0; attempt<20; attempt++)); do
    if "$@"; then return 0; fi
    sleep 1
  done
  return 1
}
cleanup() {
  local code=$?
  trap - EXIT
  set +e
  if [[ -n "$probe_pid" ]]; then kill "$probe_pid" 2>/dev/null; wait "$probe_pid" 2>/dev/null; fi
  if [[ "$done_switch" == 0 && -n "$backup" && -d "$backup/previous-output" ]]; then
    if [[ ! -e "$ROOT/.output" ]] || mv -- "$ROOT/.output" "$backup/failed-output"; then
      if mv -- "$backup/previous-output" "$ROOT/.output" && pm2 reload "$SERVICE" && wait_until is_healthy; then
        echo FRONT_DEPLOY=ROLLBACK_OK
      else
        echo FRONT_DEPLOY=ROLLBACK_MANUAL
      fi
    else
      echo FRONT_DEPLOY=ROLLBACK_MANUAL
    fi
  fi
  if [[ -n "$stage" ]]; then
    if [[ -d "$stage/source" ]]; then git -C "$ROOT" worktree remove --force "$stage/source"; fi
    rm -f -- "$stage/probe.log"
    rmdir -- "$stage" 2>/dev/null
  fi
  if ((code != 0)); then printf 'FRONT_DEPLOY=BLOQUEADO_%s\n' "$phase"; fi
  exit "$code"
}
trap cleanup EXIT
pid=$(pm2 pid "$SERVICE")
[[ "$pid" =~ ^[1-9][0-9]*$ && $(readlink -f "/proc/$pid/cwd") == "$ROOT" ]]
[[ -d "$ROOT/.output" && ! -L "$ROOT/.output" && -f "$ROOT/.output/server/index.mjs" ]]
ss -ltnpH 'sport = :3001' | grep -F "pid=$pid," >/dev/null
is_healthy
[[ -z $(ss -ltnH "sport = :$PROBE_PORT") ]]
nodebin=$(readlink -f "/proc/$pid/exe")
[[ $(basename "$nodebin") == node && -x "$nodebin" ]]
while IFS= read -r file; do
  [[ -z "$file" || "$file" == vite.config.ts || "$file" == package-lock.json ]]
done < <(git diff --name-only HEAD)
git diff --quiet --cached

phase=RECURSOS
free_kib=$(df -Pk "$ROOT" | awk 'NR == 2 { print $4 }')
[[ "$free_kib" =~ ^[0-9]+$ && "$free_kib" -ge 3145728 ]]
phase=BUILD
stage=$(mktemp -d "$ROOT/.frontend-build.XXXXXXXX")
git -c core.hooksPath=/dev/null worktree add --detach "$stage/source" "$RELEASE"
[[ -f "$ROOT/vite.config.ts" && ! -L "$ROOT/vite.config.ts" ]]
[[ -f "$ROOT/package-lock.json" && ! -L "$ROOT/package-lock.json" ]]
cmp -s "$ROOT/package.json" "$stage/source/package.json"
cp -p -- "$ROOT/vite.config.ts" "$ROOT/package-lock.json" "$stage/source/"
(
  cd "$stage/source"
  nice -n 10 npm ci --legacy-peer-deps --no-audit --no-fund
  VITE_API_URL=https://api.notasflex.com.br \
  VITE_SOCKET_URL=https://api.notasflex.com.br \
  VITE_APP_URL=https://chatbotflex.com.br \
  VITE_USE_MOCKS=false \
  NITRO_PRESET=node-server nice -n 10 npm run build
)
[[ -f "$stage/source/.output/server/index.mjs" && -d "$stage/source/.output/public" ]]
printf '{"commit":"%s"}\n' "$RELEASE" > "$stage/source/.output/public/deploy-version.json"
chmod 0644 "$stage/source/.output/public/deploy-version.json"

phase=SMOKE_ISOLADO
(
  cd "$stage/source"
  exec env -i "PATH=$PATH" "HOME=$HOME" HOST=127.0.0.1 PORT="$PROBE_PORT" \
    NITRO_HOST=127.0.0.1 NITRO_PORT="$PROBE_PORT" \
    "$nodebin" .output/server/index.mjs
) >"$stage/probe.log" 2>&1 &
probe_pid=$!
is_probe_healthy() {
  kill -0 "$probe_pid" 2>/dev/null &&
    http "http://127.0.0.1:$PROBE_PORT/" >/dev/null &&
    [[ $(http "http://127.0.0.1:$PROBE_PORT/deploy-version.json") == "{\"commit\":\"$RELEASE\"}" ]]
}
wait_until is_probe_healthy
kill "$probe_pid"
wait "$probe_pid" || true
probe_pid=

phase=TROCA_FRONTEND
[[ $(pm2 pid "$SERVICE") == "$pid" ]]
is_healthy
backup=$(mktemp -d "$ROOT/.frontend-rollback.XXXXXXXX")
mv -- "$ROOT/.output" "$backup/previous-output"
mv -- "$stage/source/.output" "$ROOT/.output"
pm2 reload "$SERVICE"
wait_until is_expected
done_switch=1
printf 'FRONT_DEPLOY=OK_SHA_%s\nFRONT_ROLLBACK=%s\n' "$RELEASE" "$backup/previous-output"
