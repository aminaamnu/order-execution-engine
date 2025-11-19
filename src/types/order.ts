export enum OrderType {
  MARKET = 'market',
  LIMIT = 'limit',
  SNIPER = 'sniper'
}

export enum OrderStatus {
  PENDING = 'pending',
  ROUTING = 'routing',
  BUILDING = 'building',
  SUBMITTED = 'submitted',
  CONFIRMED = 'confirmed',
  FAILED = 'failed'
}

export enum DexProvider {
  RAYDIUM = 'raydium',
  METEORA = 'meteora'
}

export interface Order {
  id: string;
  userId?: string;
  type: OrderType;
  tokenIn: string;
  tokenOut: string;
  amountIn: number;
  amountOut?: number;
  status: OrderStatus;
  dexProvider?: DexProvider;
  executedPrice?: number;
  txHash?: string;
  error?: string;
  createdAt: Date;
  updatedAt: Date;
  retryCount?: number;
}

export interface OrderRequest {
  type: OrderType;
  tokenIn: string;
  tokenOut: string;
  amountIn: number;
  slippageTolerance?: number;
  userId?: string;
}

export interface DexQuote {
  provider: DexProvider;
  price: number;
  amountOut: number;
  fee: number;
  liquidity: number;
}

export interface OrderStatusUpdate {
  orderId: string;
  status: OrderStatus;
  message?: string;
  dexProvider?: DexProvider;
  executedPrice?: number;
  txHash?: string;
  error?: string;
}

export interface OrderExecutionResult {
  success: boolean;
  orderId: string;
  txHash?: string;
  executedPrice?: number;
  error?: string;
}

