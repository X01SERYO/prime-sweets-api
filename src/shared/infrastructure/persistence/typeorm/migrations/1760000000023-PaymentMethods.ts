import { MigrationInterface, QueryRunner } from 'typeorm';

const CASH_METHOD_ID = 'd024a5b9-35f8-4d9b-a2f2-74d953b63c8d';

export class PaymentMethods1760000000023 implements MigrationInterface {
  name = 'PaymentMethods1760000000023';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "payment_methods" (
        "id" uuid PRIMARY KEY,
        "code" varchar(32) NOT NULL UNIQUE,
        "name" varchar(80) NOT NULL,
        "active" boolean NOT NULL,
        "sort_order" integer NOT NULL
      )
    `);
    await queryRunner.query(`
      INSERT INTO "payment_methods" ("id", "code", "name", "active", "sort_order") VALUES
        ('${CASH_METHOD_ID}', 'CASH', 'Efectivo', true, 1),
        ('979945ee-1aa7-4a95-881c-0ebb85a010f1', 'NEQUI', 'Nequi', true, 2)
    `);
    await queryRunner.query(`
      INSERT INTO "customers" ("id", "document_type", "document_number", "name", "phone", "email", "address")
      SELECT 'a7c3e1d4-6b28-4f90-8c15-222222222222', 'CC', '222222222222', 'CONSUMIDOR FINAL', NULL, NULL, NULL
      WHERE NOT EXISTS (
        SELECT 1 FROM "customers"
        WHERE LOWER("document_type") = 'cc' AND "document_number" = '222222222222'
      )
    `);
    await queryRunner.query(`
      UPDATE "retail_days"
      SET "open_items" = (
        SELECT jsonb_agg(grouped.item ORDER BY grouped.product_id)
        FROM (
          SELECT
            item->>'productId' AS product_id,
            jsonb_build_object(
              'productId', item->>'productId',
              'productCode', item->>'productCode',
              'brandName', item->>'brandName',
              'productName', item->>'productName',
              'retailPrice', (item->>'retailPrice')::numeric,
              'retailCost', CASE
                WHEN item->>'retailCost' IS NULL OR item->>'retailCost' = 'null' THEN NULL
                ELSE (item->>'retailCost')::numeric
              END,
              'payments', jsonb_agg(
                jsonb_build_object(
                  'paymentMethodId', COALESCE(NULLIF(item->>'paymentMethodId', ''), '${CASH_METHOD_ID}'),
                  'quantity', (item->>'quantity')::int,
                  'amount', round((item->>'retailPrice')::numeric * (item->>'quantity')::numeric, 2)
                )
                ORDER BY item->>'paymentMethodId'
              )
            ) AS item
          FROM jsonb_array_elements("open_items") AS item
          WHERE NOT (item ? 'payments')
          GROUP BY
            item->>'productId',
            item->>'productCode',
            item->>'brandName',
            item->>'productName',
            item->>'retailPrice',
            item->>'retailCost'
        ) AS grouped
      )
      WHERE "open_items" IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM jsonb_array_elements("open_items") AS item WHERE NOT (item ? 'payments')
        )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "retail_days"
      SET "open_items" = (
        SELECT jsonb_agg(line.item ORDER BY line.product_id, line.payment_method_id)
        FROM (
          SELECT
            item->>'productId' AS product_id,
            payment->>'paymentMethodId' AS payment_method_id,
            jsonb_build_object(
              'productId', item->>'productId',
              'productCode', item->>'productCode',
              'brandName', item->>'brandName',
              'productName', item->>'productName',
              'retailPrice', (item->>'retailPrice')::numeric,
              'retailCost', CASE
                WHEN item->>'retailCost' IS NULL OR item->>'retailCost' = 'null' THEN NULL
                ELSE (item->>'retailCost')::numeric
              END,
              'quantity', (payment->>'quantity')::int,
              'paymentMethodId', payment->>'paymentMethodId'
            ) AS item
          FROM jsonb_array_elements("open_items") AS item
          CROSS JOIN LATERAL jsonb_array_elements(item->'payments') AS payment
        ) AS line
      )
      WHERE "open_items" IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM jsonb_array_elements("open_items") AS item WHERE item ? 'payments'
        )
    `);
    await queryRunner.query(`
      DELETE FROM "customers"
      WHERE "id" = 'a7c3e1d4-6b28-4f90-8c15-222222222222'
        AND "document_number" = '222222222222'
    `);
    await queryRunner.query(`DROP TABLE IF EXISTS "payment_methods"`);
  }
}
