import test from 'node:test';
import assert from 'node:assert/strict';
import { httpResponse } from '@/apps/controllers/httpResponse';
import { Result } from '@/shared/application/result/result';
import { SaleNotFoundError } from '@/contexts/sales/domain/errors/saleNotFound.error';
import { InvalidCredentialsError } from '@/contexts/identity/domain/errors/invalidCredentials.error';
import { InvalidSaleError } from '@/contexts/sales/domain/errors/invalidSale.error';
import { RetailDayClosedError } from '@/contexts/retail-sales/domain/errors/retailDayClosed.error';

function response() {
  const state: { status?: number; body?: unknown } = {};
  return {
    state,
    res: {
      locals: {} as { failure?: unknown },
      status(code: number) {
        state.status = code;
        return this;
      },
      json(body: unknown) {
        state.body = body;
        return this;
      }
    }
  };
}

test('httpResponse rounds unit quantities to two decimals and leaves money alone', () => {
  const ok = response();
  httpResponse(ok.res as never, Result.ok({
    quantity: 1.265,
    lastQuantity: 10.044,
    wholesalePrice: 1500.129,
    lines: [{ quantity: 2.255, totalPrice: 9.999 }]
  }));
  assert.deepEqual(ok.state.body, {
    success: true,
    data: {
      quantity: 1.27,
      lastQuantity: 10.04,
      wholesalePrice: 1500.129,
      lines: [{ quantity: 2.26, totalPrice: 9.999 }]
    }
  });
});

test('httpResponse maps success, not found, unauthorized, domain, and unknown errors', () => {
  const ok = response();
  httpResponse(ok.res as never, Result.ok({ id: '1' }), 201);
  assert.equal(ok.state.status, 201);

  const missing = response();
  httpResponse(missing.res as never, Result.fail(new SaleNotFoundError('s-1')));
  assert.equal(missing.state.status, 404);

  const denied = response();
  httpResponse(denied.res as never, Result.fail(new InvalidCredentialsError()));
  assert.equal(denied.state.status, 401);

  const invalid = response();
  httpResponse(invalid.res as never, Result.fail(new InvalidSaleError('bad')));
  assert.equal(invalid.state.status, 400);

  const closed = response();
  httpResponse(closed.res as never, Result.fail(new RetailDayClosedError('2026-11-14')));
  assert.equal(closed.state.status, 409);
  assert.equal((closed.state.body as { code: string }).code, 'RETAIL_DAY_CLOSED');

  const unknown = response();
  httpResponse(unknown.res as never, Result.fail(new Error('boom')));
  assert.equal(unknown.state.status, 500);
});
