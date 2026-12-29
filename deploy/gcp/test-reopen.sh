#!/bin/bash
# Tests `14-cost-stop.sh --reopen`: it opens the API again only when no tripwire's alert is open.
# gcloud and curl are stand-ins, first on PATH, so nothing here reaches Google Cloud.
#
#   deploy/gcp/test-reopen.sh        (./check.sh deploy runs it)
set -uo pipefail
cd "$(dirname "$0")" || exit 1

fakes="$(mktemp -d)"
trap 'rm -rf "$fakes"' EXIT

# Writes down each command it is given, and hands out a token when asked for one.
cat > "$fakes/gcloud" << 'EOF'
#!/bin/bash
echo "$*" >> "$FAKES/gcloud.log"
if [ "$*" = "auth print-access-token" ]; then echo "a-token"; fi
EOF
# Answers with $FAKES/alerts.json, or fails as curl -f does when Google refuses.
cat > "$fakes/curl" << 'EOF'
#!/bin/bash
echo "$*" >> "$FAKES/curl.log"
cat > "$FAKES/curl.stdin"
if [ ! -f "$FAKES/alerts.json" ]; then
  echo "curl: (22) The requested URL returned error: 403" >&2
  exit 22
fi
cat "$FAKES/alerts.json"
EOF
chmod +x "$fakes/gcloud" "$fakes/curl"

# One alert, in the shape Google answers with (read from the real project, 29 December 2026).
alert() {
  printf '{\n  "alerts": [\n    {\n      "name": "projects/p/alerts/0.abc",\n      "state": "OPEN",\n'
  printf '      "policy": {\n        "name": "projects/p/alertPolicies/1",\n        "displayName": "%s"\n' "$1"
  printf '      }\n    }\n  ],\n  "totalSize": 1\n}\n'
}

failed=0
# try <what happens> <opened|closed> <words it must say>
try() {
  local what="$1" want="$2" words="$3" said status got=closed ended=closed
  : > "$fakes/gcloud.log"
  said="$(FAKES="$fakes" PATH="$fakes:$PATH" PROJECT_ID=p bash ./14-cost-stop.sh --reopen 2>&1)"
  status=$?
  grep -q "add-iam-policy-binding probe-api .*--member=allUsers" "$fakes/gcloud.log" && got=opened
  # It must exit with a failure when it leaves the API closed, so nobody goes on thinking it is open.
  [ "$status" = 0 ] && ended=opened
  if [ "$got" = "$want" ] && [ "$ended" = "$want" ] && [[ "$said" == *"$words"* ]]; then
    echo "ok: $what"
  else
    echo "FAILED: $what: wanted it $want saying \"$words\"; it was $got (exit $status) and said:" >&2
    echo "$said" >&2
    failed=1
  fi
}

echo '{}' > "$fakes/alerts.json"
try "no alert is open: the API opens" opened "open to the public again"
if ! grep -q "monitoring.googleapis.com/v3/projects/p/alerts?filter=state%3DOPEN" "$fakes/curl.log"; then
  echo "FAILED: it never asked Cloud Monitoring which alerts are open" >&2
  failed=1
fi
header="Authorization: Bearer a-token"
if grep -q "a-token" "$fakes/curl.log" || [ "$(cat "$fakes/curl.stdin")" != "$header" ]; then
  echo "FAILED: the token must reach curl on stdin, never as an argument" >&2
  failed=1
fi

alert "probe-warning: API not answering" > "$fakes/alerts.json"
try "only a warning is open (one always is, once the API is closed): the API opens" opened "open to the public again"

alert "probe-tripwire: API requests" > "$fakes/alerts.json"
try "a tripwire's alert is open: the API stays closed" closed "probe-tripwire: API requests"

rm "$fakes/alerts.json"
try "the alerts can't be read: the API stays closed" closed "Couldn't read which alerts are open"

exit "$failed"
