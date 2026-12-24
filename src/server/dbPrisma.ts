import { PrismaClient } from '@prisma/client';
import { AsyncLocalStorage } from 'async_hooks';
import { Logger } from './logger.js';

// Query context storage for development query counting
export const queryContextStore = new AsyncLocalStorage<{ queryCount: number }>();

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient | undefined };

export function getPrismaClient(): PrismaClient | null {
  if (!process.env.DATABASE_URL) {
    return null;
  }
  if (!globalForPrisma.prisma) {
    try {
      const prismaInstance = new PrismaClient({
        datasources: {
          db: {
            url: process.env.DATABASE_URL
          }
        }
      });

      // Register Prisma middleware to implement Query Timeout, Connection Retry, and Query Counter
      prismaInstance.$use(async (params, next) => {
        // Increment Query Counter in development if active request context exists
        const store = queryContextStore.getStore();
        if (store) {
          store.queryCount++;
        }

        const READ_ONLY_ACTIONS = new Set([
          'findUnique',
          'findUniqueOrThrow',
          'findFirst',
          'findFirstOrThrow',
          'findMany',
          'count',
          'aggregate',
          'groupBy'
        ]);
        const isReadOnly = READ_ONLY_ACTIONS.has(params.action);
        let attempts = 0;
        const maxAttempts = isReadOnly ? 3 : 1; // Only retry idempotent read queries; never blindly retry mutations
        
        while (attempts < maxAttempts) {
          let timeoutId: NodeJS.Timeout | undefined;
          try {
            attempts++;
            
            // TASK 2: Database Timeout (8 seconds for reads, 15 seconds for writes)
            const timeoutMs = isReadOnly ? 8000 : 15000;
            const queryPromise = next(params);
            const timeoutPromise = new Promise((_, reject) => {
              timeoutId = setTimeout(() => {
                const timeoutErr = new Error('Database timeout');
                (timeoutErr as any).isTimeout = true;
                (timeoutErr as any).statusCode = 503;
                reject(timeoutErr);
              }, timeoutMs);
            });

            // Run race
            const result = await Promise.race([queryPromise, timeoutPromise]);
            return result;
          } catch (err: any) {
            const isTimeout = err.isTimeout || err.message?.includes('Database timeout');
            
            if (isTimeout) {
              Logger.warn(`[Prisma Timeout] Query timed out (${isReadOnly ? 'read' : 'write'}): ${params.model || 'raw'}.${params.action}`);
              if (isReadOnly && attempts < maxAttempts) {
                Logger.warn(`[Prisma Timeout Retry] Suspected database sleep. Retrying read query in 500ms... (Attempt ${attempts} of ${maxAttempts - 1})`);
                await new Promise(resolve => setTimeout(resolve, 500));
              } else {
                throw err;
              }
            } else {
              // TASK 3: Retry Database Connection (read-only operations only)
              const isRetryable = 
                isReadOnly && (
                  err.code === 'P1001' || 
                  err.code === 'P1002' || 
                  err.message?.includes('P1001') ||
                  err.message?.includes('P1002') ||
                  err.message?.includes('ECONNRESET') || 
                  err.message?.includes('ECONNREFUSED') ||
                  err.code?.includes('ECONN')
                );

              if (isRetryable && attempts < maxAttempts) {
                Logger.warn(`[Prisma Connection Retry] Query failed with ${err.code || err.message}. Retrying in 300ms... (Attempt ${attempts} of ${maxAttempts - 1})`);
                await new Promise(resolve => setTimeout(resolve, 300));
              } else {
                throw err;
              }
            }
          } finally {
            if (timeoutId) clearTimeout(timeoutId);
          }
        }
      });

      globalForPrisma.prisma = prismaInstance;
      Logger.info('✓ Prisma Client initialized successfully with timeout and retry middleware.');
    } catch (err: any) {
      Logger.error('[Prisma] Failed to instantiate Prisma Client:', err);
      return null;
    }
  }
  return globalForPrisma.prisma;
}

export function isPrismaActive(): boolean {
  return !!process.env.DATABASE_URL && !!getPrismaClient();
}


