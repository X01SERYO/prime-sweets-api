# Data model (current)

**Sources:** TypeORM entities, migrations `1760000000001-CreateBrands.ts` through `1760000000017-CreateRetailDays.ts`, `TypeOrmDataSource`, domain `Product` / `Brand` / `Customer` / `SalesDay` / `Sale` / `SaleItem` / `RetailDay`, TypeORM repositories.

Tables registered on the DataSource and created by migrations are documented below.

`suppliers`, `supplier_products`, and `purchase_orders` are created by migration `1760000000018-CreatePurchasing.ts`. `supplier_products.previous_quantity` is added by `1760000000019-SupplierProductPreviousQuantity.ts`. Routes are under `/suppliers` and `/purchase-orders`. Columns and the save rules are [SPEC-005](../specs/SPEC-005.md) §2.

## Schema

```mermaid
erDiagram
  brands {
    uuid id PK
    varchar code UK
    varchar name
    timestamptz created_at
    timestamptz updated_at
  }

  products {
    uuid id PK
    varchar alegra_id UK
    uuid brand_id FK
    varchar name
    numeric suggested_price
    int units
    int pack
    timestamptz created_at
    timestamptz updated_at
  }

  product_prices {
    uuid id PK
    uuid product_id FK
    varchar channel
    numeric cost
    numeric price
    timestamptz created_at
    timestamptz updated_at
  }

  customers {
    uuid id PK
    varchar document_type
    varchar document_number
    varchar name
    varchar phone
    varchar email
    varchar address
    timestamptz created_at
    timestamptz updated_at
  }

  sales {
    uuid id PK
    uuid seller_id FK
    uuid customer_id FK
    date capture_date
    date delivery_date
    varchar status
    varchar invoice_business_date
    varchar invoice_number
    numeric total_amount
    numeric total_profit
    int total_quantity
    timestamptz confirmed_at
    timestamptz voided_at
    timestamptz created_at
    timestamptz updated_at
  }

  sale_items {
    uuid id PK
    uuid sale_id FK
    uuid product_id FK
    varchar item_name
    int quantity
    numeric wholesale_price
    numeric wholesale_cost
    numeric total_price
    numeric profit
    timestamptz created_at
    timestamptz updated_at
  }

  invoice_sequences {
    varchar id PK
    int current_value
    varchar prefix
    timestamptz updated_at
  }

  brands ||--o{ products : "brand_id ON DELETE RESTRICT"
  products ||--o{ product_prices : "product_id ON DELETE CASCADE"
  customers ||--o{ sales : "customer_id FK"
  sales ||--|{ sale_items : "sale_id ON DELETE CASCADE"
  products ||--o{ sale_items : "product_id FK"
```

`TypeOrmDataSource` registers `BrandEntity`, `ProductEntity`, `ProductPriceEntity`, `CustomerEntity`, `SaleEntity`, `SaleItemEntity`, `InvoiceSequenceEntity`. `synchronize` is `false`. Migration `1760000000016` drops `sales_days`.

## Tables

### `brands`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `code` | varchar(32) | NOT NULL, UNIQUE |
| `name` | varchar(255) | NOT NULL |
| `created_at` / `updated_at` | timestamptz | default `now()` |

### `products`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `alegra_id` | varchar(64) | NOT NULL, UNIQUE |
| `brand_id` | uuid | nullable, FK to `brands(id)` ON DELETE RESTRICT |
| `name` | varchar(255) | nullable |
| `suggested_price` | numeric(12,2) | nullable |
| `units` | integer | NOT NULL, default `0` |
| `pack` | integer | NOT NULL, default `0` |
| `created_at` / `updated_at` | timestamptz | default `now()` |

### `product_prices`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `product_id` | uuid | NOT NULL, FK to `products(id)` ON DELETE CASCADE |
| `channel` | varchar(20) | NOT NULL, CHECK `IN ('wholesale', 'retail')` |
| `cost` | numeric(12,2) | nullable |
| `price` | numeric(12,2) | NOT NULL |
| `created_at` / `updated_at` | timestamptz | default `now()` |

Unique: `(product_id, channel)`.

### `customers`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `document_type` | varchar(32) | NOT NULL |
| `document_number` | varchar(64) | NOT NULL |
| `name` | varchar(255) | NOT NULL |
| `phone` | varchar(64) | nullable |
| `email` | varchar(255) | nullable |
| `address` | varchar(255) | nullable |
| `created_at` / `updated_at` | timestamptz | default `now()` |

Unique index: `UQ_customers_document` on `(LOWER(document_type), document_number)`. The type comparison ignores case, matching `findByDocument`. The number is exact. Migration `1760000000007` replaces the previous non-unique index. Creating it fails if that pair is already repeated and does not delete rows.

### `sales`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `seller_id` | uuid | NOT NULL, FK to `users(id)` |
| `customer_id` | uuid | NOT NULL, FK to `customers(id)` |
| `capture_date` | date | NOT NULL. Business day the sale was taken (`America/Bogota`) |
| `delivery_date` | date | NOT NULL. Today through Sunday of the current week when the sale is created or re-dated |
| `status` | varchar(20) | NOT NULL, default `'DRAFT'`, CHECK `IN ('DRAFT', 'CONFIRMED', 'VOIDED')` |
| `invoice_number` | varchar(50) | nullable |
| `invoice_business_date` | varchar(10) | nullable. Confirmation date `YYYY-MM-DD`, not the delivery date |
| `total_amount` | numeric(12,2) | NOT NULL, default `0` |
| `total_profit` | numeric(12,2) | NOT NULL, default `0` |
| `total_quantity` | numeric(14,3) | NOT NULL, default `0` |
| `confirmed_at` | timestamptz | nullable |
| `voided_at` | timestamptz | nullable |
| `created_at` / `updated_at` | timestamptz | default `now()` |

Indexes: `IDX_sales_seller_id`, `IDX_sales_customer_id`, `IDX_sales_delivery_date_status`. Unique index `UQ_sales_invoice_business_date_number` on `(invoice_business_date, invoice_number)`. Several drafts may keep both columns null. The visible invoice number restarts per delivery date (`001`, `002`, …). Migration `1760000000015` drops `sales_day_id` and adds `seller_id` and `capture_date`.

### `sale_items`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `sale_id` | uuid | NOT NULL, FK to `sales(id)` ON DELETE CASCADE |
| `product_id` | uuid | NOT NULL, FK to `products(id)` |
| `item_name` | varchar(255) | NOT NULL |
| `quantity` | numeric(12,3) | NOT NULL |
| `wholesale_price` | numeric(12,2) | NOT NULL |
| `wholesale_cost` | numeric(12,2) | NOT NULL |
| `total_price` | numeric(12,2) | NOT NULL |
| `profit` | numeric(12,2) | NOT NULL |
| `created_at` / `updated_at` | timestamptz | default `now()` |

Indexes: `IDX_sale_items_sale_id`, `IDX_sale_items_product_id`. Migration `1760000000011` changes `sale_items.quantity` and `sales.total_quantity` from integer to numeric so a line can store up to 3 decimal places.

### `invoice_sequences`

| Column | Type | Constraints |
|---|---|---|
| `id` | varchar(32) | PK. One row per delivery date (`YYYY-MM-DD`) |
| `current_value` | integer | NOT NULL, default `0` |
| `prefix` | varchar(10) | NOT NULL, default `'INV-'`. Daily rows store `''` because the visible number has no letters |
| `updated_at` | timestamptz | default `now()` |

Migration `1760000000006` seeded `('default', 0, 'INV-')`. Migration `1760000000008` deletes that row. New numbers are allocated against the business date, not `'default'`.

### `sessions`

| Column | Type | Constraints |
|---|---|---|
| `token` | varchar(64) | PK |
| `user_id` | uuid | NOT NULL |
| `email` | varchar(255) | NOT NULL |
| `display_name` | varchar(255) | NOT NULL |
| `expires_at` | timestamptz | NOT NULL |
| `created_at` | timestamptz | default `now()` |

A seller keeps at most 3 open sessions. A new login closes the oldest.

### `retail_days`

One row per business date that had a retail sale. Migration `1760000000017`.

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `business_date` | date | NOT NULL, UNIQUE |
| `status` | varchar(20) | NOT NULL, `UNREVIEWED` or `REVIEWED` |
| `total_amount` | numeric(12,2) | NOT NULL |
| `total_profit` | numeric(12,2) | NOT NULL |
| `open_items` | jsonb | NULL after the day is compacted or reviewed. Draft lines only: product id, code, brand, name, frozen retail price and cost, quantity |
| `reviewed_at` | timestamptz | NULL until reviewed |
| `reviewed_by` | uuid | NULL until reviewed. The display name is read from `users` when the day is returned |
| `created_at`, `updated_at` | timestamptz | NOT NULL |

There is no retail line table. Past days keep the totals and drop `open_items`.

## Domain mapping

Domain `Product` holds wholesale/retail cost and price as fields. Persistence splits them into at most two `product_prices` rows.

| Domain field | Storage |
|---|---|
| `id`, `alegraId`, `brandId`, `name`, `suggestedPrice`, `units`, `pack` | `products` columns |
| `wholesaleCost`, `wholesalePrice` | row `channel = 'wholesale'` |
| `retailCost`, `retailPrice` | row `channel = 'retail'` |

Domain `Customer` maps 1:1 with columns in `customers`.
Domain `Sale` aggregate root maps to `sales`, cascading and synchronizing items with `sale_items`. There is no Sales Day aggregate.
Domain `SaleItem` stores transaction-time snapshot of pricing and customized `itemName`.

`TypeOrmProductRepository.save`:

- Upserts `products`.
- For each channel, if `price` is a number, upserts the channel row (including nullable `cost`).
- If `price` is `null`, deletes that channel row.
- If `price` is `undefined`, the channel row is left unchanged.

`TypeOrmSaleRepository.save`:
- Atomically in transaction saves the sale record and synchronizes its `sale_items`.

`TypeOrmInvoiceNumberAllocator.allocateNext(businessDate)`:
- Inserts a row whose id is the business date with `current_value = 1` and an empty prefix, or increments that row with `INSERT ... ON CONFLICT ("id") DO UPDATE SET current_value = current_value + 1 RETURNING`.
- `formatDailyInvoiceNumber` turns the integer into the visible value: `001` through `999`, then the full number from `1000`. The same date never reuses a value. The next date starts again at `001`.

## Load Sheet

The Load Sheet is not a table. `GenerateLoadSheet` builds it in memory from confirmed `sale_items` whose sale `delivery_date` matches the requested date, plus Catalog `products` / `brands` display fields. Nothing is inserted or updated. See [flows](../flows/README.md).

## Invoice list

`ListInvoices` is not a table. It reads `sales` rows that already have an `invoice_number` (`CONFIRMED` or `VOIDED`) for a delivery date and returns a summary. It does not insert or update rows.

## Invoice document

`GenerateInvoice` is not a table. It builds a document in memory from a confirmed or voided `sales` row, its `sale_items`, the related `customers` row, and the company profile loaded by `loadAppConfig` from `COMPANY_*`. A voided document sets `voided: true`. It does not insert or update rows and does not allocate an invoice number.

## Relationships and delete behavior

- Product may have zero or one brand (`brand_id` nullable). Create product fails with `BrandNotFoundError` if a non-empty `brandId` does not exist.
- Deleting a brand while products still reference it hits `ON DELETE RESTRICT`. `DeleteBrandUseCase` maps that failure to `BrandInUseError` (`BRAND_IN_USE`).
- Deleting a product cascades to `product_prices`. Delete product does not call Alegra.
- Sales require an existing customer and an existing user as seller (FK constraints).
- Deleting a sale cascades to its `sale_items`. Physical deletion of confirmed sales is forbidden at domain/application level (only logical `VOIDED` status is permitted).

## Approved target (not in the database yet)

Approved 2026-12-10 in [PDR-007](../pdrs/PDR-007.md), [ADR-007](../adrs/ADR-007.md), and [SPEC-007](../specs/SPEC-007.md), branch `feat/split-payments-sales`. Nothing below is migrated. The full DDL and the migration order are SPEC-007 §1 and §4.

- `counter_days` is replaced by `business_days` (close status only: `UNREVIEWED` or `REVIEWED`) and by counter rows in `sales`.
- `sales` gains `channel` (`ROUTE` or `COUNTER`) and `price_list` (`RETAIL` or `WHOLESALE`). `capture_date` becomes `business_date`. Ruta keeps its draft, confirm, and void rules. A counter sale is always `CONFIRMED` and is never voided.
- `sale_items` becomes `sale_lines` (`unit_price`, `unit_cost`). `product_id` stays NOT NULL and there is no brand column (read through `products.brand_id`). The 13 compacted days (PDR-007 Q3) become counter sales with no lines and one `CASH` payment. A counter sale stores `delivery_date = business_date`.
- `sale_payments` (`sale_id`, `payment_method_id`, `amount`) stores how a counter sale was paid. A product is never tied to a method.
- `invoices` holds the Ruta invoice number. The columns leave `sales`.
- `purchase_order_lines` replaces the `purchase_orders.lines` jsonb for every order, and `purchase_order_stock` stores the reference stock per order, product, and variant (PDR-007 D18). It is not an inventory.
- `supplier_products` keeps only the link and an optional item name. Last and previous quantities and stock are read from the last two orders.
- `sessions` drops the copied email and name and reads them from `users`.

The 13 reviewed days without products (2026-11-20 to 2026-12-04) each become one counter sale with a single productless line and one cash payment for the day's total (Q3, decided 2026-12-10).

## Source file not in the schema

Channel prices live on `product_prices`. There is no `price_lists` table in the verified database model.

Alegra wholesale/retail list **ids** used at runtime are environment values (`ALEGRA_PRICE_LIST_MAJOR_ID`, `ALEGRA_PRICE_LIST_MINOR_ID`), not rows in this database.
