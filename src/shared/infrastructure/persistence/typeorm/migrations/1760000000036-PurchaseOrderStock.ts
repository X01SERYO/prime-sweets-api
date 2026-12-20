import { MigrationInterface, QueryRunner } from 'typeorm';

export class PurchaseOrderStock1760000000036 implements MigrationInterface {
  name = 'PurchaseOrderStock1760000000036';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "purchase_order_stock" (
        "purchase_order_id" uuid NOT NULL,
        "product_id" uuid NOT NULL,
        "item_name" character varying(255) NOT NULL,
        "quantity" integer NOT NULL,
        CONSTRAINT "PK_purchase_order_stock" PRIMARY KEY ("purchase_order_id", "product_id", "item_name"),
        CONSTRAINT "CHK_purchase_order_stock_quantity" CHECK ("quantity" >= 0),
        CONSTRAINT "FK_purchase_order_stock_order" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_purchase_order_stock_product" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "purchase_order_stock"`);
  }
}
