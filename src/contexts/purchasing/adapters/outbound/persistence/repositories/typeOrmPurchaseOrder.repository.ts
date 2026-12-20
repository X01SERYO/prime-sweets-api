import { randomUUID } from 'crypto';
import { DataSource, EntityManager } from 'typeorm';
import {
  PurchaseOrderHeader,
  PurchaseOrderRepository
} from '@/contexts/purchasing/application/ports/outbound/purchaseOrder.repository';
import { PurchaseOrder, PurchaseOrderLine } from '@/contexts/purchasing/domain/entities/purchaseOrder';
import { Supplier } from '@/contexts/purchasing/domain/entities/supplier';
import { PurchaseOrderEntity } from '@/contexts/purchasing/adapters/outbound/persistence/purchaseOrder.entity';
import { PurchaseOrderLineEntity } from '@/contexts/purchasing/adapters/outbound/persistence/purchaseOrderLine.entity';
import { PurchaseOrderMapper } from '@/contexts/purchasing/adapters/outbound/persistence/purchaseOrder.mapper';
import { SupplierEntity } from '@/contexts/purchasing/adapters/outbound/persistence/supplier.entity';
import { replaceSupplierProducts } from '@/contexts/purchasing/adapters/outbound/persistence/replaceSupplierProducts';

export class TypeOrmPurchaseOrderRepository implements PurchaseOrderRepository {
  constructor(private readonly dataSource: DataSource) {}

  async save(order: PurchaseOrder, supplier: Supplier): Promise<void> {
    await this.dataSource.transaction(async manager => {
      await manager.query(
        `
        DELETE FROM purchase_order_lines
        WHERE purchase_order_id IN (
          SELECT id FROM purchase_orders WHERE supplier_id = $1
        )
        `,
        [order.supplierId]
      );
      await manager.getRepository(PurchaseOrderEntity).insert(PurchaseOrderMapper.toEntity(order));
      await this.insertLines(manager, order);
      await replaceSupplierProducts(manager, supplier);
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
      await replaceSupplierProducts(manager, supplier);
    });
  }

  async findById(id: string): Promise<PurchaseOrder | null> {
    const entity = await this.dataSource.getRepository(PurchaseOrderEntity).findOne({ where: { id } });
    if (!entity) {
      return null;
    }
    const lines = await this.loadLines(this.dataSource.manager, id);
    return PurchaseOrderMapper.toDomain(entity, lines);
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
    const openIds = await this.openOrderIds(entities.map(entity => entity.id));
    return {
      total,
      items: entities.map(entity => ({
        id: entity.id,
        supplierId: entity.supplierId,
        supplierName,
        createdAt: entity.createdAt,
        lineCount: entity.lineCount,
        totalCost: Number(entity.totalCost),
        hasLines: openIds.has(entity.id)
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

  private async openOrderIds(orderIds: string[]): Promise<Set<string>> {
    if (orderIds.length === 0) {
      return new Set();
    }
    const rows = await this.dataSource.query(
      `SELECT DISTINCT purchase_order_id AS id FROM purchase_order_lines WHERE purchase_order_id = ANY($1::uuid[])`,
      [orderIds]
    ) as Array<{ id: string }>;
    return new Set(rows.map(row => row.id));
  }
}
