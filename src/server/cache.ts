import { Logger } from './logger.js';

// Unique instance identifier generated once per Node process / serverless execution environment
const INSTANCE_ID = `${Math.random().toString(36).substring(2, 8)}-${process.pid}`;

interface CacheEntry {
  data: any;
  expiresAt: number;
}

/**
 * MemoryCache - In-Memory Ephemeral Cache for Master Tables
 * 
 * ARCHITECTURAL LIMITATION NOTICE:
 * In a serverless deployment (such as Vercel Serverless Functions), multiple isolated
 * container instances run in parallel, each maintaining its own private Node.js memory.
 * This in-memory cache is NOT distributed or synchronized across instances.
 * Invalidation triggered on one instance will NOT clear the cache on other active instances.
 * 
 * Mitigations applied (Option 2B):
 * 1. Low TTL (15,000ms / 15 seconds) to minimize the inconsistency window between instances.
 * 2. Instance ID tracking logged on set, invalidate, and clear operations at INFO level for observability.
 * 
 * If strict cross-instance consistency is required, migrate this backing store to a
 * distributed cache like Redis or Vercel KV.
 */
class MemoryCache {
  private cache: Map<string, CacheEntry> = new Map();
  private defaultTTL = 15000; // 15 seconds (reduced from 60s for serverless multi-instance mitigation)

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
      Logger.debug(`[Cache] [Instance: ${INSTANCE_ID}] Expired entry for table: ${key}`);
      return null;
    }

    Logger.debug(`[Cache] [Instance: ${INSTANCE_ID}] Hit for table: ${key}`);
    return entry.data;
  }

  public set(tableName: string, data: any): void {
    const key = tableName.toUpperCase();
    if (!this.isCacheable(key)) return;

    this.cache.set(key, {
      data,
      expiresAt: Date.now() + this.defaultTTL
    });
    Logger.info(`[Cache] [Instance: ${INSTANCE_ID}] Set entry for table: ${key} (TTL: 15s)`);
  }

  public invalidate(tableName: string): void {
    const key = tableName.toUpperCase();
    if (this.cache.has(key)) {
      this.cache.delete(key);
      Logger.info(`[Cache] [Instance: ${INSTANCE_ID}] Invalidated entry for table: ${key}`);
    } else {
      Logger.info(`[Cache] [Instance: ${INSTANCE_ID}] Invalidate called for table: ${key} (not in current instance cache)`);
    }
  }

  public clear(): void {
    this.cache.clear();
    Logger.info(`[Cache] [Instance: ${INSTANCE_ID}] Cleared all cache entries`);
  }

  public getInstanceId(): string {
    return INSTANCE_ID;
  }
}

export const masterCache = new MemoryCache();
