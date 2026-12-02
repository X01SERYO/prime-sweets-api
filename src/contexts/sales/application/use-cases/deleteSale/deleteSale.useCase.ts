import { Result } from '@/shared/application/result/result';
import { SaleRepository } from '@/contexts/sales/application/ports/outbound/sale.repository';
import { SaleBatch } from '@/contexts/sales/application/ports/outbound/saleBatch.port';
import { DeleteSaleDto } from '@/contexts/sales/application/dto/deleteSale.dto';
import { SaleNotDraftError } from '@/contexts/sales/domain/errors/saleNotDraft.error';
import { SaleNotFoundError } from '@/contexts/sales/domain/errors/saleNotFound.error';

export class DeleteSaleUseCase {
  constructor(
    private readonly saleRepository: SaleRepository,
    private readonly saleBatch: SaleBatch
  ) {}

  async run(dto: DeleteSaleDto): Promise<Result<null>> {
    const saleId = dto.saleId;
    const sale = await this.saleRepository.findById(saleId);
    if (!sale) {
      return Result.fail(new SaleNotFoundError(saleId));
    }
    if (!sale.isDraft() && !sale.isVoided()) {
      return Result.fail(new SaleNotDraftError(saleId));
    }

    await this.saleBatch.discard(saleId);
    return Result.ok(null);
  }
}
