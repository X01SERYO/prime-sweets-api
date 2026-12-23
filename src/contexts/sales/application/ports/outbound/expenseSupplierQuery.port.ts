export type ExpenseSupplier = {
  id: string;
  name: string;
};

export interface ExpenseSupplierQuery {
  findById(id: string): Promise<ExpenseSupplier | null>;
}
