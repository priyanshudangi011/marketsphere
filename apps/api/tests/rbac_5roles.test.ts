import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { store } from '../src/db/store.js';

const app = createApp();

async function loginAs(email: string): Promise<string> {
  const res = await request(app)
    .post('/api/v1/auth/login')
    .send({ email, password: 'MarketSphere123!' })
    .expect(200);
  return res.body.data.accessToken as string;
}

describe('Five-Role RBAC & Authorization Boundary Verification', () => {
  beforeEach(() => {
    store.reset();
  });

  it('enforces authorization boundaries for customer, seller, warehouse_operator, support_agent, and admin', async () => {
    const customerToken = await loginAs('buyer.alex@marketsphere.test');
    const sellerToken = await loginAs('seller.apex@marketsphere.test');
    const warehouseToken = await loginAs('warehouse@marketsphere.test');
    const supportToken = await loginAs('support@marketsphere.test');
    const adminToken = await loginAs('admin@marketsphere.test');

    // 1. Customer boundaries
    await request(app).get('/api/v1/inventory').set('Authorization', `Bearer ${customerToken}`).expect(403);
    await request(app).get('/api/v1/sellers').set('Authorization', `Bearer ${customerToken}`).expect(403);
    await request(app).get('/api/v1/ai/observability').set('Authorization', `Bearer ${customerToken}`).expect(403);

    // 2. Seller boundaries
    await request(app).get('/api/v1/sellers/me').set('Authorization', `Bearer ${sellerToken}`).expect(200);
    await request(app).get('/api/v1/sellers/sel-lumen-2/settlements').set('Authorization', `Bearer ${sellerToken}`).expect(403);
    await request(app).post('/api/v1/sellers/sel-apex-1/approve').set('Authorization', `Bearer ${sellerToken}`).expect(403);
    await request(app).post('/api/v1/inventory/expire-reservations').set('Authorization', `Bearer ${sellerToken}`).expect(403);

    // 3. Warehouse operator boundaries
    const whInv = await request(app).get('/api/v1/inventory').set('Authorization', `Bearer ${warehouseToken}`).expect(200);
    expect(whInv.body.data.length).toBeGreaterThanOrEqual(5); // Sees all warehouses/SKUs
    await request(app)
      .post('/api/v1/inventory/restock')
      .set('Authorization', `Bearer ${warehouseToken}`)
      .send({ skuId: 'sku-dac-ltd', warehouseId: 'wh-west-1', quantity: 2, idempotencyKey: 'wh-restock-1' })
      .expect(200);
    await request(app)
      .post('/api/v1/inventory/expire-reservations')
      .set('Authorization', `Bearer ${warehouseToken}`)
      .expect(200);
    await request(app).get('/api/v1/ai/observability').set('Authorization', `Bearer ${warehouseToken}`).expect(403);
    await request(app).post('/api/v1/sellers/sel-apex-1/approve').set('Authorization', `Bearer ${warehouseToken}`).expect(403);

    // 4. Support agent boundaries
    await request(app).get('/api/v1/sellers').set('Authorization', `Bearer ${supportToken}`).expect(200);
    await request(app).get('/api/v1/returns').set('Authorization', `Bearer ${supportToken}`).expect(200);
    await request(app).get('/api/v1/ai/observability').set('Authorization', `Bearer ${supportToken}`).expect(200);
    await request(app)
      .post('/api/v1/ai/admin/config')
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ enabled: false })
      .expect(403);
    await request(app).post('/api/v1/sellers/sel-apex-1/suspend').set('Authorization', `Bearer ${supportToken}`).expect(403);
    await request(app).get('/api/v1/inventory').set('Authorization', `Bearer ${supportToken}`).expect(403);

    // 5. Admin governance permissions
    await request(app).get('/api/v1/ai/observability').set('Authorization', `Bearer ${adminToken}`).expect(200);
    await request(app)
      .post('/api/v1/ai/admin/config')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ promptVersion: 'v1.1.0' })
      .expect(200);
    await request(app)
      .post('/api/v1/ai/admin/config')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ promptVersion: 'v1.2.0' })
      .expect(200);
  });
});
