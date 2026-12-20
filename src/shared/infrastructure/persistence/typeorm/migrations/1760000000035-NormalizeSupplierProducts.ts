import { MigrationInterface, QueryRunner } from 'typeorm';

export class NormalizeSupplierProducts1760000000035 implements MigrationInterface {
  name = 'NormalizeSupplierProducts1760000000035';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "supplier_products"
      ADD "supplier_item_name" character varying(255)
    `);
    await queryRunner.query(`
      UPDATE "supplier_products"
      SET "supplier_item_name" = "last_item_name"
    `);
    await queryRunner.query(`ALTER TABLE "supplier_products" DROP COLUMN "last_quantity"`);
    await queryRunner.query(`ALTER TABLE "supplier_products" DROP COLUMN "last_unit_cost"`);
    await queryRunner.query(`ALTER TABLE "supplier_products" DROP COLUMN "last_item_name"`);
    await queryRunner.query(`
      ALTER TABLE "supplier_products"
      ADD CONSTRAINT "FK_supplier_products_product"
      FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "supplier_products" DROP CONSTRAINT "FK_supplier_products_product"`);
    await queryRunner.query(`ALTER TABLE "supplier_products" ADD "last_quantity" integer`);
    await queryRunner.query(`ALTER TABLE "supplier_products" ADD "last_unit_cost" numeric(12,2)`);
    await queryRunner.query(`ALTER TABLE "supplier_products" ADD "last_item_name" character varying(255)`);
    await queryRunner.query(`
      UPDATE "supplier_products"
      SET "last_item_name" = "supplier_item_name"
    `);
    await queryRunner.query(`
      WITH latest AS (
        SELECT DISTINCT ON (purchase.supplier_id) purchase.id, purchase.supplier_id
        FROM purchase_orders purchase
        WHERE EXISTS (
          SELECT 1 FROM purchase_order_lines line WHERE line.purchase_order_id = purchase.id
        )
        ORDER BY purchase.supplier_id, purchase.created_at DESC
      ),
      summed AS (
        SELECT latest.supplier_id,
               line.product_id,
               SUM(line.quantity)::integer AS quantity,
               MIN(line.unit_cost) AS unit_cost
        FROM latest
        JOIN purchase_order_lines line ON line.purchase_order_id = latest.id
        GROUP BY latest.supplier_id, line.product_id
      )
      UPDATE "supplier_products" AS link
      SET "last_quantity" = summed.quantity,
          "last_unit_cost" = summed.unit_cost
      FROM summed
      WHERE summed.supplier_id = link.supplier_id
        AND summed.product_id = link.product_id
    `);
    await queryRunner.query(`ALTER TABLE "supplier_products" DROP COLUMN "supplier_item_name"`);
  }
}
