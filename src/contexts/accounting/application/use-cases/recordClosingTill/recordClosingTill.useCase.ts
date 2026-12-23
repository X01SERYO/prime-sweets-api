import { Result } from '@/shared/application/result/result';
import { DomainError } from '@/shared/domain/errors/domainError';
import { ClosingQuery, ClosingTillRepository } from '@/contexts/accounting/application/ports/outbound/closingQuery.port';
import { ClosingNotFoundError } from '@/contexts/accounting/domain/errors/closingNotFound.error';
import { assertTillBalance } from '@/contexts/accounting/domain/entities/tillBalance';

export class RecordClosingTillUseCase {
  constructor(
    private readonly closings: ClosingQuery,
    private readonly till: ClosingTillRepository
  ) {}

  async run(dto: { closingId: string; tillBalance: number }): Promise<Result<{ tillBalance: number }>> {
    const closing = await this.closings.findById(dto.closingId);
    if (!closing) return Result.fail(new ClosingNotFoundError(dto.closingId));

    try {
      const tillBalance = assertTillBalance(dto.tillBalance);
      await this.till.saveTill(closing.id, tillBalance);
      return Result.ok({ tillBalance });
    } catch (error) {
      if (error instanceof DomainError) return Result.fail(error);
      throw error;
    }
  }
}
