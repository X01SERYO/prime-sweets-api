import { MigrationInterface, QueryRunner } from 'typeorm';

export class LinkExpenseSuppliers1760000000040 implements MigrationInterface {
  name = 'LinkExpenseSuppliers1760000000040';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "counter_expenses" ADD "supplier_id" uuid`);
    await queryRunner.query(`ALTER TABLE "counter_expenses" ALTER COLUMN "supplier_id" SET NOT NULL`);
    await queryRunner.query(`
      ALTER TABLE "counter_expenses"
      ADD CONSTRAINT "FK_counter_expenses_supplier"
      FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT
    `);
    await queryRunner.query(`ALTER TABLE "counter_expenses" DROP COLUMN "supplier"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "counter_expenses" ADD "supplier" character varying(255)`);
    await queryRunner.query(`ALTER TABLE "counter_expenses" DROP CONSTRAINT "FK_counter_expenses_supplier"`);
    await queryRunner.query(`ALTER TABLE "counter_expenses" DROP COLUMN "supplier_id"`);
  }
}
