#!/usr/bin/env bash
# Stawia prawdziwego Grampsa z przykładowym drzewem (2157 zmyślonych osób) do testu kontraktu.
# Użycie: skrypty/gramps-testowy.sh [katalog] [port]. Zostaje na pierwszym planie, Ctrl+C kończy.
# Ubuntu 24.04, raz jako root:
#   apt-get install python3.12-dev python3-gi python3-icu gir1.2-gtk-3.0 gir1.2-pango-1.0 \
#     pkg-config libicu-dev libgirepository1.0-dev libcairo2-dev
set -euo pipefail
KAT=$(realpath -m "${1:-${TMPDIR:-/tmp}/krzaczek-gramps}")
PORT=${2:-5055}
mkdir -p "$KAT/dom"
cd "$KAT"
if [ ! -x sr/bin/gramps ]; then
  /usr/bin/python3.12 -m venv --system-site-packages sr
  sr/bin/pip install -q gramps-webapi==3.27.2 gramps==6.0.8   # tak jak na serwerze
fi
PRZYKLAD="$KAT/sr/share/doc/gramps/example/gramps"
export GRAMPSHOME="$KAT/dom" GRAMPS_RESOURCES="$KAT/sr/share" LANG=C.UTF-8 PATH="$KAT/sr/bin:$PATH"
cat > ustawienia.cfg <<KONIEC
TREE="proba"
SECRET_KEY="tylko-do-testow-tylko-do-testow-1234"
USER_DB_URI="sqlite:///$KAT/dom/konta.sqlite"
MEDIA_BASE_DIR="$PRZYKLAD"
DISABLE_TELEMETRY=True
KONIEC
API=(python -m gramps_webapi --config ustawienia.cfg)
NOWY=
if [ ! -f dom/gotowe ]; then
  NOWY=1
  "${API[@]}" user migrate || true
  "${API[@]}" user add owner owner-test --role 4
  "${API[@]}" user add editor editor-test --role 3
  "${API[@]}" user add guest guest-test --role 0
fi
"${API[@]}" run --port "$PORT" > gramps.log 2>&1 &
SERWER=$!
trap 'kill $SERWER 2>/dev/null || true' EXIT
A="http://localhost:$PORT/api"
for _ in $(seq 60); do curl -s -o /dev/null "$A/metadata/" && break; sleep 0.5; done
if [ -n "$NOWY" ]; then
  T=$(curl -sf "$A/token/" -H 'Content-Type: application/json' -d '{"username":"owner","password":"owner-test"}' | python -c 'import json,sys; print(json.load(sys.stdin)["access_token"])')
  curl -sf -X POST -H "Authorization: Bearer $T" -H 'Content-Type: application/octet-stream' --data-binary "@$PRZYKLAD/example.gramps" "$A/importers/gramps/file" > /dev/null
  touch dom/gotowe
fi
echo "Gotowe: http://localhost:$PORT"
wait $SERWER
