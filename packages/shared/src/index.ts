import { z } from 'zod';

export const USER_ROLES = [
  'customer',
  'seller',
  'warehouse_operator',
  'support_agent',
  'admin',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const SELLER_STATUSES = ['pending', 'approved', 'suspended', 'rejected'] as const;
export type SellerStatus = (typeof SELLER_STATUSES)[number];

export const ORDER_STATUSES = [
  'pending_payment',
  'confirmed',
  'picking',
  'shipped',
  'delivered',
  'cancelled',
  'return_requested',
  'refunded',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = [
  'initiated',
  'authorized',
  'captured',
  'failed',
  'refunded',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const SHIPMENT_STATUSES = [
  'label_created',
  'in_transit',
  'out_for_delivery',
  'delivered',
  'exception',
] as const;
export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

export const RETURN_STATUSES = [
  'requested',
  'approved',
  'rejected',
  'received',
  'refunded',
] as const;
export type ReturnStatus = (typeof RETURN_STATUSES)[number];

export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending_payment: ['confirmed', 'cancelled'],
  confirmed: ['picking', 'cancelled', 'refunded'],
  picking: ['shipped', 'cancelled'],
  shipped: ['delivered', 'return_requested'],
  delivered: ['return_requested'],
  cancelled: [],
  return_requested: ['refunded', 'delivered'],
  refunded: [],
};

export interface ApiEnvelope<T> {
  success: boolean;
  requestId: string;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta?: {
    page: number;
    limit: number;
    total: number;
  };
}

export const registerSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
  fullName: z.string().min(2).max(120),
  role: z.enum(['customer', 'seller']).default('customer'),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const sellerOnboardingSchema = z.object({
  storeName: z.string().min(2).max(120),
  legalName: z.string().min(2).max(160),
  taxId: z.string().min(4).max(40),
  supportEmail: z.string().email(),
  commissionBps: z.number().int().min(100).max(5000).optional(),
});

export const createProductSchema = z.object({
  title: z.string().min(2).max(180),
  slug: z.string().min(2).max(180).regex(/^[a-z0-9-]+$/),
  description: z.string().min(10).max(4000),
  category: z.string().min(2).max(80),
  brand: z.string().min(1).max(80),
  attributes: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({}),
  variants: z
    .array(
      z.object({
        sku: z.string().min(3).max(64).regex(/^[A-Za-z0-9_-]+$/),
        title: z.string().min(1).max(120),
        priceCents: z.number().int().positive().max(100_000_000),
        currency: z.string().length(3).default('USD'),
        initialStock: z.number().int().min(0).max(1_000_000),
        warehouseId: z.string().min(1),
      })
    )
    .min(1),
});

export const addToCartSchema = z.object({
  skuId: z.string().min(1),
  quantity: z.number().int().min(1).max(100),
});

export const checkoutSchema = z.object({
  idempotencyKey: z.string().min(8).max(128),
  shippingAddress: z.object({
    line1: z.string().min(3).max(200),
    city: z.string().min(2).max(100),
    state: z.string().min(2).max(100),
    postalCode: z.string().min(3).max(20),
    country: z.string().length(2),
  }),
  discountCode: z.string().max(40).optional(),
});

export const returnRequestSchema = z.object({
  orderId: z.string().min(1),
  orderItemId: z.string().min(1),
  quantity: z.number().int().min(1).max(100),
  reason: z.string().min(5).max(1000),
});

export const reviewSchema = z.object({
  productId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  title: z.string().min(2).max(120),
  comment: z.string().min(5).max(2000),
});

export const aiQuerySchema = z.object({
  query: z.string().min(2).max(1000),
  conversationId: z.string().max(100).optional(),
  contextOrderId: z.string().max(100).optional(),
});

export const aiFeedbackSchema = z.object({
  correlationId: z.string().min(4).max(128),
  helpful: z.boolean(),
  correction: z.string().max(1000).optional(),
});

export const agentApprovalSchema = z.object({
  workflowRunId: z.string().min(1),
  approved: z.boolean(),
  reason: z.string().max(500).optional(),
});
