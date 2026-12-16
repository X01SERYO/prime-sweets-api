import { MigrationInterface, QueryRunner } from 'typeorm';
import { FINAL_CONSUMER } from '@/contexts/customers/domain/finalConsumer';

export class CreateSalePaymentsAndBusinessDays1760000000025 implements MigrationInterface {
  name = 'CreateSalePaymentsAndBusinessDays1760000000025';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "business_days" (
        "business_date" date NOT NULL,
        "status" character varying(20) NOT NULL DEFAULT 'UNREVIEWED',
        "reviewed_at" TIMESTAMPTZ,
        "reviewed_by" uuid,
        CONSTRAINT "PK_business_days" PRIMARY KEY ("business_date"),
        CONSTRAINT "CHK_business_days_status" CHECK ("status" IN ('UNREVIEWED', 'REVIEWED')),
        CONSTRAINT "CHK_business_days_reviewed" CHECK (("status" = 'REVIEWED') = ("reviewed_at" IS NOT NULL)),
        CONSTRAINT "FK_business_days_reviewed_by" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "sale_payments" (
        "id" uuid NOT NULL,
        "sale_id" uuid NOT NULL,
        "payment_method_id" uuid NOT NULL,
        "amount" numeric(12,2) NOT NULL,
        CONSTRAINT "PK_sale_payments" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_sale_payments_sale_method" UNIQUE ("sale_id", "payment_method_id"),
        CONSTRAINT "CHK_sale_payments_amount" CHECK ("amount" > 0),
        CONSTRAINT "FK_sale_payments_sale" FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_sale_payments_method" FOREIGN KEY ("payment_method_id") REFERENCES "payment_methods"("id")
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_sale_payments_method" ON "sale_payments" ("payment_method_id")`);

    await queryRunner.query(`
      CREATE TABLE "invoices" (
        "id" uuid NOT NULL,
        "sale_id" uuid NOT NULL,
        "sequence_id" character varying(32) NOT NULL,
        "number" character varying(50) NOT NULL,
        "issued_on" date NOT NULL,
        CONSTRAINT "PK_invoices" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_invoices_sale" UNIQUE ("sale_id"),
        CONSTRAINT "UQ_invoices_sequence_number" UNIQUE ("sequence_id", "number"),
        CONSTRAINT "FK_invoices_sale" FOREIGN KEY ("sale_id") REFERENCES "sales"("id"),
        CONSTRAINT "FK_invoices_sequence" FOREIGN KEY ("sequence_id") REFERENCES "invoice_sequences"("id")
      )
    `);

    await queryRunner.query(`ALTER TABLE "sales" ADD "channel" character varying(10) NOT NULL DEFAULT 'ROUTE'`);
    await queryRunner.query(`ALTER TABLE "sales" ADD CONSTRAINT "CHK_sales_channel" CHECK ("channel" IN ('ROUTE', 'COUNTER'))`);
    await queryRunner.query(`ALTER TABLE "sales" ADD "price_list" character varying(10) NOT NULL DEFAULT 'WHOLESALE'`);
    await queryRunner.query(`ALTER TABLE "sales" ADD CONSTRAINT "CHK_sales_price_list" CHECK ("price_list" IN ('WHOLESALE', 'RETAIL'))`);
    await queryRunner.query(`ALTER TABLE "sales" ADD "total_cost" numeric(12,2) NOT NULL DEFAULT 0`);

    await queryRunner.query(`ALTER TABLE "customers" ADD "is_final_consumer" boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`
      UPDATE "customers" SET "is_final_consumer" = true
      WHERE "document_type" = '${FINAL_CONSUMER.documentType}' AND "document_number" = '${FINAL_CONSUMER.documentNumber}'
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_customers_final_consumer"
      ON "customers" ("is_final_consumer")
      WHERE "is_final_consumer"
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_customers_final_consumer"`);
    await queryRunner.query(`ALTER TABLE "customers" DROP COLUMN IF EXISTS "is_final_consumer"`);
    await queryRunner.query(`ALTER TABLE "sales" DROP CONSTRAINT IF EXISTS "CHK_sales_price_list"`);
    await queryRunner.query(`ALTER TABLE "sales" DROP CONSTRAINT IF EXISTS "CHK_sales_channel"`);
    await queryRunner.query(`ALTER TABLE "sales" DROP COLUMN IF EXISTS "total_cost"`);
    await queryRunner.query(`ALTER TABLE "sales" DROP COLUMN IF EXISTS "price_list"`);
    await queryRunner.query(`ALTER TABLE "sales" DROP COLUMN IF EXISTS "channel"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "invoices"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "sale_payments"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "business_days"`);
  }
}
