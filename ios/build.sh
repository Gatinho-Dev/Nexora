#!/bin/bash
set -eu
cd "$(dirname "$0")"
xcodegen generate
builddir="$PWD/build"
if [[ -n "${APPLE_TEAM_ID:-}" ]]; then
  xcodebuild -project Nexora.xcodeproj -scheme Nexora -destination 'generic/platform=iOS' -archivePath "$builddir/Nexora.xcarchive" DEVELOPMENT_TEAM="$APPLE_TEAM_ID" -allowProvisioningUpdates archive
  : "${EXPORT_OPTIONS_PLIST:?Specify export options for your Apple distribution method}"
  xcodebuild -exportArchive -archivePath "$builddir/Nexora.xcarchive" -exportPath "$builddir/export" -exportOptionsPlist "$EXPORT_OPTIONS_PLIST" -allowProvisioningUpdates
else
  xcodebuild -project Nexora.xcodeproj -scheme Nexora -configuration Release -sdk iphoneos -destination 'generic/platform=iOS' -derivedDataPath "$builddir/Derived" CODE_SIGNING_ALLOWED=NO SWIFT_ACTIVE_COMPILATION_CONDITIONS=PERSONAL_INSTALL build
  mkdir -p "$builddir/Payload"
  ditto "$builddir/Derived/Build/Products/Release-iphoneos/Nexora.app" "$builddir/Payload/Nexora.app"
  cd "$builddir"
  ditto -c -k --keepParent Payload Nexora-unsigned.ipa
fi
