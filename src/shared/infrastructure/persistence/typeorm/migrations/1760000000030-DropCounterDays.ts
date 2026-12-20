import { MigrationInterface, QueryRunner } from 'typeorm';

export class DropCounterDays1760000000030 implements MigrationInterface {
  name = 'DropCounterDays1760000000030';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      DECLARE
        mismatches int;
      BEGIN
        SELECT COUNT(*) INTO mismatches
        FROM counter_days day
        LEFT JOIN (
          SELECT business_date, ROUND(SUM(total_amount), 2) AS amount
          FROM sales
          WHERE channel = 'COUNTER'
          GROUP BY business_date
        ) AS copied ON copied.business_date = day.business_date
        WHERE day.total_amount > 0
          AND COALESCE(copied.amount, 0) <> ROUND(day.total_amount, 2);
        IF mismatches > 0 THEN
          RAISE EXCEPTION 'DropCounterDays: % counter days are not copied into sales', mismatches;
        END IF;
      END $$;
    `);
    await queryRunner.query(`DROP TABLE "counter_days"`);
  }

  public async down(): Promise<void> {
    throw new Error('DropCounterDays is one-way');
  }
}
