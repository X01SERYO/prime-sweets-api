# C4 Level 3 — Components (current)

**Sources:** `src/contexts/`, `src/apps/`, `src/shared/`.

Top-level modules are the bounded contexts `identity`, `catalog`, `customers`, `sales`, `accounting`, `fulfillment-output`, `purchasing`, and `alegra`. They use `application/ports` and `adapters/`. There is no `sales-day` context and no `retail-sales` context. Alegra's HTTP client lives in `adapters/outbound/http/`.

## Diagram

```mermaid
C4Component
title HTTP API — Components (current)

Container_Boundary(api, "Prime Sweets Core API") {
  Component(http, "HTTP inbound", "Express routers + httpResponse + validateRequest", "/brands, /products, /customers, /sales, /counter-sales, /business-days, /counter-expenses, /accounting, /suppliers, /purchase-orders, /load-sheets, /invoices. Maps Result to JSON")
  Component(di, "Composition root", "TypeScript DI modules", "persistence.di, identity.di, catalog.di, customer.di, sales.di, accounting.di, purchasing.di, fulfillmentOutput.di, alegra.di")

  Component(salesApp, "Sales application", "Ruta and counter use cases", "Create/Add/Update/Remove/Confirm/Void/Get/List, counter sales, business days, expenses")
  Component(salesDom, "Sales domain", "Sale aggregate, sale lines, payments, business day, expense", "Financial calculations, invoice numbering, line rounding")
  Component(salesInf, "Sales persistence", "TypeOrmSaleRepository + TypeOrmInvoiceNumberAllocator", "Atomicity & sequence")

  Component(accountingApp, "Accounting application", "GetRouteAccounting, GetCounterAccounting, RecordClosingCash, RecordClosingTill", "Range reads, cash record, till balance")
  Component(accountingDom, "Accounting domain", "ClosingCash", "Error and cash balance")

  Component(fulfillmentApp, "Fulfillment application", "GenerateLoadSheet, ListInvoices, GenerateInvoice", "Load Sheet, invoice list, invoice document")
  Component(fulfillmentDom, "Fulfillment domain", "LoadSheet, InvoiceDocument", "Group by productId; render invoice from itemName")
  Component(fulfillmentInf, "Fulfillment queries", "Sale, customer, catalog, and company-profile adapters", "Read-only cross-context ports")

  Component(identityApp, "Identity", "Login and logout", "Bearer session")

  Component(customersApp, "Customers application", "Customer use cases", "Create/Get/Search/Update")
  Component(customersDom, "Customers domain", "Customer entity, errors", "Customer model")
  Component(customersInf, "Customers persistence", "TypeOrmCustomerRepository + CustomerEntity", "Maps domain ↔ ORM")

  Component(productsApp, "Products application", "Brand/Product CRUD use cases", "Create/List/Get/Update/Delete")
  Component(productsDom, "Products domain", "Product, Brand, repositories, errors", "Local catalog model")
  Component(productsInf, "Products persistence", "TypeOrmProduct/BrandRepository", "Maps domain ↔ ORM")

  Component(alegraApp, "Alegra application", "SyncProductItemUseCase", "Builds price-list payload")
  Component(alegraPort, "ProductAlegraSyncService", "Port in products.domain", "Products does not import Alegra HTTP")
  Component(alegraInf, "Alegra infrastructure", "InProcessProductAlegraSync + AlegraHttpClient", "Outbound HTTP adapter")

  Component(shared, "Shared technical types", "Result, DomainError, TypeORM DataSource", "Cross-cutting utilities")
}

System_Ext(alegraExt, "Alegra")
ContainerDb(postgres, "PostgreSQL")

Rel(http, productsApp, "Invokes use cases")
Rel(productsApp, productsDom, "Creates/updates aggregates")
Rel(productsApp, productsInf, "via ProductRepository / BrandRepository")
Rel(productsInf, postgres, "SQL")
Rel(productsApp, alegraPort, "UpdateProduct.sync()")
Rel(alegraPort, alegraInf, "in-process implementation")
Rel(alegraInf, alegraApp, "delegates SyncProductItem")
Rel(alegraApp, alegraExt, "PUT /items")
Rel(di, http, "Resolves use cases")
Rel(di, productsApp, "Wires repositories and sync")
Rel(http, fulfillmentApp, "GET /load-sheets and GET /invoices by deliveryDate")
Rel(fulfillmentApp, fulfillmentDom, "LoadSheet.compose")
Rel(fulfillmentApp, fulfillmentInf, "via outbound query ports")
Rel(fulfillmentInf, salesInf, "SaleRepository.list confirmed")
Rel(fulfillmentInf, productsInf, "product and brand display")
Rel(http, shared, "httpResponse(Result)")
Rel(productsApp, shared, "Result")
```

## Folder map

```text
src/
  main.ts
  apps/
    api/                           inbound HTTP
    controllers/httpResponse.ts
    dependency-injection/          *.di.ts composition modules
      acl/                         adapters that read another context
  contexts/
    identity/                      login, logout, session
    catalog/
    customers/
    sales/                         Ruta sales, counter sales, business days, expenses
    accounting/                    Ruta and counter accounting, closing cash
    purchasing/                    suppliers, supplier products, purchase orders, stock
    fulfillment-output/            Load Sheet and invoice document by delivery date; no persistence
    alegra/                        outbound HTTP client and item sync
  shared/
    application/result/
    domain/errors/
    infrastructure/config/         loadAppConfig
    infrastructure/persistence/typeorm/
```

## HTTP API

| Method | Path | Use case |
|---|---|---|
| GET/POST | `/brands` | List / Create Brand |
| GET/PUT/DELETE | `/brands/:id` | Get / Update / Delete Brand |
| POST | `/auth/login` | Start a session |
| GET | `/auth/session` | Read the current session |
| POST | `/auth/logout` | End the session |
| GET/POST | `/products` | Page / Create Product. `page`, `pageSize`, and `q` page the catalog |
| GET | `/products/search` | Search Products |
| GET/PUT/DELETE | `/products/:id` | Get / Update / Delete Product |
| GET/POST | `/customers` | List / Search / Create Customer |
| GET | `/customers/search` | Search Customers |
| GET/PUT | `/customers/:id` | Get / Update Customer |
| GET/POST | `/sales` | List by delivery date / Create Draft Sale |
| GET | `/sales/:id` | Get Sale details |
| PATCH | `/sales/:id/delivery-date` | Move a draft, or void and reissue a confirmed sale |
| POST | `/sales/:id/items` | Add item to Sale |
| PUT | `/sales/:id/items/:itemId/quantity` | Update item quantity |
| PUT | `/sales/:id/items/:itemId/name` | Update the draft line name |
| DELETE | `/sales/:id/items/:itemId` | Remove item from Sale |
| POST | `/sales/:id/confirm` | Confirm Sale and allocate Invoice Number |
| POST | `/sales/:id/void` | Void a confirmed Sale |
| GET | `/payment-methods` | List active payment methods |
| POST | `/counter-sales` | Record one counter sale with lines and payments |
| POST | `/counter-sales/items` | Add a cash counter item |
| PATCH | `/counter-sales/items/:productId` | Set a counter item quantity |
| DELETE | `/counter-sales/items/:productId` | Remove a counter product line |
| GET | `/business-days` | List days by status |
| GET | `/business-days/today` | Today's business day |
| GET | `/business-days/:date` | One business day |
| POST | `/business-days/review` | Close the selected days |
| GET/POST | `/counter-expenses` | List / create an expense |
| PATCH/DELETE | `/counter-expenses/:id` | Edit / delete an expense |
| GET | `/accounting/route` | Ruta accounting for a range |
| GET | `/accounting/counter` | Counter accounting for a range |
| POST | `/accounting/closings/:id/cash` | Record or correct closing cash |
| POST | `/accounting/closings/:id/till` | Record the closing till balance |
| GET/POST | `/suppliers` | List / create supplier |
| GET/PATCH | `/suppliers/:id` | Get / rename supplier |
| PUT | `/suppliers/:id/products` | Replace linked products |
| GET/POST | `/purchase-orders` | List / create purchase order |
| GET/PATCH | `/purchase-orders/:id` | Get / edit the latest order |
| GET | `/load-sheets?deliveryDate=` | Load Sheet for that delivery date |
| GET | `/invoices?deliveryDate=` | List invoices for that delivery date |
| GET | `/invoices/:saleId` | Generate the invoice document for a confirmed or voided Sale |

`httpResponse` maps `Result`: 200/201 success, 404 `NotFoundError`, 401 `UnauthorizedError`, 409 for a closed day, an already reviewed day, or a cash conflict, 422 for payment, quantity, and expense validation, 400 for other `DomainError`, 500 otherwise.

`CreateProduct` and `DeleteProduct` do not call Alegra. `CreateProduct` requires `alegraId` and treats it as already existing in Alegra.

`GET /load-sheets?deliveryDate=` reads confirmed Ruta sales for that delivery date. It does not persist a Load Sheet and does not write Sales tables.

`GET /invoices?deliveryDate=` reads allocated invoice numbers for that delivery date. It does not write Sales tables.

`GET /invoices/:saleId` renders a confirmed or voided sale into an invoice document. It does not write Sales tables and does not allocate an invoice number. The UI prints that document with the Windows print dialog. This API has no printer adapter.

There is no `/sales-days` route and no `/retail-days` route. Alegra uses `application/ports/outbound` and `adapters/outbound/http`.
