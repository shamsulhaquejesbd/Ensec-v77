import type {
  CIDStockReceipt,
  FinishedGoodsProductionReceipt,
  OpeningStockRecord,
  PrimaryReturnRecord,
  Product,
  SalesOrder,
  StockAdjustmentRecord,
  StockIssueRecord,
  StockTransfer,
  Warehouse,
} from '../types/erp.ts';

export interface InventoryStockLedgerSources {
  products: Product[];
  warehouses: Warehouse[];
  openingStockRecords: OpeningStockRecord[];
  cidStockReceipts: CIDStockReceipt[];
  finishedGoodsProductionReceipts?: FinishedGoodsProductionReceipt[];
  stockTransfers: StockTransfer[];
  stockIssueRecords: StockIssueRecord[];
  salesOrders: SalesOrder[];
  primaryReturnRecords: PrimaryReturnRecord[];
  stockAdjustmentRecords: StockAdjustmentRecord[];
}

function normalizeText(val?: string | number | null): string {
  return String(val ?? '').trim().toLowerCase();
}

function stripWhPrefix(val?: string | number | null): string {
  return normalizeText(val).replace(/^wh-/, '');
}

function stripProdPrefix(val?: string | number | null): string {
  return normalizeText(val).replace(/^(fp-|prod-|p-)/, '');
}

function matchesWarehouseDirect(
  recWhId: string | number | undefined | null,
  recWhName: string | undefined | null,
  targetWhId: string,
  targetWhNameLower: string
): boolean {
  const rId = normalizeText(recWhId);
  const tId = normalizeText(targetWhId);
  const rName = normalizeText(recWhName);

  if (rId && tId) {
    if (rId === tId) return true;
    const rStripped = stripWhPrefix(rId);
    const tStripped = stripWhPrefix(tId);
    if (rStripped && tStripped && rStripped === tStripped) return true;
  }

  if (rName && targetWhNameLower) {
    if (
      rName === targetWhNameLower ||
      targetWhNameLower.includes(rName) ||
      rName.includes(targetWhNameLower)
    ) {
      return true;
    }
  }

  return false;
}

function matchesWarehouse(
  recWhId: string | number | undefined | null,
  recWhName: string | undefined | null,
  targetWhId: string,
  targetWhNameLower: string,
  allWarehouses: Warehouse[] = [],
  allowDefaultFirst = false
): boolean {
  if (matchesWarehouseDirect(recWhId, recWhName, targetWhId, targetWhNameLower)) {
    return true;
  }

  const firstWarehouseId = allWarehouses[0]?.id;
  if (allowDefaultFirst && firstWarehouseId && String(targetWhId) === String(firstWarehouseId)) {
    const matchedAnyWarehouse = allWarehouses.some((w) =>
      matchesWarehouseDirect(recWhId, recWhName, w.id, normalizeText(w.name))
    );
    if (!matchedAnyWarehouse) {
      return true;
    }
  }

  return false;
}

function matchesProduct(
  recProdId: string | number | undefined | null,
  recCode: string | undefined | null,
  recModel: string | undefined | null,
  recName: string | undefined | null,
  prod: Product
): boolean {
  const tId = normalizeText(prod.id);
  const tCode = normalizeText(prod.code);
  const tModel = normalizeText(prod.model);
  const tName = normalizeText(prod.name);

  const rId = normalizeText(recProdId);
  const rCode = normalizeText(recCode);
  const rModel = normalizeText(recModel);
  const rName = normalizeText(recName);

  if (rId && tId) {
    if (rId === tId) return true;
    const rStripped = stripProdPrefix(rId);
    const tStripped = stripProdPrefix(tId);
    if (rStripped && tStripped && rStripped === tStripped) return true;
  }

  if (tCode && ((rCode && rCode === tCode) || (rModel && rModel === tCode) || (rId && rId === tCode))) {
    return true;
  }

  if (tModel && ((rModel && rModel === tModel) || (rCode && rCode === tModel))) {
    return true;
  }

  if (tName && rName && rName === tName) {
    return true;
  }

  return false;
}

export function calculateInvoicedSalesDeduction(
  warehouseId: string,
  productId: string,
  sources: Pick<InventoryStockLedgerSources, 'products' | 'warehouses' | 'salesOrders'>
): number {
  const prod = (sources.products || []).find((p) => String(p.id) === String(productId));
  const wh = (sources.warehouses || []).find((w) => String(w.id) === String(warehouseId));
  if (!prod || !wh) return 0;

  return (sources.salesOrders || [])
    .filter((so) => {
      if (so.status === 'Cancelled' || so.status === 'Rejected') return false;

      const s = (so.status || '').toLowerCase().trim();
      const isInvoiced =
        s.includes('invoice') ||
        s.includes('dispatch') ||
        s === 'delivered' ||
        Boolean((so.invoiceNumber && so.invoiceNumber.trim()) || ((so as any).invoiceNo && String((so as any).invoiceNo).trim()));

      if (!isInvoiced) return false;

      const orderWhId = String(so.warehouseId || '').toLowerCase().trim();
      const curWhId = String(warehouseId || '').toLowerCase().trim();
      const orderWhName = (so.warehouseName || '').toLowerCase().trim();
      const curWhName = (wh.name || '').toLowerCase().trim();

      return (
        orderWhId === curWhId ||
        (Boolean(orderWhId) && Boolean(curWhId) && orderWhId.replace('wh-', '') === curWhId.replace('wh-', '')) ||
        (Boolean(orderWhName) && Boolean(curWhName) && (orderWhName === curWhName || curWhName.includes(orderWhName) || orderWhName.includes(curWhName))) ||
        (!orderWhId && String(warehouseId) === String(sources.warehouses[0]?.id))
      );
    })
    .reduce((sum, so) => {
      const matchingItems = (so.items || []).filter((item) => {
        const itemProdId = String(item.productId || '').toLowerCase().trim();
        const targetProdId = String(prod.id || '').toLowerCase().trim();
        const targetProdCode = String(prod.code || '').toLowerCase().trim();
        const itemProdName = (item.productName || '').toLowerCase().trim();
        const targetProdName = (prod.name || '').toLowerCase().trim();

        return (
          itemProdId === targetProdId ||
          (Boolean(targetProdCode) && (itemProdId === targetProdCode || ((item as any).sku && String((item as any).sku).toLowerCase().trim() === targetProdCode))) ||
          (Boolean(itemProdId) && Boolean(targetProdId) && itemProdId.replace(/^(fp-|prod-|p-)/, '') === targetProdId.replace(/^(fp-|prod-|p-)/, '')) ||
          (Boolean(itemProdName) && Boolean(targetProdName) && (itemProdName === targetProdName || targetProdName.includes(itemProdName) || itemProdName.includes(targetProdName)))
        );
      });
      return sum + matchingItems.reduce((iSum, item) => iSum + (Number(item.quantity) || 0), 0);
    }, 0);
}

/**
 * Computes current live finished goods stock (in units/pcs) for a specific product in a specific warehouse,
 * matching InventoryStockPage ledger rules (Opening + CID Receipts + FG Production Receipts + Transfers In - Transfers Out - Issues - Invoiced Sales + Primary Returns + Adjustments).
 */
export function calculateProductWarehouseStock(
  warehouseId: string,
  productId: string,
  sources: InventoryStockLedgerSources
): number {
  const prod = (sources.products || []).find((p) => String(p.id) === String(productId));
  const wh = (sources.warehouses || []).find((w) => String(w.id) === String(warehouseId));
  if (!prod || !wh) return 0;

  const allWarehouses = sources.warehouses || [];
  const whNameLower = (wh.name || '').trim().toLowerCase();
  const prodCodeLower = (prod.code || '').trim().toLowerCase();
  const prodNameLower = (prod.name || '').trim().toLowerCase();

  // 1. Opening stock
  const openingStock = (sources.openingStockRecords || [])
    .filter((rec: any) => {
      const matchWh = matchesWarehouse(rec.warehouseId, rec.warehouseName, warehouseId, whNameLower, allWarehouses);
      const matchProd = matchesProduct(rec.productId, rec.sku || rec.productCode, rec.model, rec.productName, prod);
      return matchWh && matchProd;
    })
    .reduce((sum: number, rec: any) => sum + (Number(rec.quantity) || 0), 0);

  // 2. CID stock receipts (inward) + track MRRs that already have line items so we don't double-count FG production receipts
  const cidMrrsWithItems = new Set<string>();
  (sources.cidStockReceipts || []).forEach((receipt: any) => {
    if (receipt.status === 'Rejected') return;
    const mrr = normalizeText(receipt.mrrNumber);
    const hasPositiveItem = (receipt.items || []).some(
      (it: any) => (Number(it.receivedQty ?? it.quantity) || 0) > 0
    );
    if (mrr && hasPositiveItem) {
      cidMrrsWithItems.add(mrr);
    }
  });

  const cidStock = (sources.cidStockReceipts || [])
    .filter((receipt: any) => {
      const matchWh = matchesWarehouse(
        receipt.warehouseId,
        receipt.warehouseName,
        warehouseId,
        whNameLower,
        allWarehouses,
        true
      );
      return matchWh && receipt.status !== 'Rejected';
    })
    .reduce((sum: number, receipt: any) => {
      const matchingItems = (receipt.items || []).filter((item: any) =>
        matchesProduct(item.productId, item.sku || item.productCode, item.model, item.productName, prod)
      );
      return sum + matchingItems.reduce((iSum: number, item: any) => iSum + (Number(item.receivedQty ?? item.quantity) || 0), 0);
    }, 0);

  // 2b. Finished Goods Production Receipts (fallback for FG receipts without a matching CID receipt item line)
  const fgProductionStock = (sources.finishedGoodsProductionReceipts || [])
    .filter((fgr: any) => {
      if (fgr.status === 'Rejected') return false;
      const receiptNo = normalizeText(fgr.receiptNumber);
      if (receiptNo && cidMrrsWithItems.has(receiptNo)) return false;

      const matchWh = matchesWarehouse(
        fgr.warehouseId,
        fgr.warehouseName,
        warehouseId,
        whNameLower,
        allWarehouses,
        true
      );
      const matchProd = matchesProduct(
        fgr.productId,
        fgr.productCode,
        fgr.model,
        fgr.productName,
        prod
      );
      return matchWh && matchProd;
    })
    .reduce((sum: number, fgr: any) => sum + (Number(fgr.acceptedQty) || 0), 0);

  // 3. Stock Transfers IN (received at destination)
  const transfersIn = (sources.stockTransfers || [])
    .filter((t: any) => {
      const matchDest =
        matchesWarehouse(
          t.destWarehouseId ?? t.toWarehouseId ?? t.destinationWarehouseId ?? t.destination_warehouse_id,
          t.destWarehouseName ?? t.toWarehouseName ?? t.destinationWarehouseName,
          warehouseId,
          whNameLower,
          allWarehouses
        );

      const isReceived =
        t.status === 'Received' ||
        t.status === 'Received at Destination' ||
        t.status === 'Received & Verified' ||
        t.status === 'Completed';

      return Boolean(matchDest && isReceived);
    })
    .reduce((sum: number, t: any) => {
      if (t.items && t.items.length > 0) {
        const matchingItems = t.items.filter((item: any) => {
          const itemName = (item.productName || '').trim().toLowerCase();
          return (
            matchesProduct(item.productId, item.sku || item.productCode, item.model, item.productName, prod) ||
            (Boolean(prodNameLower) && Boolean(itemName) && (prodNameLower.includes(itemName) || itemName.includes(prodNameLower)))
          );
        });
        if (matchingItems.length > 0) {
          return sum + matchingItems.reduce((iSum: number, it: any) => iSum + (Number(it.quantity) || 0), 0);
        }
      }

      const tName = (t.productName || '').trim().toLowerCase();
      const matchProd =
        matchesProduct(t.productId, t.productCode || t.sku, t.model, t.productName, prod) ||
        (Boolean(prodNameLower) && Boolean(tName) && (prodNameLower.includes(tName) || tName.includes(prodNameLower)));

      if (matchProd) {
        return sum + (Number(t.quantity || t.totalQuantity) || 0);
      }
      return sum;
    }, 0);

  // 4. Stock Transfers OUT
  const transfersOut = (sources.stockTransfers || [])
    .filter((t: any) => {
      const matchSrc = matchesWarehouse(
        t.sourceWarehouseId ?? t.fromWarehouseId ?? t.source_warehouse_id,
        t.sourceWarehouseName ?? t.fromWarehouseName,
        warehouseId,
        whNameLower,
        allWarehouses
      );

      const isDeductible =
        t.status === 'Received' ||
        t.status === 'Received at Destination' ||
        t.status === 'Received & Verified' ||
        t.status === 'Completed' ||
        t.status === 'In Transit' ||
        t.status === 'Dispatched';

      return Boolean(matchSrc && isDeductible);
    })
    .reduce((sum: number, t: any) => {
      if (t.items && t.items.length > 0) {
        const matchingItems = t.items.filter((item: any) => {
          const itemName = (item.productName || '').trim().toLowerCase();
          return (
            matchesProduct(item.productId, item.sku || item.productCode, item.model, item.productName, prod) ||
            (Boolean(prodNameLower) && Boolean(itemName) && (prodNameLower.includes(itemName) || itemName.includes(prodNameLower)))
          );
        });
        if (matchingItems.length > 0) {
          return sum + matchingItems.reduce((iSum: number, it: any) => iSum + (Number(it.quantity) || 0), 0);
        }
      }

      const tName = (t.productName || '').trim().toLowerCase();
      const matchProd =
        matchesProduct(t.productId, t.productCode || t.sku, t.model, t.productName, prod) ||
        (Boolean(prodNameLower) && Boolean(tName) && (prodNameLower.includes(tName) || tName.includes(prodNameLower)));

      if (matchProd) {
        return sum + (Number(t.quantity || t.totalQuantity) || 0);
      }
      return sum;
    }, 0);

  // 5. Stock Issues OUT
  const issuesOut = (sources.stockIssueRecords || [])
    .filter((rec: any) =>
      matchesWarehouse(
        rec.warehouseId ?? rec.sourceWarehouseId,
        rec.warehouseName,
        warehouseId,
        whNameLower,
        allWarehouses
      )
    )
    .reduce((sum: number, rec: any) => {
      const matchingItems = (rec.items || []).filter((item: any) =>
        matchesProduct(item.productId, item.sku || item.productCode, item.model, item.productName, prod)
      );
      return sum + matchingItems.reduce((iSum: number, item: any) => iSum + (Number(item.quantity) || 0), 0);
    }, 0);

  // 6. Invoiced Sales Orders OUT
  const invoicedSalesOut = calculateInvoicedSalesDeduction(warehouseId, productId, sources);

  // 7. Primary Returns IN
  const returnsIn = (sources.primaryReturnRecords || [])
    .filter((rec: any) => {
      const matchWh = String(rec.warehouseId) === String(warehouseId);
      const matchProd =
        String(rec.productId) === String(productId) ||
        (rec.sku && rec.sku.trim().toLowerCase() === prodCodeLower);
      return matchWh && matchProd;
    })
    .reduce((sum: number, rec: any) => sum + (Number(rec.quantity) || 0), 0);

  // 8. Stock Adjustments
  const adjustments = (sources.stockAdjustmentRecords || [])
    .filter((rec: any) => {
      const matchWh = String(rec.warehouseId) === String(warehouseId);
      const matchProd =
        String(rec.productId) === String(productId) ||
        (rec.sku && rec.sku.trim().toLowerCase() === prodCodeLower);
      return matchWh && matchProd;
    })
    .reduce((sum: number, rec: any) => sum + (Number(rec.qtyDelta ?? (rec.newQty - rec.previousQty)) || 0), 0);

  const netCalculated =
    openingStock +
    cidStock +
    fgProductionStock +
    transfersIn -
    transfersOut -
    issuesOut -
    invoicedSalesOut +
    returnsIn +
    adjustments;

  return Math.max(0, netCalculated);
}

/**
 * Computes total live finished goods stock across all warehouses for a given product.
 */
export function calculateTotalProductStock(
  productId: string,
  sources: InventoryStockLedgerSources
): number {
  return (sources.warehouses || []).reduce(
    (sum, wh) => sum + calculateProductWarehouseStock(wh.id, productId, sources),
    0
  );
}
