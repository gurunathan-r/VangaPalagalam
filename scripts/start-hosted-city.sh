#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."

env_file="${CITY_ENV_FILE:-$HOME/.local/share/vangapalagalam/city.env}"
for command in node npx cloudflared curl; do
  command -v "$command" >/dev/null || { echo "Missing command: $command" >&2; exit 1; }
done
if [[ ! -r "$env_file" ]]; then
  echo "Missing city configuration: $env_file" >&2
  exit 1
fi

port="$(node --env-file="$env_file" -p 'Number(process.env.PORT || 2567)')"
if [[ ! "$port" =~ ^[0-9]+$ ]] || (( port < 1 || port > 65535 )); then
  echo 'Configure a fixed city port between 1 and 65535.' >&2
  exit 1
fi
local_origin="http://127.0.0.1:$port"
stage="$(mktemp -d "${TMPDIR:-/tmp}/vangapalagalam-host.XXXXXXXX")"
city_pid=
tunnel_pid=
cleanup() {
  trap - EXIT
  if [[ -n "$tunnel_pid" ]]; then kill "$tunnel_pid" 2>/dev/null || true; fi
  if [[ -n "$city_pid" ]]; then kill "$city_pid" 2>/dev/null || true; fi
  wait 2>/dev/null || true
  rm -rf -- "$stage"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

city_online() {
  [[ "$(curl -fsS --noproxy '*' --max-time 2 "$local_origin/" 2>/dev/null)" == "City server online" ]]
}
city_alive() {
  if [[ -n "$city_pid" ]]; then kill -0 "$city_pid" 2>/dev/null; else city_online; fi
}
public_city_online() {
  local url="$1"
  local response
  response="$(curl -4 -fsS --max-time 5 "$url/" 2>/dev/null)" ||
    response="$(curl -4 -fsS --max-time 6 --doh-url https://1.1.1.1/dns-query "$url/" 2>/dev/null)" ||
    return 1
  [[ "$response" == "City server online" ]]
}
if city_online; then
  echo "Using the city server already listening on port $port."
else
  HOST=127.0.0.1 PORT="$port" CITY_BACKEND_ONLY=1 FRONTEND_ORIGIN=https://vangapalagalam.vercel.app \
    node --env-file="$env_file" server/city.mjs --http &
  city_pid=$!
  for (( attempt=0; attempt<30; attempt++ )); do
    if city_online; then break; fi
    city_alive || exit 1
    sleep 1
  done
  city_online || { echo "City server failed to become ready." >&2; exit 1; }
fi

mkdir -p "$stage/.vercel"
cat > "$stage/.vercel/project.json" <<'PROJECT'
{"projectId":"prj_x2Q2LSBCHoiOpdAMAXUIZB4Fl3RT","orgId":"team_2SZlmnDFTWrgLmJ8wWBDkydB","projectName":"vangapalagalam"}
PROJECT

origin=
echo 'Opening the city tunnel. The public address can take a moment to become reachable.'
while city_alive; do
  cloudflared tunnel --url "$local_origin" --protocol http2 >"$stage/tunnel.log" 2>&1 &
  tunnel_pid=$!
  candidate=
  for (( attempt=0; attempt<45; attempt++ )); do
    candidate="$(grep -Eo 'https://[a-z0-9-]+\.trycloudflare\.com' "$stage/tunnel.log" | head -1 || true)"
    if [[ -n "$candidate" ]] && public_city_online "$candidate"; then break; fi
    candidate=
    kill -0 "$tunnel_pid" 2>/dev/null || break
    city_alive || exit 1
    sleep 2
  done
  if [[ -z "$candidate" ]]; then
    tail -12 "$stage/tunnel.log" >&2
    kill "$tunnel_pid" 2>/dev/null || true
    wait "$tunnel_pid" 2>/dev/null || true
    sleep 5
    continue
  fi
  if [[ "$candidate" != "$origin" ]]; then
    VITE_GAME_ORIGIN="$candidate" node scripts/build-hosted.mjs "$stage/.vercel/output"
    published=false
    for (( attempt=1; attempt<=3; attempt++ )); do
      if npx --yes vercel@latest deploy --prebuilt --prod --yes --scope gurunathan-rs-projects --cwd "$stage"; then
        published=true
        break
      fi
      if (( attempt < 3 )); then
        echo "Vercel deploy failed. Retrying in $((attempt*5)) seconds." >&2
        sleep "$((attempt*5))"
      fi
    done
    if [[ "$published" != true ]]; then
      echo 'Could not reconnect Vercel. Check the CLI output above and run the script again.' >&2
      exit 1
    fi
    origin="$candidate"
    echo "City connected at https://vangapalagalam.vercel.app. Leave this script running while players are online."
  fi
  while city_alive && kill -0 "$tunnel_pid" 2>/dev/null; do sleep 3; done
  if ! city_alive; then break; fi
  wait "$tunnel_pid" 2>/dev/null || true
  sleep 3
done
echo 'City server exited.' >&2
exit 1
