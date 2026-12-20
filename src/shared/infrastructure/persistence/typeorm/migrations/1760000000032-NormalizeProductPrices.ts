import { MigrationInterface, QueryRunner } from 'typeorm';

export class NormalizeProductPrices1760000000032 implements MigrationInterface {
  name = 'NormalizeProductPrices1760000000032';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "product_prices" DROP CONSTRAINT "CHK_product_prices_channel"`);
    await queryRunner.query(`ALTER TABLE "product_prices" DROP CONSTRAINT "UQ_product_prices_product_channel"`);
    await queryRunner.query(`ALTER TABLE "product_prices" RENAME COLUMN "channel" TO "price_list"`);
    await queryRunner.query(`UPDATE "product_prices" SET "price_list" = UPPER("price_list")`);
    await queryRunner.query(`
      ALTER TABLE "product_prices"
      ADD CONSTRAINT "CHK_product_prices_price_list" CHECK ("price_list" IN ('WHOLESALE', 'RETAIL'))
    `);
    await queryRunner.query(`
      ALTER TABLE "product_prices"
      ADD CONSTRAINT "UQ_product_prices_product_price_list" UNIQUE ("product_id", "price_list")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "product_prices" DROP CONSTRAINT "UQ_product_prices_product_price_list"`);
    await queryRunner.query(`ALTER TABLE "product_prices" DROP CONSTRAINT "CHK_product_prices_price_list"`);
    await queryRunner.query(`UPDATE "product_prices" SET "price_list" = LOWER("price_list")`);
    await queryRunner.query(`ALTER TABLE "product_prices" RENAME COLUMN "price_list" TO "channel"`);
    await queryRunner.query(`
      ALTER TABLE "product_prices"
      ADD CONSTRAINT "CHK_product_prices_channel" CHECK ("channel" IN ('wholesale', 'retail'))
    `);
    await queryRunner.query(`
      ALTER TABLE "product_prices"
      ADD CONSTRAINT "UQ_product_prices_product_channel" UNIQUE ("product_id", "channel")
    `);
  }
}
