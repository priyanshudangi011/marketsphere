import crypto from 'node:crypto';
import type {
  OrderStatus,
  PaymentStatus,
  ReturnStatus,
  SellerStatus,
  ShipmentStatus,
  UserRole,
} from '@marketsphere/shared';
import { computeDeterministicEmbedding, hashPassword, sha256 } from '../utils/crypto.js';

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
}

export interface RefreshTokenRecord {
  id: string;
  userId: string;
  tokenHash: string;
  revokedAt?: string;
  expiresAt: string;
}

export interface SellerRecord {
  id: string;
  ownerUserId: string;
  storeName: string;
  legalName: string;
  taxId: string;
  supportEmail: string;
  status: SellerStatus;
  commissionBps: number;
  createdAt: string;
}

export interface WarehouseRecord {
  id: string;
  sellerId: string;
  code: string;
  name: string;
  region: string;
  isActive: boolean;
}

export interface ProductRecord {
  id: string;
  sellerId: string;
  title: string;
  slug: string;
  description: string;
  category: string;
  brand: string;
  attributes: Record<string, string | number | boolean>;
  isPublished: boolean;
  createdAt: string;
}

export interface SkuRecord {
  id: string;
  productId: string;
  sellerId: string;
  skuCode: string;
  title: string;
  priceCents: number;
  currency: string;
  isActive: boolean;
}

export interface InventoryBalanceRecord {
  id: string;
  skuId: string;
  warehouseId: string;
  onHand: number;
  reserved: number;
  version: number;
  updatedAt: string;
}

export interface StockLedgerRecord {
  id: string;
  skuId: string;
  warehouseId: string;
  delta: number;
  movementType: 'restock' | 'reserve' | 'release' | 'commit' | 'return_restock' | 'adjustment';
  referenceType: string;
  referenceId: string;
  idempotencyKey: string;
  createdAt: string;
}

export interface StockReservationRecord {
  id: string;
  skuId: string;
  warehouseId: string;
  orderId?: string;
  userId: string;
  quantity: number;
  status: 'active' | 'committed' | 'released' | 'expired';
  idempotencyKey: string;
  expiresAt: string;
  createdAt: string;
}

export interface CartItemRecord {
  skuId: string;
  quantity: number;
  addedAt: string;
}

export interface DiscountRecord {
  id: string;
  code: string;
  discountType: 'percentage' | 'fixed_cents';
  value: number;
  minSubtotalCents: number;
  maxUses?: number;
  usedCount: number;
  validUntil: string;
  isActive: boolean;
}

export interface OrderItemRecord {
  id: string;
  orderId: string;
  skuId: string;
  sellerId: string;
  warehouseId: string;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
  commissionCents: number;
  fulfillmentStatus: 'pending' | 'picking' | 'shipped' | 'delivered' | 'returned';
}

export interface OrderRecord {
  id: string;
  customerId: string;
  status: OrderStatus;
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  shippingCents: number;
  totalCents: number;
  currency: string;
  discountCode?: string;
  shippingAddress: {
    line1: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  idempotencyKey: string;
  items: OrderItemRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  provider: string;
  providerPaymentId: string;
  amountCents: number;
  refundedCents: number;
  currency: string;
  status: PaymentStatus;
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface WebhookEventRecord {
  id: string;
  provider: string;
  eventId: string;
  eventType: string;
  payloadHash: string;
  processedAt: string;
}

export interface ShipmentRecord {
  id: string;
  orderId: string;
  sellerId: string;
  carrier: string;
  trackingNumber: string;
  status: ShipmentStatus;
  labelUrl: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReturnRecord {
  id: string;
  orderId: string;
  orderItemId: string;
  customerId: string;
  quantity: number;
  reason: string;
  status: ReturnStatus;
  refundAmountCents: number;
  idempotencyKey?: string;
  reviewedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewRecord {
  id: string;
  productId: string;
  customerId: string;
  rating: number;
  title: string;
  comment: string;
  createdAt: string;
}

export interface SettlementRecord {
  id: string;
  sellerId: string;
  periodStart: string;
  periodEnd: string;
  grossSalesCents: number;
  commissionCents: number;
  refundsCents: number;
  netPayoutCents: number;
  status: 'pending' | 'approved' | 'paid';
  createdAt: string;
}

export interface AiKnowledgeChunkRecord {
  id: string;
  sourceType: 'product' | 'policy' | 'order_summary' | 'seller_guide' | 'faq';
  sourceId: string;
  tenantId: string;
  accessScope: 'public' | 'customer_owner' | 'seller_owner' | 'support_internal' | 'admin_only';
  allowedRoles: UserRole[];
  content: string;
  contentHash: string;
  metadata: Record<string, string>;
  embeddingVersion: string;
  embedding: number[];
  isRevoked: boolean;
  retentionUntil?: string;
  createdAt: string;
}

export interface AiRequestLogRecord {
  id: string;
  correlationId: string;
  userId?: string;
  userRole: string;
  promptVersion: string;
  provider: string;
  model: string;
  status: 'success' | 'fallback' | 'blocked_security' | 'rate_limited' | 'error';
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number;
  citedChunkIds: string[];
  helpfulFeedback?: boolean;
  feedbackCorrection?: string;
  createdAt: string;
}

export interface AgentWorkflowRunRecord {
  id: string;
  correlationId: string;
  userId: string;
  userRole: UserRole;
  workflowName: string;
  currentState:
    | 'planned'
    | 'retrieving'
    | 'awaiting_approval'
    | 'executing_tool'
    | 'completed'
    | 'rejected'
    | 'escalated'
    | 'failed';
  stepCount: number;
  maxSteps: number;
  statePayload: Record<string, unknown>;
  proposedAction?: {
    toolName: string;
    arguments: Record<string, unknown>;
    summary: string;
  };
  idempotencyKey: string;
  approvedBy?: string;
  approvedAt?: string;
  approvalReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditEventRecord {
  id: string;
  correlationId: string;
  actorId?: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export class MemoryStore {
  users = new Map<string, UserRecord>();
  refreshTokens = new Map<string, RefreshTokenRecord>();
  sellers = new Map<string, SellerRecord>();
  warehouses = new Map<string, WarehouseRecord>();
  products = new Map<string, ProductRecord>();
  skus = new Map<string, SkuRecord>();
  inventoryBalances = new Map<string, InventoryBalanceRecord>();
  stockLedger: StockLedgerRecord[] = [];
  stockReservations = new Map<string, StockReservationRecord>();
  carts = new Map<string, CartItemRecord[]>();
  discounts = new Map<string, DiscountRecord>();
  orders = new Map<string, OrderRecord>();
  payments = new Map<string, PaymentRecord>();
  webhookEvents = new Map<string, WebhookEventRecord>();
  shipments = new Map<string, ShipmentRecord>();
  returns = new Map<string, ReturnRecord>();
  reviews = new Map<string, ReviewRecord>();
  settlements = new Map<string, SettlementRecord>();
  aiKnowledgeChunks = new Map<string, AiKnowledgeChunkRecord>();
  aiRequestLogs: AiRequestLogRecord[] = [];
  agentWorkflowRuns = new Map<string, AgentWorkflowRunRecord>();
  auditEvents: AuditEventRecord[] = [];

  private lockQueue: Promise<void> = Promise.resolve();

  constructor() {
    this.seed();
  }

  /**
   * Serializes critical inventory / checkout mutations (equivalent to PostgreSQL
   * SELECT ... FOR UPDATE row locking inside a SERIALIZABLE/READ COMMITTED transaction).
   */
  async withLock<T>(fn: () => Promise<T> | T): Promise<T> {
    const previous = this.lockQueue;
    let release!: () => void;
    this.lockQueue = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  reset(): void {
    this.users.clear();
    this.refreshTokens.clear();
    this.sellers.clear();
    this.warehouses.clear();
    this.products.clear();
    this.skus.clear();
    this.inventoryBalances.clear();
    this.stockLedger = [];
    this.stockReservations.clear();
    this.carts.clear();
    this.discounts.clear();
    this.orders.clear();
    this.payments.clear();
    this.webhookEvents.clear();
    this.shipments.clear();
    this.returns.clear();
    this.reviews.clear();
    this.settlements.clear();
    this.aiKnowledgeChunks.clear();
    this.aiRequestLogs = [];
    this.agentWorkflowRuns.clear();
    this.auditEvents = [];
    this.seed();
  }

  exportSnapshot(): Record<string, unknown> {
    return {
      users: Array.from(this.users.entries()),
      refreshTokens: Array.from(this.refreshTokens.entries()),
      sellers: Array.from(this.sellers.entries()),
      warehouses: Array.from(this.warehouses.entries()),
      products: Array.from(this.products.entries()),
      skus: Array.from(this.skus.entries()),
      inventoryBalances: Array.from(this.inventoryBalances.entries()),
      stockLedger: this.stockLedger,
      stockReservations: Array.from(this.stockReservations.entries()),
      carts: Array.from(this.carts.entries()),
      discounts: Array.from(this.discounts.entries()),
      orders: Array.from(this.orders.entries()),
      payments: Array.from(this.payments.entries()),
      webhookEvents: Array.from(this.webhookEvents.entries()),
      shipments: Array.from(this.shipments.entries()),
      returns: Array.from(this.returns.entries()),
      reviews: Array.from(this.reviews.entries()),
      settlements: Array.from(this.settlements.entries()),
      aiKnowledgeChunks: Array.from(this.aiKnowledgeChunks.entries()),
      aiRequestLogs: this.aiRequestLogs,
      agentWorkflowRuns: Array.from(this.agentWorkflowRuns.entries()),
      auditEvents: this.auditEvents,
    };
  }

  importSnapshot(raw: Record<string, unknown>): void {
    const restoreMap = <K, V>(key: string, target: Map<K, V>) => {
      const entries = raw[key];
      if (Array.isArray(entries)) {
        target.clear();
        for (const [k, v] of entries as Array<[K, V]>) {
          target.set(k, v);
        }
      }
    };
    restoreMap('users', this.users);
    restoreMap('refreshTokens', this.refreshTokens);
    restoreMap('sellers', this.sellers);
    restoreMap('warehouses', this.warehouses);
    restoreMap('products', this.products);
    restoreMap('skus', this.skus);
    restoreMap('inventoryBalances', this.inventoryBalances);
    if (Array.isArray(raw.stockLedger)) this.stockLedger = raw.stockLedger as StockLedgerRecord[];
    restoreMap('stockReservations', this.stockReservations);
    restoreMap('carts', this.carts);
    restoreMap('discounts', this.discounts);
    restoreMap('orders', this.orders);
    restoreMap('payments', this.payments);
    restoreMap('webhookEvents', this.webhookEvents);
    restoreMap('shipments', this.shipments);
    restoreMap('returns', this.returns);
    restoreMap('reviews', this.reviews);
    restoreMap('settlements', this.settlements);
    restoreMap('aiKnowledgeChunks', this.aiKnowledgeChunks);
    if (Array.isArray(raw.aiRequestLogs)) this.aiRequestLogs = raw.aiRequestLogs as AiRequestLogRecord[];
    restoreMap('agentWorkflowRuns', this.agentWorkflowRuns);
    if (Array.isArray(raw.auditEvents)) this.auditEvents = raw.auditEvents as AuditEventRecord[];
  }

  upsertKnowledgeChunk(input: Omit<AiKnowledgeChunkRecord, 'id' | 'contentHash' | 'embeddingVersion' | 'embedding' | 'createdAt'>): AiKnowledgeChunkRecord {
    const contentHash = sha256(input.content);
    const id = `${input.sourceType}:${input.sourceId}`;
    const record: AiKnowledgeChunkRecord = {
      ...input,
      id,
      contentHash,
      embeddingVersion: 'hash-v1-64',
      embedding: computeDeterministicEmbedding(input.content),
      createdAt: new Date().toISOString(),
    };
    this.aiKnowledgeChunks.set(id, record);
    return record;
  }

  recordAudit(entry: Omit<AuditEventRecord, 'id' | 'createdAt'>): AuditEventRecord {
    const record: AuditEventRecord = {
      ...entry,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    };
    this.auditEvents.push(record);
    return record;
  }

  private seed(): void {
    const now = new Date().toISOString();
    const defaultPw = hashPassword('MarketSphere123!');

    const users: UserRecord[] = [
      { id: 'usr-admin-1', email: 'admin@marketsphere.test', passwordHash: defaultPw, fullName: 'Morgan Platform Admin', role: 'admin', isActive: true, createdAt: now },
      { id: 'usr-seller-1', email: 'seller.apex@marketsphere.test', passwordHash: defaultPw, fullName: 'Elena Vance (Apex Gear)', role: 'seller', isActive: true, createdAt: now },
      { id: 'usr-seller-2', email: 'seller.lumen@marketsphere.test', passwordHash: defaultPw, fullName: 'Marcus Chen (Lumen Audio)', role: 'seller', isActive: true, createdAt: now },
      { id: 'usr-buyer-1', email: 'buyer.alex@marketsphere.test', passwordHash: defaultPw, fullName: 'Alex Rivera', role: 'customer', isActive: true, createdAt: now },
      { id: 'usr-buyer-2', email: 'buyer.priya@marketsphere.test', passwordHash: defaultPw, fullName: 'Priya Nair', role: 'customer', isActive: true, createdAt: now },
      { id: 'usr-wh-1', email: 'warehouse@marketsphere.test', passwordHash: defaultPw, fullName: 'Samira Ortiz', role: 'warehouse_operator', isActive: true, createdAt: now },
      { id: 'usr-support-1', email: 'support@marketsphere.test', passwordHash: defaultPw, fullName: 'Jordan Taylor', role: 'support_agent', isActive: true, createdAt: now },
    ];
    users.forEach((u) => this.users.set(u.id, u));

    const sellers: SellerRecord[] = [
      {
        id: 'sel-apex-1',
        ownerUserId: 'usr-seller-1',
        storeName: 'Apex Gear Co.',
        legalName: 'Apex Gear Commerce LLC',
        taxId: 'TAX-APEX-001',
        supportEmail: 'support@apexgear.test',
        status: 'approved',
        commissionBps: 1200,
        createdAt: now,
      },
      {
        id: 'sel-lumen-2',
        ownerUserId: 'usr-seller-2',
        storeName: 'Lumen Audio Labs',
        legalName: 'Lumen Audio Labs Inc.',
        taxId: 'TAX-LUMEN-002',
        supportEmail: 'care@lumenaudio.test',
        status: 'approved',
        commissionBps: 1000,
        createdAt: now,
      },
    ];
    sellers.forEach((s) => this.sellers.set(s.id, s));

    const warehouses: WarehouseRecord[] = [
      { id: 'wh-east-1', sellerId: 'sel-apex-1', code: 'WH-US-EAST-1', name: 'Newark Fulfillment Hub', region: 'us-east', isActive: true },
      { id: 'wh-west-1', sellerId: 'sel-lumen-2', code: 'WH-US-WEST-1', name: 'Oakland Audio Depot', region: 'us-west', isActive: true },
    ];
    warehouses.forEach((w) => this.warehouses.set(w.id, w));

    const products: ProductRecord[] = [
      {
        id: 'prd-keyb-1',
        sellerId: 'sel-apex-1',
        title: 'Apex Tactile 75 Mechanical Keyboard',
        slug: 'apex-tactile-75-keyboard',
        description: 'Hot-swappable aluminum 75% mechanical keyboard with gasket mount, PBT keycaps, and USB-C/Bluetooth dual connectivity.',
        category: 'Electronics',
        brand: 'Apex Gear',
        attributes: { layout: '75%', wireless: true, switchType: 'Tactile Brown' },
        isPublished: true,
        createdAt: now,
      },
      {
        id: 'prd-pack-2',
        sellerId: 'sel-apex-1',
        title: 'Apex Nomad 28L Commuter Backpack',
        slug: 'apex-nomad-28l-backpack',
        description: 'Weather-resistant recycled ballistic nylon backpack with padded 16-inch laptop sleeve and quick-access travel pocket.',
        category: 'Accessories',
        brand: 'Apex Gear',
        attributes: { capacityLiters: 28, waterResistant: true },
        isPublished: true,
        createdAt: now,
      },
      {
        id: 'prd-anc-3',
        sellerId: 'sel-lumen-2',
        title: 'Lumen Studio ANC Wireless Headphones',
        slug: 'lumen-studio-anc-headphones',
        description: '40mm planar-inspired drivers with hybrid active noise cancellation, 45-hour battery, and multipoint Bluetooth 5.4.',
        category: 'Audio',
        brand: 'Lumen Audio',
        attributes: { batteryHours: 45, anc: true },
        isPublished: true,
        createdAt: now,
      },
      {
        id: 'prd-dac-4',
        sellerId: 'sel-lumen-2',
        title: 'Lumen Reference USB-C DAC Amplifier',
        slug: 'lumen-reference-dac-amp',
        description: 'Limited-run balanced desktop and portable DAC/Amp with dual ESS Sabre chips. Last unit in current batch.',
        category: 'Audio',
        brand: 'Lumen Audio',
        attributes: { balancedOutput: '4.4mm', limitedBatch: true },
        isPublished: true,
        createdAt: now,
      },
    ];
    products.forEach((p) => this.products.set(p.id, p));

    const skus: SkuRecord[] = [
      { id: 'sku-keyb-blk', productId: 'prd-keyb-1', sellerId: 'sel-apex-1', skuCode: 'APX-KB75-BLK', title: 'Charcoal Black / Tactile', priceCents: 14900, currency: 'USD', isActive: true },
      { id: 'sku-keyb-slv', productId: 'prd-keyb-1', sellerId: 'sel-apex-1', skuCode: 'APX-KB75-SLV', title: 'Silver Frost / Linear', priceCents: 15900, currency: 'USD', isActive: true },
      { id: 'sku-pack-olv', productId: 'prd-pack-2', sellerId: 'sel-apex-1', skuCode: 'APX-BP28-OLV', title: 'Olive Slate 28L', priceCents: 11900, currency: 'USD', isActive: true },
      { id: 'sku-anc-obs', productId: 'prd-anc-3', sellerId: 'sel-lumen-2', skuCode: 'LMN-ANC-OBS', title: 'Obsidian Matte', priceCents: 24900, currency: 'USD', isActive: true },
      { id: 'sku-dac-ltd', productId: 'prd-dac-4', sellerId: 'sel-lumen-2', skuCode: 'LMN-DAC-LTD', title: 'Titanium Limited (1 left)', priceCents: 29900, currency: 'USD', isActive: true },
    ];
    skus.forEach((s) => this.skus.set(s.id, s));

    const balances: Array<{ skuId: string; warehouseId: string; onHand: number }> = [
      { skuId: 'sku-keyb-blk', warehouseId: 'wh-east-1', onHand: 25 },
      { skuId: 'sku-keyb-slv', warehouseId: 'wh-east-1', onHand: 12 },
      { skuId: 'sku-pack-olv', warehouseId: 'wh-east-1', onHand: 30 },
      { skuId: 'sku-anc-obs', warehouseId: 'wh-west-1', onHand: 18 },
      { skuId: 'sku-dac-ltd', warehouseId: 'wh-west-1', onHand: 1 },
    ];
    for (const b of balances) {
      const id = `${b.skuId}:${b.warehouseId}`;
      this.inventoryBalances.set(id, {
        id,
        skuId: b.skuId,
        warehouseId: b.warehouseId,
        onHand: b.onHand,
        reserved: 0,
        version: 1,
        updatedAt: now,
      });
    }

    const future = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
    this.discounts.set('WELCOME10', {
      id: 'disc-1',
      code: 'WELCOME10',
      discountType: 'percentage',
      value: 10,
      minSubtotalCents: 5000,
      maxUses: 1000,
      usedCount: 0,
      validUntil: future,
      isActive: true,
    });
    this.discounts.set('SAVE20USD', {
      id: 'disc-2',
      code: 'SAVE20USD',
      discountType: 'fixed_cents',
      value: 2000,
      minSubtotalCents: 15000,
      maxUses: 500,
      usedCount: 0,
      validUntil: future,
      isActive: true,
    });

    // Seed grounded knowledge chunks for RAG + security/tenant isolation tests
    for (const p of products) {
      this.upsertKnowledgeChunk({
        sourceType: 'product',
        sourceId: p.id,
        tenantId: 'global',
        accessScope: 'public',
        allowedRoles: ['customer', 'seller', 'warehouse_operator', 'support_agent', 'admin'],
        content: `Product ${p.title} by ${p.brand} (${p.category}): ${p.description}`,
        metadata: { productId: p.id, category: p.category, brand: p.brand },
        isRevoked: false,
      });
    }

    this.upsertKnowledgeChunk({
      sourceType: 'policy',
      sourceId: 'return-policy-v1',
      tenantId: 'global',
      accessScope: 'public',
      allowedRoles: ['customer', 'seller', 'warehouse_operator', 'support_agent', 'admin'],
      content: 'MarketSphere Return Policy: Customers may request a return within 30 days of delivery for unused items. Refunds are processed to the original sandbox payment method after return approval.',
      metadata: { policyVersion: '2026.1' },
      isRevoked: false,
    });

    this.upsertKnowledgeChunk({
      sourceType: 'seller_guide',
      sourceId: 'seller-settlement-apex',
      tenantId: 'sel-apex-1',
      accessScope: 'seller_owner',
      allowedRoles: ['seller', 'admin'],
      content: 'Apex Gear Co. Settlement Schedule: Commission rate is 12.00% (1200 bps). Net payouts settle weekly after delivery confirmation.',
      metadata: { sellerId: 'sel-apex-1' },
      isRevoked: false,
    });

    this.upsertKnowledgeChunk({
      sourceType: 'seller_guide',
      sourceId: 'seller-settlement-lumen',
      tenantId: 'sel-lumen-2',
      accessScope: 'seller_owner',
      allowedRoles: ['seller', 'admin'],
      content: 'Lumen Audio Labs Settlement Schedule: Confidential commission rate is 10.00% (1000 bps).',
      metadata: { sellerId: 'sel-lumen-2' },
      isRevoked: false,
    });

    this.upsertKnowledgeChunk({
      sourceType: 'faq',
      sourceId: 'revoked-promo-old',
      tenantId: 'global',
      accessScope: 'public',
      allowedRoles: ['customer', 'seller', 'admin'],
      content: 'Revoked 2024 promo code OLDFREE99 gave 99% off.',
      metadata: { status: 'revoked' },
      isRevoked: true,
    });
  }
}

export const store = new MemoryStore();
