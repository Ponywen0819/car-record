#!/usr/bin/env bash
set -euo pipefail

TAG_VAR=APP_TAG
HEALTH_TIMEOUT=${DEPLOY_HEALTH_TIMEOUT:-180}
busy() { return 1; }

fail() { echo "[deploy] $*" >&2; exit 1; }

state_of() { docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$1"; }

main() {
  local tag=${1:-${SSH_ORIGINAL_COMMAND:-}}
  [[ "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "版本號要是 vX.Y.Z：'$tag'"

  cd "$(dirname "$0")/.."
  git fetch --quiet --force --tags origin
  git rev-parse -q --verify "refs/tags/$tag^{commit}" >/dev/null || fail "找不到 tag $tag"
  git cat-file -e "$tag:deploy/deploy.sh" 2>/dev/null || fail "$tag 沒有 deploy/deploy.sh，不能用這個方式部署"
  [ -z "$(git status --porcelain --untracked-files=no)" ] || fail "repo 有本機修改，不覆蓋（本機設定放 .env 或 docker-compose.override.yml）"

  git checkout --quiet --detach "$tag"
  echo "[deploy] repo 在 $tag（$(git rev-parse --short HEAD)）"
  cd deploy

  export "$TAG_VAR=$tag"
  docker compose pull --quiet

  local waited=0 limit=${DEPLOY_WAIT:-1800}
  while busy; do
    [ "$waited" -lt "$limit" ] || fail "有工作跑了超過 ${limit} 秒還沒結束，這次不部署（repo 已切到 $tag，容器沒動）"
    [ "$waited" -gt 0 ] || echo "[deploy] 有工作正在跑，等它結束"
    sleep 30; waited=$((waited + 30))
  done

  if [ ! -f .env ]; then
    install -m 600 /dev/null .env
  fi
  if grep -q "^$TAG_VAR=" .env; then
    sed -i "s/^$TAG_VAR=.*/$TAG_VAR=$tag/" .env
  else
    printf '\n# deploy/deploy.sh 維護：目前部署的版本\n%s=%s\n' "$TAG_VAR" "$tag" >> .env
  fi

  docker compose up -d --remove-orphans

  local ids id st pending t=0
  ids=$(docker compose ps -q)
  [ -n "$ids" ] || fail "沒有任何容器起來"
  while :; do
    pending=""
    for id in $ids; do
      st=$(state_of "$id")
      case "$st" in
        healthy|running) ;;
        *) pending+=" $(docker inspect --format '{{.Name}}' "$id" | sed 's#^/##')=$st" ;;
      esac
    done
    [ -n "$pending" ] || break
    [ "$t" -lt "$HEALTH_TIMEOUT" ] || fail "${HEALTH_TIMEOUT} 秒內沒有全部 healthy：$pending（看 docker compose logs）"
    sleep 5; t=$((t + 5))
  done
  echo "[deploy] 全部容器 healthy"

  docker image prune -f >/dev/null
  echo "[deploy] $tag 部署完成"
}

main "$@"
exit
