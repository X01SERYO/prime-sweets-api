import { MigrationInterface, QueryRunner } from 'typeorm';

export class PurchaseOrderLines1760000000034 implements MigrationInterface {
  name = 'PurchaseOrderLines1760000000034';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "purchase_order_lines" (
        "id" uuid NOT NULL,
        "purchase_order_id" uuid NOT NULL,
        "product_id" uuid NOT NULL,
        "item_name" character varying(255) NOT NULL,
        "quantity" integer NOT NULL,
        "unit_cost" numeric(12,2),
        CONSTRAINT "PK_purchase_order_lines" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_purchase_order_lines_quantity" CHECK ("quantity" > 0),
        CONSTRAINT "FK_purchase_order_lines_order" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_purchase_order_lines_product" FOREIGN KEY ("product_id") REFERENCES "products"("id")
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_purchase_order_lines_order" ON "purchase_order_lines" ("purchase_order_id")`);
    await queryRunner.query(`
      INSERT INTO "purchase_order_lines" ("id", "purchase_order_id", "product_id", "item_name", "quantity", "unit_cost")
      SELECT gen_random_uuid(),
             purchase.id,
             (line->>'productId')::uuid,
             line->>'itemName',
             (line->>'quantity')::integer,
             NULLIF(line->>'unitCost', '')::numeric
      FROM "purchase_orders" AS purchase
      CROSS JOIN LATERAL jsonb_array_elements(purchase.lines) AS line
      WHERE purchase.lines IS NOT NULL
    `);
    await queryRunner.query(`
      DO $$
      DECLARE
        expected int;
        copied int;
      BEGIN
        SELECT COALESCE(SUM(jsonb_array_length(lines)), 0) INTO expected
        FROM purchase_orders
        WHERE lines IS NOT NULL;
        SELECT COUNT(*) INTO copied FROM purchase_order_lines;
        IF expected <> copied THEN
          RAISE EXCEPTION 'PurchaseOrderLines: copied % lines, expected %', copied, expected;
        END IF;
      END $$;
    `);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_purchase_orders_open_lines"`);
    await queryRunner.query(`ALTER TABLE "purchase_orders" DROP COLUMN "lines"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "purchase_orders" ADD "lines" jsonb`);
    await queryRunner.query(`
      UPDATE "purchase_orders" AS purchase
      SET "lines" = copied.lines
      FROM (
        SELECT line.purchase_order_id,
               jsonb_agg(
                 jsonb_build_object(
                   'productId', line.product_id,
                   'productCode', COALESCE(product.code, ''),
                   'brandName', COALESCE(brand.name, ''),
                   'catalogName', COALESCE(product.name, line.item_name),
                   'itemName', line.item_name,
                   'unitCost', line.unit_cost,
                   'quantity', line.quantity
                 )
                 ORDER BY line.item_name
               ) AS lines
        FROM purchase_order_lines line
        JOIN products product ON product.id = line.product_id
        LEFT JOIN brands brand ON brand.id = product.brand_id
        GROUP BY line.purchase_order_id
      ) AS copied
      WHERE copied.purchase_order_id = purchase.id
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_purchase_orders_open_lines"
      ON "purchase_orders" ("supplier_id")
      WHERE "lines" IS NOT NULL
    `);
    await queryRunner.query(`DROP TABLE "purchase_order_lines"`);
  }
}
