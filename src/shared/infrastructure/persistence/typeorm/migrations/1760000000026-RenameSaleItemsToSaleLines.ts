import { MigrationInterface, QueryRunner } from 'typeorm';

export class RenameSaleItemsToSaleLines1760000000026 implements MigrationInterface {
  name = 'RenameSaleItemsToSaleLines1760000000026';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "sale_items" RENAME TO "sale_lines"`);
    await queryRunner.query(`ALTER TABLE "sale_lines" RENAME CONSTRAINT "PK_sale_items" TO "PK_sale_lines"`);
    await queryRunner.query(`ALTER TABLE "sale_lines" RENAME CONSTRAINT "FK_sale_items_sale_id" TO "FK_sale_lines_sale_id"`);
    await queryRunner.query(`ALTER TABLE "sale_lines" RENAME CONSTRAINT "FK_sale_items_product_id" TO "FK_sale_lines_product_id"`);
    await queryRunner.query(`ALTER INDEX "IDX_sale_items_sale_id" RENAME TO "IDX_sale_lines_sale_id"`);
    await queryRunner.query(`ALTER INDEX "IDX_sale_items_product_id" RENAME TO "IDX_sale_lines_product_id"`);
    await queryRunner.query(`ALTER TABLE "sale_lines" RENAME COLUMN "wholesale_price" TO "unit_price"`);
    await queryRunner.query(`ALTER TABLE "sale_lines" RENAME COLUMN "wholesale_cost" TO "unit_cost"`);
    await queryRunner.query(`ALTER TABLE "sale_lines" ALTER COLUMN "unit_cost" DROP NOT NULL`);
    await queryRunner.query(`
      UPDATE "sales" AS sale
      SET "total_cost" = COALESCE((
        SELECT ROUND(SUM(line.unit_cost * line.quantity), 2)
        FROM "sale_lines" AS line
        WHERE line.sale_id = sale.id AND line.unit_cost IS NOT NULL
      ), 0)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`UPDATE "sales" SET "total_cost" = 0`);
    await queryRunner.query(`UPDATE "sale_lines" SET "unit_cost" = 0 WHERE "unit_cost" IS NULL`);
    await queryRunner.query(`ALTER TABLE "sale_lines" ALTER COLUMN "unit_cost" SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE "sale_lines" RENAME COLUMN "unit_cost" TO "wholesale_cost"`);
    await queryRunner.query(`ALTER TABLE "sale_lines" RENAME COLUMN "unit_price" TO "wholesale_price"`);
    await queryRunner.query(`ALTER INDEX "IDX_sale_lines_product_id" RENAME TO "IDX_sale_items_product_id"`);
    await queryRunner.query(`ALTER INDEX "IDX_sale_lines_sale_id" RENAME TO "IDX_sale_items_sale_id"`);
    await queryRunner.query(`ALTER TABLE "sale_lines" RENAME CONSTRAINT "FK_sale_lines_product_id" TO "FK_sale_items_product_id"`);
    await queryRunner.query(`ALTER TABLE "sale_lines" RENAME CONSTRAINT "FK_sale_lines_sale_id" TO "FK_sale_items_sale_id"`);
    await queryRunner.query(`ALTER TABLE "sale_lines" RENAME CONSTRAINT "PK_sale_lines" TO "PK_sale_items"`);
    await queryRunner.query(`ALTER TABLE "sale_lines" RENAME TO "sale_items"`);
  }
}
