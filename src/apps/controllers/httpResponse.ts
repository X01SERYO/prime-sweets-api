import { Response } from 'express';
import { Result } from '@/shared/application/result/result';
import { DomainError } from '@/shared/domain/errors/domainError';
import { NotFoundError } from '@/shared/domain/errors/notFound.error';
import { UnauthorizedError } from '@/shared/domain/errors/unauthorized.error';

function roundQuantity(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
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

  if (error instanceof DomainError && (error.code === 'RETAIL_DAY_CLOSED' || error.code === 'RETAIL_DAY_ALREADY_REVIEWED')) {
    return res.status(409).json({
      success: false,
      error: error.message,
      code: error.code,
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
