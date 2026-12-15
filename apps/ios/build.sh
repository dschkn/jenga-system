set -eu
out=artifacts/Teacher.app
mkdir -p "$out"
sdk=$(xcrun --sdk iphonesimulator --show-sdk-path)
xcrun --sdk iphonesimulator swiftc -parse-as-library -target "$(uname -m)-apple-ios16.0-simulator" -sdk "$sdk" apps/ios/Teacher.swift -o "$out/Teacher"
sips -z 120 120 dist/jenga-icon.png --out "$out/Icon.png"
cat > "$out/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Jenga Teacher</string>
<key>CFBundleExecutable</key><string>Teacher</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleIdentifier</key><string>studio.dschkn.teacher</string>
<key>CFBundleVersion</key><string>1</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>CFBundleIconFiles</key><array><string>Icon.png</string></array>
<key>MinimumOSVersion</key><string>16.0</string>
<key>LSRequiresIPhoneOS</key><true/>
<key>UILaunchScreen</key><dict/>
<key>NSLocalNetworkUsageDescription</key><string>Подключение к локальному демо школы</string>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
</dict></plist>
PLIST
codesign --force -s - "$out"
ditto -c -k --keepParent "$out" artifacts/Teacher-simulator.zip
