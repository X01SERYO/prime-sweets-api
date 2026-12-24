# Data model (current)

**Sources:** TypeORM entities, migrations `1760000000001-CreateBrands.ts` through `1760000000042-SavedCashUpToTillAndCounted.ts`, `TypeOrmDataSource`, domain `Product` / `Brand` / `Customer` / `Sale` / `SaleItem` / `BusinessDay` / `CounterExpense` / `ClosingCash`, TypeORM repositories.

Tables registered on the DataSource and created by migrations are documented below. `sales_days`, `retail_days`, and `counter_days` are not in the current schema.

## Schema

```mermaid
erDiagram
  brands {
    uuid id PK
    varchar code UK
    varchar name
  }

  products {
    uuid id PK
    varchar alegra_id UK
    varchar code UK
    uuid brand_id FK
    varchar name
  }

  product_prices {
    uuid id PK
    uuid product_id FK
    varchar price_list
    numeric cost
    numeric price
  }

  customers {
    uuid id PK
    varchar document_type
    varchar document_number
    varchar name
    boolean is_final_consumer
  }

  users {
    uuid id PK
    varchar email UK
    varchar display_name
  }

  sessions {
    varchar token PK
    uuid user_id FK
    timestamptz expires_at
  }

  business_days {
    date business_date PK
    varchar status
    uuid closing_id FK
  }

  sales {
    uuid id PK
    uuid seller_id FK
    uuid customer_id FK
    varchar channel
    varchar price_list
    date business_date
    date delivery_date
    varchar status
    numeric total_amount
    numeric total_cost
  }

  sale_lines {
    uuid id PK
    uuid sale_id FK
    uuid product_id FK
    varchar product_code
    varchar catalog_name
    varchar item_name
    numeric quantity
    numeric unit_price
    numeric unit_cost
  }

  sale_payments {
    uuid id PK
    uuid sale_id FK
    uuid payment_method_id FK
    numeric amount
  }

  invoices {
    uuid id PK
    uuid sale_id UK
    varchar sequence_id
    varchar number
    date issued_on
  }

  payment_methods {
    uuid id PK
    varchar code
    varchar name
    boolean active
  }

  counter_closings {
    uuid id PK
    timestamptz closed_at
    uuid closed_by FK
    boolean cash_tracked
    numeric till_balance
  }

  closing_cash {
    uuid closing_id PK
    numeric opening_balance
    numeric counted_cash
    numeric saved_cash
  }

  counter_expenses {
    uuid id PK
    date business_date FK
    numeric amount
    varchar invoice_name
    varchar supplier
    boolean reported_to_dian
    boolean counts_in_till
  }

  suppliers {
    uuid id PK
    varchar name
  }

  supplier_products {
    uuid supplier_id PK
    uuid product_id PK
    int previous_quantity
    varchar supplier_item_name
    jsonb items
  }

  purchase_orders {
    uuid id PK
    uuid supplier_id FK
    int line_count
    numeric total_cost
  }

  purchase_order_lines {
    uuid id PK
    uuid purchase_order_id FK
    uuid product_id FK
    varchar item_name
    int quantity
    numeric unit_cost
  }

  purchase_order_stock {
    uuid purchase_order_id PK
    uuid product_id PK
    varchar item_name PK
    int quantity
  }

  brands ||--o{ products : "brand_id ON DELETE RESTRICT"
  products ||--o{ product_prices : "product_id ON DELETE CASCADE"
  customers ||--o{ sales : "customer_id FK"
  users ||--o{ sales : "seller_id FK"
  users ||--o{ sessions : "user_id ON DELETE CASCADE"
  sales ||--|{ sale_lines : "sale_id ON DELETE CASCADE"
  sales ||--o{ sale_payments : "sale_id ON DELETE CASCADE"
  sales ||--o| invoices : "sale_id"
  business_days ||--o{ sales : "business_date FK"
  counter_closings ||--o{ business_days : "closing_id"
  counter_closings ||--o| closing_cash : "closing_id"
  business_days ||--o{ counter_expenses : "business_date"
  suppliers ||--o{ supplier_products : "supplier_id ON DELETE CASCADE"
  suppliers ||--o{ purchase_orders : "supplier_id"
  purchase_orders ||--o{ purchase_order_lines : "purchase_order_id ON DELETE CASCADE"
  purchase_orders ||--o{ purchase_order_stock : "purchase_order_id ON DELETE CASCADE"
```

`TypeOrmDataSource` registers `BrandEntity`, `ProductEntity`, `ProductPriceEntity`, `CustomerEntity`, `SaleEntity`, `SaleItemEntity`, `SalePaymentEntity`, `BusinessDayEntity`, `CounterClosingEntity`, `CounterExpenseEntity`, `ClosingCashEntity`, `InvoiceEntity`, `InvoiceSequenceEntity`, `PaymentMethodEntity`, `UserEntity`, `SessionEntity`, `SupplierEntity`, `SupplierProductEntity`, `PurchaseOrderEntity`, `PurchaseOrderLineEntity`, and `PurchaseOrderStockEntity`. `synchronize` is `false`.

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
| `code` | varchar(16) | NOT NULL, UNIQUE. Migration `1760000000012` |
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
| `price_list` | varchar(20) | NOT NULL, CHECK `IN ('WHOLESALE', 'RETAIL')` |
| `cost` | numeric(12,2) | nullable |
| `price` | numeric(12,2) | NOT NULL |
| `created_at` / `updated_at` | timestamptz | default `now()` |

Unique: `(product_id, price_list)`. Migration `1760000000032` renamed `channel` to `price_list` and stored the values in uppercase.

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
| `is_final_consumer` | boolean | NOT NULL, default `false`. At most one true row |
| `created_at` / `updated_at` | timestamptz | default `now()` |

Unique index: `UQ_customers_document` on `(LOWER(document_type), document_number)`.

### `users`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `email` | varchar(255) | NOT NULL, UNIQUE |
| `display_name` | varchar(255) | NOT NULL |
| `password_hash` | varchar(255) | NOT NULL |
| `created_at` / `updated_at` | timestamptz | default `now()` |

### `sessions`

| Column | Type | Constraints |
|---|---|---|
| `token` | varchar(64) | PK |
| `user_id` | uuid | NOT NULL, FK to `users(id)` ON DELETE CASCADE |
| `expires_at` | timestamptz | NOT NULL |
| `created_at` | timestamptz | default `now()` |

Migration `1760000000033` dropped the copied email and display name. Those values are read from `users`. A seller keeps at most 3 open sessions. A new login closes the oldest.

### `business_days`

| Column | Type | Constraints |
|---|---|---|
| `business_date` | date | PK |
| `status` | varchar(20) | NOT NULL, `UNREVIEWED` or `REVIEWED` |
| `closing_id` | uuid | nullable, FK to `counter_closings(id)`. Required when `REVIEWED` |

Migration `1760000000025` created the table. Migration `1760000000037` replaced `reviewed_at` and `reviewed_by` with `closing_id`.

### `sales`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `seller_id` | uuid | NOT NULL, FK to `users(id)` |
| `customer_id` | uuid | NOT NULL, FK to `customers(id)` |
| `channel` | varchar(10) | NOT NULL, CHECK `IN ('ROUTE', 'COUNTER')` |
| `price_list` | varchar(10) | NOT NULL, CHECK `IN ('WHOLESALE', 'RETAIL')`. A Ruta sale is always `WHOLESALE` |
| `business_date` | date | NOT NULL. Business day the sale was taken (`America/Bogota`) |
| `delivery_date` | date | NOT NULL. A counter sale stores `delivery_date = business_date` |
| `status` | varchar(20) | NOT NULL, `DRAFT`, `CONFIRMED`, or `VOIDED`. A counter sale is always `CONFIRMED` |
| `total_amount` | numeric(12,2) | NOT NULL, default `0` |
| `total_cost` | numeric(12,2) | NOT NULL, default `0` |
| `confirmed_at` | timestamptz | nullable |
| `voided_at` | timestamptz | nullable |
| `created_at` / `updated_at` | timestamptz | default `now()` |

Invoice number columns live on `invoices`. Derived `total_profit` and `total_quantity` were dropped by `1760000000031`.

### `sale_lines`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `sale_id` | uuid | NOT NULL, FK to `sales(id)` ON DELETE CASCADE |
| `product_id` | uuid | NOT NULL, FK to `products(id)` |
| `product_code` | varchar(16) | NOT NULL |
| `catalog_name` | varchar(255) | NOT NULL |
| `item_name` | varchar(255) | NOT NULL |
| `quantity` | numeric(12,3) | NOT NULL, CHECK `> 0` |
| `unit_price` | numeric(12,2) | NOT NULL |
| `unit_cost` | numeric(12,2) | nullable |
| `created_at` / `updated_at` | timestamptz | default `now()` |

Migration `1760000000026` renamed `sale_items` to `sale_lines` and renamed `wholesale_price` / `wholesale_cost` to `unit_price` / `unit_cost`. Line total and profit are computed from quantity, unit price, and unit cost. They are not stored.

### `sale_payments`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `sale_id` | uuid | NOT NULL, FK to `sales(id)` ON DELETE CASCADE |
| `payment_method_id` | uuid | NOT NULL, FK to `payment_methods(id)` |
| `amount` | numeric(12,2) | NOT NULL, CHECK `> 0` |

Unique: `(sale_id, payment_method_id)`. A product is never tied to a method.

### `payment_methods`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `code` | varchar(32) | NOT NULL |
| `name` | varchar(80) | NOT NULL |
| `active` | boolean | NOT NULL |
| `sort_order` | integer | NOT NULL |

### `invoices`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `sale_id` | uuid | NOT NULL, UNIQUE, FK to `sales(id)` |
| `sequence_id` | varchar(32) | NOT NULL, FK to `invoice_sequences(id)` |
| `number` | varchar(50) | NOT NULL |
| `issued_on` | date | NOT NULL |

Unique: `(sequence_id, number)`. Migration `1760000000028` moved the invoice number off `sales`.

### `invoice_sequences`

| Column | Type | Constraints |
|---|---|---|
| `id` | varchar(32) | PK. One row per delivery date (`YYYY-MM-DD`) |
| `current_value` | integer | NOT NULL, default `0` |
| `prefix` | varchar(10) | NOT NULL, default `'INV-'`. Daily rows store `''` |
| `updated_at` | timestamptz | default `now()` |

### `counter_closings`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `closed_at` | timestamptz | NOT NULL |
| `closed_by` | uuid | NOT NULL, FK to `users(id)` |
| `cash_tracked` | boolean | NOT NULL. New closings after the accounting release are `true`. Earlier closings are `false` |
| `till_balance` | numeric(12,2) | nullable. CHECK `>= 0` or null. Migration `1760000000041`. The closing that includes `2026-12-21` is seeded with `481600` |

### `closing_cash`

| Column | Type | Constraints |
|---|---|---|
| `closing_id` | uuid | PK, FK to `counter_closings(id)` |
| `opening_balance` | numeric(12,2) | NOT NULL, CHECK `>= 0` |
| `counted_cash` | numeric(12,2) | NOT NULL, CHECK `>= 0` |
| `saved_cash` | numeric(12,2) | NOT NULL, CHECK `>= 0` and `<= opening_balance + counted_cash`. Migration `1760000000042` |

Difference and balance are computed when the row is read. They are not stored. Difference is `opening + cash sold − expenses − saved − counted`. The latest closing may update this row.

### `counter_expenses`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `business_date` | date | NOT NULL, FK to `business_days(business_date)` |
| `amount` | numeric(12,2) | NOT NULL, CHECK `> 0` |
| `invoice_name` | varchar(255) | NOT NULL. One of the three fixed names |
| `supplier` | varchar(255) | nullable. Migration `1760000000038` |
| `reported_to_dian` | boolean | NOT NULL |
| `counts_in_till` | boolean | NOT NULL |
| `created_by` | uuid | NOT NULL, FK to `users(id)` |
| `created_at` | timestamptz | NOT NULL |

Index: `IDX_counter_expenses_business_date`.

### `suppliers`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `name` | varchar(120) | NOT NULL |
| `created_at` / `updated_at` | timestamptz | default `now()` |

### `supplier_products`

| Column | Type | Constraints |
|---|---|---|
| `supplier_id` | uuid | PK, FK to `suppliers(id)` ON DELETE CASCADE |
| `product_id` | uuid | PK, FK to `products(id)` |
| `previous_quantity` | integer | nullable |
| `supplier_item_name` | varchar(255) | nullable |
| `items` | jsonb | NOT NULL, default `[]`. Saved extra names and last quantities |

Last quantity is read from the latest order that still has lines. Previous quantity stays on this row.

### `purchase_orders`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `supplier_id` | uuid | NOT NULL, FK to `suppliers(id)` |
| `line_count` | integer | NOT NULL |
| `total_cost` | numeric(14,2) | NOT NULL |
| `created_at` | timestamptz | default `now()` |

The jsonb `lines` column was replaced by `purchase_order_lines` in `1760000000034`.

### `purchase_order_lines`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `purchase_order_id` | uuid | NOT NULL, FK to `purchase_orders(id)` ON DELETE CASCADE |
| `product_id` | uuid | NOT NULL, FK to `products(id)` |
| `item_name` | varchar(255) | NOT NULL |
| `quantity` | integer | NOT NULL, CHECK `> 0` |
| `unit_cost` | numeric(12,2) | nullable |

Lines and stock are kept for the latest 3 orders of a supplier. Older orders keep the header only.

### `purchase_order_stock`

| Column | Type | Constraints |
|---|---|---|
| `purchase_order_id` | uuid | PK, FK to `purchase_orders(id)` ON DELETE CASCADE |
| `product_id` | uuid | PK, FK to `products(id)` ON DELETE CASCADE |
| `item_name` | varchar(255) | PK |
| `quantity` | integer | NOT NULL, CHECK `>= 0` |

Stock is a reference. It is not an inventory and it does not enter the order total.

## Domain mapping

Domain `Product` holds wholesale/retail cost and price as fields. Persistence splits them into at most two `product_prices` rows.

| Domain field | Storage |
|---|---|
| `id`, `alegraId`, `code`, `brandId`, `name`, `suggestedPrice`, `units`, `pack` | `products` columns |
| `wholesaleCost`, `wholesalePrice` | row `price_list = 'WHOLESALE'` |
| `retailCost`, `retailPrice` | row `price_list = 'RETAIL'` |

Domain `Customer` maps 1:1 with columns in `customers`.
Domain `Sale` maps to `sales`, `sale_lines`, `sale_payments`, and `invoices`. There is no Sales Day aggregate.
Domain `SaleItem` stores the transaction-time snapshot of pricing and customized `itemName`.
Domain `BusinessDay` maps to `business_days`.
Domain `CounterExpense` maps to `counter_expenses`. A blank supplier is stored as null.
Domain `ClosingCash` maps to `closing_cash`.

`TypeOrmProductRepository.save`:

- Upserts `products`.
- For each price list, if `price` is a number, upserts the row (including nullable `cost`).
- If `price` is `null`, deletes that row.
- If `price` is `undefined`, the row is left unchanged.

`TypeOrmSaleRepository.save`:
- Atomically in transaction saves the sale record and synchronizes its `sale_lines`.

`TypeOrmInvoiceNumberAllocator.allocateNext(businessDate)`:
- Inserts a row whose id is the business date with `current_value = 1` and an empty prefix, or increments that row with `INSERT ... ON CONFLICT ("id") DO UPDATE SET current_value = current_value + 1 RETURNING`.
- `formatDailyInvoiceNumber` turns the integer into the visible value: `001` through `999`, then the full number from `1000`.

## Load Sheet

The Load Sheet is not a table. `GenerateLoadSheet` builds it in memory from confirmed Ruta sale lines whose sale `delivery_date` matches the requested date, plus Catalog `products` / `brands` display fields. Nothing is inserted or updated.

## Invoice list

`ListInvoices` is not a table. It reads `sales` rows that already have an invoice (`CONFIRMED` or `VOIDED`) for a delivery date and returns a summary.

## Invoice document

`GenerateInvoice` is not a table. It builds a document in memory from a confirmed or voided `sales` row, its `sale_lines`, the related `customers` row, and the company profile loaded by `loadAppConfig` from `COMPANY_*`. A voided document sets `voided: true`. It does not insert or update rows and does not allocate an invoice number.

## Relationships and delete behavior

- Product may have zero or one brand (`brand_id` nullable). Create product fails with `BrandNotFoundError` if a non-empty `brandId` does not exist.
- Deleting a brand while products still reference it hits `ON DELETE RESTRICT`. `DeleteBrandUseCase` maps that failure to `BrandInUseError` (`BRAND_IN_USE`).
- Deleting a product cascades to `product_prices`. Delete product does not call Alegra.
- Sales require an existing customer and an existing user as seller.
- Deleting a sale cascades to its `sale_lines` and `sale_payments`. Physical deletion of confirmed sales is forbidden at domain/application level (only logical `VOIDED` status is permitted).
- A reviewed business day points at one `counter_closings` row. Several days closed together share that closing.
- Closing cash is one row per tracked closing. It is inserted once and is not updated.

## Source file not in the schema

Price-list prices live on `product_prices`. There is no `price_lists` table.

Alegra wholesale/retail list **ids** used at runtime are environment values (`ALEGRA_PRICE_LIST_MAJOR_ID`, `ALEGRA_PRICE_LIST_MINOR_ID`), not rows in this database.
