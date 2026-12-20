import { MigrationInterface, QueryRunner } from 'typeorm';

export class DropDerivedSaleColumns1760000000031 implements MigrationInterface {
  name = 'DropDerivedSaleColumns1760000000031';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      DECLARE
        mismatches int;
      BEGIN
        SELECT COUNT(*) INTO mismatches
        FROM sales sale
        WHERE EXISTS (SELECT 1 FROM sale_lines line WHERE line.sale_id = sale.id)
          AND (
            ROUND(sale.total_profit, 2) <> (SELECT ROUND(SUM(line.profit), 2) FROM sale_lines line WHERE line.sale_id = sale.id)
            OR ROUND(sale.total_quantity, 3) <> (SELECT ROUND(SUM(line.quantity), 3) FROM sale_lines line WHERE line.sale_id = sale.id)
            OR ROUND(sale.total_amount, 2) <> (SELECT ROUND(SUM(line.total_price), 2) FROM sale_lines line WHERE line.sale_id = sale.id)
          );
        IF mismatches > 0 THEN
          RAISE EXCEPTION 'DropDerivedSaleColumns: % sales do not match their lines', mismatches;
        END IF;

        SELECT COUNT(*) INTO mismatches
        FROM sales sale
        WHERE NOT EXISTS (SELECT 1 FROM sale_lines line WHERE line.sale_id = sale.id)
          AND ROUND(sale.total_amount - sale.total_cost, 2) <> ROUND(sale.total_profit, 2);
        IF mismatches > 0 THEN
          RAISE EXCEPTION 'DropDerivedSaleColumns: % sales without lines cannot recover profit from amount and cost', mismatches;
        END IF;
      END $$;
    `);
    await queryRunner.query(`ALTER TABLE "sales" DROP COLUMN "total_profit"`);
    await queryRunner.query(`ALTER TABLE "sales" DROP COLUMN "total_quantity"`);
    await queryRunner.query(`ALTER TABLE "sale_lines" DROP COLUMN "total_price"`);
    await queryRunner.query(`ALTER TABLE "sale_lines" DROP COLUMN "profit"`);
    await queryRunner.query(`ALTER TABLE "sale_lines" ADD CONSTRAINT "CHK_sale_lines_quantity" CHECK ("quantity" > 0)`);
    await queryRunner.query(`
      ALTER TABLE "sales"
      ADD CONSTRAINT "CHK_sales_route_wholesale"
      CHECK ("channel" = 'COUNTER' OR "price_list" = 'WHOLESALE')
    `);
    await queryRunner.query(`
      ALTER TABLE "sales"
      ADD CONSTRAINT "CHK_sales_counter_confirmed"
      CHECK ("channel" = 'ROUTE' OR "status" = 'CONFIRMED')
    `);
    await queryRunner.query(`CREATE INDEX "IDX_sales_channel_business_date_status" ON "sales" ("channel", "business_date", "status")`);
    await queryRunner.query(`CREATE INDEX "IDX_sales_channel_delivery_date_status" ON "sales" ("channel", "delivery_date", "status")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_sales_channel_delivery_date_status"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_sales_channel_business_date_status"`);
    await queryRunner.query(`ALTER TABLE "sales" DROP CONSTRAINT IF EXISTS "CHK_sales_counter_confirmed"`);
    await queryRunner.query(`ALTER TABLE "sales" DROP CONSTRAINT IF EXISTS "CHK_sales_route_wholesale"`);
    await queryRunner.query(`ALTER TABLE "sale_lines" DROP CONSTRAINT IF EXISTS "CHK_sale_lines_quantity"`);
    await queryRunner.query(`ALTER TABLE "sale_lines" ADD "total_price" numeric(12,2)`);
    await queryRunner.query(`ALTER TABLE "sale_lines" ADD "profit" numeric(12,2)`);
    await queryRunner.query(`
      UPDATE "sale_lines"
      SET "total_price" = ROUND("quantity" * "unit_price", 2),
          "profit" = ROUND(("unit_price" - COALESCE("unit_cost", 0)) * "quantity", 2)
    `);
    await queryRunner.query(`ALTER TABLE "sale_lines" ALTER COLUMN "total_price" SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE "sale_lines" ALTER COLUMN "profit" SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE "sales" ADD "total_profit" numeric(12,2) NOT NULL DEFAULT 0`);
    await queryRunner.query(`ALTER TABLE "sales" ADD "total_quantity" numeric(14,3) NOT NULL DEFAULT 0`);
    await queryRunner.query(`
      UPDATE "sales" AS sale
      SET "total_profit" = COALESCE(lines.profit, ROUND(sale.total_amount - sale.total_cost, 2)),
          "total_quantity" = COALESCE(lines.quantity, 0)
      FROM (
        SELECT sale_id, ROUND(SUM(profit), 2) AS profit, SUM(quantity) AS quantity
        FROM sale_lines
        GROUP BY sale_id
      ) AS lines
      WHERE lines.sale_id = sale.id
    `);
    await queryRunner.query(`
      UPDATE "sales"
      SET "total_profit" = ROUND("total_amount" - "total_cost", 2)
      WHERE NOT EXISTS (SELECT 1 FROM "sale_lines" WHERE "sale_lines"."sale_id" = "sales"."id")
    `);
  }
}
