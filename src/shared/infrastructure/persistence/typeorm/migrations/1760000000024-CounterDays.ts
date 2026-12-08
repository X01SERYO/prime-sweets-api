import { MigrationInterface, QueryRunner } from 'typeorm';

export class CounterDays1760000000024 implements MigrationInterface {
  name = 'CounterDays1760000000024';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "retail_days" RENAME TO "counter_days"`);
    await queryRunner.query(`ALTER TABLE "counter_days" RENAME CONSTRAINT "PK_retail_days" TO "PK_counter_days"`);
    await queryRunner.query(`ALTER TABLE "counter_days" RENAME CONSTRAINT "UQ_retail_days_business_date" TO "UQ_counter_days_business_date"`);
    await queryRunner.query(`ALTER TABLE "counter_days" RENAME CONSTRAINT "CHK_retail_days_status" TO "CHK_counter_days_status"`);
    await queryRunner.query(`ALTER TABLE "counter_days" RENAME CONSTRAINT "FK_retail_days_reviewed_by" TO "FK_counter_days_reviewed_by"`);
    await queryRunner.query(`ALTER INDEX "IDX_retail_days_status_business_date" RENAME TO "IDX_counter_days_status_business_date"`);
    await queryRunner.query(`ALTER INDEX "IDX_retail_days_open_draft" RENAME TO "IDX_counter_days_open_draft"`);
    await queryRunner.query(`
      UPDATE "counter_days"
      SET "open_items" = jsonb_build_object(
        'retail', COALESCE((
          SELECT jsonb_agg(
            (item - 'retailPrice' - 'retailCost')
            || jsonb_build_object('unitPrice', item->'retailPrice', 'unitCost', item->'retailCost')
            ORDER BY ordinality
          )
          FROM jsonb_array_elements("open_items") WITH ORDINALITY AS entry(item, ordinality)
        ), '[]'::jsonb),
        'wholesale', '[]'::jsonb
      )
      WHERE jsonb_typeof("open_items") = 'array'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM "counter_days"
          WHERE jsonb_typeof("open_items") = 'object'
            AND jsonb_array_length(COALESCE("open_items"->'wholesale', '[]'::jsonb)) > 0
        ) THEN
          RAISE EXCEPTION 'Cannot revert CounterDays: some days have wholesale counter sales';
        END IF;
      END $$
    `);
    await queryRunner.query(`
      UPDATE "counter_days"
      SET "open_items" = COALESCE((
        SELECT jsonb_agg(
          (item - 'unitPrice' - 'unitCost')
          || jsonb_build_object('retailPrice', item->'unitPrice', 'retailCost', item->'unitCost')
          ORDER BY ordinality
        )
        FROM jsonb_array_elements("open_items"->'retail') WITH ORDINALITY AS entry(item, ordinality)
      ), '[]'::jsonb)
      WHERE jsonb_typeof("open_items") = 'object'
    `);
    await queryRunner.query(`ALTER INDEX "IDX_counter_days_open_draft" RENAME TO "IDX_retail_days_open_draft"`);
    await queryRunner.query(`ALTER INDEX "IDX_counter_days_status_business_date" RENAME TO "IDX_retail_days_status_business_date"`);
    await queryRunner.query(`ALTER TABLE "counter_days" RENAME CONSTRAINT "FK_counter_days_reviewed_by" TO "FK_retail_days_reviewed_by"`);
    await queryRunner.query(`ALTER TABLE "counter_days" RENAME CONSTRAINT "CHK_counter_days_status" TO "CHK_retail_days_status"`);
    await queryRunner.query(`ALTER TABLE "counter_days" RENAME CONSTRAINT "UQ_counter_days_business_date" TO "UQ_retail_days_business_date"`);
    await queryRunner.query(`ALTER TABLE "counter_days" RENAME CONSTRAINT "PK_counter_days" TO "PK_retail_days"`);
    await queryRunner.query(`ALTER TABLE "counter_days" RENAME TO "retail_days"`);
  }
}
