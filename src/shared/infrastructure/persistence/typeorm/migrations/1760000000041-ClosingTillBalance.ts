import { MigrationInterface, QueryRunner } from 'typeorm';

export class ClosingTillBalance1760000000041 implements MigrationInterface {
  name = 'ClosingTillBalance1760000000041';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "counter_closings" ADD "till_balance" numeric(12,2)`);
    await queryRunner.query(`
      ALTER TABLE "counter_closings"
      ADD CONSTRAINT "CHK_counter_closings_till_balance" CHECK ("till_balance" IS NULL OR "till_balance" >= 0)
    `);
    await queryRunner.query(`
      UPDATE "counter_closings" AS closing
      SET "till_balance" = 481600
      FROM "business_days" AS day
      WHERE day."closing_id" = closing."id"
        AND day."business_date" = '2026-12-21'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "counter_closings" DROP CONSTRAINT IF EXISTS "CHK_counter_closings_till_balance"`);
    await queryRunner.query(`ALTER TABLE "counter_closings" DROP COLUMN IF EXISTS "till_balance"`);
  }
}
