import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { moneyTransformer } from '@/shared/infrastructure/persistence/typeorm/money.transformer';

@Entity('purchase_order_lines')
@Index('IDX_purchase_order_lines_order', ['purchaseOrderId'])
export class PurchaseOrderLineEntity {
  @PrimaryColumn({ type: 'uuid' })
  id!: string;

  @Column({ type: 'uuid', name: 'purchase_order_id' })
  purchaseOrderId!: string;

  @Column({ type: 'uuid', name: 'product_id' })
  productId!: string;

  @Column({ type: 'varchar', length: 255, name: 'item_name' })
  itemName!: string;

  @Column({ type: 'int' })
  quantity!: number;

  @Column({
    type: 'numeric',
    precision: 12,
    scale: 2,
    name: 'unit_cost',
    nullable: true,
    transformer: moneyTransformer
  })
  unitCost!: number | null;
}
