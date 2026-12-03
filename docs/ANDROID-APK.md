# Android release and iOS source

Version 1.1.0+2. Android application label: FOODY. The source includes Android and iOS projects. No private upload key or Apple signing material is included.

## Store release

Choose the final application ID and create a private Android upload key. Put a local `mobile/android/key.properties` file beside the Android project:

```properties
storeFile=/absolute/private/path/foody-upload.jks
storePassword=YOUR_PRIVATE_VALUE
keyAlias=YOUR_ALIAS
keyPassword=YOUR_PRIVATE_VALUE
```

Do not commit or share that file/key. After deploying the HTTPS API, run from the project root:

```sh
FOODY_API_URL=https://YOUR_DOMAIN ./tools/build-mobile.sh
```

The script runs analyze/tests and builds the Play app bundle with the API origin fixed at compile time. Release Gradle tasks fail without private signing configuration. The current internal application ID is `lk.foody.foody_mobile`; confirm/change before store registration.

A separately labelled preview APK can be built by setting `FOODY_PREVIEW_BUILD=true` and running `flutter build apk --release --split-per-abi --target-platform android-arm64 --dart-define=FOODY_API_URL=https://YOUR_DOMAIN` in `mobile/`. It uses development signing and is not a Play Store release. The preview flag only controls build signing; it adds no demo mode or simulated payment flow. A preview built against the static Site displays a closed menu until a real API is configured at build time.

On macOS, configure the final bundle ID and Apple team in `mobile/ios/Runner.xcworkspace`, then build an IPA with the same FOODY_API_URL define. iOS compilation/signing and physical phone acceptance have not been performed here. Review permissions, branding, privacy URLs and store declarations before submission.

## Supplied preview artifact

ARM64 Android 7.0+ candidate built successfully in this workspace. APK versionName 1.1.0, ABI-adjusted versionCode 2002, target SDK 36. APK Signature Scheme v2 verified. Development certificate; not a store release.

SHA-256: `0fb99908d4a1fa641a9a981fdb2f87db9ef92ced708925142f5e27ab0192226c`

Download is separate from the source ZIP. It points to the hosted static Site, which has no transactional backend configured. Account/order/payment activation requires the deployed HTTPS API and rebuilding with its origin.
