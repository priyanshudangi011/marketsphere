export interface AppConfig {
  nodeEnv: string;
  port: number;
  dataBackend: 'memory' | 'postgres';
  databaseUrl: string;
  corsOrigin: string;
  jwtAccessSecret: string;
  jwtRefreshSecret: string;
  jwtAccessTtlSeconds: number;
  jwtRefreshTtlSeconds: number;
  webhookPaymentSecret: string;
  webhookShippingSecret: string;
  reservationTtlMinutes: number;
  fastApiUrl: string;
  serviceSharedToken: string;
  ai: {
    enabled: boolean;
    provider: 'mock' | 'openai_compatible';
    modelName: string;
    openAiBaseUrl: string;
    openAiApiKey: string;
    promptVersion: string;
    timeoutMs: number;
    maxTokens: number;
    dailyCostBudgetUsd: number;
  };
}

export function loadConfig(): AppConfig {
  return {
    nodeEnv: process.env.NODE_ENV ?? 'development',
    port: Number(process.env.PORT ?? process.env.API_PORT ?? 4000),
    dataBackend: process.env.DATA_BACKEND === 'postgres' ? 'postgres' : 'memory',
    databaseUrl:
      process.env.DATABASE_URL ??
      'postgresql://marketsphere:dev-only-placeholder@localhost:5432/marketsphere',
    corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
    jwtAccessSecret: process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-do-not-use-in-prod-32chars',
    jwtRefreshSecret: process.env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret-do-not-use-in-prod-32',
    jwtAccessTtlSeconds: Number(process.env.JWT_ACCESS_TTL_SECONDS ?? 900),
    jwtRefreshTtlSeconds: Number(process.env.JWT_REFRESH_TTL_SECONDS ?? 604800),
    webhookPaymentSecret: process.env.WEBHOOK_PAYMENT_SECRET ?? 'sandbox-payment-webhook-secret',
    webhookShippingSecret: process.env.WEBHOOK_SHIPPING_SECRET ?? 'sandbox-shipping-webhook-secret',
    reservationTtlMinutes: Number(process.env.RESERVATION_TTL_MINUTES ?? 15),
    fastApiUrl: process.env.FASTAPI_INTERNAL_URL ?? 'http://localhost:8000',
    serviceSharedToken: process.env.SERVICE_SHARED_TOKEN ?? 'dev-internal-service-token',
    ai: {
      enabled: process.env.AI_FEATURE_ENABLED !== 'false',
      provider: process.env.AI_PROVIDER === 'openai_compatible' ? 'openai_compatible' : 'mock',
      modelName: process.env.AI_MODEL_NAME ?? 'gpt-4o-mini',
      openAiBaseUrl: process.env.AI_OPENAI_BASE_URL ?? 'https://api.openai.com/v1',
      openAiApiKey: process.env.AI_OPENAI_API_KEY ?? '',
      promptVersion: process.env.AI_PROMPT_VERSION ?? 'v1.2.0',
      timeoutMs: Number(process.env.AI_REQUEST_TIMEOUT_MS ?? 8000),
      maxTokens: Number(process.env.AI_MAX_TOKENS ?? 800),
      dailyCostBudgetUsd: Number(process.env.AI_DAILY_COST_BUDGET_USD ?? 25),
    },
  };
}

export const config = loadConfig();
