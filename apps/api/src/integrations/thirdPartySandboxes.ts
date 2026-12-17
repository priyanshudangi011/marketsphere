import crypto from 'node:crypto';
import { AppError } from '../utils/errors.js';

export interface PaymentIntentResult {
  provider: 'sandbox_pay';
  providerPaymentId: string;
  clientSecret: string;
  status: 'authorized';
}

export interface RefundResult {
  providerRefundId: string;
  amountCents: number;
  status: 'succeeded';
}

export interface ShippingLabelResult {
  carrier: string;
  trackingNumber: string;
  labelUrl: string;
}

export interface EmailRecord {
  id: string;
  to: string;
  subject: string;
  template: string;
  sentAt: string;
}

export interface StoredAssetRecord {
  id: string;
  key: string;
  contentType: string;
  sizeBytes: number;
  url: string;
}

export const sandboxOutbox: EmailRecord[] = [];
export const sandboxObjectStorage = new Map<string, StoredAssetRecord>();

async function withBoundedRetry<T>(fn: () => Promise<T>, maxAttempts = 3, baseDelayMs = 15): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, baseDelayMs * attempt));
      }
    }
  }
  throw lastError;
}

export const paymentSandbox = {
  async createPaymentIntent(params: {
    orderId: string;
    amountCents: number;
    currency: string;
    idempotencyKey: string;
  }): Promise<PaymentIntentResult> {
    return withBoundedRetry(async () => ({
      provider: 'sandbox_pay',
      providerPaymentId: `sp_pi_${crypto.createHash('sha256').update(params.idempotencyKey).digest('hex').slice(0, 16)}`,
      clientSecret: `sp_sec_${crypto.randomBytes(12).toString('hex')}`,
      status: 'authorized',
    }));
  },

  async issueRefund(params: {
    providerPaymentId: string;
    amountCents: number;
    idempotencyKey: string;
  }): Promise<RefundResult> {
    return withBoundedRetry(async () => ({
      providerRefundId: `sp_rf_${crypto.createHash('sha256').update(params.idempotencyKey).digest('hex').slice(0, 16)}`,
      amountCents: params.amountCents,
      status: 'succeeded',
    }));
  },
};

export const shippingSandbox = {
  async createLabel(params: { orderId: string; sellerId: string; carrier?: string }): Promise<ShippingLabelResult> {
    const carrier = params.carrier ?? 'MarketShip Express';
    const trackingNumber = `MS${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    return {
      carrier,
      trackingNumber,
      labelUrl: `https://sandbox-labels.marketsphere.test/labels/${trackingNumber}.pdf`,
    };
  },
};

export const emailSandbox = {
  async sendTransactional(to: string, subject: string, template: string): Promise<EmailRecord> {
    const record: EmailRecord = {
      id: crypto.randomUUID(),
      to,
      subject,
      template,
      sentAt: new Date().toISOString(),
    };
    sandboxOutbox.push(record);
    return record;
  },
};

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export const objectStorageSandbox = {
  uploadProductImage(params: {
    sellerId: string;
    filename: string;
    contentType: string;
    sizeBytes: number;
  }): StoredAssetRecord {
    if (!ALLOWED_IMAGE_MIMES.has(params.contentType)) {
      throw new AppError(400, 'UNSUPPORTED_MEDIA_TYPE', 'Only PNG, JPEG, and WebP images are allowed.');
    }
    if (params.sizeBytes <= 0 || params.sizeBytes > 5 * 1024 * 1024) {
      throw new AppError(400, 'FILE_TOO_LARGE', 'Uploaded file must be between 1 byte and 5 MB.');
    }
    const safeName = params.filename.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.\.+/g, '.');
    const id = crypto.randomUUID();
    const key = `sellers/${params.sellerId}/${id}-${safeName}`;
    const record: StoredAssetRecord = {
      id,
      key,
      contentType: params.contentType,
      sizeBytes: params.sizeBytes,
      url: `https://sandbox-cdn.marketsphere.test/${key}`,
    };
    sandboxObjectStorage.set(id, record);
    return record;
  },
};
