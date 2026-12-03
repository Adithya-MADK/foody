# FOODY native mobile app

Flutter source for Android and iOS. Native widgets render the menu, photographic ingredient builder, basket, checkout, delivery map, order history/tracking, saved favourites and API settings.

From this directory:

```sh
flutter pub get
flutter run
```

Demo kitchen works locally. For orders shared with the restaurant admin, start the backend as explained in `../README.md`, then set its address in app Settings. The Android emulator can reach a locally hosted API at `http://10.0.2.2:5080`.

```sh
flutter analyze
flutter test
flutter build apk --release --split-per-abi --target-platform android-arm64
```

The Android project aligns its native plugin builds to the Flutter target platforms. Omit the target flag for Flutter's default supported architecture set. This project uses development signing; configure a release keystore before store publication. iOS builds require a Mac/Xcode and Apple signing. The iOS target is 15.0; the Android minimum is API 24.

See `../docs/DEPLOYMENT.md` for exact API, payment, stock and delivery boundaries. This source does not contain any merchant gateway or marketplace credential.
