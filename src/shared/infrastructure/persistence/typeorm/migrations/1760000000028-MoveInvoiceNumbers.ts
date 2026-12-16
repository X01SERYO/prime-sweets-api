import { MigrationInterface, QueryRunner } from 'typeorm';

export class MoveInvoiceNumbers1760000000028 implements MigrationInterface {
  name = 'MoveInvoiceNumbers1760000000028';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "invoice_sequences" ("id", "current_value", "prefix", "updated_at")
      SELECT "delivery_date"::text,
             COALESCE(MAX(CASE WHEN "invoice_number" ~ '^[0-9]+$' THEN "invoice_number"::integer END), 0),
             '',
             now()
      FROM "sales"
      WHERE "invoice_number" IS NOT NULL
      GROUP BY "delivery_date"
      ON CONFLICT ("id") DO UPDATE
      SET "current_value" = GREATEST("invoice_sequences"."current_value", EXCLUDED."current_value"),
          "updated_at" = now()
    `);
    await queryRunner.query(`
      INSERT INTO "invoices" ("id", "sale_id", "sequence_id", "number", "issued_on")
      SELECT gen_random_uuid(), "id", "delivery_date"::text, "invoice_number", "invoice_business_date"::date
      FROM "sales"
      WHERE "invoice_number" IS NOT NULL
    `);
    await queryRunner.query(`ALTER TABLE "invoices" DROP CONSTRAINT "FK_invoices_sale"`);
    await queryRunner.query(`
      ALTER TABLE "invoices"
      ADD CONSTRAINT "FK_invoices_sale"
      FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE CASCADE
    `);
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_sales_delivery_date_invoice_number"`);
    await queryRunner.query(`ALTER TABLE "sales" DROP COLUMN "invoice_number"`);
    await queryRunner.query(`ALTER TABLE "sales" DROP COLUMN "invoice_business_date"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "sales" ADD "invoice_number" character varying(50)`);
    await queryRunner.query(`ALTER TABLE "sales" ADD "invoice_business_date" character varying(10)`);
    await queryRunner.query(`
      UPDATE "sales" AS sale
      SET "invoice_number" = invoice.number,
          "invoice_business_date" = to_char(invoice.issued_on, 'YYYY-MM-DD')
      FROM "invoices" AS invoice
      WHERE invoice.sale_id = sale.id
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_sales_delivery_date_invoice_number"
      ON "sales" ("delivery_date", "invoice_number")
      WHERE "invoice_number" IS NOT NULL
    `);
    await queryRunner.query(`DELETE FROM "invoices"`);
    await queryRunner.query(`ALTER TABLE "invoices" DROP CONSTRAINT "FK_invoices_sale"`);
    await queryRunner.query(`
      ALTER TABLE "invoices"
      ADD CONSTRAINT "FK_invoices_sale"
      FOREIGN KEY ("sale_id") REFERENCES "sales"("id")
    `);
  }
}
