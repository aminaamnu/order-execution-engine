import { DexProvider, DexQuote } from '../types/order';

/**
 * Mock DEX Router Service
 * Simulates fetching quotes from Raydium and Meteora
 * and selecting the best execution venue based on price and liquidity
 */
export class DexRouterService {
  /**
   * Simulates network delay
   */
  private async sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Generates a mock transaction hash
   */
  private generateMockTxHash(): string {
    return '0x' + Array.from({ length: 64 }, () => 
      Math.floor(Math.random() * 16).toString(16)
    ).join('');
  }

  /**
   * Get quote from Raydium
   * Simulates 200ms network delay with price variance
   */
  async getRaydiumQuote(
    tokenIn: string,
    tokenOut: string,
    amountIn: number
  ): Promise<DexQuote> {
    await this.sleep(200);

    // Base price calculation (simplified)
    const basePrice = this.calculateBasePrice(tokenIn, tokenOut);
    
    // Raydium typically has slightly higher fees but good liquidity
    const price = basePrice * (0.98 + Math.random() * 0.04); // 2-6% variance
    const fee = 0.003; // 0.3% fee
    const amountOut = amountIn * price * (1 - fee);
    const liquidity = 1000000 + Math.random() * 500000; // High liquidity

    return {
      provider: DexProvider.RAYDIUM,
      price,
      amountOut,
      fee,
      liquidity,
    };
  }

  /**
   * Get quote from Meteora
   * Simulates 200ms network delay with price variance
   */
  async getMeteoraQuote(
    tokenIn: string,
    tokenOut: string,
    amountIn: number
  ): Promise<DexQuote> {
    await this.sleep(200);

    // Base price calculation (simplified)
    const basePrice = this.calculateBasePrice(tokenIn, tokenOut);
    
    // Meteora typically has lower fees
    const price = basePrice * (0.97 + Math.random() * 0.05); // 3-8% variance
    const fee = 0.002; // 0.2% fee
    const amountOut = amountIn * price * (1 - fee);
    const liquidity = 800000 + Math.random() * 400000; // Good liquidity

    return {
      provider: DexProvider.METEORA,
      price,
      amountOut,
      fee,
      liquidity,
    };
  }

  /**
   * Get quotes from both DEXs and select the best one
   */
  async getBestQuote(
    tokenIn: string,
    tokenOut: string,
    amountIn: number
  ): Promise<DexQuote> {
    const [raydiumQuote, meteoraQuote] = await Promise.all([
      this.getRaydiumQuote(tokenIn, tokenOut, amountIn),
      this.getMeteoraQuote(tokenIn, tokenOut, amountIn),
    ]);

    // Select best quote based on:
    // 1. Higher amountOut (better execution price)
    // 2. Higher liquidity (better execution certainty)
    // Weight: 70% price, 30% liquidity
    const raydiumScore = 
      raydiumQuote.amountOut * 0.7 + 
      (raydiumQuote.liquidity / 1000000) * 0.3;
    
    const meteoraScore = 
      meteoraQuote.amountOut * 0.7 + 
      (meteoraQuote.liquidity / 1000000) * 0.3;

    const bestQuote = raydiumScore > meteoraScore ? raydiumQuote : meteoraQuote;

    return bestQuote;
  }

  /**
   * Execute swap on the chosen DEX
   * Simulates 2-3 second execution time
   */
  async executeSwap(
    dex: DexProvider,
    tokenIn: string,
    tokenOut: string,
    amountIn: number,
    minAmountOut: number
  ): Promise<{ txHash: string; executedPrice: number }> {
    // Simulate execution delay (2-3 seconds)
    await this.sleep(2000 + Math.random() * 1000);

    // Get final quote to determine executed price
    const quote = dex === DexProvider.RAYDIUM
      ? await this.getRaydiumQuote(tokenIn, tokenOut, amountIn)
      : await this.getMeteoraQuote(tokenIn, tokenOut, amountIn);

    // Apply slippage protection - ensure we get at least minAmountOut
    const executedAmountOut = Math.max(quote.amountOut, minAmountOut);
    const executedPrice = executedAmountOut / amountIn;

    return {
      txHash: this.generateMockTxHash(),
      executedPrice,
    };
  }

  /**
   * Calculate base price between two tokens
   * This is a simplified mock calculation
   */
  private calculateBasePrice(tokenIn: string, tokenOut: string): number {
    // Simple hash-based price calculation for consistency
    const tokenInHash = this.simpleHash(tokenIn);
    const tokenOutHash = this.simpleHash(tokenOut);
    
    // Generate a stable base price between 0.5 and 2.0
    const basePrice = 0.5 + ((tokenInHash + tokenOutHash) % 150) / 100;
    
    return basePrice;
  }

  /**
   * Simple hash function for consistent price generation
   */
  private simpleHash(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return Math.abs(hash);
  }
}

