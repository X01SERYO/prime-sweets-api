import { MigrationInterface, QueryRunner } from 'typeorm';

const DAY = '2026-12-22';
const TARGET_TILL = 581090;
const TARGET_COUNTED = 586190;

export class SetDec22AndDec23CountedSaved1760000000044 implements MigrationInterface {
  name = 'SetDec22AndDec23CountedSaved1760000000044';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `
      UPDATE closing_cash AS cash
      SET counted_cash = $1,
          saved_cash = cash.opening_balance
            + COALESCE(sold.cash_sold, 0)
            - COALESCE(spent.expenses, 0)
            - $2
      FROM business_days AS day
      LEFT JOIN LATERAL (
        SELECT SUM(payment.amount) AS cash_sold
        FROM sales AS sale
        JOIN sale_payments AS payment ON payment.sale_id = sale.id
        JOIN payment_methods AS method ON method.id = payment.payment_method_id
        WHERE sale.channel = 'COUNTER'
          AND sale.status = 'CONFIRMED'
          AND sale.business_date = day.business_date
          AND method.code = 'CASH'
      ) sold ON TRUE
      LEFT JOIN LATERAL (
        SELECT SUM(expense.amount) AS expenses
        FROM counter_expenses AS expense
        WHERE expense.business_date = day.business_date
          AND expense.counts_in_till = TRUE
      ) spent ON TRUE
      WHERE day.closing_id = cash.closing_id
        AND day.business_date = $3
      `,
      [TARGET_COUNTED, TARGET_TILL, DAY]
    );
    await queryRunner.query(
      `
      UPDATE counter_closings AS closing
      SET till_balance = $1
      FROM business_days AS day
      WHERE day.closing_id = closing.id
        AND day.business_date = $2
      `,
      [TARGET_TILL, DAY]
    );
  }

  public async down(): Promise<void> {
    return;
  }
}
