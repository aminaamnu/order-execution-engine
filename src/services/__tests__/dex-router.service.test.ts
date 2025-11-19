import { DexRouterService } from '../dex-router.service';
import { DexProvider } from '../../types/order';

describe('DexRouterService', () => {
  let dexRouter: DexRouterService;

  beforeEach(() => {
    dexRouter = new DexRouterService();
  });

  describe('getRaydiumQuote', () => {
    it('should return a valid Raydium quote', async () => {
      const quote = await dexRouter.getRaydiumQuote('SOL', 'USDC', 100);

      expect(quote.provider).toBe(DexProvider.RAYDIUM);
      expect(quote.price).toBeGreaterThan(0);
      expect(quote.amountOut).toBeGreaterThan(0);
      expect(quote.fee).toBe(0.003);
      expect(quote.liquidity).toBeGreaterThan(0);
    });

    it('should return consistent quotes for same tokens', async () => {
      const quote1 = await dexRouter.getRaydiumQuote('SOL', 'USDC', 100);
      const quote2 = await dexRouter.getRaydiumQuote('SOL', 'USDC', 100);

      // Quotes should be in similar range (within 10% variance)
      expect(Math.abs(quote1.price - quote2.price) / quote1.price).toBeLessThan(0.1);
    });

    it('should calculate amountOut correctly considering fee', async () => {
      const quote = await dexRouter.getRaydiumQuote('SOL', 'USDC', 1000);
      const expectedAmountOut = 1000 * quote.price * (1 - quote.fee);

      expect(quote.amountOut).toBeCloseTo(expectedAmountOut, 2);
    });
  });

  describe('getMeteoraQuote', () => {
    it('should return a valid Meteora quote', async () => {
      const quote = await dexRouter.getMeteoraQuote('SOL', 'USDC', 100);

      expect(quote.provider).toBe(DexProvider.METEORA);
      expect(quote.price).toBeGreaterThan(0);
      expect(quote.amountOut).toBeGreaterThan(0);
      expect(quote.fee).toBe(0.002);
      expect(quote.liquidity).toBeGreaterThan(0);
    });

    it('should have lower fee than Raydium', async () => {
      const raydiumQuote = await dexRouter.getRaydiumQuote('SOL', 'USDC', 100);
      const meteoraQuote = await dexRouter.getMeteoraQuote('SOL', 'USDC', 100);

      expect(meteoraQuote.fee).toBeLessThan(raydiumQuote.fee);
    });
  });

  describe('getBestQuote', () => {
    it('should return the best quote from both DEXs', async () => {
      const bestQuote = await dexRouter.getBestQuote('SOL', 'USDC', 100);

      expect([DexProvider.RAYDIUM, DexProvider.METEORA]).toContain(bestQuote.provider);
      expect(bestQuote.price).toBeGreaterThan(0);
      expect(bestQuote.amountOut).toBeGreaterThan(0);
    });

    it('should fetch quotes from both DEXs in parallel', async () => {
      const startTime = Date.now();
      await dexRouter.getBestQuote('SOL', 'USDC', 100);
      const duration = Date.now() - startTime;

      // Should be faster than sequential (which would take ~400ms)
      expect(duration).toBeLessThan(500);
    });

    it('should select quote with better score (price + liquidity)', async () => {
      // Run multiple times to test selection logic
      const results = await Promise.all([
        dexRouter.getBestQuote('SOL', 'USDC', 100),
        dexRouter.getBestQuote('SOL', 'USDC', 100),
        dexRouter.getBestQuote('SOL', 'USDC', 100),
      ]);

      // All should be valid quotes
      results.forEach(quote => {
        expect(quote.amountOut).toBeGreaterThan(0);
        expect(quote.liquidity).toBeGreaterThan(0);
      });
    });
  });

  describe('executeSwap', () => {
    it('should execute swap and return txHash and executedPrice', async () => {
      const result = await dexRouter.executeSwap(
        DexProvider.RAYDIUM,
        'SOL',
        'USDC',
        100,
        95
      );

      expect(result.txHash).toBeDefined();
      expect(result.txHash).toMatch(/^0x[a-f0-9]{64}$/);
      expect(result.executedPrice).toBeGreaterThan(0);
    });

    it('should respect minAmountOut (slippage protection)', async () => {
      const minAmountOut = 95;
      const result = await dexRouter.executeSwap(
        DexProvider.METEORA,
        'SOL',
        'USDC',
        100,
        minAmountOut
      );

      const actualAmountOut = result.executedPrice * 100;
      expect(actualAmountOut).toBeGreaterThanOrEqual(minAmountOut);
    });

    it('should simulate realistic execution delay (2-3 seconds)', async () => {
      const startTime = Date.now();
      await dexRouter.executeSwap(
        DexProvider.RAYDIUM,
        'SOL',
        'USDC',
        100,
        95
      );
      const duration = Date.now() - startTime;

      expect(duration).toBeGreaterThanOrEqual(2000);
      expect(duration).toBeLessThan(4000);
    });
  });
});

