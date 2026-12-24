import { IdGenerator } from '@/shared/application/ports/idGenerator';
import { Result } from '@/shared/application/result/result';
import { SupplierRepository } from '@/contexts/purchasing/application/ports/outbound/supplier.repository';
import { Supplier, SupplierPrimitives } from '@/contexts/purchasing/domain/entities/supplier';
import { SupplierNameInvalidError } from '@/contexts/purchasing/domain/errors/supplierNameInvalid.error';
import { SupplierNameTakenError } from '@/contexts/purchasing/domain/errors/supplierNameTaken.error';

export class CreateSupplierUseCase {
  constructor(
    private readonly suppliers: SupplierRepository,
    private readonly ids: IdGenerator
  ) {}

  async run(name: string): Promise<Result<SupplierPrimitives>> {
    try {
      const supplier = Supplier.create(this.ids.next(), name);
      const existing = await this.suppliers.findByName(supplier.name);
      if (existing) {
        return Result.fail(new SupplierNameTakenError(supplier.name));
      }
      await this.suppliers.save(supplier);
      return Result.ok(supplier.toPrimitives());
    } catch (error) {
      if (error instanceof SupplierNameInvalidError || error instanceof SupplierNameTakenError) {
        return Result.fail(error);
      }
      throw error;
    }
  }
}
