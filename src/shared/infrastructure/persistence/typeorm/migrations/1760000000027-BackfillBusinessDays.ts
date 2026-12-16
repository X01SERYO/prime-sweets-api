import { MigrationInterface, QueryRunner } from 'typeorm';

export class BackfillBusinessDays1760000000027 implements MigrationInterface {
  name = 'BackfillBusinessDays1760000000027';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "business_days" ("business_date")
      SELECT DISTINCT "capture_date" FROM "sales"
      ON CONFLICT ("business_date") DO NOTHING
    `);
    await queryRunner.query(`
      INSERT INTO "business_days" ("business_date", "status", "reviewed_at", "reviewed_by")
      SELECT "business_date", "status", "reviewed_at", "reviewed_by" FROM "counter_days"
      ON CONFLICT ("business_date") DO UPDATE
      SET "status" = EXCLUDED."status",
          "reviewed_at" = EXCLUDED."reviewed_at",
          "reviewed_by" = EXCLUDED."reviewed_by"
    `);
    await queryRunner.query(`ALTER TABLE "sales" RENAME COLUMN "capture_date" TO "business_date"`);
    await queryRunner.query(`
      ALTER TABLE "sales"
      ADD CONSTRAINT "FK_sales_business_date"
      FOREIGN KEY ("business_date") REFERENCES "business_days"("business_date")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "sales" DROP CONSTRAINT "FK_sales_business_date"`);
    await queryRunner.query(`ALTER TABLE "sales" RENAME COLUMN "business_date" TO "capture_date"`);
    await queryRunner.query(`DELETE FROM "business_days"`);
  }
}
