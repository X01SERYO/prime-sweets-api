import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { SupplierEntity } from './supplier.entity';

@Entity('supplier_products')
export class SupplierProductEntity {
  @PrimaryColumn({ type: 'uuid', name: 'supplier_id' })
  supplierId!: string;

  @PrimaryColumn({ type: 'uuid', name: 'product_id' })
  productId!: string;

  @ManyToOne(() => SupplierEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'supplier_id' })
  supplier!: SupplierEntity;

  @Column({ type: 'int', name: 'previous_quantity', nullable: true })
  previousQuantity!: number | null;

  @Column({ type: 'varchar', length: 255, name: 'supplier_item_name', nullable: true })
  supplierItemName!: string | null;

  @Column({ type: 'jsonb', name: 'items', default: () => "'[]'" })
  items!: { itemName: string; lastQuantity: number | null }[];
}
