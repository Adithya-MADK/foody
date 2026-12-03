#!/usr/bin/env bash
set -euo pipefail
: "${FOODY_API_URL:?Set the deployed HTTPS API origin before building the app}"
case "$FOODY_API_URL" in https://*) ;; *) echo 'A public HTTPS API origin is required.' >&2; exit 1;; esac
cd "$(dirname "$0")/../mobile"
flutter pub get
flutter analyze
flutter test
flutter build appbundle --release --dart-define="FOODY_API_URL=$FOODY_API_URL"
