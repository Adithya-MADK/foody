# Development, deployment and operations

Setup, testing, deployment, mobile builds and payment notes. For an overview, see the [main README](../README.md).

## Accounts and privacy

The owner account is configured through server environment variables (`OWNER_EMAIL`). There is no public default password or test login button. Set up a real email sender; the owner receives a password setup link on initial provisioning, or requests a reset. Customers verify their own email before choosing a password. The same account works in customer web and mobile.

Web uses HttpOnly sessions and CSRF checks on the recommended same-origin deployment. Mobile stores its revocable session in device secure storage. Customers can access only their own orders, favourites and addresses. Password reset revokes old sessions. Account deletion removes contact details and saved addresses while preserving de-identified financial records.

## Tests

```sh
dotnet test backend/Foody.Api.Tests   # API: pricing, orders, stock, accounts, security, moderation, reports
cd web && npm test                    # web business rules and UI
cd mobile && flutter test             # mobile app
```

The API tests include integration tests that run the real API against a throwaway PostgreSQL container, so **Docker must be running**. They never use your local or production database. Without Docker, run only the fast tests (in-memory SQLite):

```sh
dotnet test backend/Foody.Api.Tests --filter "Category!=Integration"
```

## Database migrations

The schema is managed with EF Core migrations in `backend/Foody.Api/Data/Migrations`. The API applies any pending migrations when it starts. After changing an entity:

```sh
cd backend/Foody.Api
dotnet ef migrations add <ChangeName> --output-dir Data/Migrations
```

(Install the tool once with `dotnet tool install --global dotnet-ef`.)

## Deploy

Read [DEPLOYMENT.md](DEPLOYMENT.md) before starting. On your Linux server, configure DNS for your actual domain and install Docker Compose:

```sh
cp .env.example .env
# Fill .env privately: domain, database password, authorised SMTP sender and PayHere settings.
docker compose --env-file .env -f compose.production.yaml up -d --build
```

Visit `https://YOUR_DOMAIN/` for customers and `/admin/` for the owner. Set the actual kitchen address/map pin, confirm prices and delivery fee, receive real stock and then open the kitchen. Delivery is limited by the server to 15 km straight-line distance from the configured kitchen. The default delivery fee is LKR 250; confirm it before opening.

The included static Site is a frontend. Without a deployed API it shows the menu with ordering closed. Hosting a static website alone does not activate accounts, email or PayHere. Recommended production deployment serves the frontend and API from the same HTTPS origin.

## Build mobile

Verified toolchain: Flutter 3.50.1, Dart 3.14.0, JDK 21, Android platform/build tools 36, NDK 28.2.13676358. Install dependencies with `flutter pub get` in `mobile/`. For a production Android release, create your own private upload keystore and `mobile/android/key.properties` (see [ANDROID-APK.md](ANDROID-APK.md)). Then:

```sh
FOODY_API_URL=https://YOUR_DOMAIN ./tools/build-mobile.sh
```

No server selection, simulation or payment testing controls appear in the customer app. The API origin is fixed at build time. Production release builds require the restaurant's signing key. iOS source is included; use macOS/Xcode, the correct bundle identifier and Apple signing team, then `flutter build ipa --release --dart-define=FOODY_API_URL=https://YOUR_DOMAIN`.

For local development only, `compose.yaml` binds the API to localhost:5080. Configure its private environment and email sender. Use a debug app with `flutter run --dart-define=FOODY_API_URL=http://10.0.2.2:5080` for an Android emulator. Public release builds reject cleartext traffic.

## Payments

Cash/COD remain available. PayHere card checkout is implemented using server-generated hashes and verified server callbacks. PAN and CVV are entered on PayHere and are never collected by this app. Pending card orders reserve stock for 15 minutes; browser redirects do not mark them paid. Only the signed, amount-checked callback does.

Live activation still requires the restaurant's approved PayHere merchant account, domain/app approval, merchant ID/secret and a public HTTPS callback. Run PayHere's sandbox and a controlled live acceptance transaction after hosting. Refunds are performed through the provider/cash process; admin can record an already confirmed refund reference. There is no automatic refund API. Koko, Uber and PickMe remain unconnected.

## Verification

[VERIFICATION.md](VERIFICATION.md) records actual checks and remaining release requirements. Developer tests remain in source; testing controls have been removed from customer/admin flows.

```sh
cd mobile
flutter analyze
flutter test
cd ../web
npm run check
npm test
```

`tools/release_checks.py` mutates a disposable local database and uses local SMTP capture plus fixture payment signatures. Never run it on restaurant data. Photographic food builders are illustrative ingredient compositions with animation; they are not freely rotatable 3D models. Replace menu photos with the restaurant's actual food where needed.
