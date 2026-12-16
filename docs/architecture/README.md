# C4 Architecture — current Core API

This folder is the **only** C4 description of the system. It documents the backend as implemented in this repository.

Version 1 target architecture (bounded contexts `catalog`, `customers`, `sales-day`, `sales`, `fulfillment-output`, hexagonal folder convention, modular monolith) is the decision in [ADR-001](../adrs/ADR-001.md) and the guide in [SPEC](../specs/SPEC.md). It is not duplicated here as a second C4 model.

Canonical domain terms follow the PDR (`Sale`, `Load Sheet`, `Customer`, `Catalog`, `Purchase order`). Current code contexts are `identity`, `catalog`, `customers`, `sales`, `fulfillment-output`, `purchasing`, and `alegra`. There is no `sales-day` context. A sale is keyed by delivery date.

| Level | Question | Document |
|---|---|---|
| 1 — Context | Who uses the system, and which external systems does it talk to? | [01-context.md](./01-context.md) |
| 2 — Container | Which applications, processes, and stores make it up? | [02-container.md](./02-container.md) |
| 3 — Component | Which modules sit inside the API? | [03-component.md](./03-component.md) |
| 4 — Code | How is the critical implemented flow wired? | [04-code.md](./04-code.md) |

Related: [data model](../data-model/README.md), [flows](../flows/README.md). The approved PDR-007 target (one sale model, counter payments, reference stock) is in [03-component.md](./03-component.md) under "Approved target" and is not in the code yet.

`purchasing` is a bounded context. It does not import sales, retail, customers, fulfillment, or Alegra. Catalog cost and names are read through `CatalogPurchaseProductReader`. See [ADR-005](../adrs/ADR-005.md) and [flows](../flows/README.md).
