# SPEC-006 — Platform adjustments

**Status:** Proposed
**Language:** English
**Date:** 2026-12-01
**Architecture:** Modular monolith per [ADR-001](../adrs/ADR-001.md). Placement per [ADR-006](../adrs/ADR-006.md).
**Document role:** Implementation guide for [PDR-006](../pdrs/PDR-006.md). Do not copy this into `architecture/`, `data-model/`, or `flows/` until the code lands.

The UI guide is [SPEC-007](../../../prime-sweets-ui/docs/specs/SPEC-007.md).

## 0. Impact on what is already built

| Area | Today | Change when this SPEC is built |
|---|---|---|
| `sales` status | `DRAFT`, `CONFIRMED`, `VOIDED` | Unchanged set. `sales` is Ruta only: no `mode`, no payment method, no close marker. |
| `DELETE` sale | Not exposed | Draft only, physical. |
| Invoice document | `voided` boolean | Also `kind` and optional payment method. Voided read must stay complete. |
| `retail-sales` | One day, review = close | The day becomes the counter day (`counter_days`) with a retail group and a wholesale group. Payment method on each product's `payments`. Totals per group and per method. |
| `purchasing` | Last quantity per product, one name | Last quantities per variant on the new-order payload. |
| `itemNames` | Shared helper | Called on every name write (product, line, customer). |
| Backup | Neon history only | Workflow file is in the repo. It runs after merge to `main`, with the two secrets set. |
| Accounting | None | Last item. No route until the owner defines PDR-006 §8. |
| Invoice number | One sequence per delivery date | One sequence per week. See §10. |
| WhatsApp | None | Still none. |

Build order:

1. The backup workflow file is in the repo. Still to do: secrets, merge to `main`, one manual run, and the date in `operations/backups.md`.
2. Quantity rounding and name normalization (no new routes).
3. Voided invoice read, if a regression is found, and `DELETE` draft.
4. Per-variant last quantities.
5. Payment catalog (done), counter day with retail and wholesale groups, counter invoice in memory, grouped totals, one close per day.
6. Weekly invoice numbers (§10).
7. Same-name customer confirm (§11).
8. Accounting read, last, and only after the owner defines PDR-006 §8.

## 1. Names and quantities

`itemNames(catalogName, itemName)` remains the only normalizer.

- Catalog name: trimmed, `es-CO` uppercase.
- Extra: trimmed, `es-CO` lowercase, then the first character uppercase.
- Customer name: same sentence case as an extra (one display name, not a catalog prefix).
- Apply in the create and update use cases of catalog products, sale items, and customers. The HTTP layer does not trim with a second rule.

Unit quantities in list and invoice responses are rounded to two decimals with half-up before JSON encoding. The JSON number keeps a point; the UI prints the comma. Money is not rounded here. Do not change the stored column type in this batch unless a query shows the float is produced by a sum in SQL; in that case round in the query (`ROUND(qty, 2)`), not in the controller.

## 2. Draft delete

`DeleteDraftSale` use case:

- Load the sale. Missing → `SALE_NOT_FOUND`.
- Status other than `DRAFT` → `SALE_NOT_DRAFT`. No write.
- `DRAFT` → delete the sale and its items in one transaction.

`DELETE /sales/:id`. Seller session required, same as the other sale routes. Response `204`.

## 3. Invoice document

`GenerateInvoice` already allows `CONFIRMED` and `VOIDED`. Keep that. If a voided id returns not-invoiceable, that is a defect against PDR-006 §4, not a new rule.

Add to the document payload:

| Field | Values |
|---|---|
| `kind` | `WHOLESALE` or `RETAIL` |
| `paymentMethod` | `{ code, name }` or `null` (always `null` for a Ruta sale) |
| `voided` | `true` when status is `VOIDED` |
| `status` | `DRAFT`, `CONFIRMED`, or `VOIDED` so the UI can choose the mark without guessing |

`DRAFT` may be generated only when the printable view is already allowed for that sale. Do not widen the gate in this SPEC. Title text is not a field; the UI maps `kind`.

## 4. Latest purchase order, per variant

`GET` of the supplier (the payload the new sheet already uses) adds, per linked product:

```text
lastLines: { itemName: string, quantity: number }[]
lastQuantity: number   // sum, kept so existing clients still read a total
```

`lastLines` is empty when the product was not on the latest order. Do not read older orders' `lines` jsonb. Persist the breakdown on the supplier–product link (json array) inside the same save transaction that already writes `last_quantity`, and clear it when the product is omitted.

## 5. Payment methods and the counter day

### Payment catalog (built, migration `1760000000023`)

```text
payment_methods
  id          uuid PK
  code        varchar(32) UNIQUE NOT NULL   -- CASH, NEQUI
  name        varchar(80) NOT NULL
  active      boolean NOT NULL
  sort_order  int NOT NULL
```

Seeded `CASH` / Efectivo and `NEQUI` / Nequi. `GET /payment-methods` returns active methods ordered by `sort_order`. The UI does not hardcode the two names, and the domain does not hardcode their ids: a default is resolved by code (`CASH`) at write time.

`sales` stays Ruta only. It gets no `mode`, no `payment_method_id`, and no `closed_at`.

### Counter day (to build)

```text
counter_days            -- renamed from retail_days
  id              uuid PK
  business_date   date UNIQUE NOT NULL
  status          UNREVIEWED | REVIEWED
  total_amount    numeric
  total_profit    numeric
  open_items      jsonb  -- { "retail": Product[], "wholesale": Product[] }
  reviewed_at     timestamptz NULL
  reviewed_by     uuid NULL

Product
  productId, productCode, brandName, productName
  unitPrice       -- retail price in "retail", wholesale price in "wholesale"
  unitCost        -- null when the product has no cost for that price
  payments        [{ paymentMethodId, quantity, amount }]
```

Migration:

- Rename the table.
- Wrap the existing array: `{ "retail": [], "wholesale": [] }`.
- Rename `retailPrice` → `unitPrice` and `retailCost` → `unitCost` on each product.
- `down` reverses the three steps and fails if any `wholesale` group is not empty.

Rules:

- Both groups always exist.
- A product appears at most once per group. The first sale of the day in that group freezes `unitPrice` and `unitCost`.
- Each write names the group (`RETAIL` or `WHOLESALE`) and the payment method. A missing method defaults to `CASH`, resolved by code. An unknown method is `PAYMENT_METHOD_UNKNOWN`.
- A wholesale product without a wholesale price is rejected, as retail already rejects a product without a retail price.
- Removing a product removes it from one group only. A day whose two groups become empty is deleted, as today.
- Review is the close for both groups. A second review is `RETAIL_DAY_ALREADY_CLOSED`. The closed day keeps `open_items`.

### Counter invoice

Composed in memory, only when the seller asks to print. No row, no number. Customer is the `CONSUMIDOR FINAL` row seeded by the migration (document `222222222222`). Title from the group: retail → `Factura al detal`, wholesale → `FACTURA`. Prices from the group's `unitPrice`.

## 6. Totals

The counter day response computes, from `open_items`:

```text
retail:    { byMethod: { code, name, total }[], total, profit }
wholesale: { byMethod: { code, name, total }[], total, profit }
byMethod:  { code, name, total }[]   -- retail + wholesale per method
total:     number                    -- sold for the day
profit:    number
```

Methods with no sales are omitted from `byMethod`. None of these figures is a column. Ruta summaries omit `byMethod`.

## 7. Accounting

Do not add routes in this batch. When the owner defines the screen, add one query use case whose formulas are copied into PDR-006 §8 first. Sums use the same money columns as the operational screens. Voided sales stay out of money figures. That route is last, after §10 and §11.

## 8. Backup

No application code. Operators:

1. Set repository secrets `DATABASE_URL_DIRECT` (no pooler) and `BACKUP_PASSPHRASE`.
2. Run the workflow once from the Actions tab.
3. Decrypt and `pg_restore` into a throwaway database using `docs/operations/backups.md`.
4. Write the date in that file's "Last restore test" table.

## 9. Errors (stable codes)

`SALE_NOT_FOUND`, `SALE_NOT_DRAFT`, `PAYMENT_METHOD_UNKNOWN`, `RETAIL_DAY_ALREADY_CLOSED`, `CUSTOMER_NAME_EXISTS`.

## 10. Weekly invoice numbers

This section replaces the per-delivery-date sequence in [SPEC.md](./SPEC.md) for confirmations after it is built. PDR-006 §11 is the business rule. The UI shows the number the API stored and does not allocate one.

- The week is Monday through Sunday in `America/Bogota`.
- The first confirmed invoice of that week is `001`. The next confirmation in the same week takes the next integer. Digits only, at least three places, no prefix.
- A voided sale keeps its number. The number is not reused.
- Numbers already issued stay as stored. This change does not rewrite them.
- Uniqueness for a new confirmation is one number per week. The sequence id is the Monday of the delivery date, and the next value is one past the highest numeric invoice already stored in that Monday–Sunday range, including voided sales. Issued numbers are not rewritten, so the existing per-delivery-date unique index stays: historical days can share a number inside one week.

## 11. Customer with the same name

PDR-007 §3.6. Today a duplicate is the document type plus the document number (`CustomerAlreadyExistsError`). This section adds the name check. The UI shows a toast and leaves the form open (SPEC-007 §3).

- Compare the trimmed name with case, accents, and extra spaces ignored.
- A match returns `409` and `CUSTOMER_NAME_EXISTS`, plus the existing customer id. No row is written.
- A document collision still rejects the create. Neither case offers a bypass flag. The seller edits the form and submits again.

No translated text in the domain.
