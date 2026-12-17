import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { initPostgresPersistence } from '../src/db/postgresPersistence.js';
import { closePostgresPool, getPostgresPool } from '../src/db/postgresPool.js';
import { store } from '../src/db/store.js';
import { signHmacSha256 } from '../src/utils/crypto.js';

const testDbUrl = process.env.TEST_DATABASE_URL;
const describePg = testDbUrl ? describe : describe.skip;

describePg('PostgreSQL Transactional Concurrency, Idempotency & Crash Durability Integration', () => {
  const app = createApp();

  beforeAll(async () => {
    process.env.DATA_BACKEND = 'postgres';
    process.env.DATABASE_URL = testDbUrl;
    store.reset();

    const pool = getPostgresPool();
    await pool.query('DROP TABLE IF EXISTS marketsphere_runtime_state, ms_inventory_balances, ms_stock_reservations, ms_stock_ledger, ms_idempotency_keys, ms_webhook_events CASCADE');
    await initPostgresPersistence();
  }, 30_000);

  afterAll(async () => {
    await closePostgresPool();
    delete process.env.DATA_BACKEND;
  }, 15_000);

  async function loginAs(email: string): Promise<string> {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'MarketSphere123!' })
      .expect(200);
    return res.body.data.accessToken as string;
  }

  it('prevents overselling on concurrent PostgreSQL checkouts, deduplicates webhooks/refunds, and survives crash reload', async () => {
    const buyer1Token = await loginAs('buyer.alex@marketsphere.test');
    const buyer2Token = await loginAs('buyer.priya@marketsphere.test');
    const supportToken = await loginAs('support@marketsphere.test');

    // Both buyers add the last 1 unit of sku-dac-ltd
    await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyer1Token}`)
      .send({ skuId: 'sku-dac-ltd', quantity: 1 })
      .expect(201);
    await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyer2Token}`)
      .send({ skuId: 'sku-dac-ltd', quantity: 1 })
      .expect(201);

    const addr = { line1: '10 DB Way', city: 'Austin', state: 'TX', postalCode: '78701', country: 'US' };
    const [res1, res2] = await Promise.all([
      request(app)
        .post('/api/v1/checkout')
        .set('Authorization', `Bearer ${buyer1Token}`)
        .send({ idempotencyKey: 'pg-race-1', shippingAddress: addr }),
      request(app)
        .post('/api/v1/checkout')
        .set('Authorization', `Bearer ${buyer2Token}`)
        .send({ idempotencyKey: 'pg-race-2', shippingAddress: addr }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const pool = getPostgresPool();
    const balRow = await pool.query<{ on_hand: number; reserved: number }>(
      "SELECT on_hand, reserved FROM ms_inventory_balances WHERE id = 'sku-dac-ltd:wh-west-1'"
    );
    expect(balRow.rows[0]).toEqual({ on_hand: 1, reserved: 1 });

    const winnerBody = res1.status === 201 ? res1.body : res2.body;
    const winnerOrder = winnerBody.data.order;
    const winnerPayment = winnerBody.data.payment;

    // Concurrent duplicate signed payment webhooks
    const webhookPayload = {
      eventId: 'evt-pg-dup-1',
      eventType: 'payment.captured',
      providerPaymentId: winnerPayment.providerPaymentId,
      amountCents: winnerPayment.amountCents,
    };
    const sig = signHmacSha256(
      JSON.stringify(webhookPayload),
      process.env.WEBHOOK_PAYMENT_SECRET ?? 'sandbox-payment-webhook-secret'
    );

    const [wh1, wh2] = await Promise.all([
      request(app).post('/api/v1/webhooks/payment').set('x-webhook-signature', sig).send(webhookPayload),
      request(app).post('/api/v1/webhooks/payment').set('x-webhook-signature', sig).send(webhookPayload),
    ]);
    expect(wh1.status).toBe(200);
    expect(wh2.status).toBe(200);
    expect([wh1.body.data.duplicate, wh2.body.data.duplicate].sort()).toEqual([false, true]);

    const afterCommitBal = await pool.query<{ on_hand: number; reserved: number }>(
      "SELECT on_hand, reserved FROM ms_inventory_balances WHERE id = 'sku-dac-ltd:wh-west-1'"
    );
    expect(afterCommitBal.rows[0]).toEqual({ on_hand: 0, reserved: 0 });

    const whCount = await pool.query<{ cnt: string }>(
      "SELECT COUNT(*) AS cnt FROM ms_webhook_events WHERE dedupe_key = 'sandbox_pay:evt-pg-dup-1'"
    );
    expect(Number(whCount.rows[0]?.cnt)).toBe(1);

    // Return + concurrent duplicate refund protection
    const winnerBuyerToken = res1.status === 201 ? buyer1Token : buyer2Token;
    const retRes = await request(app)
      .post('/api/v1/returns')
      .set('Authorization', `Bearer ${winnerBuyerToken}`)
      .send({
        orderId: winnerOrder.id,
        orderItemId: winnerOrder.items[0].id,
        quantity: 1,
        reason: 'PG duplicate refund test',
      })
      .expect(201);

    const [ref1, ref2] = await Promise.all([
      request(app)
        .post(`/api/v1/returns/${retRes.body.data.id}/decide`)
        .set('Authorization', `Bearer ${supportToken}`)
        .send({ approve: true, idempotencyKey: 'pg-refund-key-1' }),
      request(app)
        .post(`/api/v1/returns/${retRes.body.data.id}/decide`)
        .set('Authorization', `Bearer ${supportToken}`)
        .send({ approve: true, idempotencyKey: 'pg-refund-key-1' }),
    ]);
    expect(ref1.status).toBe(200);
    expect(ref2.status).toBe(200);
    expect(store.payments.get(winnerPayment.id)!.refundedCents).toBe(29900);

    // Simulate process crash: wipe RAM completely, then reload from PostgreSQL
    store.reset();
    expect(store.orders.has(winnerOrder.id)).toBe(false);
    await initPostgresPersistence();
    expect(store.orders.has(winnerOrder.id)).toBe(true);
    expect(store.orders.get(winnerOrder.id)!.status).toBe('refunded');
    expect(store.payments.get(winnerPayment.id)!.refundedCents).toBe(29900);
    expect(store.inventoryBalances.get('sku-dac-ltd:wh-west-1')!.onHand).toBe(0);
    expect(crypto.randomUUID()).toBeTruthy();
  }, 90_000);
});
