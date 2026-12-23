import { MigrationInterface, QueryRunner } from 'typeorm';

export class DropIdleBusinessDays1760000000039 implements MigrationInterface {
  name = 'DropIdleBusinessDays1760000000039';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM "business_days" AS day
      WHERE day."status" = 'UNREVIEWED'
        AND day."closing_id" IS NULL
        AND NOT EXISTS (SELECT 1 FROM "sales" AS sale WHERE sale."business_date" = day."business_date")
        AND NOT EXISTS (SELECT 1 FROM "counter_expenses" AS expense WHERE expense."business_date" = day."business_date")
    `);
  }

  public async down(): Promise<void> {
    return;
  }
}
