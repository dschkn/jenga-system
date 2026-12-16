set -eu
for arch in arm64 x64; do
  ditto -x -k "artifacts/Jenga-1.0-rc1-Standalone-$arch.zip" "$RUNNER_TEMP/$arch"
  codesign --verify --deep --strict --verbose=2 "$RUNNER_TEMP/$arch/Jenga.app"
done
node apps/api/server.js &
server=$!
trap 'kill "$server" || true' EXIT
for n in $(seq 1 50);do if curl -sf http://127.0.0.1:3300/health;then break;fi;sleep .3;done
arch=$(uname -m)
if [ "$arch" = x86_64 ];then arch=x64;fi
"$RUNNER_TEMP/$arch/Jenga.app/Contents/MacOS/Electron" &
app=$!
sleep 8
kill -0 "$app"
kill "$app"
udid=$(xcrun simctl list devices available -j | python3 -c 'import json,sys; print(next(d["udid"] for os,devices in sorted(json.load(sys.stdin)["devices"].items(),reverse=True) if "iOS" in os for d in devices if "iPhone" in d["name"]))')
xcrun simctl bootstatus "$udid" -b
xcrun simctl install "$udid" artifacts/Teacher.app
xcrun simctl launch "$udid" studio.dschkn.teacher
sleep 6
xcrun simctl io "$udid" screenshot artifacts/ios.png
