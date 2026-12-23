import { SupplierRepository } from '@/contexts/purchasing/application/ports/outbound/supplier.repository';
import { ExpenseSupplier, ExpenseSupplierQuery } from '@/contexts/sales/application/ports/outbound/expenseSupplierQuery.port';

export class ExpenseSupplierAdapter implements ExpenseSupplierQuery {
  constructor(private readonly suppliers: SupplierRepository) {}

  async findById(id: string): Promise<ExpenseSupplier | null> {
    const supplier = await this.suppliers.findById(id);
    return supplier ? { id: supplier.id, name: supplier.name } : null;
  }
}
