import crypto from 'node:crypto';
import { store, type OrderRecord, type PaymentRecord } from '../db/store.js';

/**
 * Atomically commits active stock reservations for an order when payment is captured.
 * Shared by both signed payment webhooks and sandbox payment capture simulation.
 */
export function commitOrderPaymentCapture(
  order: OrderRecord,
  payment: PaymentRecord,
  nowIso: string
): void {
  if (payment.status === 'captured') return;

  payment.status = 'captured';
  payment.updatedAt = nowIso;
  if (order.status === 'pending_payment') {
    order.status = 'confirmed';
    order.updatedAt = nowIso;
  }

  for (const resv of store.stockReservations.values()) {
    if (resv.orderId === order.id && resv.status === 'active') {
      const bal = store.inventoryBalances.get(`${resv.skuId}:${resv.warehouseId}`);
      if (bal) {
        bal.onHand = Math.max(0, bal.onHand - resv.quantity);
        bal.reserved = Math.max(0, bal.reserved - resv.quantity);
        bal.version += 1;
        bal.updatedAt = nowIso;
      }
      resv.status = 'committed';
      store.stockLedger.push({
        id: crypto.randomUUID(),
        skuId: resv.skuId,
        warehouseId: resv.warehouseId,
        delta: -resv.quantity,
        movementType: 'commit',
        referenceType: 'payment_capture',
        referenceId: payment.id,
        idempotencyKey: `commit:${order.id}:${resv.skuId}`,
        createdAt: nowIso,
      });
    }
  }
}
