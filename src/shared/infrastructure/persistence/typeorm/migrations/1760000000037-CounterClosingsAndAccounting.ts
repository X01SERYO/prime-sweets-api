import { MigrationInterface, QueryRunner } from 'typeorm';

export class CounterClosingsAndAccounting1760000000037 implements MigrationInterface {
  name = 'CounterClosingsAndAccounting1760000000037';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "counter_closings" (
        "id" uuid NOT NULL,
        "closed_at" TIMESTAMPTZ NOT NULL,
        "closed_by" uuid NOT NULL,
        "cash_tracked" boolean NOT NULL,
        CONSTRAINT "PK_counter_closings" PRIMARY KEY ("id"),
        CONSTRAINT "FK_counter_closings_closed_by" FOREIGN KEY ("closed_by") REFERENCES "users"("id")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "closing_cash" (
        "closing_id" uuid NOT NULL,
        "opening_balance" numeric(12,2) NOT NULL,
        "counted_cash" numeric(12,2) NOT NULL,
        "saved_cash" numeric(12,2) NOT NULL,
        CONSTRAINT "PK_closing_cash" PRIMARY KEY ("closing_id"),
        CONSTRAINT "CHK_closing_cash_opening" CHECK ("opening_balance" >= 0),
        CONSTRAINT "CHK_closing_cash_counted" CHECK ("counted_cash" >= 0),
        CONSTRAINT "CHK_closing_cash_saved" CHECK ("saved_cash" >= 0 AND "saved_cash" <= "counted_cash"),
        CONSTRAINT "FK_closing_cash_closing" FOREIGN KEY ("closing_id") REFERENCES "counter_closings"("id")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "counter_expenses" (
        "id" uuid NOT NULL,
        "business_date" date NOT NULL,
        "amount" numeric(12,2) NOT NULL,
        "invoice_name" character varying(255) NOT NULL,
        "reported_to_dian" boolean NOT NULL,
        "counts_in_till" boolean NOT NULL,
        "created_by" uuid NOT NULL,
        "created_at" TIMESTAMPTZ NOT NULL,
        CONSTRAINT "PK_counter_expenses" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_counter_expenses_amount" CHECK ("amount" > 0),
        CONSTRAINT "FK_counter_expenses_day" FOREIGN KEY ("business_date") REFERENCES "business_days"("business_date"),
        CONSTRAINT "FK_counter_expenses_created_by" FOREIGN KEY ("created_by") REFERENCES "users"("id")
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_counter_expenses_business_date" ON "counter_expenses" ("business_date")`);
    await queryRunner.query(`ALTER TABLE "business_days" ADD "closing_id" uuid`);

    const missingReviewer = await queryRunner.query(`
      SELECT "business_date" FROM "business_days"
      WHERE "status" = 'REVIEWED' AND "reviewed_by" IS NULL
    `);
    if (Array.isArray(missingReviewer) && missingReviewer.length > 0) {
      throw new Error('A reviewed business day has no reviewer');
    }

    const groups = await queryRunner.query(`
      SELECT "reviewed_at", "reviewed_by"
      FROM "business_days"
      WHERE "status" = 'REVIEWED'
      GROUP BY "reviewed_at", "reviewed_by"
    `);
    if (Array.isArray(groups)) {
      for (const group of groups as { reviewed_at: Date; reviewed_by: string }[]) {
        const inserted = (await queryRunner.query(
          `INSERT INTO "counter_closings" ("id", "closed_at", "closed_by", "cash_tracked")
           VALUES (gen_random_uuid(), $1, $2, false)
           RETURNING "id"`,
          [group.reviewed_at, group.reviewed_by]
        )) as { id: string }[];
        await queryRunner.query(
          `UPDATE "business_days"
           SET "closing_id" = $1
           WHERE "status" = 'REVIEWED' AND "reviewed_at" = $2 AND "reviewed_by" = $3`,
          [inserted[0].id, group.reviewed_at, group.reviewed_by]
        );
      }
      const leftover = await queryRunner.query(`
        SELECT "business_date" FROM "business_days"
        WHERE "status" = 'REVIEWED' AND "closing_id" IS NULL
      `);
      if (Array.isArray(leftover) && leftover.length > 0) {
        throw new Error('A reviewed business day was left without a closing');
      }
    }

    await queryRunner.query(`ALTER TABLE "business_days" DROP CONSTRAINT "CHK_business_days_reviewed"`);
    await queryRunner.query(`ALTER TABLE "business_days" DROP CONSTRAINT "FK_business_days_reviewed_by"`);
    await queryRunner.query(`ALTER TABLE "business_days" DROP COLUMN "reviewed_at"`);
    await queryRunner.query(`ALTER TABLE "business_days" DROP COLUMN "reviewed_by"`);
    await queryRunner.query(`
      ALTER TABLE "business_days"
      ADD CONSTRAINT "CHK_business_days_reviewed" CHECK (("status" = 'REVIEWED') = ("closing_id" IS NOT NULL))
    `);
    await queryRunner.query(`
      ALTER TABLE "business_days"
      ADD CONSTRAINT "FK_business_days_closing" FOREIGN KEY ("closing_id") REFERENCES "counter_closings"("id")
    `);
    await queryRunner.query(`CREATE INDEX "IDX_business_days_closing_id" ON "business_days" ("closing_id")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "business_days" DROP CONSTRAINT IF EXISTS "CHK_business_days_reviewed"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_business_days_closing_id"`);
    await queryRunner.query(`ALTER TABLE "business_days" DROP CONSTRAINT IF EXISTS "FK_business_days_closing"`);
    await queryRunner.query(`ALTER TABLE "business_days" ADD COLUMN IF NOT EXISTS "reviewed_at" TIMESTAMPTZ`);
    await queryRunner.query(`ALTER TABLE "business_days" ADD COLUMN IF NOT EXISTS "reviewed_by" uuid`);
    await queryRunner.query(`
      UPDATE "business_days" AS day
      SET "reviewed_at" = closing."closed_at", "reviewed_by" = closing."closed_by"
      FROM "counter_closings" AS closing
      WHERE day."closing_id" = closing."id"
    `);
    await queryRunner.query(`ALTER TABLE "business_days" DROP COLUMN IF EXISTS "closing_id"`);
    await queryRunner.query(`
      ALTER TABLE "business_days"
      ADD CONSTRAINT "CHK_business_days_reviewed" CHECK (("status" = 'REVIEWED') = ("reviewed_at" IS NOT NULL))
    `);
    await queryRunner.query(`
      ALTER TABLE "business_days"
      ADD CONSTRAINT "FK_business_days_reviewed_by" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id")
    `);
    await queryRunner.query(`DROP TABLE IF EXISTS "counter_expenses"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "closing_cash"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "counter_closings"`);
  }
}
