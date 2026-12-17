import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { config } from '../src/config/env.js';
import { store } from '../src/db/store.js';
import { clearRateLimits } from '../src/middleware/rateLimit.js';
import { signHmacSha256 } from '../src/utils/crypto.js';

const app = createApp();

async function loginAs(email: string): Promise<string> {
  const res = await request(app).post('/api/v1/auth/login').send({
    email,
    password: 'MarketSphere123!',
  });
  expect(res.status).toBe(200);
  return res.body.data.accessToken as string;
}

describe('MarketSphere Commerce API, Concurrency, Security & Webhooks', () => {
  beforeEach(() => {
    process.env.DISABLE_RATE_LIMIT = 'true';
    clearRateLimits();
    store.reset();
  });

  it('supports auth lifecycle (register, login, refresh rotation, revocation)', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      email: 'new.buyer@marketsphere.test',
      password: 'StrongPassword99!',
      fullName: 'New Buyer',
      role: 'customer',
    });
    expect(reg.status).toBe(201);
    const { refreshToken } = reg.body.data;

    const refreshed = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.accessToken).toBeTruthy();

    // Replay of rotated refresh token must fail
    const replay = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
    expect(replay.status).toBe(401);
  });

  it('CAPSTONE RACE CONDITION: prevents overselling when two customers buy the last item simultaneously', async () => {
    const buyer1Token = await loginAs('buyer.alex@marketsphere.test');
    const buyer2Token = await loginAs('buyer.priya@marketsphere.test');

    // sku-dac-ltd has exactly 1 unit in stock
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

    const shippingAddress = {
      line1: '100 Market St',
      city: 'San Francisco',
      state: 'CA',
      postalCode: '94105',
      country: 'US',
    };

    const [res1, res2] = await Promise.all([
      request(app)
        .post('/api/v1/checkout')
        .set('Authorization', `Bearer ${buyer1Token}`)
        .send({ idempotencyKey: 'race-checkout-buyer1', shippingAddress }),
      request(app)
        .post('/api/v1/checkout')
        .set('Authorization', `Bearer ${buyer2Token}`)
        .send({ idempotencyKey: 'race-checkout-buyer2', shippingAddress }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const balance = store.inventoryBalances.get('sku-dac-ltd:wh-west-1')!;
    expect(balance.onHand).toBe(1);
    expect(balance.reserved).toBe(1);
  });

  it('handles full order lifecycle: checkout, signed webhook capture, duplicate webhook deduplication, shipping, return & idempotent refund', async () => {
    const buyerToken = await loginAs('buyer.alex@marketsphere.test');
    const sellerToken = await loginAs('seller.apex@marketsphere.test');
    const supportToken = await loginAs('support@marketsphere.test');

    await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ skuId: 'sku-keyb-blk', quantity: 2 })
      .expect(201);

    const checkoutRes = await request(app)
      .post('/api/v1/checkout')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        idempotencyKey: 'order-flow-001',
        discountCode: 'WELCOME10',
        shippingAddress: {
          line1: '450 Main Ave',
          city: 'Austin',
          state: 'TX',
          postalCode: '78701',
          country: 'US',
        },
      })
      .expect(201);

    const { order, payment } = checkoutRes.body.data;
    expect(order.discountCents).toBe(2980); // 10% of 29800

    // Duplicate checkout with same idempotencyKey must replay without double-reserving stock
    const replayCheckout = await request(app)
      .post('/api/v1/checkout')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        idempotencyKey: 'order-flow-001',
        discountCode: 'WELCOME10',
        shippingAddress: {
          line1: '450 Main Ave',
          city: 'Austin',
          state: 'TX',
          postalCode: '78701',
          country: 'US',
        },
      })
      .expect(200);
    expect(replayCheckout.body.data.idempotentReplay).toBe(true);

    // Reject unsigned payment webhook
    await request(app)
      .post('/api/v1/webhooks/payment')
      .send({ eventId: 'evt-bad', eventType: 'payment.captured', providerPaymentId: payment.providerPaymentId })
      .expect(401);

    // Valid signed payment capture webhook
    const capturePayload = {
      eventId: 'evt-cap-1',
      eventType: 'payment.captured',
      providerPaymentId: payment.providerPaymentId,
    };
    const captureSig = signHmacSha256(JSON.stringify(capturePayload), config.webhookPaymentSecret);

    const capRes = await request(app)
      .post('/api/v1/webhooks/payment')
      .set('x-webhook-signature', captureSig)
      .send(capturePayload)
      .expect(200);
    expect(capRes.body.data.orderStatus).toBe('confirmed');

    // Duplicate payment webhook must be deduplicated cleanly
    const dupCapRes = await request(app)
      .post('/api/v1/webhooks/payment')
      .set('x-webhook-signature', captureSig)
      .send(capturePayload)
      .expect(200);
    expect(dupCapRes.body.data.duplicate).toBe(true);

    // Seller creates shipping label
    const shipRes = await request(app)
      .post(`/api/v1/orders/${order.id}/ship`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ carrier: 'MarketShip Express' })
      .expect(201);
    expect(shipRes.body.data.trackingNumber).toMatch(/^MS/);

    // Customer requests return
    const retRes = await request(app)
      .post('/api/v1/returns')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        orderId: order.id,
        orderItemId: order.items[0].id,
        quantity: 1,
        reason: 'Keycap color mismatch',
      })
      .expect(201);

    // Support approves refund twice -> second call must be idempotent without double refund
    const approve1 = await request(app)
      .post(`/api/v1/returns/${retRes.body.data.id}/decide`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ approve: true, idempotencyKey: 'ref-key-1' })
      .expect(200);
    expect(approve1.body.data.payment.refundedCents).toBe(14900);

    const approve2 = await request(app)
      .post(`/api/v1/returns/${retRes.body.data.id}/decide`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ approve: true, idempotencyKey: 'ref-key-1' })
      .expect(200);
    expect(approve2.body.data.idempotentReplay).toBe(true);
    expect(store.payments.get(payment.id)!.refundedCents).toBe(14900);
  });

  it('enforces seller isolation, customer order privacy, and upload validation', async () => {
    const buyer1Token = await loginAs('buyer.alex@marketsphere.test');
    const buyer2Token = await loginAs('buyer.priya@marketsphere.test');
    const seller1Token = await loginAs('seller.apex@marketsphere.test');
    const seller2Token = await loginAs('seller.lumen@marketsphere.test');

    await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyer1Token}`)
      .send({ skuId: 'sku-keyb-blk', quantity: 1 })
      .expect(201);

    const orderRes = await request(app)
      .post('/api/v1/checkout')
      .set('Authorization', `Bearer ${buyer1Token}`)
      .send({
        idempotencyKey: 'privacy-order-1',
        shippingAddress: { line1: '10 Oak St', city: 'Boston', state: 'MA', postalCode: '02110', country: 'US' },
      })
      .expect(201);

    const orderId = orderRes.body.data.order.id;

    // Buyer 2 cannot view Buyer 1's order
    await request(app)
      .get(`/api/v1/orders/${orderId}`)
      .set('Authorization', `Bearer ${buyer2Token}`)
      .expect(403);

    // Seller 2 (Lumen) cannot view Seller 1 (Apex) order or restock Seller 1 SKU
    await request(app)
      .get(`/api/v1/orders/${orderId}`)
      .set('Authorization', `Bearer ${seller2Token}`)
      .expect(403);

    await request(app)
      .post('/api/v1/inventory/restock')
      .set('Authorization', `Bearer ${seller2Token}`)
      .send({ skuId: 'sku-keyb-blk', warehouseId: 'wh-east-1', quantity: 5, idempotencyKey: 'bad-restock' })
      .expect(403);

    // Unsafe file upload MIME must be rejected
    await request(app)
      .post('/api/v1/uploads/product-image')
      .set('Authorization', `Bearer ${seller1Token}`)
      .send({ filename: 'evil.exe', contentType: 'application/x-msdownload', sizeBytes: 1024 })
      .expect(400);
  });

  it('releases expired stock reservations safely', async () => {
    const buyerToken = await loginAs('buyer.alex@marketsphere.test');
    const whToken = await loginAs('warehouse@marketsphere.test');

    await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ skuId: 'sku-dac-ltd', quantity: 1 })
      .expect(201);

    await request(app)
      .post('/api/v1/checkout')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        idempotencyKey: 'expire-test-1',
        shippingAddress: { line1: '10 Pine', city: 'Seattle', state: 'WA', postalCode: '98101', country: 'US' },
      })
      .expect(201);

    // Force reservation expiry timestamp into the past
    for (const r of store.stockReservations.values()) {
      r.expiresAt = new Date(Date.now() - 60_000).toISOString();
    }

    const sweep = await request(app)
      .post('/api/v1/inventory/expire-reservations')
      .set('Authorization', `Bearer ${whToken}`)
      .expect(200);
    expect(sweep.body.data.releasedCount).toBe(1);
    expect(store.inventoryBalances.get('sku-dac-ltd:wh-west-1')!.reserved).toBe(0);
  });

  it('supports recommendations, pricing preview, cart PATCH, seller profile, and sandbox payment capture', async () => {
    const buyerToken = await loginAs('buyer.alex@marketsphere.test');
    const sellerToken = await loginAs('seller.apex@marketsphere.test');

    const recRes = await request(app).get('/api/v1/recommendations?category=Audio').expect(200);
    expect(recRes.body.data.items.length).toBeGreaterThan(0);

    const priceRes = await request(app)
      .post('/api/v1/pricing/preview')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ skuId: 'sku-keyb-blk', quantity: 2, discountCode: 'WELCOME10' })
      .expect(200);
    expect(priceRes.body.data.subtotal_cents).toBe(29800);
    expect(priceRes.body.data.discount_cents).toBe(2980);

    const sellerMe = await request(app)
      .get('/api/v1/sellers/me')
      .set('Authorization', `Bearer ${sellerToken}`)
      .expect(200);
    expect(sellerMe.body.data.id).toBe('sel-apex-1');

    await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ skuId: 'sku-keyb-blk', quantity: 1 })
      .expect(201);

    const patchCart = await request(app)
      .patch('/api/v1/cart/items/sku-keyb-blk')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ quantity: 2 })
      .expect(200);
    expect(patchCart.body.data.items[0].quantity).toBe(2);

    const orderRes = await request(app)
      .post('/api/v1/checkout')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        idempotencyKey: 'sandbox-capture-1',
        shippingAddress: { line1: '200 Market St', city: 'Austin', state: 'TX', postalCode: '78701', country: 'US' },
      })
      .expect(201);

    const captureRes = await request(app)
      .post(`/api/v1/orders/${orderRes.body.data.order.id}/capture-sandbox`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .expect(200);
    expect(captureRes.body.data.order.status).toBe('confirmed');
    expect(captureRes.body.data.payment.status).toBe('captured');
  });
});
