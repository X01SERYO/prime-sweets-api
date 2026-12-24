# Business and application flows (current)

**Sources:** HTTP routers, catalog, customer, sales, accounting, purchasing, Load Sheet, invoice list, and invoice generation use cases, `loadAppConfig`, and TypeORM repositories.

Only flows that exist in code are described as current. Version 1 store-to-store flows from the PDR/SPEC are listed as **pending**; they are not filled in.

HTTP mapping for all current flows: success 200 (POST create 201), `NotFoundError` → 404, `UnauthorizedError` → 401, a closed day, an already reviewed day, or a cash conflict → 409, payment, quantity, cash, and expense validation → 422, other `DomainError` → 400, untyped errors → 500. Business routes require a bearer session. A missing or unknown token is `INVALID_SESSION` (401). Schema failures are `INVALID_REQUEST_PAYLOAD` (400).

## 1. Brand CRUD

### Create brand — `POST /brands`

Body: `name`, `code`.

1. `Brand.create` trims name and code; empty values fail (`InvalidBrandError`).
2. Reject if another brand has the same name or the same code (`BrandAlreadyExistsError`).
3. Persist `brands`.

### List / get brand — `GET /brands`, `GET /brands/:id`

List returns all brands ordered by name. Get returns one brand or `BrandNotFoundError`.

### Update brand — `PUT /brands/:id`

Body may include `name` and/or `code`. At least one is required.

1. Load brand or `BrandNotFoundError`.
2. Apply `Brand.update` (same trim/empty rules as create).
3. Reject name/code clash with a **different** brand.
4. Persist.

### Delete brand — `DELETE /brands/:id`

1. Load brand or `BrandNotFoundError`.
2. Delete row. If PostgreSQL rejects the delete because products still reference the brand (`ON DELETE RESTRICT`), return `BrandInUseError`.

## 2. Product CRUD

### Create product — `POST /products`

Required: `alegraId` (non-empty trim). Optional: `name`, `brandId`, `suggestedPrice`, `units`, `pack`, `wholesaleCost`, `wholesalePrice`, `retailCost`, `retailPrice`.

1. Reject duplicate `alegraId` (`ProductAlreadyExistsError`).
2. If `brandId` is set, brand must exist (`BrandNotFoundError`).
3. Numeric money fields, when present, must be ≥ 0 (`InvalidProductError`).
4. Persist product and price-list prices. A non-blank `name` is stored with `toLocaleUpperCase('es-CO')`. **Does not** call Alegra. The code assumes `alegraId` already identifies an Alegra item.

### List / get / search product — `GET /products`, `GET /products/search?q=...`, `GET /products/:id`

- `GET /products`: returns one page (`page`, `pageSize`, optional `q`) ordered by name, with price-list prices mapped onto domain fields.
- `GET /products/search?q=...` (or `GET /products?q=...`): server-side search filtering by product name, brand name, brand code, or `alegraId` using SQL ILIKE, ordered by product name.
- `GET /products/:id`: returns one product or `ProductNotFoundError`.

### Update product — `PUT /products/:id`

See flow 3. Updatable fields in this use case: `name`, `wholesalePrice`, `retailPrice` only. A new `name` is stored in uppercase (`es-CO`).

### Delete product — `DELETE /products/:id`

1. Load product or `ProductNotFoundError`.
2. Delete `products` (cascades `product_prices`).
3. **Does not** call Alegra.

## 3. Product update → Alegra item sync

This is the only implemented cross-system business flow.

```text
PUT /products/:id
      |
      v
Load Product
      |
      +-- missing --> ProductNotFoundError
      |
      v
Require at least one of name, wholesalePrice, retailPrice
      |
      v
Validate prices ≥ 0; name, if sent, must not be empty trim
      |
      v
Product.update (name and/or sale prices; costs, brand, alegraId unchanged)
      |
      v
Persist products + product_prices
      |
      v
ProductAlegraSyncService.sync(alegraId, name, wholesalePrice, retailPrice)
      |
      v
SyncProductItemUseCase
      |
      +-- wholesalePrice set --> Alegra price list ALEGRA_PRICE_LIST_MAJOR_ID
      +-- retailPrice set and > 0 --> Alegra price list ALEGRA_PRICE_LIST_MINOR_ID
      |
      v
AlegraClient.updateItem  (PUT {base}/items/{alegraId})
```

Retail price `0` is not added to the Alegra payload. Wholesale price `0` is added if the value is not null/undefined.

If persist succeeds and Alegra then fails, the failure is logged and the use case still returns the saved product. There is no compensating transaction or outbox.

## 4. Customer CRUD

### Create customer — `POST /customers`

Required: `documentType`, `documentNumber`, `name` (non-empty strings). Optional: `phone`, `email`, `address`.

1. Validate required fields (`InvalidCustomerError`).
2. Reject duplicate document type + number combination (`CustomerAlreadyExistsError`). Document type is compared without case. The document number is exact.
3. Persist `customers` with generated UUID. `name` is stored with `toLocaleUpperCase('es-CO')`. A concurrent insert that hits `UQ_customers_document` is returned as the same `CustomerAlreadyExistsError`.

### List / get / search customer — `GET /customers`, `GET /customers/search?q=...`, `GET /customers/:id`

- `GET /customers`: returns all customers ordered by name.
- `GET /customers/search?q=...` (or `GET /customers?q=...`): server-side search filtering by customer name or document number using SQL ILIKE, ordered by name.
- `GET /customers/:id`: returns one customer or `CustomerNotFoundError`.

### Update customer — `PUT /customers/:id`

Body may include `documentType`, `documentNumber`, `name`, `phone`, `email`, `address`.

1. Load customer or `CustomerNotFoundError`.
2. Reject if updating to a `(documentType, documentNumber)` combination already belonging to a different customer (`CustomerAlreadyExistsError`). A concurrent update that hits `UQ_customers_document` returns the same error.
3. Apply `Customer.update` (invariants: non-empty trimmed strings). A new `name` is stored in uppercase (`es-CO`).
4. Persist.

## 5. Delivery day

There is no Sales Day. A Ruta sale stores `sellerId` (the session user), `businessDate` (the business day it was taken), and `deliveryDate`. Allowed delivery dates are today through Sunday of the current week in `America/Bogota`. A day never locks. A draft cannot be voided. A confirmed sale can be edited or voided on any week.

### Change delivery date — `PATCH /sales/:id/delivery-date`

1. Same date is a no-op.
2. A `DRAFT` updates `deliveryDate` in place.
3. A `CONFIRMED` sale is voided and keeps its invoice number. A new confirmed sale is saved in the same transaction with a new id, the same customer, seller, business date, and item snapshots, the new delivery date, and the next invoice number for that date. The two rows are not linked.
4. A `VOIDED` sale is rejected.

## 6. Sales and invoice numbering

### Create sale — `POST /sales`

Body: `customerId`, `deliveryDate`. `sellerId` comes from the session, not the body.

1. Reject a delivery date before today or after Sunday (`DELIVERY_DATE_OUT_OF_RANGE`).
2. Reject an unknown customer.
3. Persist a `DRAFT` with `channel = ROUTE`, `priceList = WHOLESALE`, and `businessDate` equal to today.

### Add, update, and remove items

Item commands do not check a day status. Quantity is a positive number with at most 3 decimal places. `itemName` can change only while the sale is `DRAFT`. A confirmed sale cannot be left with zero items. The same product with the same item name accumulates quantity. A different name stays a separate line.

A decimal line total goes up to the next hundred pesos unless the exact value ends in 00 or 50. A whole quantity is not rounded. A sale stored before that rule whose stored total does not match the new line totals keeps the exact value.

### Confirm — `POST /sales/:id/confirm`

1. The sale must be a `DRAFT` with at least one item.
2. `allocateNext(deliveryDate)` takes the next number for that delivery date (`001`, `002`, …).
3. The invoice `issuedOn` is today (the confirmation date). `saleDate` on the invoice document is `confirmedAt`. `deliveryDate` is stored separately.

### Void — `POST /sales/:id/void`

Only a `CONFIRMED` sale can be voided. The invoice number stays. A `DRAFT` is rejected with `SALE_CANNOT_BE_MODIFIED`.

### List — `GET /sales?deliveryDate=&customerId=&status=`

Returns drafts, confirmed sales, and voided sales for that delivery date. Ordered by `createdAt` descending.

## 7. Load Sheet — `GET /load-sheets?deliveryDate=`

Built in memory from `CONFIRMED` Ruta items whose sale delivery date matches. Drafts and voided sales contribute nothing. Grouping, catalog names, and price groups are unchanged. The day does not need to be closed.

## 8. Invoice list — `GET /invoices?deliveryDate=`

Returns `CONFIRMED` and `VOIDED` sales that already have an invoice number for that delivery date. Drafts are omitted. `salesDayId` is not a query parameter.

## 9. Invoice document — `GET /invoices/:saleId`

1. A missing sale is `SALE_NOT_FOUND`.
2. `CONFIRMED` and `VOIDED` sales are accepted. A `DRAFT` is `SALE_NOT_INVOICEABLE`.
3. A voided document sets `voided: true`. The UI draws a diagonal "ANULADA" mark and does not print it.
4. `saleDate` is `confirmedAt`. `deliveryDate` is the sale delivery date. The printed label is "Fecha de entrega".
5. The API does not print. The UI prints confirmed documents through one browser dialog, 70 mm, no margin, page break between invoices. It does not record a printed mark.

## 10. Purchase orders

Context `purchasing`. A purchase order does not change stock on hand, sales, invoices, or Alegra. Reference stock is stored with the order.

1. `POST /suppliers` stores a trimmed name. `PATCH /suppliers/:id` renames it. `GET /suppliers` returns `id`, `name`, `productCount`, and `latestOrderId` (the latest order that still has lines, or null).
2. `PUT /suppliers/:id/products` replaces the link set. A product that stays keeps `previousQuantity` and the saved extra names. `GET /suppliers/:id` returns last and previous quantity and last and previous stock per variant.
3. `POST /purchase-orders` snapshots catalog cost and names. The body does not send `unitCost`. Optional `stock` is one entry per product and variant, whole units, zero or more. Lines and stock of orders older than the latest 3 are deleted. The header stays.
4. `PATCH /purchase-orders/:id` replaces lines and stock of the latest order. Any other order is `PURCHASE_ORDER_NOT_EDITABLE`.
5. `GET /purchase-orders?supplierId=` returns headers, newest first. `GET /purchase-orders/:id` returns lines and stock only for the latest order of that supplier.

## 11. Counter sales and business days

Context `sales`. There is no `/retail-days` route.

### Record a counter sale — `POST /counter-sales`

Body: `priceList`, `printInvoice`, `items`, `payments`.

1. Today must be editable: today in `America/Bogota` and not reviewed. Otherwise `BUSINESS_DAY_CLOSED` (409).
2. Retail quantity is a whole number ≥ 1. Wholesale quantity is a positive number with at most 3 decimals.
3. Each line uses the price of that list. The line total follows the same rounding as Ruta.
4. Payments must add up to the total. Each amount is positive and a method is not repeated. One method or several follow the same rule.
5. Persist one `CONFIRMED` sale with `channel = COUNTER`, `deliveryDate = businessDate`, the final-consumer customer, lines, and payments.
6. If `printInvoice` is true, the response includes an invoice document with an empty number.

### Day picker — `POST /counter-sales/items`, `PATCH /counter-sales/items/:productId`, `DELETE /counter-sales/items/:productId`

Adding a product pays in cash. Lowering a quantity or deleting a product reduces the day's pools, cash first, then the other methods. The response reports the amount removed per method. The day view is the sum of that day's counter sales. A product has no method of its own.

### Business day — `GET /business-days/today`, `GET /business-days/:date`, `GET /business-days`

`editable` is true only when the date is today and the status is `UNREVIEWED`. The list is paged by `status`.

### Close days — `POST /business-days/review`

Body: `dates` (1 to 50).

1. Every date must exist and still be `UNREVIEWED`. A missing date is 404. An already reviewed date is `BUSINESS_DAY_ALREADY_REVIEWED` (409).
2. One `CounterClosing` is created with `cashTracked: true`. Each selected day stores that `closing_id` and becomes `REVIEWED`.
3. Review deletes nothing. A closed day keeps its lines and payments.

## 12. Counter expenses

Context `sales`.

1. `GET /counter-expenses?from=&to=` requires an inclusive range of at most 366 days. Items are newest first. Each item includes `editable`: true when that expense's day is not reviewed. `total` is the sum of expenses with `countsInTill`.
2. `POST /counter-expenses` stores date, amount, invoice name, optional supplier, DIAN flag, and till flag. Amount must be greater than 0 with at most 2 decimals. Date cannot be after today. Invoice name must be `LUZ OMAIRA ARIAS GOMEZ`, `WILBER ORLANDO SILVA ORTIZ`, or `CONSUMIDOR FINAL`. A blank supplier is stored as null. An invalid expense is `INVALID_EXPENSE` (422).
3. Create, edit, and delete lock the business day. A reviewed day is `BUSINESS_DAY_CLOSED` (409). If the date moves, both the old day and the new day must be open.
4. `PATCH /counter-expenses/:id` replaces the stored fields. `DELETE /counter-expenses/:id` removes the row. A missing id is `EXPENSE_NOT_FOUND` (404).

## 13. Accounting

Context `accounting`. Both reads require `from` and `to`, inclusive, at most 366 days. An invalid range is `ACCOUNTING_RANGE_INVALID`.

### Ruta — `GET /accounting/route`

Confirmed `ROUTE` sales grouped by delivery date, newest first. Totals are sold and profit for the range.

### Punto de venta — `GET /accounting/counter`

Every closing that has at least one day in the range is returned whole. Open days do not appear. Each closing has sold, profit, method totals, days, expenses, `expensesTotal`, `cashStatus`, `cashEditable`, `suggestedOpening`, `tillBalance`, and `cash`. The response also has `cashToRecord`: the oldest tracked closing that still has no cash, even when that closing is outside the range. It is `null` when every tracked closing already has cash.

`expensesTotal` sums only expenses with `countsInTill`. Range `totals.expenses` is the sum of those closing totals.

Cash status:

| Status | Meaning |
|---|---|
| `NOT_TRACKED` | Closing created before cash tracking. Counted cash is not recorded. A stored till balance can still be shown |
| `RECORDED` | Cash already stored. Difference and balance are computed. The latest closing stays editable |
| `BLOCKED` | The previous tracked closing has no cash yet |
| `PENDING` | Cash can be recorded. Suggested opening is the previous till balance, else the previous cash balance, else 0 |

### Record cash — `POST /accounting/closings/:id/cash`

Body: `openingBalance`, `countedCash`, `savedCash`, and optional `tillBalance`.

1. A missing closing is 404. An untracked closing is `CLOSING_NOT_TRACKED` (409). Cash already stored on a closing that is not the latest is `CLOSING_CASH_ALREADY_RECORDED` (409). A previous tracked closing without cash is `PREVIOUS_CLOSING_PENDING` (409).
2. Amounts must be ≥ 0 with at most 2 decimals, and saved cash cannot exceed opening plus counted cash. Otherwise `INVALID_CASH_AMOUNT` (422).
3. Opening is the previous closing's till balance when that value is stored. Difference = opening + cash sold − expenses that count in the till − saved − counted. Balance = counted − saved.
4. The first save inserts the row. The latest closing may update it.

### Record till — `POST /accounting/closings/:id/till`

Body: `tillBalance`.

1. A missing closing is 404.
2. The amount must be ≥ 0 with at most 2 decimals. Otherwise `INVALID_CASH_AMOUNT` (422).
3. The value is stored on `counter_closings.till_balance`. The next closing uses it as opening.

## Pending definition / not implemented

Authentication is built: `POST /auth/login`, `GET /auth/session`, and `POST /auth/logout`. Sessions are stored in Postgres and survive a process restart until they expire. A seller keeps at most 3 open sessions; a new login closes the oldest. Business routes reject a missing or unknown token with `INVALID_SESSION`.

These remaining areas appear in the PDR/SPEC and have **no** code paths here.

| Area | What is missing in code |
|---|---|
| Invoice printing in the API | No API print route. The UI prints through the Windows dialog using the invoice document. Resolved in PDR OQ-03 and OQ-04. |
| Catalog Excel migration, Alegra inbound pull, and create/retire sync | Specified in [PDR-003](../pdrs/PDR-003.md). Update sync is implemented. Create, logical delete, Excel import, and the inbound pull have no code paths yet. |

Open questions remain in the PDR OQ register. This document does not resolve them.
