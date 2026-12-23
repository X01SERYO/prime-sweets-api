# C4 Level 2 — Containers (current)

**Sources:** `src/main.ts`, `src/apps/api/`, TypeORM DataSource, Alegra HTTP client.

One application process: the Express API. No workers, queues, or extracted services.

## Diagram

```mermaid
C4Container
title Prime Sweets Core API — Containers (current)

Person(operator, "Catalog and sales operator", "HTTP client")

Container_Boundary(sweets, "Prime Sweets Core API") {
  Container(api, "HTTP API", "Node.js 26, Express 5, TypeScript 6", "Exposes /auth, /brands, /products, /customers, /sales, /counter-sales, /business-days, /counter-expenses, /accounting, /suppliers, /purchase-orders, /load-sheets, and /invoices. Builds the DI container and starts TypeORM")
}

ContainerDb(postgres, "PostgreSQL", "Tables of the current schema through migration 1760000000038", "Catalog, customer, sales, accounting, and purchasing persistence. Load Sheet, invoice list, and invoice document are not stored.")
System_Ext(alegra, "Alegra API", "PUT /items/{id} with name and major/minor price lists")

Rel(operator, api, "REST JSON", "HTTP")
Rel(api, postgres, "CRUD + migrations", "pg / TypeORM")
Rel(api, alegra, "Item sync on product update", "HTTPS")
```

## HTTP API

`src/main.ts` loads `.env` and `reflect-metadata`, validates environment variables with `loadAppConfig`, builds the `node-dependency-injection` container using typed TypeScript modules (`persistence.di`, `identity.di`, `catalog.di`, `customer.di`, `sales.di`, `accounting.di`, `purchasing.di`, `fulfillmentOutput.di`, `alegra.di`), initializes the TypeORM `DataSource`, and starts Express (`src/apps/api`).

`startApi` listens on `config.port` from that validated configuration (default `3000`). `DATABASE_URL` is required at startup.

Stack: Node.js 26, TypeScript 6, CommonJS, Express 5, TypeORM 0.3, `pg`, `node-dependency-injection`.

## PostgreSQL

Schema from migrations `1760000000001` through `1760000000038`. Catalog ORM entities live in the catalog persistence adapters. Customer, sales, accounting, and purchasing entities live in their context persistence adapters. `synchronize` is `false`. The Load Sheet, the invoice list, and the invoice document have no table. Details: [data-model](../data-model/README.md).

## Alegra API (external)

`AlegraHttpClient` uses `ALEGRA_BASE_URL` and `ALEGRA_TOKEN`. Price lists are `ALEGRA_PRICE_LIST_MAJOR_ID` (wholesale) and `ALEGRA_PRICE_LIST_MINOR_ID` (retail).

## Deployment notes (verified)

| Topic | Current behavior |
|---|---|
| Deployable | One Node process. |
| Alegra delivery | Synchronous on the same `UpdateProduct` request. Persist runs first; if Alegra then fails, the error is logged and the saved product is still returned. |
| Authentication | Bearer session on business routes. Sessions are rows in `sessions`. |
