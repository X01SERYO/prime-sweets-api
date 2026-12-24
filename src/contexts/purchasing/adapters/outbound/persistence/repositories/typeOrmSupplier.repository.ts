import { DataSource } from 'typeorm';
import {
  SupplierRepository,
  SupplierListItem
} from '@/contexts/purchasing/application/ports/outbound/supplier.repository';
import { Supplier } from '@/contexts/purchasing/domain/entities/supplier';
import { SupplierNameTakenError } from '@/contexts/purchasing/domain/errors/supplierNameTaken.error';
import { SupplierEntity } from '@/contexts/purchasing/adapters/outbound/persistence/supplier.entity';
import { SupplierProductEntity } from '@/contexts/purchasing/adapters/outbound/persistence/supplierProduct.entity';
import { SupplierMapper } from '@/contexts/purchasing/adapters/outbound/persistence/supplier.mapper';
import { replaceSupplierProducts } from '@/contexts/purchasing/adapters/outbound/persistence/replaceSupplierProducts';
import {
  LatestOrderLine,
  withLatestOrderHints
} from '@/contexts/purchasing/adapters/outbound/persistence/latestOrderHints';

export class TypeOrmSupplierRepository implements SupplierRepository {
  constructor(private readonly dataSource: DataSource) {}

  async list(): Promise<SupplierListItem[]> {
    const rows = await this.dataSource
      .getRepository(SupplierEntity)
      .createQueryBuilder('supplier')
      .leftJoin(SupplierProductEntity, 'product', 'product.supplierId = supplier.id')
      .leftJoin(
        qb =>
          qb
            .from('purchase_orders', 'purchase')
            .select('purchase.supplier_id', 'supplier_id')
            .addSelect('MAX(purchase.created_at)', 'latest_order_at')
            .where('EXISTS (SELECT 1 FROM purchase_order_lines line WHERE line.purchase_order_id = purchase.id)')
            .groupBy('purchase.supplier_id'),
        'latest',
        'latest.supplier_id = supplier.id'
      )
      .select('supplier.id', 'id')
      .addSelect('supplier.name', 'name')
      .addSelect('COUNT(product.productId)', 'productCount')
      .groupBy('supplier.id')
      .addGroupBy('supplier.name')
      .orderBy('MAX(latest.latest_order_at)', 'DESC', 'NULLS LAST')
      .addOrderBy('supplier.name', 'ASC')
      .getRawMany<{ id: string; name: string; productCount: string }>();

    const openOrders = await this.dataSource.query(
      `
      SELECT DISTINCT ON (purchase.supplier_id) purchase.id, purchase.supplier_id AS "supplierId"
      FROM purchase_orders purchase
      WHERE EXISTS (
        SELECT 1 FROM purchase_order_lines line WHERE line.purchase_order_id = purchase.id
      )
      ORDER BY purchase.supplier_id, purchase.created_at DESC
      `
    ) as Array<{ id: string; supplierId: string }>;
    const latestBySupplier = new Map(openOrders.map(order => [order.supplierId, order.id]));

    return rows.map(row => ({
      id: row.id,
      name: row.name.toLocaleUpperCase('es-CO'),
      productCount: Number(row.productCount),
      latestOrderId: latestBySupplier.get(row.id) ?? null
    }));
  }

  async findByName(name: string): Promise<Supplier | null> {
    const entity = await this.dataSource
      .getRepository(SupplierEntity)
      .createQueryBuilder('supplier')
      .where('UPPER(TRIM(supplier.name)) = :name', { name: name.trim().toLocaleUpperCase('es-CO') })
      .getOne();
    if (!entity) {
      return null;
    }
    return Supplier.rehydrate({ id: entity.id, name: entity.name, products: [] });
  }

  async findById(id: string): Promise<Supplier | null> {
    const entity = await this.dataSource.getRepository(SupplierEntity).findOne({ where: { id } });
    if (!entity) {
      return null;
    }
    const products = await this.dataSource.getRepository(SupplierProductEntity).find({ where: { supplierId: id } });
    const supplier = SupplierMapper.toDomain(entity, products);
    const detailed = await this.detailedOrderIds(id);
    const previousLines = detailed[1] ? await this.linesOf(detailed[1]) : null;
    return withLatestOrderHints(supplier, detailed[0] ? await this.linesOf(detailed[0]) : [], previousLines);
  }

  private async detailedOrderIds(supplierId: string): Promise<string[]> {
    const rows = await this.dataSource.query(
      `
      SELECT purchase.id
      FROM purchase_orders purchase
      WHERE purchase.supplier_id = $1
        AND EXISTS (
          SELECT 1 FROM purchase_order_lines line WHERE line.purchase_order_id = purchase.id
        )
      ORDER BY purchase.created_at DESC, purchase.id DESC
      LIMIT 2
      `,
      [supplierId]
    ) as Array<{ id: string }>;
    return rows.map(row => row.id);
  }

  private async linesOf(orderId: string): Promise<LatestOrderLine[]> {
    const rows = await this.dataSource.query(
      `
      SELECT line.product_id AS "productId",
             line.item_name AS "itemName",
             line.quantity AS quantity,
             line.unit_cost AS "unitCost"
      FROM purchase_order_lines line
      WHERE line.purchase_order_id = $1
      `,
      [orderId]
    ) as Array<{ productId: string; itemName: string; quantity: number; unitCost: string | number | null }>;
    return rows.map(row => ({
      productId: row.productId,
      itemName: row.itemName,
      quantity: Number(row.quantity),
      unitCost: row.unitCost == null ? null : Number(row.unitCost)
    }));
  }

  async save(supplier: Supplier): Promise<void> {
    const entity = SupplierMapper.toEntity(supplier);
    try {
      await this.dataSource.transaction(async manager => {
        await manager.getRepository(SupplierEntity).save(entity);
        await replaceSupplierProducts(manager, supplier);
      });
    } catch (error) {
      if (isUniqueNameViolation(error)) {
        throw new SupplierNameTakenError(supplier.name);
      }
      throw error;
    }
  }
}

function isUniqueNameViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const code = 'code' in error ? String(error.code) : '';
  const driverCode =
    'driverError' in error && error.driverError && typeof error.driverError === 'object' && 'code' in error.driverError
      ? String(error.driverError.code)
      : '';
  return code === '23505' || driverCode === '23505';
}
