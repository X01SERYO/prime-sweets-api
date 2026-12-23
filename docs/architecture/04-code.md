# C4 Level 4 — Code (current)

**Verified critical flow:** update a product, persist locally, then sync name/prices to Alegra.

**Sources:** `UpdateProductUseCase`, `InProcessProductAlegraSyncService`, `SyncProductItemUseCase`, `AlegraHttpClient`, `TypeOrmProductRepository`.

The class and sequence diagrams below cover product update and Alegra sync. Customers, Ruta sales, counter sales, expenses, accounting, Load Sheet, invoice listing, and invoice generation are implemented and described in [flows](../flows/README.md).

## Dependencies

```mermaid
classDiagram
  class ProductsRouter {
    PUT /products/:id
  }
  class UpdateProductUseCase {
    +run(dto) Result~ProductPrimitives~
  }
  class Product {
    +id
    +alegraId
    +name
    +wholesalePrice
    +retailPrice
    +update()
    +toPrimitives()
  }
  class ProductRepository {
    <<interface>>
    +findById()
    +save()
  }
  class ProductAlegraSyncService {
    <<interface>>
    +sync()
  }
  class TypeOrmProductRepository {
    +save()
    +upsertChannelPrice()
  }
  class InProcessProductAlegraSyncService {
    +sync()
  }
  class SyncProductItemUseCase {
    +run()
  }
  class AlegraClient {
    <<interface>>
    +updateItem()
  }
  class AlegraHttpClient {
    +updateItem()
  }
  class ProductEntity
  class ProductPriceEntity

  ProductsRouter --> UpdateProductUseCase
  UpdateProductUseCase --> ProductRepository
  UpdateProductUseCase --> ProductAlegraSyncService
  UpdateProductUseCase --> Product
  TypeOrmProductRepository ..|> ProductRepository
  TypeOrmProductRepository --> ProductEntity
  TypeOrmProductRepository --> ProductPriceEntity
  InProcessProductAlegraSyncService ..|> ProductAlegraSyncService
  InProcessProductAlegraSyncService --> SyncProductItemUseCase
  SyncProductItemUseCase --> AlegraClient
  AlegraHttpClient ..|> AlegraClient
```

## Sequence

```mermaid
sequenceDiagram
  actor Client
  participant Router as ProductsRouter
  participant UC as UpdateProductUseCase
  participant Repo as ProductRepository
  participant Domain as Product
  participant Sync as ProductAlegraSyncService
  participant AlegraUC as SyncProductItemUseCase
  participant Http as AlegraHttpClient
  participant DB as PostgreSQL
  participant Alegra as Alegra API

  Client->>Router: PUT /products/:id {name, wholesalePrice, retailPrice}
  Router->>UC: run(dto)
  UC->>Repo: findById(id)
  Repo->>DB: SELECT products + prices
  Repo-->>UC: Product or null
  alt not found
    UC-->>Router: Result.fail(ProductNotFoundError)
  else ok
    UC->>Domain: update(name, prices)
    UC->>Repo: save(updated)
    Repo->>DB: UPSERT products + product_prices
    UC->>Sync: sync(alegraId, name, prices)
    Sync->>AlegraUC: run(...)
    AlegraUC->>Http: updateItem(alegraId, {name, price[]})
    Http->>Alegra: PUT /items/{id}
    alt Alegra OK
      UC-->>Router: Result.ok(primitives)
      Router-->>Client: 200 { success, data }
    else persist or Alegra fail
      UC-->>Router: Result.fail
      Router-->>Client: 400 or 500
    end
  end
```

`UpdateProduct` accepts `name`, `wholesalePrice`, and/or `retailPrice` only. It does not change cost, brand, units, pack, or `alegraId`.

Ruta sale confirmation and invoice-number allocation are implemented and described in [flows](../flows/README.md). Invoice listing and invoice document generation are implemented. The UI prints those documents with the Windows print dialog. This API has no printer adapter.

## Load Sheet generation

**Sources:** `GenerateLoadSheetUseCase`, `LoadSheet.compose`, sale, catalog, and company-profile adapters.

`GET /load-sheets?deliveryDate=` calls `GenerateLoadSheetUseCase`. The use case reads confirmed Ruta sales for that delivery date and Catalog display fields through fulfillment outbound ports. It does not import `Sale` or `Product` into the fulfillment domain, and it does not write to Sales tables.

`LoadSheet.compose` groups contributions by `productId`, sums quantity, total price, and profit, and fills brand and name from the Catalog display.

## Invoice listing

**Sources:** `ListInvoicesUseCase`, `InvoiceQueryAdapter`.

`GET /invoices?deliveryDate=` calls `ListInvoicesUseCase`. The adapter keeps `CONFIRMED` and `VOIDED` sales that already have an invoice number. It does not write to Sales tables and does not render an invoice document.

## Invoice document

**Sources:** `GenerateInvoiceUseCase`, `InvoiceDocument.compose`, `InvoiceSaleAdapter`, `InvoiceCustomerAdapter`, `EnvCompanyProfileAdapter`.

`GET /invoices/:saleId` calls `GenerateInvoiceUseCase`. The use case loads a sale projection, a customer projection, and the company profile. `InvoiceDocument.compose` copies each sale line `itemName` into the product column and keeps the existing invoice number. The fulfillment domain does not import `Sale` or `Customer`, and the use case does not save the sale.

## Counter sale and closing cash

**Sources:** `RecordCounterSaleUseCase`, `lineTotalCents`, `assertPayments`, `ReviewBusinessDaysUseCase`, `RecordClosingCashUseCase`, `RecordClosingTillUseCase`, `ClosingCash`.

`POST /counter-sales` stores one `CONFIRMED` counter sale with lines and payments. Line totals use `lineTotalCents`. Payments must add up to that total. `POST /business-days/review` creates one `CounterClosing` with `cashTracked: true` and marks the selected days `REVIEWED`. `POST /accounting/closings/:id/cash` inserts or, for the latest closing, updates one `closing_cash` row. Opening is the previous till balance when stored. Difference is `opening + cash sold − expenses − saved − counted`. `POST /accounting/closings/:id/till` stores `till_balance` on the closing.
