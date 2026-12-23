import { DataSource, Repository } from 'typeorm';
import { Sale } from '@/contexts/sales/domain/entities/sale';
import { ListSalesFilters, SaleRepository } from '@/contexts/sales/application/ports/outbound/sale.repository';
import { SaleBatch } from '@/contexts/sales/application/ports/outbound/saleBatch.port';
import { SaleEntity } from '@/contexts/sales/adapters/outbound/persistence/sale.entity';
import { InvoiceEntity } from '@/contexts/sales/adapters/outbound/persistence/invoice.entity';
import { SaleItemEntity } from '@/contexts/sales/adapters/outbound/persistence/saleItem.entity';
import { SaleMapper } from '@/contexts/sales/adapters/outbound/persistence/sale.mapper';

export class TypeOrmSaleRepository implements SaleRepository, SaleBatch {
  constructor(private readonly dataSource: DataSource) {}

  private get repository(): Repository<SaleEntity> {
    return this.dataSource.getRepository(SaleEntity);
  }

  async save(sale: Sale): Promise<void> {
    await this.saveAll([sale]);
  }

  async discard(saleId: string): Promise<void> {
    await this.repository.manager.transaction(async (manager) => {
      await manager.delete(SaleItemEntity, { saleId });
      await manager.delete(SaleEntity, { id: saleId });
    });
  }

  async saveAll(sales: Sale[]): Promise<void> {
    const prepared = sales.map(sale => {
      const entity = SaleMapper.toEntity(sale);
      const items = entity.items ?? [];
      const invoice = entity.invoice ?? null;
      delete (entity as Partial<SaleEntity>).items;
      delete (entity as Partial<SaleEntity>).invoice;
      return { saleId: sale.id, entity, items, invoice };
    });

    await this.repository.manager.transaction(async (transactionalEntityManager) => {
      for (const row of prepared) {
        await transactionalEntityManager.query(
          `INSERT INTO business_days (business_date) VALUES ($1) ON CONFLICT (business_date) DO NOTHING`,
          [row.entity.businessDate]
        );
        await transactionalEntityManager.delete(SaleItemEntity, { saleId: row.saleId });
        await transactionalEntityManager.delete(InvoiceEntity, { saleId: row.saleId });
        await transactionalEntityManager.save(SaleEntity, row.entity);
        if (row.items.length > 0) {
          await transactionalEntityManager.save(SaleItemEntity, row.items);
        }
        if (row.invoice) {
          await transactionalEntityManager.save(InvoiceEntity, row.invoice);
        }
      }
    });
  }

  async findById(id: string): Promise<Sale | null> {
    const entity = await this.repository.findOne({
      where: { id, channel: 'ROUTE' },
      relations: ['items', 'invoice'],
      order: { items: { createdAt: 'DESC' } }
    });

    if (!entity) return null;
    return SaleMapper.toDomain(entity);
  }

  async list(filters?: ListSalesFilters): Promise<Sale[]> {
    const query = this.repository
      .createQueryBuilder('sale')
      .leftJoinAndSelect('sale.items', 'item')
      .leftJoinAndSelect('sale.invoice', 'invoice');
    query.andWhere("sale.channel = 'ROUTE'");

    if (filters?.deliveryDate) {
      query.andWhere('sale.delivery_date = :deliveryDate', { deliveryDate: filters.deliveryDate });
    }

    if (filters?.customerId) {
      query.andWhere('sale.customer_id = :customerId', { customerId: filters.customerId });
    }

    if (filters?.status) {
      query.andWhere('sale.status = :status', { status: filters.status });
    }

    query.orderBy('sale.created_at', 'DESC').addOrderBy('item.created_at', 'DESC');

    const entities = await query.getMany();
    return entities.map(SaleMapper.toDomain);
  }
}
