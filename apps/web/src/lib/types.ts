export interface SkuDto {
  id: string;
  skuCode: string;
  title: string;
  priceCents: number;
  availableStock: number;
}

export interface ProductDto {
  id: string;
  sellerId: string;
  title: string;
  slug: string;
  description: string;
  category: string;
  brand: string;
  imageUrl?: string;
  badge?: string;
  attributes: Record<string, string | number | boolean>;
  sellerName: string;
  minPriceCents: number;
  totalStock?: number;
  avgRating?: number | null;
  reviewCount?: number;
  skus: SkuDto[];
}

export interface ReviewDto {
  id: string;
  customerId: string;
  rating: number;
  title: string;
  comment: string;
  createdAt: string;
}

export interface ProductDetailDto extends ProductDto {
  reviews: ReviewDto[];
}

export interface CartDto {
  items: Array<{
    skuId: string;
    skuCode: string;
    skuTitle?: string;
    productId?: string;
    productTitle: string;
    unitPriceCents: number;
    quantity: number;
    lineTotalCents: number;
  }>;
  subtotalCents: number;
}

export interface OrderDto {
  id: string;
  customerId: string;
  status: string;
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  shippingCents: number;
  totalCents: number;
  discountCode?: string;
  shippingAddress?: {
    line1: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  createdAt: string;
  updatedAt: string;
  items: Array<{
    id: string;
    skuId: string;
    sellerId: string;
    quantity: number;
    unitPriceCents: number;
    lineTotalCents: number;
  }>;
}

export interface RecommendationsDto {
  strategy: string;
  source: 'fastapi' | 'fallback';
  items: Array<{
    productId: string;
    title: string;
    category: string;
    brand: string;
    sellerName: string;
    minPriceCents: number;
    explanation: string;
    skus: SkuDto[];
  }>;
}

export interface SupportTicketDto {
  id: string;
  userId: string;
  userEmail: string;
  orderId?: string;
  subject: string;
  category: string;
  priority: 'low' | 'medium' | 'high';
  status: 'open' | 'in_progress' | 'resolved';
  message: string;
  resolutionNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SellerAnalyticsDto {
  sellerId: string;
  storeName: string;
  totalProducts: number;
  totalSkus: number;
  lowStockCount: number;
  orderCount: number;
  grossSalesCents: number;
  commissionCents: number;
  netPayoutCents: number;
  revenueByCategory: Array<{ category: string; revenueCents: number; units: number }>;
  ordersByStatus: Array<{ status: string; count: number }>;
  topProducts: Array<{ skuCode: string; title: string; revenueCents: number; units: number }>;
}

export interface AdminAnalyticsDto {
  gmvCents: number;
  totalCommissionCents: number;
  totalOrders: number;
  totalProducts: number;
  totalUsers: number;
  approvedSellers: number;
  pendingSellers: number;
  openTickets: number;
  lowStockSkus: number;
  ordersByStatus: Array<{ status: string; count: number }>;
  revenueByCategory: Array<{ category: string; revenueCents: number }>;
}
