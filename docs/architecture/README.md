# C4 Architecture — current Core API

This folder is the **only** C4 description of the system. It documents the backend as implemented in this repository.

Version 1 target architecture (bounded contexts, hexagonal folder convention, modular monolith) is the decision in [ADR-001](../adrs/ADR-001.md) and the guide in [SPEC](../specs/SPEC.md). It is not duplicated here as a second C4 model.

Canonical domain terms follow the PDR (`Sale`, `Load Sheet`, `Customer`, `Catalog`, `Purchase order`). Current code contexts are `identity`, `catalog`, `customers`, `sales`, `accounting`, `fulfillment-output`, `purchasing`, and `alegra`. There is no `sales-day` context and no `retail-sales` context. A sale is keyed by business date. A Ruta sale also stores a delivery date.

| Level | Question | Document |
|---|---|---|
| 1 — Context | Who uses the system, and which external systems does it talk to? | [01-context.md](./01-context.md) |
| 2 — Container | Which applications, processes, and stores make it up? | [02-container.md](./02-container.md) |
| 3 — Component | Which modules sit inside the API? | [03-component.md](./03-component.md) |
| 4 — Code | How is the critical implemented flow wired? | [04-code.md](./04-code.md) |

Related: [data model](../data-model/README.md), [flows](../flows/README.md).

`purchasing` is a bounded context. It does not import sales, customers, fulfillment, or Alegra. Catalog cost and names are read through `CatalogPurchaseProductReader`. See [ADR-005](../adrs/ADR-005.md) and [flows](../flows/README.md).

`accounting` reads Ruta and Punto de venta and owns the cash record and till balance of each closing. Counter sales, business days, and expenses stay in `sales`.
