import { MigrationInterface, QueryRunner } from 'typeorm';

export class CounterExpenseSupplier1760000000038 implements MigrationInterface {
  name = 'CounterExpenseSupplier1760000000038';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "counter_expenses" ADD "supplier" character varying(255)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "counter_expenses" DROP COLUMN "supplier"`);
  }
}
