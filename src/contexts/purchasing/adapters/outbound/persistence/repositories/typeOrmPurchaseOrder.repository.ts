import { randomUUID } from 'crypto';
import { DataSource, EntityManager } from 'typeorm';
import {
  PurchaseOrderHeader,
  PurchaseOrderRepository
} from '@/contexts/purchasing/application/ports/outbound/purchaseOrder.repository';
import { SupplierStockHint } from '@/contexts/purchasing/application/supplierStock';
import { PurchaseOrder, PurchaseOrderLine, PurchaseOrderStock } from '@/contexts/purchasing/domain/entities/purchaseOrder';
import { Supplier } from '@/contexts/purchasing/domain/entities/supplier';
import { PurchaseOrderEntity } from '@/contexts/purchasing/adapters/outbound/persistence/purchaseOrder.entity';
import { PurchaseOrderLineEntity } from '@/contexts/purchasing/adapters/outbound/persistence/purchaseOrderLine.entity';
import { PurchaseOrderStockEntity } from '@/contexts/purchasing/adapters/outbound/persistence/purchaseOrderStock.entity';
import { PurchaseOrderMapper } from '@/contexts/purchasing/adapters/outbound/persistence/purchaseOrder.mapper';
import { SupplierEntity } from '@/contexts/purchasing/adapters/outbound/persistence/supplier.entity';
import { replaceSupplierProducts } from '@/contexts/purchasing/adapters/outbound/persistence/replaceSupplierProducts';

export class TypeOrmPurchaseOrderRepository implements PurchaseOrderRepository {
  constructor(private readonly dataSource: DataSource) {}

  async save(order: PurchaseOrder, supplier: Supplier): Promise<void> {
    await this.dataSource.transaction(async manager => {
      await manager.getRepository(PurchaseOrderEntity).insert(PurchaseOrderMapper.toEntity(order));
      await this.insertLines(manager, order);
      await this.replaceStock(manager, order);
      await replaceSupplierProducts(manager, supplier);
      await this.compactOlderOrders(manager, order.supplierId);
    });
  }

  async update(order: PurchaseOrder, supplier: Supplier): Promise<void> {
    await this.dataSource.transaction(async manager => {
      await manager.getRepository(PurchaseOrderEntity).update(order.id, {
        lineCount: order.lineCount,
        totalCost: order.totalCost
      });
      await manager.getRepository(PurchaseOrderLineEntity).delete({ purchaseOrderId: order.id });
      await this.insertLines(manager, order);
      await this.replaceStock(manager, order);
      await replaceSupplierProducts(manager, supplier);
    });
  }

  async findById(id: string): Promise<PurchaseOrder | null> {
    const entity = await this.dataSource.getRepository(PurchaseOrderEntity).findOne({ where: { id } });
    if (!entity) {
      return null;
    }
    const latest = await this.isLatestOrder(entity.supplierId, entity.id);
    const lines = latest ? await this.loadLines(this.dataSource.manager, id) : null;
    const stock = latest ? await this.loadStock(this.dataSource.manager, id) : [];
    return PurchaseOrderMapper.toDomain(entity, lines, stock);
  }

  async stockHints(supplierId: string): Promise<SupplierStockHint[]> {
    const orders = await this.dataSource.query(
      `
      SELECT id
      FROM purchase_orders
      WHERE supplier_id = $1
      ORDER BY created_at DESC, id DESC
      LIMIT 2
      `,
      [supplierId]
    ) as Array<{ id: string }>;
    const latestId = orders[0]?.id;
    const previousId = orders[1]?.id;
    if (!latestId) {
      return [];
    }
    const rows = await this.dataSource.query(
      `
      SELECT purchase_order_id AS "orderId", product_id AS "productId", item_name AS "itemName", quantity
      FROM purchase_order_stock
      WHERE purchase_order_id = ANY($1::uuid[])
      `,
      [[latestId, previousId].filter(Boolean)]
    ) as Array<{ orderId: string; productId: string; itemName: string; quantity: number }>;

    const hints = new Map<string, SupplierStockHint>();
    for (const row of rows) {
      const key = `${row.productId}:${row.itemName.toLocaleLowerCase('es-CO')}`;
      const current = hints.get(key) ?? {
        productId: row.productId,
        itemName: row.itemName,
        lastStockQuantity: null,
        previousStockQuantity: null
      };
      if (row.orderId === latestId) {
        current.lastStockQuantity = Number(row.quantity);
        current.itemName = row.itemName;
      }
      if (row.orderId === previousId) {
        current.previousStockQuantity = Number(row.quantity);
      }
      hints.set(key, current);
    }
    return [...hints.values()];
  }

  async list(
    supplierId: string,
    page: number,
    pageSize: number
  ): Promise<{ items: PurchaseOrderHeader[]; total: number }> {
    const [entities, total] = await this.dataSource.getRepository(PurchaseOrderEntity).findAndCount({
      where: { supplierId },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize
    });
    const supplier = await this.dataSource.getRepository(SupplierEntity).findOne({ where: { id: supplierId } });
    const supplierName = supplier?.name.toLocaleUpperCase('es-CO') ?? '';
    const latestId = await this.latestOrderId(supplierId);
    return {
      total,
      items: entities.map(entity => ({
        id: entity.id,
        supplierId: entity.supplierId,
        supplierName,
        createdAt: entity.createdAt,
        lineCount: entity.lineCount,
        totalCost: Number(entity.totalCost),
        hasLines: entity.id === latestId
      }))
    };
  }

  private async insertLines(manager: EntityManager, order: PurchaseOrder): Promise<void> {
    if (!order.hasLines) {
      return;
    }
    await manager.getRepository(PurchaseOrderLineEntity).insert(
      order.lines.map(line => ({
        id: randomUUID(),
        purchaseOrderId: order.id,
        productId: line.productId,
        itemName: line.itemName,
        quantity: line.quantity,
        unitCost: line.unitCost
      }))
    );
  }

  private async replaceStock(manager: EntityManager, order: PurchaseOrder): Promise<void> {
    await manager.getRepository(PurchaseOrderStockEntity).delete({ purchaseOrderId: order.id });
    if (order.stock.length === 0) {
      return;
    }
    await manager.getRepository(PurchaseOrderStockEntity).insert(
      order.stock.map(entry => ({
        purchaseOrderId: order.id,
        productId: entry.productId,
        itemName: entry.itemName,
        quantity: entry.quantity
      }))
    );
  }

  private async loadStock(manager: EntityManager, orderId: string): Promise<PurchaseOrderStock[]> {
    const rows = await manager.query(
      `
      SELECT stock.product_id AS "productId",
             COALESCE(product.code, '') AS "productCode",
             COALESCE(brand.name, '') AS "brandName",
             COALESCE(product.name, stock.item_name) AS "productName",
             stock.item_name AS "itemName",
             stock.quantity AS quantity
      FROM purchase_order_stock stock
      JOIN products product ON product.id = stock.product_id
      LEFT JOIN brands brand ON brand.id = product.brand_id
      WHERE stock.purchase_order_id = $1
      ORDER BY stock.item_name
      `,
      [orderId]
    ) as Array<PurchaseOrderStock>;
    return rows.map(row => ({
      productId: row.productId,
      productCode: row.productCode,
      brandName: row.brandName,
      productName: row.productName,
      itemName: row.itemName,
      quantity: Number(row.quantity)
    }));
  }

  private async loadLines(manager: EntityManager, orderId: string): Promise<PurchaseOrderLine[] | null> {
    const rows = await manager.query(
      `
      SELECT line.product_id AS "productId",
             COALESCE(product.code, '') AS "productCode",
             COALESCE(brand.name, '') AS "brandName",
             COALESCE(product.name, line.item_name) AS "catalogName",
             line.item_name AS "itemName",
             line.unit_cost AS "unitCost",
             line.quantity AS quantity
      FROM purchase_order_lines line
      JOIN products product ON product.id = line.product_id
      LEFT JOIN brands brand ON brand.id = product.brand_id
      WHERE line.purchase_order_id = $1
      ORDER BY line.item_name
      `,
      [orderId]
    ) as Array<PurchaseOrderLine & { unitCost: string | number | null }>;
    if (rows.length === 0) {
      return null;
    }
    return rows.map(row => ({
      productId: row.productId,
      productCode: row.productCode,
      brandName: row.brandName,
      catalogName: row.catalogName,
      itemName: row.itemName,
      unitCost: row.unitCost == null ? 0 : Number(row.unitCost),
      quantity: Number(row.quantity)
    }));
  }

  private async compactOlderOrders(manager: EntityManager, supplierId: string): Promise<void> {
    const kept = await manager.query(
      `
      SELECT id
      FROM purchase_orders
      WHERE supplier_id = $1
      ORDER BY created_at DESC, id DESC
      LIMIT 3
      `,
      [supplierId]
    ) as Array<{ id: string }>;
    const keptIds = kept.map(row => row.id);
    await manager.query(
      `
      DELETE FROM purchase_order_lines
      WHERE purchase_order_id IN (
        SELECT id FROM purchase_orders WHERE supplier_id = $1
      )
        AND NOT (purchase_order_id = ANY($2::uuid[]))
      `,
      [supplierId, keptIds]
    );
    await manager.query(
      `
      DELETE FROM purchase_order_stock
      WHERE purchase_order_id IN (
        SELECT id FROM purchase_orders WHERE supplier_id = $1
      )
        AND NOT (purchase_order_id = ANY($2::uuid[]))
      `,
      [supplierId, keptIds]
    );
  }

  private async isLatestOrder(supplierId: string, orderId: string): Promise<boolean> {
    return (await this.latestOrderId(supplierId)) === orderId;
  }

  private async latestOrderId(supplierId: string): Promise<string | null> {
    const rows = await this.dataSource.query(
      `
      SELECT id
      FROM purchase_orders
      WHERE supplier_id = $1
      ORDER BY created_at DESC, id DESC
      LIMIT 1
      `,
      [supplierId]
    ) as Array<{ id: string }>;
    return rows[0]?.id ?? null;
  }
}
