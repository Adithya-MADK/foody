# FOODY

**A full-stack restaurant ordering platform: Flutter mobile app, customer website and owner dashboard, all running on one ASP.NET Core API.**

Customers build their meal, order for dine-in, takeaway or delivery, pay by cash or card, track the order and review it. The owner runs the kitchen: orders, stock, menu and photos, income reports, reviews and problem customers.

[![API tests](https://github.com/Adithya-MADK/foody/actions/workflows/api-tests.yml/badge.svg?branch=main)](https://github.com/Adithya-MADK/foody/actions/workflows/api-tests.yml)
![.NET 10](https://img.shields.io/badge/.NET-10-512BD4?logo=dotnet&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white)
![Flutter](https://img.shields.io/badge/Flutter-3.50-02569B?logo=flutter&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES2022-F7DF1E?logo=javascript&logoColor=black)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

**Live demo:** [foody-adithya.koreacentral.cloudapp.azure.com](https://foody-adithya.koreacentral.cloudapp.azure.com) · **Android APK:** [download from Releases](https://github.com/Adithya-MADK/foody/releases/latest/download/foody-android.apk)

<!-- Screenshots: save new captures with these file names in docs/screenshots/ -->
| Customer website | Owner dashboard | Mobile app |
|---|---|---|
| ![Customer menu](docs/screenshots/web-menu.png) | ![Owner orders](docs/screenshots/admin-orders.png) | ![Mobile menu](docs/screenshots/mobile-menu.png) |
| ![Rating an order](docs/screenshots/web-review.png) | ![Customer reports](docs/screenshots/admin-customers.png) | ![Order tracking](docs/screenshots/mobile-order.png) |

## Features

**Customers (web and mobile)**
- Menu with live availability: a meal shows as sold out the moment any ingredient runs low
- Meal builder: portions, recipe types, extras, and a rice & curry builder with up to 4–5 sides
- Dine-in, takeaway, or delivery with a map pin inside the restaurant's delivery radius
- Cash or card payment through PayHere (card details never touch FOODY)
- Order tracking, order history, one-tap reorder, saved addresses and favourites
- Rate completed orders: food, service and restaurant, 1–5 stars each, with a comment

**Restaurant owner**
- Live order board: New → Preparing → Ready → Out for delivery → Completed
- Stock in and out with expiry dates; every change is logged
- Menu editor with photo upload, and daily curry availability
- Income reports by day, month or year, with CSV export
- Review moderation: hide abusive reviews from the public page
- Customer reports: warn, suspend for 1–90 days, or ban (closes the account and blocks the email)

## Architecture

```mermaid
flowchart LR
    M[Flutter app<br/>Android / iOS] -->|Bearer token| API
    W[Customer website] -->|Session cookie + CSRF| API
    A[Owner dashboard] -->|Session cookie + CSRF| API
    API[ASP.NET Core 10 API] --> DB[(PostgreSQL)]
    API -->|Verification emails| SMTP[SMTP]
    API <-->|Checkout + signed callback| P[PayHere]
    C[Caddy<br/>HTTPS] --> API
```

One API serves all three clients. Prices, stock and order rules live only on the server, so a modified client can't change what a customer pays.

## Technical highlights

- **No overselling.** Orders reserve ingredients inside a serializable database transaction, so two customers can't both buy the last portion.
- **Safe retries.** Every order carries a client request ID. If a phone retries after a network drop, the API returns the first order instead of creating a duplicate.
- **Server-side pricing.** The API recalculates every price and recipe from the menu; the client only sends choices.
- **Account security.** PBKDF2 password hashing (210,000 iterations), HttpOnly sessions for web and revocable bearer tokens for mobile, CSRF and origin checks, rate limiting, and a 15-minute lockout after 5 failed sign-ins. Only SHA-256 hashes of tokens are stored.
- **Verified payments.** An order is marked paid only by PayHere's signed, amount-checked server callback, never by a browser redirect. Unpaid card orders release their stock after 15 minutes.
- **Privacy.** Customers can delete their account; contact details are removed while de-identified sales records stay for the restaurant's accounts.

## Tech stack

| Layer | Technology |
|---|---|
| API | ASP.NET Core 10 minimal APIs, Entity Framework Core 10 with migrations |
| Database | PostgreSQL 17 |
| Mobile | Flutter 3.50 (Dart 3.14), secure storage, map picker |
| Web | Vanilla JavaScript (ES modules), Leaflet maps, no build step |
| Payments | PayHere Checkout |
| Deployment | Docker Compose, Caddy (automatic HTTPS) |
| Tests | xUnit, WebApplicationFactory + PostgreSQL in Docker (API), Node test runner (web), Flutter test (mobile) |

## Run it locally

Requirements: Docker Desktop and the .NET 10 SDK.

```sh
cp .env.example .env          # then fill in a database password, owner email and SMTP sender
docker compose up -d --build
```

- Customer website: http://localhost:5080
- Owner dashboard: http://localhost:5080/admin

The kitchen starts closed with empty stock. In the dashboard, set the kitchen location, receive some stock, then open the kitchen.

To run the mobile app on an Android emulator:

```sh
cd mobile
flutter run --dart-define=FOODY_API_URL=http://10.0.2.2:5080
```

## Tests

```sh
dotnet test backend/Foody.Api.Tests   # 92 API tests: pricing, orders, stock, accounts, security, moderation, reports
cd web && npm test                    # web business rules and UI
cd mobile && flutter test             # mobile app
```

The API tests include integration tests that run the real API against a throwaway PostgreSQL container, so **Docker must be running**. They never use your local or production database. Without Docker, run only the fast tests (in-memory SQLite):

```sh
dotnet test backend/Foody.Api.Tests --filter "Category!=Integration"
```

## Project structure

```
backend/Foody.Api/         ASP.NET Core API, grouped by feature
  Accounts/                sign-in, sessions, email links, profile
  Orders/                  order placement, stock reservation, customer order endpoints
  Owner/                   order board, kitchen settings, menu, income reports
  Payments/                PayHere checkout and callback, payment expiry job
  Reviews/  Moderation/    customer reviews, customer reports and bans
  Data/                    DbContext, seeding, EF Core migrations
backend/Foody.Api.Tests/   xUnit tests
web/                       customer website and owner dashboard (served by the API)
mobile/                    Flutter app
shared/catalog.json        starting menu, ingredients and recipes
docs/                      development, deployment, API and payment notes
```

## Documentation

- [Development, deployment and operations](docs/DEVELOPMENT.md)
- [Production deployment](docs/DEPLOYMENT.md)
- [API reference](docs/API.md)
- [Meal and pricing rules](docs/MEAL-RULES.md)
- [Android release builds](docs/ANDROID-APK.md)
