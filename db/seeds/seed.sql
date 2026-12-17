-- MarketSphere Synthetic Seed Data (Safe for educational/sandbox use only)

INSERT INTO users (id, email, password_hash, full_name, role) VALUES
  ('11111111-1111-1111-1111-111111111111', 'admin@marketsphere.test', '$2b$10$syntheticHashAdmin', 'Morgan Platform Admin', 'admin'),
  ('22222222-2222-2222-2222-222222222222', 'seller.apex@marketsphere.test', '$2b$10$syntheticHashSeller1', 'Elena Vance (Apex Gear)', 'seller'),
  ('33333333-3333-3333-3333-333333333333', 'seller.lumen@marketsphere.test', '$2b$10$syntheticHashSeller2', 'Marcus Chen (Lumen Audio)', 'seller'),
  ('44444444-4444-4444-4444-444444444444', 'buyer.alex@marketsphere.test', '$2b$10$syntheticHashBuyer1', 'Alex Rivera', 'customer'),
  ('55555555-5555-5555-5555-555555555555', 'buyer.priya@marketsphere.test', '$2b$10$syntheticHashBuyer2', 'Priya Nair', 'customer'),
  ('66666666-6666-6666-6666-666666666666', 'warehouse@marketsphere.test', '$2b$10$syntheticHashWarehouse', 'Samira Ortiz', 'warehouse_operator'),
  ('77777777-7777-7777-7777-777777777777', 'support@marketsphere.test', '$2b$10$syntheticHashSupport', 'Jordan Taylor', 'support_agent')
ON CONFLICT (email) DO NOTHING;

INSERT INTO sellers (id, owner_user_id, store_name, legal_name, tax_id, support_email, status, commission_bps) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', '22222222-2222-2222-2222-222222222222', 'Apex Gear Co.', 'Apex Gear Commerce LLC', 'TAX-APEX-001', 'support@apexgear.test', 'approved', 1200),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', '33333333-3333-3333-3333-333333333333', 'Lumen Audio Labs', 'Lumen Audio Labs Inc.', 'TAX-LUMEN-002', 'care@lumenaudio.test', 'approved', 1000)
ON CONFLICT (store_name) DO NOTHING;

INSERT INTO warehouses (id, seller_id, code, name, region) VALUES
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'WH-US-EAST-1', 'Newark Fulfillment Hub', 'us-east'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'WH-US-WEST-1', 'Oakland Audio Depot', 'us-west')
ON CONFLICT (code) DO NOTHING;

INSERT INTO discounts (id, code, discount_type, value, min_subtotal_cents, max_uses, valid_until) VALUES
  ('cccccccc-cccc-cccc-cccc-ccccccccccc1', 'WELCOME10', 'percentage', 10, 5000, 1000, NOW() + INTERVAL '365 days'),
  ('cccccccc-cccc-cccc-cccc-ccccccccccc2', 'SAVE20USD', 'fixed_cents', 2000, 15000, 500, NOW() + INTERVAL '365 days')
ON CONFLICT (code) DO NOTHING;
