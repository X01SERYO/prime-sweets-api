import { MigrationInterface, QueryRunner } from 'typeorm';

export class UnifyDuplicateRamoSuppliers1760000000045 implements MigrationInterface {
  name = 'UnifyDuplicateRamoSuppliers1760000000045';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      WITH ranked AS (
        SELECT id,
               ROW_NUMBER() OVER (ORDER BY created_at ASC, id ASC) AS rn
        FROM suppliers
        WHERE UPPER(BTRIM(name)) = 'RAMO'
      ),
      keeper AS (
        SELECT id FROM ranked WHERE rn = 1
      ),
      dupes AS (
        SELECT id FROM ranked WHERE rn > 1
      )
      UPDATE counter_expenses AS expense
      SET supplier_id = keeper.id
      FROM keeper, dupes
      WHERE expense.supplier_id = dupes.id
    `);

    await queryRunner.query(`
      WITH ranked AS (
        SELECT id,
               ROW_NUMBER() OVER (ORDER BY created_at ASC, id ASC) AS rn
        FROM suppliers
        WHERE UPPER(BTRIM(name)) = 'RAMO'
      ),
      keeper AS (
        SELECT id FROM ranked WHERE rn = 1
      ),
      dupes AS (
        SELECT id FROM ranked WHERE rn > 1
      )
      UPDATE purchase_orders AS purchase
      SET supplier_id = keeper.id
      FROM keeper, dupes
      WHERE purchase.supplier_id = dupes.id
    `);

    await queryRunner.query(`
      WITH ranked AS (
        SELECT id,
               ROW_NUMBER() OVER (ORDER BY created_at ASC, id ASC) AS rn
        FROM suppliers
        WHERE UPPER(BTRIM(name)) = 'RAMO'
      ),
      keeper AS (
        SELECT id FROM ranked WHERE rn = 1
      ),
      dupes AS (
        SELECT id FROM ranked WHERE rn > 1
      )
      UPDATE supplier_products AS product
      SET supplier_id = keeper.id
      FROM keeper, dupes
      WHERE product.supplier_id = dupes.id
        AND NOT EXISTS (
          SELECT 1
          FROM supplier_products AS kept
          WHERE kept.supplier_id = keeper.id
            AND kept.product_id = product.product_id
        )
    `);

    await queryRunner.query(`
      WITH ranked AS (
        SELECT id,
               ROW_NUMBER() OVER (ORDER BY created_at ASC, id ASC) AS rn
        FROM suppliers
        WHERE UPPER(BTRIM(name)) = 'RAMO'
      ),
      keeper AS (
        SELECT id FROM ranked WHERE rn = 1
      ),
      dupes AS (
        SELECT id FROM ranked WHERE rn > 1
      )
      UPDATE supplier_products AS kept
      SET previous_quantity = COALESCE(kept.previous_quantity, extra.previous_quantity),
          supplier_item_name = COALESCE(kept.supplier_item_name, extra.supplier_item_name),
          items = CASE
            WHEN jsonb_array_length(COALESCE(kept.items, '[]'::jsonb)) = 0 THEN extra.items
            ELSE kept.items
          END
      FROM keeper, dupes
      JOIN supplier_products AS extra
        ON extra.supplier_id = dupes.id
      WHERE kept.supplier_id = keeper.id
        AND kept.product_id = extra.product_id
    `);

    await queryRunner.query(`
      WITH ranked AS (
        SELECT id,
               ROW_NUMBER() OVER (ORDER BY created_at ASC, id ASC) AS rn
        FROM suppliers
        WHERE UPPER(BTRIM(name)) = 'RAMO'
      )
      DELETE FROM supplier_products
      WHERE supplier_id IN (SELECT id FROM ranked WHERE rn > 1)
    `);

    await queryRunner.query(`
      WITH ranked AS (
        SELECT id,
               ROW_NUMBER() OVER (ORDER BY created_at ASC, id ASC) AS rn
        FROM suppliers
        WHERE UPPER(BTRIM(name)) = 'RAMO'
      )
      DELETE FROM suppliers
      WHERE id IN (SELECT id FROM ranked WHERE rn > 1)
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_suppliers_name"
      ON "suppliers" (UPPER(BTRIM("name")))
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_suppliers_name"`);
  }
}
