import { MigrationInterface, QueryRunner } from 'typeorm';

export class BackfillCounterSales1760000000029 implements MigrationInterface {
  name = 'BackfillCounterSales1760000000029';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      DECLARE
        consumer_id uuid;
        fallback_seller uuid;
        cash_id uuid;
        mismatches int;
      BEGIN
        SELECT id INTO consumer_id FROM customers WHERE is_final_consumer LIMIT 1;
        IF consumer_id IS NULL THEN
          RAISE EXCEPTION 'BackfillCounterSales: final consumer is missing';
        END IF;
        SELECT id INTO fallback_seller FROM users ORDER BY created_at LIMIT 1;
        IF fallback_seller IS NULL THEN
          RAISE EXCEPTION 'BackfillCounterSales: no user to own the counter sales';
        END IF;
        SELECT id INTO cash_id FROM payment_methods WHERE code = 'CASH';
        IF cash_id IS NULL THEN
          RAISE EXCEPTION 'BackfillCounterSales: CASH payment method is missing';
        END IF;

        CREATE TEMP TABLE counter_sale_plan (
          business_date date NOT NULL,
          price_list varchar(10) NOT NULL,
          sale_id uuid NOT NULL,
          seller_id uuid NOT NULL,
          confirmed_at timestamptz NOT NULL,
          compacted boolean NOT NULL,
          day_amount numeric(12,2) NOT NULL,
          day_profit numeric(12,2) NOT NULL
        ) ON COMMIT DROP;

        INSERT INTO counter_sale_plan
        SELECT business_date, 'RETAIL', gen_random_uuid(), COALESCE(reviewed_by, fallback_seller),
               created_at, true, total_amount, total_profit
        FROM counter_days
        WHERE open_items IS NULL AND total_amount > 0;

        INSERT INTO counter_sale_plan
        SELECT day.business_date, group_name.price_list, gen_random_uuid(),
               COALESCE(day.reviewed_by, fallback_seller), day.created_at, false, day.total_amount, day.total_profit
        FROM counter_days day
        CROSS JOIN (VALUES ('retail', 'RETAIL'), ('wholesale', 'WHOLESALE')) AS group_name(key, price_list)
        WHERE day.open_items IS NOT NULL
          AND jsonb_typeof(day.open_items -> group_name.key) = 'array'
          AND jsonb_array_length(day.open_items -> group_name.key) > 0;

        INSERT INTO sales (
          id, seller_id, customer_id, channel, price_list, business_date, status, delivery_date,
          total_amount, total_cost, total_profit, total_quantity, confirmed_at, created_at, updated_at
        )
        SELECT sale_id, seller_id, consumer_id, 'COUNTER', price_list, business_date, 'CONFIRMED', business_date,
               CASE WHEN compacted THEN day_amount ELSE 0 END,
               CASE WHEN compacted THEN day_amount - day_profit ELSE 0 END,
               CASE WHEN compacted THEN day_profit ELSE 0 END,
               0, confirmed_at, confirmed_at, confirmed_at
        FROM counter_sale_plan;

        INSERT INTO sale_lines (
          id, sale_id, product_id, product_code, catalog_name, item_name,
          quantity, unit_price, unit_cost, total_price, profit, created_at, updated_at
        )
        SELECT gen_random_uuid(), plan.sale_id,
               (item->>'productId')::uuid,
               COALESCE(item->>'productCode', ''),
               COALESCE(item->>'productName', ''),
               COALESCE(item->>'productName', ''),
               line.quantity,
               (item->>'unitPrice')::numeric,
               NULLIF(item->>'unitCost', '')::numeric,
               line.total_price,
               line.profit,
               plan.confirmed_at, plan.confirmed_at
        FROM counter_sale_plan plan
        JOIN counter_days day ON day.business_date = plan.business_date
        CROSS JOIN LATERAL jsonb_array_elements(
          day.open_items -> CASE plan.price_list WHEN 'RETAIL' THEN 'retail' ELSE 'wholesale' END
        ) AS item
        CROSS JOIN LATERAL (
          SELECT COALESCE(SUM((payment->>'quantity')::numeric), 0) AS quantity,
                 ROUND(COALESCE(SUM((payment->>'quantity')::numeric), 0) * (item->>'unitPrice')::numeric, 2) AS total_price,
                 ROUND(
                   COALESCE(SUM((payment->>'quantity')::numeric), 0)
                   * ((item->>'unitPrice')::numeric - COALESCE(NULLIF(item->>'unitCost', '')::numeric, 0)),
                   2
                 ) AS profit
          FROM jsonb_array_elements(COALESCE(item->'payments', '[]'::jsonb)) AS payment
        ) AS line
        WHERE NOT plan.compacted AND line.quantity > 0;

        UPDATE sales AS sale
        SET total_amount = lines.total_price,
            total_cost = lines.total_cost,
            total_profit = lines.profit,
            total_quantity = lines.quantity
        FROM (
          SELECT sale_id,
                 ROUND(SUM(total_price), 2) AS total_price,
                 ROUND(SUM(COALESCE(unit_cost, 0) * quantity), 2) AS total_cost,
                 ROUND(SUM(profit), 2) AS profit,
                 SUM(quantity) AS quantity
          FROM sale_lines
          GROUP BY sale_id
        ) AS lines
        WHERE sale.id = lines.sale_id AND sale.channel = 'COUNTER';

        INSERT INTO sale_payments (id, sale_id, payment_method_id, amount)
        SELECT gen_random_uuid(), plan.sale_id, cash_id, plan.day_amount
        FROM counter_sale_plan plan
        WHERE plan.compacted;

        INSERT INTO sale_payments (id, sale_id, payment_method_id, amount)
        SELECT gen_random_uuid(), plan.sale_id, (payment->>'paymentMethodId')::uuid,
               ROUND(SUM((payment->>'amount')::numeric), 2)
        FROM counter_sale_plan plan
        JOIN counter_days day ON day.business_date = plan.business_date
        CROSS JOIN LATERAL jsonb_array_elements(
          day.open_items -> CASE plan.price_list WHEN 'RETAIL' THEN 'retail' ELSE 'wholesale' END
        ) AS item
        CROSS JOIN LATERAL jsonb_array_elements(COALESCE(item->'payments', '[]'::jsonb)) AS payment
        WHERE NOT plan.compacted
        GROUP BY plan.sale_id, payment->>'paymentMethodId'
        HAVING ROUND(SUM((payment->>'amount')::numeric), 2) > 0;

        SELECT COUNT(*) INTO mismatches
        FROM (
          SELECT business_date, payment_method_id, ROUND(SUM(amount), 2) AS amount
          FROM (
            SELECT business_date, cash_id AS payment_method_id, total_amount AS amount
            FROM counter_days
            WHERE open_items IS NULL AND total_amount > 0
            UNION ALL
            SELECT day.business_date, (payment->>'paymentMethodId')::uuid,
                   (payment->>'amount')::numeric
            FROM counter_days day
            CROSS JOIN LATERAL jsonb_array_elements(COALESCE(day.open_items->'retail', '[]'::jsonb)) AS item
            CROSS JOIN LATERAL jsonb_array_elements(COALESCE(item->'payments', '[]'::jsonb)) AS payment
            WHERE day.open_items IS NOT NULL
            UNION ALL
            SELECT day.business_date, (payment->>'paymentMethodId')::uuid,
                   (payment->>'amount')::numeric
            FROM counter_days day
            CROSS JOIN LATERAL jsonb_array_elements(COALESCE(day.open_items->'wholesale', '[]'::jsonb)) AS item
            CROSS JOIN LATERAL jsonb_array_elements(COALESCE(item->'payments', '[]'::jsonb)) AS payment
            WHERE day.open_items IS NOT NULL
          ) AS expected
          GROUP BY business_date, payment_method_id
          HAVING ROUND(SUM(amount), 2) > 0
          EXCEPT
          SELECT sale.business_date, payment.payment_method_id, ROUND(SUM(payment.amount), 2)
          FROM sales sale
          JOIN sale_payments payment ON payment.sale_id = sale.id
          WHERE sale.channel = 'COUNTER'
          GROUP BY sale.business_date, payment.payment_method_id
        ) AS gap;
        IF mismatches > 0 THEN
          RAISE EXCEPTION 'BackfillCounterSales: % payment totals do not match the counter days', mismatches;
        END IF;
      END $$;
    `);
  }

  public async down(): Promise<void> {
    throw new Error('BackfillCounterSales is one-way');
  }
}
