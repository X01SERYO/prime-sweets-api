import { MigrationInterface, QueryRunner } from 'typeorm';

export class SavedCashUpToTillAndCounted1760000000042 implements MigrationInterface {
  name = 'SavedCashUpToTillAndCounted1760000000042';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "closing_cash" DROP CONSTRAINT "CHK_closing_cash_saved"`);
    await queryRunner.query(`
      ALTER TABLE "closing_cash"
      ADD CONSTRAINT "CHK_closing_cash_saved"
      CHECK ("saved_cash" >= 0 AND "saved_cash" <= "opening_balance" + "counted_cash")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "closing_cash" DROP CONSTRAINT "CHK_closing_cash_saved"`);
    await queryRunner.query(`
      ALTER TABLE "closing_cash"
      ADD CONSTRAINT "CHK_closing_cash_saved"
      CHECK ("saved_cash" >= 0 AND "saved_cash" <= "counted_cash")
    `);
  }
}
