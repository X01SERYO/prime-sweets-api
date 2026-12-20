import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('purchase_order_stock')
export class PurchaseOrderStockEntity {
  @PrimaryColumn({ type: 'uuid', name: 'purchase_order_id' })
  purchaseOrderId!: string;

  @PrimaryColumn({ type: 'uuid', name: 'product_id' })
  productId!: string;

  @PrimaryColumn({ type: 'varchar', length: 255, name: 'item_name' })
  itemName!: string;

  @Column({ type: 'int' })
  quantity!: number;
}
