import test from 'node:test';
import assert from 'node:assert/strict';
import { DeleteSaleUseCase } from '@/contexts/sales/application/use-cases/deleteSale/deleteSale.useCase';
import { Sale } from '@/contexts/sales/domain/entities/sale';
import { SaleItem } from '@/contexts/sales/domain/entities/saleItem';
import { SaleRepository } from '@/contexts/sales/application/ports/outbound/sale.repository';
import { SaleBatch } from '@/contexts/sales/application/ports/outbound/saleBatch.port';
import { SaleNotDraftError } from '@/contexts/sales/domain/errors/saleNotDraft.error';
import { SaleNotFoundError } from '@/contexts/sales/domain/errors/saleNotFound.error';

function draft(): Sale {
  return Sale.create({ id: 's-1', sellerId: 'seller-1', captureDate: '2026-11-04', customerId: 'c-1', deliveryDate: '2026-11-05' });
}

function setup(current: Sale | null) {
  const discarded: string[] = [];
  const saleRepository: SaleRepository = {
    async save() {},
    async findById() {
      return current;
    },
    async list() {
      return [];
    }
  };
  const saleBatch: SaleBatch = {
    async saveAll() {},
    async discard(saleId) {
      discarded.push(saleId);
    }
  };
  return { useCase: new DeleteSaleUseCase(saleRepository, saleBatch), discarded };
}

test('DeleteSaleUseCase - removes a draft', async () => {
  const { useCase, discarded } = setup(draft());
  const result = await useCase.run({ saleId: 's-1' });

  assert.equal(result.isSuccess, true);
  assert.deepEqual(discarded, ['s-1']);
});

test('DeleteSaleUseCase - rejects a voided sale', async () => {
  const voided = draft()
    .addItem(SaleItem.create({ id: 'it-1', productId: 'p-1', itemName: 'Item 1', quantity: 1, wholesalePrice: 1000, wholesaleCost: 600 }))
    .confirm('001', '2026-11-04')
    .void();
  const { useCase, discarded } = setup(voided);
  const result = await useCase.run({ saleId: 's-1' });

  assert.ok(result.error instanceof SaleNotDraftError);
  assert.deepEqual(discarded, []);
});

test('DeleteSaleUseCase - rejects a confirmed sale and a missing sale', async () => {
  const confirmed = draft()
    .addItem(SaleItem.create({ id: 'it-1', productId: 'p-1', itemName: 'Item 1', quantity: 1, wholesalePrice: 1000, wholesaleCost: 600 }))
    .confirm('001', '2026-11-04');
  const kept = await setup(confirmed).useCase.run({ saleId: 's-1' });
  const missing = await setup(null).useCase.run({ saleId: 'missing' });

  assert.ok(kept.error instanceof SaleNotDraftError);
  assert.ok(missing.error instanceof SaleNotFoundError);
});
