import { Result } from '@/shared/application/result/result';
import { SupplierRepository } from '@/contexts/purchasing/application/ports/outbound/supplier.repository';
import { Supplier, SupplierPrimitives } from '@/contexts/purchasing/domain/entities/supplier';
import { SupplierNameInvalidError } from '@/contexts/purchasing/domain/errors/supplierNameInvalid.error';
import { SupplierNameTakenError } from '@/contexts/purchasing/domain/errors/supplierNameTaken.error';
import { SupplierNotFoundError } from '@/contexts/purchasing/domain/errors/supplierNotFound.error';

export class RenameSupplierUseCase {
  constructor(private readonly suppliers: SupplierRepository) {}

  async run(id: string, name: string): Promise<Result<SupplierPrimitives>> {
    const supplier = await this.suppliers.findById(id);
    if (!supplier) {
      return Result.fail(new SupplierNotFoundError(id));
    }
    let nextName: string;
    try {
      nextName = Supplier.create(supplier.id, name).name;
    } catch (error) {
      if (error instanceof SupplierNameInvalidError) {
        return Result.fail(error);
      }
      throw error;
    }
    const existing = await this.suppliers.findByName(nextName);
    if (existing && existing.id !== supplier.id) {
      return Result.fail(new SupplierNameTakenError(nextName));
    }
    supplier.rename(nextName);
    try {
      await this.suppliers.save(supplier);
    } catch (error) {
      if (error instanceof SupplierNameTakenError) {
        return Result.fail(error);
      }
      throw error;
    }
    return Result.ok(supplier.toPrimitives());
  }
}
