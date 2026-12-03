# Verification · 2026-11-22

Verified in this Linux workspace with Flutter 3.50.1, Dart 3.14.0, .NET SDK 10.0.404 / runtime 10.0.15 and PostgreSQL 17. No live restaurant customer data, real card details or merchant secrets were used.

- .NET builds and release publish: success, zero warnings/errors.
- API integration: **14 checks pass**, using an isolated PostgreSQL database, local-only SMTP capture and fixture PayHere signatures. Covers email ownership, role/record isolation, server totals/idempotency, private favourites/addresses, 15 km enforcement, signed card form, one-use checkout, invalid/duplicate callbacks, late payment review, cookie/CSRF/origin checks, cash/reports, deletion, reset/session revocation, pre-hijack prevention, idempotent cash receipts/refund records and delivery dispatch.
- Flutter analyzer: no issues. Native automated suite: **31 pass**, one optional real-API test skipped in the default run. The optional verified-customer native→API place/track/cancel/logout check was also run separately and passed.
- Website: **47 tests pass**; JavaScript syntax checks pass. Includes menu prices, rice curry limits, prepared kottu, photographic ingredient selection, private account screens and closed/unavailable ordering behavior.
- Android ARM64 preview release: built successfully; FOODY label, 1.1.0 version, target SDK 36 and APK v2 signature verified. Development signing and static API origin; not a live/store release. A production Gradle release without a private signing key was verified to fail with a clear setup error.
- Actual Flutter-rendered 390×844 logical-pixel screenshots reviewed for home, sign-in and card checkout; photographic pizza/rice/sub views captured. Screenshots use isolated fixture inventory/accounts for layout only; those fixtures are not customer app modes. Files are in `docs/screenshots/`.

Developer verification utilities remain in source. There are no customer-facing simulation/test/API-switch buttons. API checks mutate disposable data and must never target production. The native API check requires FOODY_LIVE_API_TEST, FOODY_TEST_API, FOODY_TEST_EMAIL and FOODY_TEST_PASSWORD Dart defines for a disposable verified account.

## Still requires real infrastructure and acceptance

The hosted static Site does not run the .NET/PostgreSQL backend. No actual production API domain, SMTP provider or PayHere merchant configuration has been supplied. Local signature tests do not verify real PayHere sandbox settlement, merchant approval or live refunds. Physical Android/iPhone, browser automation, iOS compilation/signing, store review, production mail delivery and an external security audit remain unverified. A store-ready signed release must be built against the actual deployed API with the restaurant's own signing keys.

Income reports are payment-based sales reports with recorded refunds; not a financial accounting ledger. Delivery radius is straight-line distance, not driving distance. Food visuals illustrate recipes and should be checked against real products. See DEPLOYMENT.md and ANDROID-APK.md for activation/build requirements.
