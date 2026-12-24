# FOODY deployment and activation

## Required restaurant configuration

Business: FOODY. The owner login email is set with `OWNER_EMAIL` in `.env`. The actual kitchen address/pin, HTTPS domain/server, SMTP sender and PayHere merchant configuration have not yet been supplied. No live payment or real email was activated during development.

The recommended deployment is one HTTPS origin serving customer web, `/admin/`, `/api/` and `/pay/`. Use `compose.production.yaml`: Caddy terminates TLS; only ports 80 and 443 are exposed. PostgreSQL has no published port. Configure `.env` privately from `.env.example`; no credential belongs in frontend JS, Dart, git or the ZIP.

1. Point a real domain's DNS at the Linux server; permit inbound 80/443.
2. Set `FOODY_DOMAIN` (hostname only), a strong `POSTGRES_PASSWORD`, and `OWNER_EMAIL`.
3. Set SMTP host/port, authorised sender, username/password. Production requires STARTTLS. Configure the sender domain's SPF/DKIM/DMARC with the provider. Port 587 is the default.
4. Leave `OWNER_INITIAL_PASSWORD` blank for email setup. On first provisioning the owner gets a password setup link; request Forgot password if the link expires. An optional private initial password can provision a verified owner, but no default password is supplied. Changing an env value does not reset an existing account.
5. Start with `PAYHERE_ENABLED=false`, then run `docker compose --env-file .env -f compose.production.yaml up -d --build`.
6. Verify HTTPS, registration email, verified sign-in, reset and account privacy on the actual domain. Sign into `/admin/`, set kitchen address/pin, inspect meal prices/recipes and receive inventory. New databases start with zero stock and a closed kitchen.
7. Complete PayHere activation and device testing below, then open the kitchen.

The private Docker network uses 172.30.40.0/24 (other containers get addresses from 172.30.40.0/25) and trusts only Caddy's fixed proxy address 172.30.40.250. If changing that network, update `Proxy__KnownProxies__0`. Configure backups of both PostgreSQL and the food-uploads volume; test restoration and limit server operator access. Keep OS/container packages maintained. The database schema is managed with EF Core migrations in `backend/Foody.Api/Data/Migrations`; the API applies pending migrations on start. Take a backup before deploying a new version. Legacy guest orders remain owner-visible and are not automatically attached to an account by matching an email.

## Live VM state (foody-vm) — to tidy up

Last updated 2026-12-24. The live API runs commit `72607ff` as image `foody-api:72607ff` (also tagged `latest`). It was built from a laptop `dotnet publish` on the .NET 10.0.16 runtime, not with `up --build` on the VM.

- The VM checkout `~/foody` is still at `81ab661`. Its `compose.production.yaml` has an uncommitted hand edit: the Caddy `172.30.40.250` / `ip_range` fix, which works the same as the committed version (only a comment is missing). Running `git pull` there will refuse until that edit is reset. Do not run `up --build` from that checkout until it has been updated, or it will rebuild old code.
- Rollback: `docker tag foody-api:rollback-81ab661 foody-api:latest`, then `docker compose -p foody --env-file .env -f compose.production.yaml up -d --no-build --no-deps api`. The schema is unchanged (only `InitialCreate`).
- Pre-deploy database dump: `~/backups/foody-20261223-1913-pre-72607ff.dump` (VM clock, UTC).

## PayHere card activation

Use the [official Checkout API](https://support.payhere.lk/api-%26-mobile-sdk/checkout-api). Obtain the merchant ID and the secret generated for the approved production domain/app. Store them as server-only `PAYHERE_MERCHANT_ID` and `PAYHERE_MERCHANT_SECRET`. The approved domain must match `FOODY_DOMAIN` / `Public:Url`. Set enabled=true and sandbox=true for sandbox acceptance, then use approved live credentials with sandbox=false.

The server creates checkout forms at `/pay/{attempt}?token=...`, with required customer billing information and the chosen VISA/MASTER/AMEX method. Form fields go directly to PayHere. Production endpoint: `https://www.payhere.lk/pay/checkout`. Sandbox endpoint: `https://sandbox.payhere.lk/pay/checkout`.

Allow PayHere to POST to `https://YOUR_DOMAIN/api/payments/payhere/notify`. The server checks merchant, currency, amount, order/attempt and the official callback signature; duplicate callbacks are idempotent. Return/cancel URLs are only navigation. Order history reads the verified payment state from the API. Unpaid reservations expire after 15 minutes. A late payment after cancellation is flagged for owner review instead of silently preparing food.

Verify success, failure, cancel, repeat callback, expiry and late-payment review with PayHere's sandbox. Complete a small controlled live transaction and refund through the merchant portal before opening broadly. The local integration tests verify our signature/ledger logic with fixture callbacks; they are not proof of merchant approval or real settlement. Refund recording in admin requires an already confirmed provider/cash receipt; it does not request money movement. Review disputes/chargebacks operationally.

## Customer web and hosted Site

The .NET service serves the same customer UI at `/` and owner UI at `/admin/`. Empty `site-config.js` API base means same origin: HttpOnly Secure cookies, CSRF protection and explicit origin validation.

For a separately hosted static Site, set `window.FOODY_API_BASE` in `site-config.js` to the real HTTPS backend and configure that exact frontend origin in server `Cors:Origins`. Cross-origin browser sessions are held in memory and require sign-in again on reload. Prefer the same-origin deployment for persistent private web sessions. Without a real reachable API, ordering remains closed. Do not configure a URL that returns static HTML in place of API JSON.

## Native release

Use the actual HTTPS backend origin in `FOODY_API_URL` at build time. No customer-facing API switch exists. Use private Android upload signing and Apple signing; never ship the preview key as a store release. Configure the final application/bundle IDs before store registration.

Account verification/reset links open the website where the customer chooses a password; they can then sign into the same account in mobile. Test this full flow on real Android/iPhone, browser payment handoff/resume, notification-free foreground order refresh, manual pin placement, browser location permissions and account switching. A native APK built before hosting can show the menu, but cannot provide live accounts or orders.

## Delivery and restaurant operations

Delivery uses the restaurant's own service within a server-enforced 15 km straight-line radius. The owner must configure the actual kitchen pin before opening. Customers choose a map pin and a written address, and can save it privately. The customer website also offers optional browser location access; the native map uses manual pin placement. No Uber/PickMe service is implied. OpenStreetMap tiles require network access and retain attribution; at restaurant scale review tile usage policy or configure a commercial tile provider. This release calculates distance, not driving routes or driver tracking.

Customer orders go New → Preparing → Ready, then OutForDelivery → Completed for delivery, or directly Completed for dine-in/takeaway. Record actual cash received before completion. Card payments become paid only via PayHere callback. Daily/monthly/yearly reports use Sri Lanka dates and verified payment times; CSV includes the full selected period. These are income reports, not a full accounting/profit system.

Confirm the actual contact/support details, refund terms and privacy retention policy with the restaurant before launch. Set up database/uploads backups, uptime/error monitoring and an owner process for payment-review orders. No physical device acceptance, iOS compilation, external security audit or store submission has been performed in this Linux workspace.
