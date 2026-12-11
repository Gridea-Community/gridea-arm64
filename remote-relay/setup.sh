#!/bin/sh
set -eu

usage() {
  printf '%s\n' '先在 .env 或 Compose 部署环境中设置 SECRET，再运行 sh setup.sh。可参考 .env.example。'
}

case "${1:-}" in
  -h|--help) usage; exit 0 ;;
esac
if [ "$#" -ne 0 ]; then
  usage >&2
  exit 2
fi

cd "$(dirname "$0")"
if ! docker compose version >/dev/null 2>&1; then
  printf '%s\n' '请先安装 Docker 和 Docker Compose 插件。' >&2
  exit 1
fi

docker compose config --quiet
docker compose up -d --wait --wait-timeout 60
printf '%s\n' '中继容器已启动，宿主机后端为 http://127.0.0.1:8787。请在部署平台或反向代理中配置有效的 HTTPS 地址，再回到 Gridea 检测并启用。'
