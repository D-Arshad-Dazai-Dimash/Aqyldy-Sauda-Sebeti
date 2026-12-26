#!/usr/bin/env bash
# Run on the Ubuntu server: bash deploy/setup-server.sh my-name.region.cloudapp.azure.com
set -euo pipefail
DOMAIN="${1:?usage: setup-server.sh DOMAIN}"
cd "$(dirname "$0")"

if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sudo sh
fi

# Extra swap keeps the first build from running out of memory on a small machine.
if [ ! -f /swapfile ]; then
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile >/dev/null
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

# Secrets are created once on the server and never leave it.
if [ ! -f .env ]; then
  umask 077
  printf 'DOMAIN=%s\nDB_PASS=%s\nJWT_SECRET=%s\nGROQ_API_KEY=\n' \
    "$DOMAIN" "$(openssl rand -hex 16)" "$(openssl rand -hex 20)" > .env
fi

sudo docker compose -f docker-compose.prod.yml up -d --build
for _ in $(seq 1 60); do
  if curl -fsS "https://$DOMAIN/health" && curl -fsS "https://$DOMAIN/api/ai/health"; then
    echo; echo "READY: https://$DOMAIN"; exit 0
  fi
  sleep 5
done
echo "Not ready yet. Logs: sudo docker compose -f docker-compose.prod.yml logs --tail 50" >&2
exit 1
