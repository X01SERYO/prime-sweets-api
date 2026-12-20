export type SupplierStockHint = {
  productId: string;
  itemName: string;
  lastStockQuantity: number | null;
  previousStockQuantity: number | null;
};
