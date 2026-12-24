import { Response } from 'express';
import { Result } from '@/shared/application/result/result';
import { DomainError } from '@/shared/domain/errors/domainError';
import { NotFoundError } from '@/shared/domain/errors/notFound.error';
import { UnauthorizedError } from '@/shared/domain/errors/unauthorized.error';

function roundQuantity(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

function isUnitQuantity(key: string): boolean {
  return key === 'quantity' || key.endsWith('Quantity');
}

function roundUnitQuantities(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(roundUnitQuantities);
  }
  if (value instanceof Date || value === null || typeof value !== 'object') {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => [
      key,
      isUnitQuantity(key) && typeof child === 'number' ? roundQuantity(child) : roundUnitQuantities(child)
    ])
  );
}

export function httpResponse<T>(res: Response, result: Result<T>, successStatus = 200): Response {
  if (result.isSuccess) {
    return res.status(successStatus).json({
      success: true,
      data: roundUnitQuantities(result.value ?? null)
    });
  }

  const error = result.error!;
  res.locals.failure = error;

  if (error instanceof NotFoundError) {
    return res.status(404).json({
      success: false,
      error: error.message,
      code: error.code
    });
  }

  if (error instanceof UnauthorizedError) {
    return res.status(401).json({
      success: false,
      error: error.message,
      code: error.code
    });
  }

  if (
    error instanceof DomainError &&
    (      error.code === 'BUSINESS_DAY_CLOSED' ||
      error.code === 'BUSINESS_DAY_ALREADY_REVIEWED' ||
      error.code === 'BUSINESS_DAY_EMPTY' ||
      error.code === 'CLOSING_NOT_TRACKED' ||
      error.code === 'CLOSING_CASH_ALREADY_RECORDED' ||
      error.code === 'PREVIOUS_CLOSING_PENDING' ||
      error.code === 'SUPPLIER_NAME_TAKEN')
  ) {
    return res.status(409).json({
      success: false,
      error: error.message,
      code: error.code,
    });
  }

  if (
    error instanceof DomainError &&
    (error.code === 'PAYMENTS_DO_NOT_MATCH_TOTAL' ||
      error.code === 'COUNTER_SALE_REQUIRES_PAYMENT' ||
      error.code === 'DUPLICATE_PAYMENT_METHOD' ||
      error.code === 'INVALID_PAYMENT_AMOUNT' ||
      error.code === 'INVALID_SALE_QUANTITY' ||
      error.code === 'PRODUCT_WITHOUT_PRICE' ||
      error.code === 'PAYMENT_METHOD_UNKNOWN' ||
      error.code === 'INVALID_CASH_AMOUNT' ||
      error.code === 'INVALID_EXPENSE')
  ) {
    return res.status(422).json({
      success: false,
      error: error.message,
      code: error.code
    });
  }

  if (error instanceof DomainError) {
    return res.status(400).json({
      success: false,
      error: error.message,
      code: error.code
    });
  }

  return res.status(500).json({
    success: false,
    error: 'Internal server error'
  });
}
