# SPEC-007 — One sale model, split payments, and accounting

**Status:** Proposed
**Language:** English
**Date:** 2026-12-09
**Branch:** `feat/split-payments-sales`
**Architecture:** [ADR-007](../adrs/ADR-007.md) on top of [ADR-001](../adrs/ADR-001.md).
**Document role:** Implementation guide for [PDR-007](../pdrs/PDR-007.md). Do not copy into `architecture/`, `data-model/`, or `flows/` until the code lands.

The UI guide is [SPEC-008](../../../prime-sweets-ui/docs/specs/SPEC-008.md).

**Rule for this SPEC:** every current function and rule of Punto de venta and Ruta stays (PDR-007 §2). Storage and contracts change; behavior does not, except the new split payment, accounting, and the value of decimal quantities. If an implementation step would change what the seller can or cannot do, stop and update PDR-007 first.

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
| Accounting | Disabled menu item, no route | `accounting` context: two reads (`/accounting/route`, `/accounting/counter`) plus the cash record of each closing (§5.4). Content confirmed 2026-12-21; built last |
| Expenses | Do not exist | `counter_expenses` per business day, `/counter-expenses` (§5.4) |
| Closing | Days closed together share only a timestamp | `counter_closings`, one row per "Cerrar cuentas" action |
| Decimal quantities | Line value is unit price × quantity, computed on read | Rounded up to the next hundred unless it ends in 00 or 50 (PDR-007 D20). New sales only, no migration. Whole quantities and Detal unchanged |
| Purchasing | Lines jsonb on latest order only; `last_*` stored on the link | `purchase_order_lines` for every order; last quantities by query; same responses, plus the stock reference |
| Purchase-order stock (new, PDR-007 D18) | Does not exist | `purchase_order_stock` per order, product, and variant; sent with the order, returned on the order and as last / previous stock on the supplier sheet (per variant and summed per product). Reference only |
| Sessions | Copy of email and name | Join to `users`; same responses |

## 1. Target data model

```mermaid
erDiagram
    users ||--o{ sessions : "user_id"
    users ||--o{ sales : "seller_id"
    users ||--o{ counter_closings : "closed_by"
    counter_closings ||--|{ business_days : "closing_id"
    counter_closings ||--o| closing_cash : "closing_id"
    business_days ||--o{ counter_expenses : "business_date"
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
        uuid closing_id FK }
    counter_closings { uuid id PK
        timestamptz closed_at
        uuid closed_by FK
        boolean cash_tracked
        numeric till_balance }
    closing_cash { uuid closing_id PK
        numeric opening_balance
        numeric counted_cash
        numeric saved_cash }
    counter_expenses { uuid id PK
        date business_date FK
        numeric amount
        varchar invoice_name
        varchar supplier
        boolean reported_to_dian
        boolean counts_in_till }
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
  closing_id     uuid NULL FK counter_closings(id)   -- null only while the day is open; replaces reviewed_at and reviewed_by (migration 13)
  CHECK ((status = 'REVIEWED') = (closing_id IS NOT NULL))
  INDEX (closing_id)

counter_closings                                -- new, one per "Cerrar cuentas" action
  id             uuid PK
  closed_at      timestamptz NOT NULL
  closed_by      uuid NOT NULL FK users(id)
  cash_tracked   boolean NOT NULL                    -- false only for closings created by migration 13
  till_balance   numeric(12,2) NULL CHECK (till_balance IS NULL OR till_balance >= 0)  -- migration 41; 2026-12-21 seeded 481600

closing_cash                                    -- exists once the cash is recorded; the latest closing may update it
  closing_id       uuid PK FK counter_closings(id)
  opening_balance  numeric(12,2) NOT NULL CHECK (opening_balance >= 0)
  counted_cash     numeric(12,2) NOT NULL CHECK (counted_cash >= 0)
  saved_cash       numeric(12,2) NOT NULL CHECK (saved_cash >= 0 AND saved_cash <= opening_balance + counted_cash)

counter_expenses                                -- new; updated or deleted only while the day is open
  id                uuid PK
  business_date     date NOT NULL FK business_days(business_date)
  amount            numeric(12,2) NOT NULL CHECK (amount > 0)
  invoice_name      varchar(255) NOT NULL
  supplier          varchar(255) NULL
  reported_to_dian  boolean NOT NULL
  counts_in_till    boolean NOT NULL
  created_by        uuid NOT NULL FK users(id)
  created_at        timestamptz NOT NULL
  INDEX (business_date)

sales                                           -- changed
  + channel        varchar(10) NOT NULL CHECK IN ('ROUTE','COUNTER')
  + price_list     varchar(10) NOT NULL CHECK IN ('WHOLESALE','RETAIL')
  ~ capture_date   -> business_date date NOT NULL FK business_days(business_date)
  = delivery_date  NOT NULL; a COUNTER sale stores its business_date (delivered at the counter)
  + total_cost     numeric(12,2) NOT NULL DEFAULT 0
  - invoice_number, invoice_business_date, total_profit, total_quantity
  CHECK (channel = 'COUNTER' OR price_list = 'WHOLESALE')
  CHECK (channel = 'ROUTE' OR status = 'CONFIRMED')       -- counter sales are never draft nor voided
  INDEX (channel, business_date, status)
  INDEX (channel, delivery_date, status)

sale_lines                                      -- renamed from sale_items
  ~ wholesale_price -> unit_price  numeric(12,2) NOT NULL
  ~ wholesale_cost  -> unit_cost   numeric(12,2) NULL   -- counter products may lack cost (as today); null means "unknown", not 0
  = product_id      NOT NULL                          -- the brand is read through products.brand_id (FK RESTRICT keeps the product)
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

SaleLine        id, productId, productCode, catalogName, itemName, quantity, unitPrice, unitCost | null
SalePayment     id, paymentMethodId, amount
BusinessDay     businessDate, status: UNREVIEWED | REVIEWED, closingId | null
                static open(date); review(closingId) -> BusinessDayAlreadyReviewedError
                isEditable(today) -> businessDate === today && status === UNREVIEWED   (today's rule)
CounterClosing  id, closedAt, closedBy, cashTracked, tillBalance
                static close(id, userId, now)          -- cashTracked = true
enum SaleChannel   { Route = 'ROUTE', Counter = 'COUNTER' }
enum PriceList     { Wholesale = 'WHOLESALE', Retail = 'RETAIL' }
```

Quantity rules move from `retailDayItem.ts` to `sales/domain/services/saleQuantity.ts` unchanged: retail integer ≥ 1, wholesale > 0 with up to 3 decimals. Money compare uses integer cents.

### 2.1 Line value (PDR-007 D19, D20)

`sales/domain/services/lineTotal.ts`, used by both channels:

```text
lineTotalCents(unitPriceCents, quantity)
  thousandths = round(quantity * 1000)
  exact       = round(unitPriceCents * thousandths / 1000)
  thousandths % 1000 === 0   -> exact                          -- whole quantity: never rounded
  exact % 10000 in (0, 5000) -> exact                          -- ends in 00 or 50 pesos
  otherwise                  -> ceil(exact / 10000) * 10000    -- next hundred pesos
```

- `wasRounded(lines, storedTotal)`: true when the rounded lines add up to the sale's `total_amount`. If not, the sale predates the rule and its lines use the exact value. Both the Ruta mapper and `chargedLinesOf` (counter) decide with it.
- `SaleItem.updateQuantity` recalculates the line. An old Ruta sale that is reopened keeps the exact calculation, also for the items added to it.
- `CounterDay.addCash` and `record` add `lineTotalCents` of the incoming quantity to the pools. The quantity joins the product's line only when that keeps the amount charged; otherwise it is kept as another line of the same product, and the day view shows them as one. `setQuantity` leaves one line and moves the pools by new value − charged value. `removeProduct` takes off the charged value.
- Used by `counterDay.ts`, `counterList.ts`, `businessDayView.ts`, `recordCounterSale` (total and invoice lines), and `saleItem.ts`. The invoice and load sheet read the value from the `Sale`.
- Profit of a line = line value − `unitCost × quantity`.
- The API receives decimals only; fractions are converted in the UI. Quantity validation is unchanged.
- HTTP responses keep their fields (`totalPrice`, `totalValue`); only their value follows the rule. Unit quantities in those responses keep three decimals, so `0.333` is not cut to `0.33`.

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

`BusinessDayRepository` gains `saveClosing(closing, days)`, which writes the closing and its days in one transaction.

| Port (accounting/application/ports/outbound) | Adapter |
|---|---|
| `AccountingSalesQuery` (`routeDays(from, to)`, `counterDays(dates)`) | `acl/accountingSales.adapter.ts` (SQL) |
| `ClosingQuery` (closings touching a range; one by id; the tracked closing closed just before another) | `acl/accountingClosings.adapter.ts` (SQL) |
| `CounterExpenseQuery` (expenses by dates) | `acl/accountingExpenses.adapter.ts` (SQL) |
| `ClosingCashRepository` (`find`, `insert`, `update`) | `TypeOrmClosingCashRepository` |
| `ClosingTillRepository` (`saveTill`) | `acl/accountingClosings.adapter.ts` |

`sales` also gains `CounterExpenseRepository` (`insert`, `list(from, to)`) → `TypeOrmCounterExpenseRepository`.

`accounting/domain/entities/closingCash.ts` is pure and works in integer cents: `balance = counted − saved`, and `difference(cashSold, expenses) = opening + cashSold − expenses − saved − counted` (PDR-007 §7.3). The UI names that difference `Error`.

## 4. Migrations (in order)

Each step is its own migration with a working `down` unless marked one-way.

1. **`CreateSalePaymentsAndBusinessDays`**: create `business_days`, `sale_payments`, `invoices`; add `sales.channel` (backfill `ROUTE`), `price_list` (backfill `WHOLESALE`), `total_cost`; add `customers.is_final_consumer` and set it on document `CC 222222222222`.
2. **`RenameSaleItemsToSaleLines`**: rename table and columns; `unit_cost` nullable; backfill `sales.total_cost`. No brand column: views join `products` → `brands`.
3. **`BackfillBusinessDays`**: one `business_days` row per distinct `sales.capture_date` and per `counter_days.business_date`, copying `status`, `reviewed_at`, `reviewed_by` from `counter_days`; rename `capture_date` → `business_date` and add the FK.
4. **`MoveInvoiceNumbers`**: insert `invoices` from `sales` rows with `invoice_number`; drop the two columns and the old unique index.
5. **`BackfillCounterSales`** (one-way): a day with no products and a total > 0 (the 13 compacted days, PDR-007 Q3) becomes one counter sale on `RETAIL` with no lines, `total_amount` = the day's total, `total_profit` and `total_cost` from the day row, and one `CASH` payment of the same amount. Only these migrated sales may have no lines; every new sale needs at least one. For every other day, per group (`retail` → `RETAIL`, `wholesale` → `WHOLESALE`): the products become lines of one counter sale and the totals per method become its payments. All rows: `COUNTER`, `CONFIRMED`, final consumer, `business_date`, `seller_id` = day reviewer or the first user, `confirmed_at` = day `created_at`; lines keep quantity, unitPrice, unitCost, and snapshots. Post-check: per day and method, `sum(sale_payments.amount)` equals the step 0 baseline; raise on mismatch.
6. **`DropCounterDays`** (one-way): drop `counter_days`.
7. **`DropDerivedSaleColumns`**: drop `sales.total_profit`, `total_quantity`, `sale_lines.total_price`, `profit`; add the `CHECK`s and indexes of §1.1.
8. **`NormalizeProductPrices`**: rename `channel` → `price_list`, uppercase values, update the `CHECK`.
9. **`NormalizeSessions`**: drop copied columns, add FK.
10. **`PurchaseOrderLines`**: create table, backfill from `purchase_orders.lines`, drop `lines`, `line_count`, `total_cost`; add FKs.
11. **`NormalizeSupplierProducts`**: add `supplier_item_name` (from `last_item_name`), drop derived columns, add FK.
12. **`PurchaseOrderStock`**: create `purchase_order_stock`. No backfill (existing orders have no stock).
13. **`CounterClosingsAndAccounting`**: create `counter_closings`, `closing_cash`, and `counter_expenses`; insert one `counter_closings` row (`cash_tracked = false`) per distinct `(reviewed_at, reviewed_by)` of the reviewed days; set `business_days.closing_id`; raise if a reviewed day has no reviewer or is left without a closing; drop `reviewed_at` and `reviewed_by` and replace the `CHECK`. `down` restores both columns from the closing. Checked read-only on the local backup on 2026-12-21: 20 reviewed days form 12 closings, all with a reviewer.
14. **`CounterExpenseSupplier`**: add nullable `counter_expenses.supplier`. Existing rows stay null.
15. **`DropIdleBusinessDays`** (`1760000000039`): drop idle business days that have no sales and no close.
16. **`LinkExpenseSuppliers`** (`1760000000040`): add `counter_expenses.supplier_id` and drop the free-text `supplier` column.
17. **`ClosingTillBalance`** (`1760000000041`): add nullable `counter_closings.till_balance` with CHECK `>= 0` or null; set the closing that includes `2026-12-21` to `481600`.
18. **`SavedCashUpToTillAndCounted`** (`1760000000042`): change `closing_cash.saved_cash` so it may be up to `opening_balance + counted_cash`.
19. **`SetDec22CountedSavedAndTill`** (`1760000000043`): set the closing of `2026-12-22` to counted cash `586190`, saved cash so the till formula yields `581090`, and till balance `581090`.

Before running in production: take the backup in [operations/backups.md](../operations/backups.md), run pending migrations on a Neon branch, compare the post-checks, then run on `main`.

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
| `/accounting/*` | See §5.4 | See §5.4 | See §5.4 | — (new) |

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
```

### 5.2 Changed

| Route | Change |
|---|---|
| `GET /sales`, `GET /sales/:id`, all Ruta writes | Only `channel = ROUTE`; a counter id returns `SALE_NOT_FOUND`. Same behavior. **Response JSON**: the HTTP mapper keeps `items[].wholesalePrice` and `wholesaleCost` (read from `unit_price` and `unit_cost`). The day is `businessDate`. `totalProfit`, `totalQuantity`, `invoiceNumber`, `invoiceBusinessDate` still returned (computed or read from `invoices`). |
| `POST /sales/:id/confirm` | Allocates the number and inserts the `invoices` row in the same transaction. Same numbers. |
| `GET /invoices`, `GET /invoices/:saleId` | Ruta only, as today. Read `invoices`. Response unchanged. |
| `GET /load-sheets` | Filters `channel = ROUTE` explicitly. Output unchanged. |
| `GET /suppliers/:id` | `lastQuantity` and `lastLines` computed from `purchase_order_lines` of the latest order. **Added**, like the quantities: per product `lastStockQuantity` and `previousStockQuantity` (sum of its variants in the latest and the previous order; null when none entered), and per `items[]` entry `lastStockQuantity` and `previousStockQuantity` (that variant). Stock-only variants appear in `items[]` too. |
| `POST /purchase-orders`, `PATCH /purchase-orders/:id` | Body **adds** optional `stock: [{ productId: uuid, itemName?: string, quantity: int >= 0 }]` (`itemName` follows the same rule as in `lines`: omitted = catalog name; unique per product + itemName; each product linked to the supplier → existing `PRODUCT_NOT_LINKED`; negative, decimal, or repeated product + variant → `PURCHASE_STOCK_INVALID`). The variant is remembered in the assortment like a line's. A variant may be in `stock` and not in `lines`. PATCH replaces the order's stock. Missing `stock` = none on create, unchanged on PATCH. Lines, assortment, and their rules unchanged: an order still needs at least one line (`PURCHASE_ORDER_EMPTY`); stock alone does not make an order. |
| `GET /purchase-orders/:id` | **Adds** `stock: [{ productId, productCode, brandName, productName, itemName, quantity }]`. Rest unchanged. |
| `GET /auth/session` | Name and email read from `users`. Response unchanged. |

### 5.3 Removed

All eight `/retail-days` routes, each replaced as shown in the "Replaces" column of §5.1. No route is removed without a replacement.

### 5.4 Accounting

`from` and `to` are `YYYY-MM-DD`, required, inclusive, at most 366 days. The UI sets the default range.

| Method and path | Body / query | Response | Use case |
|---|---|---|---|
| `GET /accounting/route` | `?from=&to=` | `RouteAccounting` | `GetRouteAccounting` |
| `GET /accounting/counter` | `?from=&to=` | `CounterAccounting` | `GetCounterAccounting` |
| `POST /accounting/closings/:id/cash` | `{ openingBalance, countedCash, savedCash, tillBalance? }` | `201` `ClosingCash` | `RecordClosingCash` |
| `POST /accounting/closings/:id/till` | `{ tillBalance }` | `201` `{ tillBalance }` | `RecordClosingTill` |
| `GET /counter-expenses` | `?from=&to=` | `{ items: (CounterExpense & { editable })[], total }`, newest first. `editable` is false when the expense day is reviewed | `ListCounterExpenses` |
| `POST /counter-expenses` | `{ date, amount, invoiceName, supplier, reportedToDian, countsInTill }` | `201` `CounterExpense` | `AddCounterExpense` |
| `PATCH /counter-expenses/:id` | same body as create | `CounterExpense` | `UpdateCounterExpense` |
| `DELETE /counter-expenses/:id` | — | `{ id }` | `DeleteCounterExpense` |

`supplier` is optional free text, trimmed, blank becomes null, at most 255 characters. The latest closing may post cash again and update the stored amounts (PDR-007 Q14). An earlier recorded closing returns `CLOSING_CASH_ALREADY_RECORDED`. Till balance can be posted on any existing closing, including one that is not tracked. An expense can be changed or deleted only while its day is open. Moving the date requires both days to be open. A missing id is `EXPENSE_NOT_FOUND` (404).

```text
RouteAccounting {
  from, to,
  totals: { sold, profit },
  days: [{ date, sold, profit }]                   -- by delivery date, newest first; dates without sales omitted
}
CounterAccounting {
  from, to,
  totals: { sold, profit, expenses, byMethod: [{ code, name, total }] },   -- of the closings listed, each one whole; expenses is the sum of expensesTotal
  cashToRecord: Closing | null,                    -- oldest tracked closing without cash, even outside the range
  closings: [{                                     -- newest first
    id, firstDate, lastDate, closedAt, closedByName,
    sold, profit, byMethod: [...],
    days: [{ date, sold, profit, byMethod: [...], expensesTotal }],      -- newest first; expensesTotal leaves out the ones that do not count
    expenses: CounterExpense[], expensesTotal,     -- the total leaves out the ones that do not count
    cashStatus: 'NOT_TRACKED' | 'BLOCKED' | 'PENDING' | 'RECORDED',
    cashEditable: boolean,                         -- true when PENDING, or RECORDED and this is the latest closing
    suggestedOpening: number | null,               -- previous till, else previous cash balance, else 0; null when NOT_TRACKED or BLOCKED
    tillBalance: number | null,
    cash: ClosingCash | null                       -- only when RECORDED
  }]
}
ClosingCash { openingBalance, countedCash, savedCash, difference, balance }
CounterExpense { id, date, amount, invoiceName, supplier, reportedToDian, countsInTill }
```

`NOT_TRACKED`: closed before the release. `BLOCKED`: an earlier tracked closing is still pending. Opening used when recording cash is the previous closing's `tillBalance` when that value is stored.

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
| `ReviewBusinessDays` | sales | Same request, response, and errors as today's `reviewRetailDays`. Creates one `CounterClosing` for the dates received and saves it with its days in one transaction; a day already reviewed → `BUSINESS_DAY_ALREADY_REVIEWED` and nothing is saved. |
| `GetRouteAccounting` | accounting | Validate range (`ACCOUNTING_RANGE_INVALID`). Confirmed `ROUTE` sales grouped by delivery date. |
| `GetCounterAccounting` | accounting | Validate range. Return, whole, every closing with at least one day in range, with its expenses, cash status, till balance, and suggested opening (previous till, else previous cash balance, else 0). |
| `RecordClosingCash` | accounting | Closing exists (`CLOSING_NOT_FOUND`), is tracked (`CLOSING_NOT_TRACKED`), and no earlier tracked closing is pending (`PREVIOUS_CLOSING_PENDING`). If cash is already stored, only the latest closing may update it; otherwise `CLOSING_CASH_ALREADY_RECORDED`. Amounts 0 or more, up to 2 decimals, put aside not above opening plus counted (`INVALID_CASH_AMOUNT`). Opening is the previous till when stored. Insert or update. Optional `tillBalance` is saved on the closing. |
| `RecordClosingTill` | accounting | Closing exists (`CLOSING_NOT_FOUND`). `tillBalance` is 0 or more, up to 2 decimals (`INVALID_CASH_AMOUNT`). Save on the closing. |
| `AddCounterExpense` | sales | Amount > 0, `invoiceName` one of `LUZ OMAIRA ARIAS GOMEZ`, `WILBER ORLANDO SILVA ORTIZ`, `CONSUMIDOR FINAL`, optional `supplier` (blank → null, max 255), date not in the future (`INVALID_EXPENSE`). The expense belongs to that date and is summed in the closing that includes the day. In one transaction, lock the business day of that date or open it if missing; reviewed → `BUSINESS_DAY_CLOSED`; insert. `ReviewBusinessDays` takes the same lock, so an expense cannot enter a day while it is being closed. |
| `UpdateCounterExpense` | sales | Same field rules as create. Missing id → `EXPENSE_NOT_FOUND`. Lock the current day and, if the date changes, the new day; either reviewed → `BUSINESS_DAY_CLOSED`. |
| `DeleteCounterExpense` | sales | Missing id → `EXPENSE_NOT_FOUND`. Lock the day; reviewed → `BUSINESS_DAY_CLOSED`; delete. |
| `ListCounterExpenses` | sales | Validate range (`EXPENSE_RANGE_INVALID`). By date, newest first. Each item has `editable`: false when that day is `REVIEWED`. |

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
src/contexts/sales/domain/entities/counterClosing.ts
src/contexts/sales/adapters/outbound/persistence/counterClosing.entity.ts
src/contexts/sales/domain/entities/counterExpense.ts, its two use cases, repository, entity, and counterExpenses.{route,schema}.ts
src/contexts/accounting/domain/entities/closingCash.ts and errors/
src/contexts/accounting/application/{ports/outbound,use-cases}/                 -- §3 and §6.1
src/contexts/accounting/adapters/inbound/http/accounting.{route,schema}.ts
src/contexts/accounting/adapters/outbound/persistence/closingCash.entity.ts and repositories/
src/apps/dependency-injection/acl/{finalConsumer,accountingSales,accountingClosings,accountingExpenses}.adapter.ts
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
| `EXPENSE_RANGE_INVALID` | 400 | Same rule, on the expenses list |
| `CLOSING_NOT_FOUND` | 404 | Unknown id |
| `CLOSING_NOT_TRACKED` | 409 | Cash data on a closing made before the release |
| `CLOSING_CASH_ALREADY_RECORDED` | 409 | Second cash record of a closing |
| `PREVIOUS_CLOSING_PENDING` | 409 | An earlier closing has no cash record yet |
| `INVALID_CASH_AMOUNT` | 422 | Opening, counted, or put aside amount negative or with more than 2 decimals, or put aside above counted |
| `INVALID_EXPENSE` | 422 | Amount ≤ 0 or more than 2 decimals, invoice name outside the three fixed options, or future date |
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
6. Decimal quantities (no migration): `lineTotal.ts` and every reader of the line value (§2.1). Before accounting, which reads those values.
7. Accounting, in two parts:
   a. Closings: migration 13, `CounterClosing`, `ReviewBusinessDays` in one transaction, and the readers of `reviewed_at` / `reviewed_by`. `/business-days` responses do not change.
   b. Expenses in `sales`, then the `accounting` context, its routes (§5.4), and tests.
8. Update `docs/architecture`, `docs/data-model`, `docs/flows`, `docs/README.md`.

The UI (SPEC-008) switches in step 3 and removes its old module in step 4. API and UI merge to `main` together.

## 10. Tests

Port every existing `retail-sales` test case to the new use cases first; they must pass with the same expectations (behavior is unchanged). Then add:

- Pools: the first cash add opens the day with a `CASH` pool equal to the total; the same product sums its quantity; raising adds to the cash pool.
- `RecordCounterSale`: one cash payment, one Nequi payment, and a split all create the same `COUNTER` sale; sum off by one cent rejected; duplicate method rejected; zero amount rejected; closed or past day rejected; `printInvoice` returns a document with only the request's lines and every payment.
- Pool rule (D17): A 7.000 + B 3.000 paid 6.000 cash + 4.000 Nequi. Remove B → cash 3.000, Nequi 4.000, removed {cash 3.000}. Remove A → cash 0, Nequi 3.000, removed {cash 6.000, Nequi 1.000}. Lowering a quantity reduces the pools the same way. Payments always equal the day's total.
- Ruta: with a payment rejected; all existing Ruta tests unchanged.
- Query: day totals with a split sale; one quantity per product with no method; methods with zero omitted.
- Migration: fixture day with two products, each sold in cash and Nequi, produces counter sales whose per-method totals equal the step 0 baseline.
- `lineTotalCents` with a decimal quantity: 1152.2 → 1200, 1106 → 1200, 1100 → 1100, 1150 → 1150, 1150.4 → 1200, 19075 → 19100. With a whole quantity the value is never changed.
- Counter with decimals: two additions of 0.25 at $4.440 charge 1.200 + 1.200 and the line is worth 2.400; setting the quantity to 0.5 leaves 2.300 and takes 100 off cash; removing takes off the charged value; payments always equal the day's total.
- Ruta with decimals: the draft total, invoice, and load sheet show the same rounded value; adding to an existing line recalculates it.
- Old sales: a line of 0.25 at $76.300 stored as 19.075 is read as 19.075, in Ruta and at the counter.
- Closings: closing three days creates one closing; if one is already reviewed, nothing is saved; migration 13 groups the fixture days by `(reviewed_at, reviewed_by)` and its `down` restores them.
- Ruta accounting: grouped by delivery date, bounds inclusive, newest first, drafts and voided excluded, totals equal the sum of the days.
- `ClosingCash`: the PDR-007 §7.3 example gives −2.000 and 118.000; the first tracked closing suggests 0 and the next suggests 118.000; a corrected opening is stored; put aside above counted, a second record, and a record with an earlier one pending are rejected.
- Counter accounting: a closing from November 29 to December 2 appears whole in both months; the suggested opening comes from a closing outside the range; a day closed late goes after the closings already made; migrated closings are `NOT_TRACKED` and reject cash; open days are absent; compacted days count as cash.
- Expenses: several per day; zero amount, blank name, and future date rejected; a closed day rejected; a date without a business day opens it; one that does not count is listed and left out of the total; no route changes or deletes it.
- Purchase-order stock: GALLETAS Fresa 2, Limón 5, Chocolate 3 → next `GetSupplier` returns those per item and `lastStockQuantity` 10 on the product; while editing, previous values come from the order before; product without variant uses the catalog name; create with stock for a variant without quantity keeps it; negative or decimal rejected and duplicate product rejected (`PURCHASE_STOCK_INVALID`); product not linked rejected (`PRODUCT_NOT_LINKED`); stock without any line rejected (`PURCHASE_ORDER_EMPTY`); PATCH without `stock` keeps it, with `stock` replaces it; last stock comes from the latest order only (null if absent there); a counter sale or a new line never changes it.
- Architecture test: no import of `contexts/retail-sales` anywhere.
