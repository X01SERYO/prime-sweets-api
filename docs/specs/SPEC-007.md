# SPEC-007 — One sale model, split payments, and accounting

**Status:** Proposed
**Language:** English
**Date:** 2026-12-09
**Branch:** `feat/split-payments-sales`
**Architecture:** [ADR-007](../adrs/ADR-007.md) on top of [ADR-001](../adrs/ADR-001.md).
**Document role:** Implementation guide for [PDR-007](../pdrs/PDR-007.md). Do not copy into `architecture/`, `data-model/`, or `flows/` until the code lands.

The UI guide is [SPEC-008](../../../prime-sweets-ui/docs/specs/SPEC-008.md).

**Rule for this SPEC:** every current function and rule of Punto de venta and Ruta stays (PDR-007 §2). Storage and contracts change; behavior does not, except the new split payment and the accounting read. If an implementation step would change what the seller can or cannot do, stop and update PDR-007 first.

## 0. Impact summary

| Area | Today | After this SPEC |
|---|---|---|
| Counter storage | `counter_days.open_items` jsonb, method per product quantity | `sales` (`channel = COUNTER`) + `sale_lines` + `sale_payments` |
| Payment per counter sale | One method per "Nueva venta" | One or more payments, `sum = total` (new) |
| Cash quantities (day picker and cash "Nueva venta") | Merge per product, editable while the day is open | Product lines of the day's counter sales, editable while the day is open. The day has one pool per method: the sum of its payments |
| Nequi quantities | Not reducible from the stepper (UI minimum); delete of the product line removes them (only way) | No product is tied to a method, so the stepper moves the quantity freely. Lowering it or deleting the line reduces the day's pools, cash first and then Nequi, and reports the amount removed per method |
| Counter invoice | Composed from the request by `sellRetailSet` when the seller prints | Same, composed by `RecordCounterSale` when `printInvoice` is true; lists each payment |
| Void / reprint / list of counter sales | Do not exist | Still do not exist |
| Day close | `counter_days.status` with totals and JSON | `business_days` (close only, same statuses). Totals by query |
| `retail-sales` context | 8 use cases, 8 routes under `/retail-days` | Removed; replaced one to one (§5.3) |
| `sales` context | Ruta only | Ruta and counter |
| Invoice number | Columns on `sales` | `invoices` table, Ruta only. Same rule |
| Accounting | Disabled menu item, no route | `accounting` read context, `GET /accounting/summary`. Content pending owner confirmation (PDR-007 Q2); built last |
| Purchasing | Lines jsonb on latest order only; `last_*` stored on the link | `purchase_order_lines` for every order; last quantities by query; same responses, plus the stock reference |
| Purchase-order stock (new, PDR-007 D18) | Does not exist | `purchase_order_stock` per order, product, and variant; sent with the order, returned on the order and as last / previous stock on the supplier sheet (per variant and summed per product). Reference only |
| Sessions | Copy of email and name | Join to `users`; same responses |

## 1. Target data model

```mermaid
erDiagram
    users ||--o{ sessions : "user_id"
    users ||--o{ sales : "seller_id"
    users ||--o{ business_days : "reviewed_by"
    brands ||--o{ products : "brand_id"
    products ||--|{ product_prices : "product_id"
    customers ||--o{ sales : "customer_id"
    business_days ||--o{ sales : "business_date"
    sales ||--|{ sale_lines : "sale_id"
    sales ||--o{ sale_payments : "sale_id"
    sales ||--o| invoices : "sale_id"
    payment_methods ||--o{ sale_payments : "payment_method_id"
    products ||--o{ sale_lines : "product_id"
    invoice_sequences ||--o{ invoices : "sequence_id"
    suppliers ||--o{ purchase_orders : "supplier_id"
    purchase_orders ||--|{ purchase_order_lines : "purchase_order_id"
    products ||--o{ purchase_order_lines : "product_id"
    purchase_orders ||--o{ purchase_order_stock : "purchase_order_id"
    products ||--o{ purchase_order_stock : "product_id"
    suppliers ||--o{ supplier_products : "supplier_id"
    products ||--o{ supplier_products : "product_id"

    users { uuid id PK
        varchar email UK
        varchar display_name
        varchar password_hash }
    sessions { varchar token PK
        uuid user_id FK
        timestamptz expires_at }
    brands { uuid id PK
        varchar code UK
        varchar name }
    products { uuid id PK
        varchar alegra_id UK
        varchar code
        uuid brand_id FK
        varchar name
        int units
        int pack }
    product_prices { uuid id PK
        uuid product_id FK
        varchar price_list "RETAIL | WHOLESALE"
        numeric price
        numeric cost }
    customers { uuid id PK
        varchar document_type
        varchar document_number
        varchar name
        boolean is_final_consumer }
    business_days { date business_date PK
        varchar status "UNREVIEWED | REVIEWED"
        timestamptz reviewed_at
        uuid reviewed_by FK }
    sales { uuid id PK
        varchar channel "ROUTE | COUNTER"
        varchar price_list "WHOLESALE | RETAIL"
        varchar status "DRAFT | CONFIRMED | VOIDED"
        uuid customer_id FK
        uuid seller_id FK
        date business_date FK
        date delivery_date "ROUTE only"
        numeric total_amount "cache"
        numeric total_cost "cache"
        timestamptz confirmed_at
        timestamptz voided_at }
    sale_lines { uuid id PK
        uuid sale_id FK
        uuid product_id FK
        varchar product_code "snapshot"
        varchar catalog_name "snapshot"
        varchar item_name "line name / variant"
        varchar brand_name "snapshot"
        numeric quantity
        numeric unit_price
        numeric unit_cost }
    payment_methods { uuid id PK
        varchar code UK
        varchar name
        boolean active
        int sort_order }
    sale_payments { uuid id PK
        uuid sale_id FK
        uuid payment_method_id FK
        numeric amount }
    invoice_sequences { varchar id PK
        varchar prefix
        int current_value }
    invoices { uuid id PK
        uuid sale_id FK
        varchar sequence_id FK
        varchar number
        date issued_on }
    suppliers { uuid id PK
        varchar name }
    supplier_products { uuid supplier_id PK
        uuid product_id PK
        varchar supplier_item_name }
    purchase_orders { uuid id PK
        uuid supplier_id FK
        timestamptz created_at }
    purchase_order_lines { uuid id PK
        uuid purchase_order_id FK
        uuid product_id FK
        varchar item_name
        int quantity
        numeric unit_cost }
    purchase_order_stock { uuid purchase_order_id PK
        uuid product_id PK
        varchar item_name PK
        int quantity }
```

### 1.1 New and changed tables

```text
business_days                                   -- replaces counter_days (close only)
  business_date  date PK
  status         varchar(20) NOT NULL DEFAULT 'UNREVIEWED'  CHECK IN ('UNREVIEWED','REVIEWED')
  reviewed_at    timestamptz NULL
  reviewed_by    uuid NULL FK users(id)
  CHECK ((status = 'REVIEWED') = (reviewed_at IS NOT NULL))

sales                                           -- changed
  + channel        varchar(10) NOT NULL CHECK IN ('ROUTE','COUNTER')
  + price_list     varchar(10) NOT NULL CHECK IN ('WHOLESALE','RETAIL')
  ~ capture_date   -> business_date date NOT NULL FK business_days(business_date)
  ~ delivery_date  NULL; CHECK ((channel = 'ROUTE') = (delivery_date IS NOT NULL))
  + total_cost     numeric(12,2) NOT NULL DEFAULT 0
  - invoice_number, invoice_business_date, total_profit, total_quantity
  CHECK (channel = 'COUNTER' OR price_list = 'WHOLESALE')
  CHECK (channel = 'ROUTE' OR status = 'CONFIRMED')       -- counter sales are never draft nor voided
  INDEX (channel, business_date, status)
  INDEX (channel, delivery_date, status)

sale_lines                                      -- renamed from sale_items
  ~ wholesale_price -> unit_price  numeric(12,2) NOT NULL
  ~ wholesale_cost  -> unit_cost   numeric(12,2) NULL   -- counter products may lack cost (as today)
  ~ product_id      nullable                          -- null only for the compacted-day line of migration 5 (PDR-007 Q3); every new sale has a product
  + brand_name      varchar(255) NOT NULL DEFAULT ''
  - total_price, profit
  CHECK (quantity > 0)

sale_payments                                   -- new
  id                 uuid PK
  sale_id            uuid NOT NULL FK sales(id) ON DELETE CASCADE
  payment_method_id  uuid NOT NULL FK payment_methods(id)
  amount             numeric(12,2) NOT NULL CHECK (amount > 0)
  UNIQUE (sale_id, payment_method_id)
  INDEX (payment_method_id)

invoices                                        -- new, Ruta only
  id           uuid PK
  sale_id      uuid NOT NULL UNIQUE FK sales(id)
  sequence_id  varchar(32) NOT NULL FK invoice_sequences(id)
  number       varchar(50) NOT NULL
  issued_on    date NOT NULL                      -- was invoice_business_date
  UNIQUE (sequence_id, number)

customers
  + is_final_consumer boolean NOT NULL DEFAULT false
  partial UNIQUE (is_final_consumer) WHERE is_final_consumer

product_prices
  ~ channel -> price_list, values 'RETAIL','WHOLESALE' (uppercase)

sessions
  - email, display_name
  + FK user_id -> users(id) ON DELETE CASCADE

purchase_order_lines                            -- new, replaces purchase_orders.lines
  id, purchase_order_id FK ON DELETE CASCADE, product_id FK, item_name, quantity int > 0, unit_cost numeric NULL

purchase_order_stock                            -- new, PDR-007 D18 (reference only, not an inventory)
  purchase_order_id uuid FK purchase_orders(id) ON DELETE CASCADE
  product_id        uuid FK products(id) ON DELETE CASCADE
  item_name         varchar(255) NOT NULL         -- variant; same value the order line would store (catalog name when no variant)
  quantity          int NOT NULL CHECK (quantity >= 0)
  PK (purchase_order_id, product_id, item_name)

purchase_orders
  - lines, line_count, total_cost
  + FK supplier_id -> suppliers(id)

supplier_products
  - previous_quantity, last_quantity, last_unit_cost, last_item_name, items
  + supplier_item_name varchar(255) NULL
  + FK product_id -> products(id) ON DELETE CASCADE

DROP TABLE counter_days
```

The invoice number rule (weekly sequence, SPEC-006 §10) is unchanged; it now writes `invoices`. The per-delivery-date unique index on `sales` moves to `invoices (sequence_id, number)`. Historic sequences keep their ids, so historic numbers stay unique per sequence.

`products.suggested_price` is outside this feature: it is still read by catalog and Alegra code.

### 1.2 Invariants enforced where

| Rule | Domain | Database |
|---|---|---|
| `sum(payments) = total_amount` on `COUNTER` | `Sale` factory and every pool change | Not enforced (cross-row). The repository writes sale, lines, and payments in one transaction. |
| Counter sale is `CONFIRMED`; no draft, no void | Factories; no void method on counter | `CHECK (channel = 'ROUTE' OR status = 'CONFIRMED')` |
| Ruta is wholesale and has a delivery date | Factory | `CHECK`s above |
| One method once per sale | Aggregate | `UNIQUE (sale_id, payment_method_id)` |
| One pool per method per day and price list | Use case sums the day's payments per method | — |
| Lowering or deleting reduces pools cash first | Day-level operation over the counter sales of that day and list | `sale_payments` sum checked by the aggregate |
| No writes on a closed or past day | Use case via `BusinessDayRepository` and calendar (today's `isEditable` rule) | — |
| Ruta has no payments | Aggregate | Not enforced (keeps PDR-007 Q4 open) |

## 2. Domain (`sales` context)

```text
Sale (root)
  id, channel: SaleChannel, priceList: PriceList, status,
  customerId, sellerId, businessDate, deliveryDate | null,
  lines: SaleLine[], payments: SalePayment[], createdAt, confirmedAt, voidedAt
  get totalAmount, totalCost, totalProfit, totalQuantity    -- computed, rounded to cents

  static startRoute({ id, sellerId, customerId, deliveryDate, today })      -- today's Sale.start
  static recordCounter({ id, sellerId, finalConsumerId, priceList, today, now, lines, payments })
                                   -- CONFIRMED; payments sum to the total
  static rehydrate(primitives)

  -- Ruta transitions unchanged: addLine, removeLine, rename, quantity, confirm, reopen, void, delete draft
  -- COUNTER, while the day is editable. Pools are the day's payments per method, not a sale kind:
  addCounterLines(lines: SaleLine[])            -- same product: adds quantity; difference goes to the CASH pool
  setCounterLineQuantity(productId, quantity)   -- the difference moves the pools (D17)
  removeProduct(productId) -> { removedByMethod: Map<methodId, amount> }
                          -- drops the product's line; reduces the day's pools by its amount: CASH first,
                          -- then the other methods; drops payments that reach zero

SaleLine        id, productId, productCode, catalogName, itemName, brandName, quantity, unitPrice, unitCost | null
SalePayment     id, paymentMethodId, amount
BusinessDay     businessDate, status: UNREVIEWED | REVIEWED, reviewedAt, reviewedBy
                static open(date); review(userId, now) -> BusinessDayAlreadyReviewedError
                isEditable(today) -> businessDate === today && status === UNREVIEWED   (today's rule)
enum SaleChannel   { Route = 'ROUTE', Counter = 'COUNTER' }
enum PriceList     { Wholesale = 'WHOLESALE', Retail = 'RETAIL' }
```

Quantity rules move from `retailDayItem.ts` to `sales/domain/services/saleQuantity.ts` unchanged: retail integer ≥ 1, wholesale > 0 with up to 3 decimals. Money compare uses integer cents.

## 3. Ports and adapters

| Port (sales/application/ports/outbound) | Adapter |
|---|---|
| `SaleRepository` (extended: lines, payments, totals cache, `findCashDay(date, priceList)`) | `TypeOrmSaleRepository` |
| `BusinessDayRepository` | `TypeOrmBusinessDayRepository` |
| `CounterDayQuery` (totals, products per list with editable and locked quantities) | `SqlCounterDayQuery` |
| `ProductSnapshotProvider` (gains `priceList`) | `acl/catalogProductSnapshot.adapter.ts` (extended) |
| `PaymentMethodRepository` | unchanged |
| `FinalConsumerQuery` | `acl/finalConsumer.adapter.ts` (reads `customers.is_final_consumer`) |
| `CompanyProfileQuery` (counter invoice) | existing `envCompanyProfile.adapter.ts` |
| `InvoiceNumberAllocator` (writes `invoices`) | `TypeOrmInvoiceNumberAllocator` (changed) |

`accounting/application/ports/outbound/accountingSalesQuery.port.ts` → `acl/accountingSales.adapter.ts` (SQL).

## 4. Migrations (in order)

Each step is its own migration with a working `down` unless marked one-way.

1. **`CreateSalePaymentsAndBusinessDays`**: create `business_days`, `sale_payments`, `invoices`; add `sales.channel` (backfill `ROUTE`), `price_list` (backfill `WHOLESALE`), `total_cost`; add `customers.is_final_consumer` and set it on document `CC 222222222222`.
2. **`RenameSaleItemsToSaleLines`**: rename table and columns; `unit_cost` nullable; add `brand_name` (backfill from `products` → `brands`); backfill `sales.total_cost`.
3. **`BackfillBusinessDays`**: one `business_days` row per distinct `sales.capture_date` and per `counter_days.business_date`, copying `status`, `reviewed_at`, `reviewed_by` from `counter_days`; rename `capture_date` → `business_date` and add the FK.
4. **`MoveInvoiceNumbers`**: insert `invoices` from `sales` rows with `invoice_number`; drop the two columns and the old unique index.
5. **`BackfillCounterSales`** (one-way): a day with no products and a total > 0 (the 13 compacted days, PDR-007 Q3) becomes one counter sale on `RETAIL` with a single line that has no product (`product_id` null, snapshots empty, quantity 1, `unit_price` = the day's total) and one `CASH` payment of the same amount. For every other day, per group (`retail` → `RETAIL`, `wholesale` → `WHOLESALE`): the products become lines of one counter sale and the totals per method become its payments. All rows: `COUNTER`, `CONFIRMED`, final consumer, `business_date`, `seller_id` = day reviewer or the first user, `confirmed_at` = day `created_at`; lines keep quantity, unitPrice, unitCost, and snapshots. Post-check: per day and method, `sum(sale_payments.amount)` equals the step 0 baseline; raise on mismatch.
6. **`DropCounterDays`** (one-way): drop `counter_days`.
7. **`DropDerivedSaleColumns`**: drop `sales.total_profit`, `total_quantity`, `sale_lines.total_price`, `profit`; add the `CHECK`s and indexes of §1.1.
8. **`NormalizeProductPrices`**: rename `channel` → `price_list`, uppercase values, update the `CHECK`.
9. **`NormalizeSessions`**: drop copied columns, add FK.
10. **`PurchaseOrderLines`**: create table, backfill from `purchase_orders.lines`, drop `lines`, `line_count`, `total_cost`; add FKs.
11. **`NormalizeSupplierProducts`**: add `supplier_item_name` (from `last_item_name`), drop derived columns, add FK.
12. **`PurchaseOrderStock`**: create `purchase_order_stock`. No backfill (existing orders have no stock).

Before running in production: take the backup in [operations/backups.md](../operations/backups.md), run 1–12 on a Neon branch, compare the post-checks, then run on `main`.

## 5. HTTP

All routes require a session, as today. Envelope unchanged (`{ success, data }` / `{ success: false, code }`).

### 5.1 New

| Method and path | Body / query | Response | Use case | Replaces |
|---|---|---|---|---|
| `POST /counter-sales` | `{ priceList, printInvoice: boolean, items: [{ productId, quantity }], payments: [{ paymentMethodId, amount }] }` | `201` `{ day: BusinessDayView, invoice: InvoiceDocument \| null }` | `RecordCounterSale` | the `addItem` loop + `POST /retail-days/today/sets` |
| `POST /counter-sales/items` | `{ priceList, productId, quantity }` | `201` `BusinessDayView` | `AddCounterItem` | `POST /retail-days/today/items` |
| `PATCH /counter-sales/items/:productId` | `{ priceList, quantity }` | `BusinessDayView` | `SetCounterItemQuantity` | `PATCH /retail-days/today/items/:productId` |
| `DELETE /counter-sales/items/:productId` | `?priceList=` | `{ day: BusinessDayView, removed: { byMethod: [{ code, name, amount }], total } }` | `RemoveCounterProduct` | `DELETE /retail-days/today/items/:productId` |
| `GET /business-days/today` | — | `BusinessDayView` | `GetBusinessDay` | `GET /retail-days/today` |
| `GET /business-days/:date` | — | `BusinessDayView` | `GetBusinessDay` | `GET /retail-days/:date` |
| `GET /business-days` | `?status=UNREVIEWED\|REVIEWED&page=&pageSize=` | `{ items: BusinessDaySummary[], total, page, pageSize }` | `ListBusinessDays` | `GET /retail-days` |
| `POST /business-days/review` | `{ dates: string[] }` (1–50) | same as today | `ReviewBusinessDays` | `POST /retail-days/review` |
| `GET /accounting/summary` | `?from=YYYY-MM-DD&to=YYYY-MM-DD` (max 366 days) | `AccountingSummary` | `GetAccountingSummary` | — (new, pending Q2) |

`RecordCounterSale` stores one `COUNTER` sale with the lines and payments sent. It does not classify the sale by its payments. A product already sold that day in the same price list adds to its line, and the payments join the day's pools (PDR-007 D10).

- `printInvoice: true` → the response carries an invoice document composed from **the lines and payments of this request** (as `sellRetailSet` does today), customer `CONSUMIDOR FINAL`, no number. Heading kind follows today's code (PDR-007 Q5).

```text
BusinessDayView {                                  -- same fields the UI reads today, plus split-safe totals
  businessDate, status: 'UNREVIEWED'|'REVIEWED', editable, reviewedAt, reviewedByName,
  totals: {
    retail:    { byMethod: [{ paymentMethodId, code, name, total }], total, profit },
    wholesale: { byMethod: [...], total, profit },
    byMethod:  [...], total, profit
  },
  products: { retail: DayProduct[], wholesale: DayProduct[] }
}
DayProduct {
  productId, productCode, productName, brandName, unitPrice, hasCost,
  quantity,            -- the product's quantity that day; no method, no locked part
  totalPrice, profit
}
BusinessDaySummary { businessDate, status, total, profit, byMethod: [...], reviewedAt, reviewedByName }

AccountingSummary {                                -- pending Q2
  from, to,
  route:   { total, count },
  counter: { retail: { total, count }, wholesale: { total, count } },
  total,
  byMethod: [{ code, name, total }],               -- counter payments; Ruta not included
  voided:  { count, total },                       -- Ruta only
  days:    [{ date, route, counterRetail, counterWholesale, total }]
}
```

### 5.2 Changed

| Route | Change |
|---|---|
| `GET /sales`, `GET /sales/:id`, all Ruta writes | Only `channel = ROUTE`; a counter id returns `SALE_NOT_FOUND`. Same behavior. **Response JSON unchanged**: the HTTP mapper keeps `items[].wholesalePrice`, `wholesaleCost`, and `captureDate` (read from `unit_price`, `unit_cost`, `business_date`). `totalProfit`, `totalQuantity`, `invoiceNumber`, `invoiceBusinessDate` still returned (computed or read from `invoices`). |
| `POST /sales/:id/confirm` | Allocates the number and inserts the `invoices` row in the same transaction. Same numbers. |
| `GET /invoices`, `GET /invoices/:saleId` | Ruta only, as today. Read `invoices`. Response unchanged. |
| `GET /load-sheets` | Filters `channel = ROUTE` explicitly. Output unchanged. |
| `GET /suppliers/:id` | `lastQuantity` and `lastLines` computed from `purchase_order_lines` of the latest order. **Added**, like the quantities: per product `lastStockQuantity` and `previousStockQuantity` (sum of its variants in the latest and the previous order; null when none entered), and per `items[]` entry `lastStockQuantity` and `previousStockQuantity` (that variant). Stock-only variants appear in `items[]` too. |
| `POST /purchase-orders`, `PATCH /purchase-orders/:id` | Body **adds** optional `stock: [{ productId: uuid, itemName?: string, quantity: int >= 0 }]` (`itemName` follows the same rule as in `lines`: omitted = catalog name; unique per product + itemName; each product linked to the supplier → existing `PRODUCT_NOT_LINKED`; negative, decimal, or repeated product + variant → `PURCHASE_STOCK_INVALID`). The variant is remembered in the assortment like a line's. A variant may be in `stock` and not in `lines`. PATCH replaces the order's stock. Missing `stock` = none on create, unchanged on PATCH. Lines, assortment, and their rules unchanged: an order still needs at least one line (`PURCHASE_ORDER_EMPTY`); stock alone does not make an order. |
| `GET /purchase-orders/:id` | **Adds** `stock: [{ productId, productCode, brandName, productName, itemName, quantity }]`. Rest unchanged. |
| `GET /auth/session` | Name and email read from `users`. Response unchanged. |

### 5.3 Removed

All eight `/retail-days` routes, each replaced as shown in the "Replaces" column of §5.1. No route is removed without a replacement.

## 6. Use cases

### 6.1 New

| Use case | Context | Steps |
|---|---|---|
| `RecordCounterSale` | sales | Today from `BusinessCalendar`. Load or open `BusinessDay`; not editable → `BUSINESS_DAY_CLOSED`. Validate methods active (`PAYMENT_METHOD_UNKNOWN`). Snapshot each product for the price list (`PRODUCT_NOT_FOUND`, `PRODUCT_WITHOUT_PRICE`). Check payments (§8). `Sale.recordCounter`. Save in one transaction and add the payments to the day's pools. If `printInvoice`, compose the document from the request lines and payments. Return `{ day, invoice }`. |
| `AddCounterItem` | sales | Day editable check. Resolve `CASH` by code. Snapshot product. Add the line to the day's counter sales and the amount to the cash pool. Save. Return day view. |
| `SetCounterItemQuantity` | sales | Day editable check. Missing product → `COUNTER_PRODUCT_NOT_FOUND`. Apply the difference to the pools, cash first (D17). Save. |
| `RemoveCounterProduct` | sales | Day editable check. Missing product → `COUNTER_PRODUCT_NOT_FOUND`. Drop the line, reduce the day's pools by its amount cash first, drop payments at zero, and delete a sale left without lines, in one transaction. Return `removedByMethod` with the day (PDR-007 D17). |
| `GetBusinessDay` | sales | Day row (missing = `UNREVIEWED`, empty) + `CounterDayQuery`. `editable` uses today's rule. |
| `ListBusinessDays` | sales | Paged summaries by status, newest first (today's `listRetailDays` behavior). |
| `ReviewBusinessDays` | sales | Same as today's `reviewRetailDays`: each date `review(userId, now)`; a second review → `BUSINESS_DAY_ALREADY_REVIEWED`. |
| `GetAccountingSummary` | accounting | Validate range (`ACCOUNTING_RANGE_INVALID`). Query port. Formulas PDR-007 §7. Built after Q2. |

### 6.2 Changed

| Use case | Change |
|---|---|
| `CreateSale` | `Sale.startRoute`; writes `channel`, `price_list`, `business_date`. Opens today's `business_days` row if missing (FK). A reviewed day does not block Ruta (as today). |
| `AddSaleItem`, `UpdateSaleItemName`, `UpdateSaleItemQuantity`, `RemoveSaleItem`, `AssignSaleCustomer`, `SetSaleDeliveryDate`, `ReopenSale`, `DeleteSale`, `VoidSale` | Reject non-Ruta ids as `SALE_NOT_FOUND`. Field renames only. Same rules. |
| `ConfirmSale` | Allocator inserts into `invoices`. |
| `ListSales`, `GetSale` | Filter `ROUTE`; invoice data from `invoices`. |
| `GenerateInvoice`, `ListInvoices`, `GenerateLoadSheet` (fulfillment-output) | ACL adapters filter `ROUTE` and join `invoices`. Output unchanged. |
| `GetSupplier`, `CreatePurchaseOrder`, `UpdatePurchaseOrder`, `SetSupplierProducts` (purchasing) | Read and write `purchase_order_lines`; stop writing `supplier_products.last_*`. Same responses and rules. |
| `CreatePurchaseOrder`, `UpdatePurchaseOrder`, `GetPurchaseOrder`, `GetSupplier` (stock, D18) | `PurchaseOrder` holds `stock: { productId, itemName, quantity }[]` (value object, quantity int >= 0, one per product + variant; item name resolved like lines). Create stores it; update replaces it when sent; get returns it; `GetSupplier` reads last and previous stock per variant from the last two orders and sums them per product. Never touched by sales or other purchases. |
| `Login`, `GetSession` (identity) | Session stores only `user_id`; repository joins `users`. Same responses. |

### 6.3 Removed

`addRetailItem`, `getRetailDay`, `getTodayRetailDay`, `listRetailDays`, `removeRetailItem`, `reviewRetailDays`, `sellRetailSet`, `setRetailItemQuantity`, and the empty folder `setRetailPaymentMethod`. Each has a replacement in §6.1.

## 7. Files

### 7.1 Removed

```text
src/contexts/retail-sales/                         -- whole context (28 files)
src/apps/dependency-injection/context/retailSales.di.ts
src/apps/dependency-injection/acl/catalogRetailProductSnapshotProvider.ts
src/test/unit/contexts/retail-sales/               -- 6 test files, their cases ported to the new use cases
```

Also remove from `appContainer.ts`, `typeOrmDataSource.ts` (`RetailDayEntity`), and `routes/index.ts` (`/retail-days`). Migrations `1760000000017`, `…023`, `…024` stay: migrations are history and are never deleted.

### 7.2 Added

```text
src/contexts/sales/domain/entities/{salePayment,saleLine,businessDay}.ts      -- saleItem.ts renamed to saleLine.ts
src/contexts/sales/domain/{saleChannel,counterOrigin,priceList}.ts
src/contexts/sales/domain/services/saleQuantity.ts
src/contexts/sales/domain/errors/{paymentsDoNotMatchTotal,duplicatePaymentMethod,invalidPaymentAmount,
                                  counterSaleRequiresPayment,businessDayClosed,businessDayAlreadyReviewed,
                                  cashItemNotFound,counterProductNotFound,productWithoutPrice,invalidSaleQuantity}.error.ts
src/contexts/sales/application/use-cases/{recordCounterSale,addCounterItem,setCounterItemQuantity,removeCounterProduct,
                                          getBusinessDay,listBusinessDays,reviewBusinessDays}/
src/contexts/sales/application/ports/outbound/{businessDay.repository,counterDayQuery.port,finalConsumerQuery.port}.ts
src/contexts/sales/adapters/inbound/http/{counterSales,businessDays}.{route,schema}.ts
src/contexts/sales/adapters/outbound/persistence/{salePayment,saleLine,businessDay,invoice}.entity.ts
src/contexts/sales/adapters/outbound/persistence/repositories/typeOrmBusinessDay.repository.ts
src/contexts/sales/adapters/outbound/persistence/queries/sqlCounterDayQuery.ts
src/contexts/accounting/                                                       -- use case, port, route, schema
src/apps/dependency-injection/acl/{finalConsumer,accountingSales}.adapter.ts
src/apps/dependency-injection/context/accounting.di.ts
src/contexts/purchasing/adapters/outbound/persistence/purchaseOrderLine.entity.ts
```

## 8. Errors (stable codes)

| Code | HTTP | When |
|---|---|---|
| `PAYMENTS_DO_NOT_MATCH_TOTAL` | 422 | Sum of payments differs from the total (new, split) |
| `COUNTER_SALE_REQUIRES_PAYMENT` | 422 | No payments |
| `DUPLICATE_PAYMENT_METHOD` | 422 | Same method twice |
| `INVALID_PAYMENT_AMOUNT` | 422 | Amount ≤ 0 or more than 2 decimals |
| `PAYMENT_METHOD_UNKNOWN` | 422 | Unknown or inactive method (existing) |
| `INVALID_SALE_QUANTITY` | 422 | Replaces `INVALID_RETAIL_QUANTITY`, same rule |
| `PRODUCT_WITHOUT_PRICE` | 422 | Replaces `PRODUCT_WITHOUT_RETAIL_PRICE`, same rule |
| `BUSINESS_DAY_CLOSED` | 409 | Write on a reviewed or past day. Replaces `RETAIL_DAY_CLOSED` |
| `BUSINESS_DAY_ALREADY_REVIEWED` | 409 | Second review. Replaces `RETAIL_DAY_ALREADY_REVIEWED` |
| `COUNTER_PRODUCT_NOT_FOUND` | 404 | Delete a product not sold today in that price list. Replaces `RETAIL_ITEM_NOT_FOUND` on delete |
| `ACCOUNTING_RANGE_INVALID` | 400 | `from > to` or range > 366 days |
| `PURCHASE_STOCK_INVALID` | 400 | Stock quantity negative or not whole, or a product + variant repeated in `stock` (D18) |
| `SALE_NOT_FOUND`, `SALE_NOT_DRAFT` | 404 / 409 | Existing |

Removed codes: every `RETAIL_*` code of `retail-sales/domain/errors`, each mapped above.

## 9. Build order (one PR per step on the feature branch)

The whole feature is delivered together (PDR-007 §9). Steps are for review, not separate releases.

0. **Validate production data (first, before any code).** Run read-only on production (or on a fresh Neon branch of it) and attach the results to PDR-007 Q3:

   ```sql
   -- days without products
   SELECT business_date, status, total_amount
   FROM counter_days
   WHERE open_items IS NULL
      OR (jsonb_array_length(COALESCE(open_items->'retail', '[]')) = 0
          AND jsonb_array_length(COALESCE(open_items->'wholesale', '[]')) = 0);

   -- days whose products do not add up to the stored total
   SELECT d.business_date, d.total_amount, COALESCE(SUM((p->>'amount')::numeric), 0) AS products_total
   FROM counter_days d
   LEFT JOIN LATERAL (
     SELECT item FROM jsonb_array_elements(COALESCE(d.open_items->'retail', '[]'))
     UNION ALL
     SELECT item FROM jsonb_array_elements(COALESCE(d.open_items->'wholesale', '[]'))
   ) AS g(item) ON true
   LEFT JOIN LATERAL jsonb_array_elements(g.item->'payments') AS p ON true
   GROUP BY d.business_date, d.total_amount
   HAVING ROUND(COALESCE(SUM((p->>'amount')::numeric), 0), 2) <> ROUND(d.total_amount, 2);

   -- totals per day and method (baseline for the migration post-check)
   SELECT d.business_date, p->>'paymentMethodId' AS method, SUM((p->>'amount')::numeric) AS amount
   FROM counter_days d,
        jsonb_array_elements(COALESCE(d.open_items->'retail', '[]') || COALESCE(d.open_items->'wholesale', '[]')) AS item,
        jsonb_array_elements(item->'payments') AS p
   GROUP BY 1, 2 ORDER BY 1, 2;
   ```

   Both first queries empty: Q3 is closed and migration 5 runs as written. Otherwise the owner decides before step 4. Save the third result as the baseline.
1. Domain: `Sale` with channel, price list, lines, payments; `BusinessDay`; errors; unit tests.
2. Migrations 1–4 and persistence for `sales`, `sale_lines`, `sale_payments`, `business_days`, `invoices`. Ruta tests green, unchanged.
3. Counter use cases and routes (§5.1 except accounting), `SqlCounterDayQuery`, counter invoice composition.
4. Migrations 5–6 (backfill and drop) and removal of `retail-sales` (§7.1). Run against a Neon branch with production data; compare with the step 0 baseline.
5. Migrations 7–12, the purchasing and identity adjustments, and the purchase-order stock (D18).
6. Accounting context and route, **only after the owner confirms PDR-007 §7 (Q2)**. If the content changes, update PDR-007 §7 and §5.1 first.
7. Update `docs/architecture`, `docs/data-model`, `docs/flows`, `docs/README.md`.

The UI (SPEC-008) switches in step 3 and removes its old module in step 4. API and UI merge to `main` together.

## 10. Tests

Port every existing `retail-sales` test case to the new use cases first; they must pass with the same expectations (behavior is unchanged). Then add:

- Pools: the first cash add opens the day with a `CASH` pool equal to the total; the same product sums its quantity; raising adds to the cash pool.
- `RecordCounterSale`: one cash payment, one Nequi payment, and a split all create the same `COUNTER` sale; sum off by one cent rejected; duplicate method rejected; zero amount rejected; closed or past day rejected; `printInvoice` returns a document with only the request's lines and every payment.
- Pool rule (D17): A 7.000 + B 3.000 paid 6.000 cash + 4.000 Nequi. Remove B → cash 3.000, Nequi 4.000, removed {cash 3.000}. Remove A → cash 0, Nequi 3.000, removed {cash 6.000, Nequi 1.000}. Lowering a quantity reduces the pools the same way. Payments always equal the day's total.
- Ruta: with a payment rejected; all existing Ruta tests unchanged.
- Query: day totals with a split sale; one quantity per product with no method; methods with zero omitted.
- Migration: fixture day with two products, each sold in cash and Nequi, produces counter sales whose per-method totals equal the step 0 baseline.
- Accounting (after Q2): range bounds inclusive; voided Ruta excluded from totals and counted apart.
- Purchase-order stock: GALLETAS Fresa 2, Limón 5, Chocolate 3 → next `GetSupplier` returns those per item and `lastStockQuantity` 10 on the product; while editing, previous values come from the order before; product without variant uses the catalog name; create with stock for a variant without quantity keeps it; negative or decimal rejected and duplicate product rejected (`PURCHASE_STOCK_INVALID`); product not linked rejected (`PRODUCT_NOT_LINKED`); stock without any line rejected (`PURCHASE_ORDER_EMPTY`); PATCH without `stock` keeps it, with `stock` replaces it; last stock comes from the latest order only (null if absent there); a counter sale or a new line never changes it.
- Architecture test: no import of `contexts/retail-sales` anywhere.
