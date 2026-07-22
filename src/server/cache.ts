import { Logger } from './logger.js';

interface CacheEntry {
  data: any;
  expiresAt: number;
}

class MemoryCache {
  private cache: Map<string, CacheEntry> = new Map();
  private defaultTTL = 60000; // 60 seconds

  // List of tables that are cached
  private cachedTables = new Set([
    'MASTER_BRANCH',
    'MASTER_CUSTOMER',
    'MASTER_CUSTOMER_PIC',
    'MASTER_COORDINATOR',
    'MASTER_VENDOR',
    'MASTER_DRIVER',
    'MASTER_CATEGORY',
    'MASTER_STATUS',
    'MASTER_PRIORITY',
    'MASTER_SMART',
    'MASTER_ROOT_CAUSE',
    'MASTER_SOLUTION',
    'MASTER_SLA'
  ]);

  public isCacheable(tableName: string): boolean {
    return this.cachedTables.has(tableName.toUpperCase());
  }

  public get(tableName: string): any | null {
    const key = tableName.toUpperCase();
    const entry = this.cache.get(key);
    if (!entry) return null;

    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      Logger.debug(`[Cache] Expired entry for table: ${key}`);
      return null;
    }

    Logger.debug(`[Cache] Hit for table: ${key}`);
    return entry.data;
  }

  public set(tableName: string, data: any): void {
    const key = tableName.toUpperCase();
    if (!this.isCacheable(key)) return;

    this.cache.set(key, {
      data,
      expiresAt: Date.now() + this.defaultTTL
    });
    Logger.debug(`[Cache] Set entry for table: ${key} (TTL: 60s)`);
  }

  public invalidate(tableName: string): void {
    const key = tableName.toUpperCase();
    if (this.cache.has(key)) {
      this.cache.delete(key);
      Logger.info(`[Cache] Invalidated entry for table: ${key}`);
    }
  }

  public clear(): void {
    this.cache.clear();
    Logger.info('[Cache] Cleared all cache entries');
  }
}

export const masterCache = new MemoryCache();
