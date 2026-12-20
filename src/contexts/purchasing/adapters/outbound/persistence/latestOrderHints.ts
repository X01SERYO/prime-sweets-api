import { Supplier, SupplierProductItem } from '@/contexts/purchasing/domain/entities/supplier';

export type LatestOrderLine = {
  productId: string;
  itemName: string;
  quantity: number;
  unitCost: number | null;
};

export function withLatestOrderHints(
  supplier: Supplier,
  lines: LatestOrderLine[],
  previousLines: LatestOrderLine[] | null = null
): Supplier {
  const byProduct = groupLines(lines);
  const previousByProduct = previousLines ? groupLines(previousLines) : null;

  const primitives = supplier.toPrimitives();
  primitives.products = primitives.products.map(link => {
    const group = byProduct.get(link.productId);
    const items = mergeItemQuantities(link.items, group);
    const previousQuantity = previousByProduct
      ? sumQuantity(previousByProduct.get(link.productId))
      : link.previousQuantity;
    if (!group) {
      return { ...link, previousQuantity, lastQuantity: null, lastUnitCost: null, items };
    }
    const names = new Set(group.map(line => line.itemName.toLocaleLowerCase('es-CO')));
    return {
      ...link,
      previousQuantity,
      lastQuantity: group.reduce((sum, line) => sum + line.quantity, 0),
      lastUnitCost: group[0]?.unitCost ?? null,
      lastItemName: names.size === 1 ? group[0].itemName : null,
      items
    };
  });
  return Supplier.rehydrate(primitives);
}

function groupLines(lines: LatestOrderLine[]): Map<string, LatestOrderLine[]> {
  const byProduct = new Map<string, LatestOrderLine[]>();
  for (const line of lines) {
    const group = byProduct.get(line.productId) ?? [];
    group.push(line);
    byProduct.set(line.productId, group);
  }
  return byProduct;
}

function sumQuantity(lines: LatestOrderLine[] | undefined): number | null {
  if (!lines || lines.length === 0) {
    return null;
  }
  return lines.reduce((sum, line) => sum + line.quantity, 0);
}

function mergeItemQuantities(
  existing: SupplierProductItem[],
  group: LatestOrderLine[] | undefined
): SupplierProductItem[] {
  const items = existing.map(item => ({ itemName: item.itemName, lastQuantity: null as number | null }));
  if (!group) {
    return items;
  }
  for (const line of group) {
    const key = line.itemName.toLocaleLowerCase('es-CO');
    const current = items.find(item => item.itemName.toLocaleLowerCase('es-CO') === key);
    if (current) {
      current.itemName = line.itemName;
      current.lastQuantity = line.quantity;
    } else {
      items.push({ itemName: line.itemName, lastQuantity: line.quantity });
    }
  }
  return items;
}
