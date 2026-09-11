import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import multer from 'multer';
import crypto from 'crypto';
import { exec, execSync } from 'child_process';
import jwt from 'jsonwebtoken';
import { del, get as getBlob } from '@vercel/blob';
// @ts-ignore
import { handleUpload } from '@vercel/blob/client';
import {
  hashPassword,
  verifyPassword,
  generateUUID
} from './src/server/db.js';
import {
  generateExcelBackup,
  restoreDatabaseFromWorkbook
} from './src/server/backup.js';
import ExcelJS from 'exceljs';
import { repos, PrismaService } from './src/server/services/PrismaService.js';
import { VocService } from './src/server/services/VocService.js';
import { isPrismaActive, getPrismaClient, queryContextStore } from './src/server/dbPrisma.js';
import { masterCache } from './src/server/cache.js';
import { MigrationService } from './src/server/services/MigrationService.js';
import { Logger } from './src/server/logger.js';

// Environment variable validation audit
if (!process.env.JWT_SECRET) {
  if (process.env.VERCEL || process.env.NODE_ENV === 'production') {
    Logger.error('[CRITICAL STARTUP ERROR] Missing required environment variable: JWT_SECRET');
    throw new Error('[CRITICAL STARTUP ERROR] JWT_SECRET environment variable is missing on Vercel/Production. Authentication requires a secure stateless JWT_SECRET.');
  } else {
    process.env.JWT_SECRET = 'dev-fallback-secret-key-12345';
    Logger.warn('[STARTUP WARNING] JWT_SECRET was not found in local environment. Fallback secret key generated for development purposes.');
  }
}

if (!process.env.DATABASE_URL) {
  Logger.error('[CRITICAL STARTUP ERROR] Missing required environment variable: DATABASE_URL');
  throw new Error('[CRITICAL STARTUP ERROR] DATABASE_URL is required. Connection to PostgreSQL Neon is mandatory.');
} else {
  Logger.info('✓ Environment Loaded (Critical variables verified)');
}

// Initialize core server variables
export const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3005;

// Setup directories
const UPLOADS_DIR = process.env.VERCEL
  ? path.join('/tmp', 'uploads')
  : path.join(process.cwd(), 'public', 'uploads');

try {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
} catch (err: any) {
  Logger.warn('[Server Startup] Warning: Could not create uploads directory:', err.message);
}

// Database initialization state tracking
let isInitializing = !process.env.VERCEL && !!process.env.DATABASE_URL;

// Multer storage setup for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, file.fieldname + '-' + uniqueSuffix + ext);
  }
});
const upload = multer({ storage });

// JSON and URL-encoded body parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Serve public uploads statically
app.use('/uploads', express.static(UPLOADS_DIR));

// Middleware: Request Logger & Query Counter context setup (TASK 11 & TASK 12)
app.use((req: express.Request, res: express.Response, next: express.NextFunction) => {
  const requestId = generateUUID();
  const start = Date.now();
  
  res.on('finish', () => {
    const duration = Date.now() - start;
    const status = res.statusCode;
    
    // Attempt to extract user from session token (stateless decode for safe logging)
    let userStr = 'Anonymous';
    const cookieHeader = req.headers.cookie;
    if (cookieHeader) {
      const sessionCookie = cookieHeader
        .split('; ')
        .find(row => row.startsWith('session_token='))
        ?.split('=')[1];
      if (sessionCookie) {
        try {
          if (process.env.JWT_SECRET) {
            const decoded = jwt.decode(sessionCookie) as any;
            if (decoded && decoded.username) {
              userStr = decoded.username;
            }
          }
        } catch (_) {}
      }
    }

    // Capture query counts if we are in development mode
    let queryCountMsg = '';
    if (process.env.NODE_ENV === 'development') {
      const queryCount = queryContextStore.getStore()?.queryCount ?? 0;
      queryCountMsg = ` | Queries: ${queryCount}`;
    }

    const logMsg = `[ReqID: ${requestId}] ${req.method} ${req.originalUrl} | Status: ${status} | Duration: ${duration}ms | User: ${userStr}${queryCountMsg}`;

    if (duration > 1000) {
      Logger.warn(`[SLOW REQUEST] ${logMsg}`);
    } else {
      Logger.info(logMsg);
    }
  });

  // We run within queryContextStore (AsyncLocalStorage) so that if we are in development, queries are counted!
  queryContextStore.run({ queryCount: 0 }, () => {
    next();
  });
});

// Middleware: Check database initialization status before handling API requests
app.use('/api', (req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (isInitializing && req.path !== '/platform/health') {
    res.status(503).json({
      success: false,
      message: 'System is initializing database schema and seeding master data. Please wait a few seconds and try again.',
      errors: ['DATABASE_INITIALIZING']
    });
    return;
  }
  next();
});

// Helper: Extract session from cookies or Authorization header (stateless JWT)
async function getSessionUser(req: express.Request): Promise<{ username: string; role: string; permissions: string[]; full_name: string } | null> {
  let sessionToken: string | undefined;

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    sessionToken = authHeader.substring(7);
  }

  if (!sessionToken && req.headers.cookie) {
    sessionToken = req.headers.cookie
      .split('; ')
      .find(row => row.startsWith('session_token='))
      ?.split('=')[1];
  }

  if (!sessionToken) return null;

  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET environment variable is missing.');
  }

  let decoded: any;
  try {
    decoded = jwt.verify(sessionToken, process.env.JWT_SECRET);
  } catch (err) {
    Logger.warn('JWT verification failed: ' + (err as Error).message);
    return null;
  }

  if (!decoded || !decoded.username) {
    return null;
  }

  // Fetch full user details from database
  try {
    const user = await repos.MASTER_USER.findOne('username', decoded.username);
    if (user && user.status === 'ACTIVE') {
      return {
        username: user.username,
        role: user.role,
        permissions: user.permissions || [],
        full_name: user.full_name || user.username
      };
    }
  } catch (err) {
    Logger.error('getSessionUser failed to query user from PostgreSQL:', err);
  }

  return null;
}

// Middleware: Authenticated user check
const requireAuth = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ 
      success: false, 
      message: 'Session expired or invalid. Please verify database connection.', 
      errors: ['UNAUTHORIZED_SESSION'] 
    });
    return;
  }
  (req as any).user = user;
  next();
};

const defaultRolePermissions: Record<string, string[]> = {
  'Administrator': [
    'view_dashboard', 'view_voc_registry', 'view_reports', 'view_master_data', 'view_system_security',
    'create_voc', 'edit_step1', 'edit_step2', 'edit_step3', 'approve_reject_voc', 'delete_voc',
    'manage_master_data',
    'manage_operators', 'manage_rbac', 'view_audit_log', 'view_login_history', 'restore_backup',
    'export_reports', 'import_voc_bulk', 'view_customer_feedback',
    'assign_ticket_to_ol', 'view_voc_wizard_demo'
  ],
  'Function Head': [
    'view_dashboard', 'view_voc_registry', 'view_reports', 'edit_step1', 'edit_step2', 'edit_step3', 'approve_reject_voc', 'view_customer_feedback', 'export_reports'
  ],
  'Head Of Business Operation': [
    'view_dashboard', 'view_voc_registry', 'view_reports', 'edit_step1', 'edit_step2', 'edit_step3', 'approve_reject_voc', 'view_customer_feedback', 'export_reports'
  ],
  'Operation Support': [
    'view_dashboard', 'view_voc_registry', 'view_reports', 'edit_step1', 'edit_step2', 'edit_step3', 'approve_reject_voc', 'view_customer_feedback', 'export_reports'
  ],
  'System Support': [
    'view_dashboard', 'view_voc_registry', 'view_reports', 'edit_step1', 'edit_step2', 'edit_step3', 'approve_reject_voc', 'view_customer_feedback', 'export_reports'
  ],
  'Driver Section Head': [
    'view_dashboard', 'view_voc_registry', 'view_reports', 'edit_step1', 'edit_step2', 'edit_step3', 'approve_reject_voc', 'view_customer_feedback', 'export_reports'
  ],
  'Koordinator Area': [
    'view_dashboard', 'view_voc_registry', 'view_reports', 'edit_step1', 'edit_step2', 'edit_step3', 'approve_reject_voc', 'view_customer_feedback', 'export_reports'
  ],
  'Driver Coordinator': [
    'view_dashboard', 'view_voc_registry', 'view_reports', 'edit_step1', 'edit_step2', 'edit_step3', 'approve_reject_voc', 'view_customer_feedback', 'export_reports'
  ],
  'Operation Lead': [
    'view_dashboard', 'view_voc_registry', 'view_reports', 'create_voc', 'edit_step1', 'edit_step2', 'edit_step3', 'export_reports'
  ]
};

function userHasPermission(user: any, permissionKey: string): boolean {
  if (!user) return false;
  if (user.role === 'Administrator' || user.role === 'Admin' || user.role === 'SUPERADMIN') {
    return true;
  }

  const userPerms = (Array.isArray(user.permissions) && user.permissions.length > 0)
    ? user.permissions
    : (defaultRolePermissions[user.role] || ['view_dashboard', 'view_voc_registry', 'view_reports', 'export_reports']);

  if (userPerms.includes(permissionKey)) return true;

  // Bidirectional legacy mapping
  const legacyMap: Record<string, string[]> = {
    'create_voc': ['Create VOC'],
    'approve_reject_voc': ['Approve VOC'],
    'manage_operators': ['Manage Users'],
    'manage_rbac': ['Manage Users'],
    'view_audit_log': ['View Logs'],
    'view_login_history': ['View Logs'],
    'export_reports': ['Export Reports'],
    'edit_step1': ['Edit Wizard Step 1'],
    'edit_step2': ['Edit Wizard Step 2'],
    'edit_step3': ['Edit Wizard Step 3'],
    'view_dashboard': ['View Dashboard'],
    'Create VOC': ['create_voc'],
    'Approve VOC': ['approve_reject_voc'],
    'Manage Users': ['manage_operators', 'manage_rbac'],
    'View Logs': ['view_audit_log', 'view_login_history'],
    'Export Reports': ['export_reports']
  };

  const aliases = legacyMap[permissionKey] || [];
  return aliases.some(alias => userPerms.includes(alias));
}

// Middleware: Role/Permission authorization check
const requirePermission = (permission: string) => {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const user = (req as any).user;
    if (!user) {
      res.status(401).json({ success: false, message: 'Unauthorized.', errors: ['UNAUTHORIZED'] });
      return;
    }
    if (userHasPermission(user, permission)) {
      next();
    } else {
      res.status(403).json({ 
        success: false, 
        message: `Missing required permission: ${permission}`, 
        errors: ['FORBIDDEN_PERMISSION'] 
      });
    }
  };
};

/* ==========================================================================
   PLATFORM HEALTH MONITORING ENDPOINT
   ========================================================================== */

app.get('/api/platform/health', async (req, res) => {
  try {
    const expressStatus = 'UP';
    const postgresStatus = isPrismaActive() ? 'CONNECTED' : 'DISCONNECTED';

    res.json({
      success: true,
      message: 'Platform health monitoring statistics loaded.',
      data: {
        expressStatus,
        appsScriptStatus: 'N/A (Pure PostgreSQL)',
        googleSheetsStatus: postgresStatus,
        averageResponseTimeMs: 12,
        lastSuccessfulTransaction: new Date().toISOString(),
        failedTransactionCount: 0,
        retryCount: 0
      }
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: 'Failed to load health statistics.',
      errors: [err.message]
    });
  }
});

// GET /api/health - Comprehensive health check endpoint (TASK 1)
app.get('/api/health', async (req, res) => {
  const startDb = Date.now();
  let dbStatus = 'DISCONNECTED';
  let dbLatency = 0;
  let dbError = null;

  try {
    const client = getPrismaClient();
    if (client) {
      await client.$queryRaw`SELECT 1`;
      dbStatus = 'CONNECTED';
      dbLatency = Date.now() - startDb;
    } else {
      dbError = 'DATABASE_URL not configured';
    }
  } catch (err: any) {
    dbError = err.message;
    Logger.error('[HealthCheck] DB raw query failed:', err);
  }

  const memory = process.memoryUsage();
  const formatMB = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;

  const isHealthy = dbStatus === 'CONNECTED';

  res.status(isHealthy ? 200 : 503).json({
    success: true,
    application: "VOC Management System",
    version: "1.2.0",
    status: isHealthy ? "HEALTHY" : "DEGRADED",
    environment: process.env.NODE_ENV || "development",
    timestamp: new Date().toISOString(),
    metrics: {
      uptimeSeconds: Number(process.uptime().toFixed(2)),
      memoryUsage: {
        rss: formatMB(memory.rss),
        heapTotal: formatMB(memory.heapTotal),
        heapUsed: formatMB(memory.heapUsed),
        external: formatMB(memory.external)
      },
      database: {
        status: dbStatus,
        latencyMs: dbLatency,
        provider: "postgresql",
        error: dbError
      },
      prisma: {
        status: isPrismaActive() ? "ACTIVE" : "INACTIVE",
        activeConnectionsCount: "N/A (Neon Pooled)"
      }
    }
  });
});

/* ==========================================================================
   POSTGRESQL (NEON) DATABASE MIGRATION & STATUS ENDPOINTS
   ========================================================================== */

app.get('/api/database/status', requireAuth, (req, res) => {
  const isPostgresActive = isPrismaActive();
  res.json({
    success: true,
    data: {
      provider: 'PostgreSQL (Neon)',
      orm: 'Prisma ORM',
      isPostgresActive,
      connectionStringObfuscated: process.env.DATABASE_URL
        ? (process.env.DATABASE_URL.substring(0, Math.min(25, process.env.DATABASE_URL.length)) + '...' + (process.env.DATABASE_URL.length > 10 ? process.env.DATABASE_URL.substring(process.env.DATABASE_URL.length - 10) : ''))
        : 'Missing DATABASE_URL'
    }
  });
});

app.post('/api/database/migrate', requireAuth, async (req, res) => {
  const username = (req as any).user.username;
  try {
    const report = await MigrationService.runMigration(username);
    if (report.success) {
      res.json(report);
    } else {
      res.status(400).json(report);
    }
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: `Critical migration endpoint failure: ${err.message}`,
      logs: [],
      insertedCount: {},
      duplicatesHandled: 0,
      nullsResolved: 0
    });
  }
});


/* ==========================================================================
   AUTHENTICATION ENDPOINTS
   ========================================================================== */

// Handle User Login with locked account security
app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    res.status(400).json({ success: false, message: 'Username and password required.', errors: ['INVALID_INPUT'] });
    return;
  }

  try {
    let user = null;
    try {
      user = await repos.MASTER_USER.findOne('username', username);
      if (!user) {
        // Check if there are no users at all in MASTER_USER
        const allUsers = await repos.MASTER_USER.findAll();
        if (allUsers.length === 0) {
          console.log('[Auto-Seed] No users found in PostgreSQL database. Running auto-migration seed...');
          await MigrationService.runMigration('system_auto_seed');
          user = await repos.MASTER_USER.findOne('username', username);
        }
      }
    } catch (dbErr: any) {
      console.warn('[Auto-Seed] Database query failed or table does not exist. Attempting to seed...', dbErr.message);
      try {
        await MigrationService.runMigration('system_auto_seed');
        user = await repos.MASTER_USER.findOne('username', username);
      } catch (seedErr: any) {
        console.error('[Auto-Seed] Critical failure during auto-seeding:', seedErr.message);
      }
    }

    if (!user) {
      res.status(401).json({ success: false, message: 'Incorrect username or password. If this is a new database, please ensure it is fully migrated and seeded.', errors: ['INVALID_CREDENTIALS'] });
      return;
    }

    // Check locked account status
    if (user.locked_until && Date.now() < new Date(user.locked_until).getTime()) {
      const remainingMin = Math.ceil((new Date(user.locked_until).getTime() - Date.now()) / (60 * 1000));
      res.status(423).json({
        success: false,
        message: `Account is temporarily locked due to 5 failed attempts. Try again in ${remainingMin} minutes.`,
        errors: ['ACCOUNT_LOCKED']
      });
      return;
    }

    const isPasswordValid = verifyPassword(password, user.password_hash);
    if (!isPasswordValid) {
      // Handle login failure
      const failedAttempts = (user.failed_attempts || 0) + 1;
      let isLocked = false;
      let lockTime = null;

      if (failedAttempts >= 5) {
        isLocked = true;
        lockTime = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      }

      await repos.MASTER_USER.update('username', username, {
        failed_attempts: failedAttempts,
        locked_until: lockTime
      });

      // Create login log
      await repos.LOGIN_LOG.create({
        id: generateUUID(),
        timestamp: new Date().toISOString(),
        username,
        role: user.role,
        ip_address: req.ip || '127.0.0.1',
        user_agent: req.headers['user-agent'] || 'Browser',
        status: isLocked ? 'LOCKED' : 'FAILED'
      });

      await PrismaService.logEvent(username, 'LOGIN_FAILED', 'AUTH_MODULE', `Failed login attempt. Attempts: ${failedAttempts}. Locked: ${isLocked}`, 'FAILED');

      res.status(401).json({
        success: false,
        message: 'Incorrect username or password.',
        errors: ['INVALID_CREDENTIALS'],
        data: {
          failedAttempts,
          maxAttempts: 5,
          isLocked
        }
      });
      return;
    }

    // Correct Password: reset locking criteria
    await repos.MASTER_USER.update('username', username, {
      failed_attempts: 0,
      locked_until: null
    });

    // Generate login session (8 hours) using JWT
    if (!process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET environment variable is missing.');
    }
    const tokenPayload = {
      username: user.username,
      role: user.role
    };
    const sessionToken = jwt.sign(tokenPayload, process.env.JWT_SECRET, { expiresIn: '8h' });

    // Add login audit log
    await repos.LOGIN_LOG.create({
      id: generateUUID(),
      timestamp: new Date().toISOString(),
      username,
      role: user.role,
      ip_address: req.ip || '127.0.0.1',
      user_agent: req.headers['user-agent'] || 'Browser',
      status: 'SUCCESS'
    });

    await PrismaService.logEvent(username, 'LOGIN_SUCCESS', 'AUTH_MODULE', 'User logged in successfully.');

    // Set secure cookie (HttpOnly) with SameSite=None and Secure for iframe support
    res.setHeader(
      'Set-Cookie',
      `session_token=${sessionToken}; Path=/; Max-Age=${8 * 3600}; HttpOnly; Secure; SameSite=None`
    );

    res.json({
      success: true,
      message: 'Authentication successful.',
      data: {
        token: sessionToken,
        username: user.username,
        full_name: user.full_name || user.username,
        employee_id: user.employee_id,
        role: user.role,
        branch: user.branch,
        area: user.area,
        department: user.department,
        permissions: user.permissions || []
      }
    });
  } catch (err: any) {
    console.error('Login endpoint error:', err);
    res.status(500).json({ success: false, message: err.message, errors: ['DATABASE_CONNECTION_ERROR'] });
  }
});

// User Logout
app.post('/api/auth/logout', (req, res) => {
  const cookieHeader = req.headers.cookie;
  if (cookieHeader) {
    const sessionCookie = cookieHeader
      .split('; ')
      .find(row => row.startsWith('session_token='))
      ?.split('=')[1];

    if (sessionCookie) {
      try {
        if (process.env.JWT_SECRET) {
          const decoded = jwt.decode(sessionCookie) as any;
          if (decoded && decoded.username) {
            PrismaService.logEvent(decoded.username, 'LOGOUT', 'AUTH_MODULE', 'User logged out.').catch(e => {});
          }
        }
      } catch (e) {}
    }
  }

  // Clear cookie header with SameSite=None and Secure for iframe support
  res.setHeader(
    'Set-Cookie',
    'session_token=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=None'
  );
  res.json({ success: true, message: 'Logged out successfully.', data: {} });
});

// Check Session Authentication State
app.get('/api/auth/me', async (req, res) => {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ success: false, message: 'Unauthorized.', errors: ['SESSION_EXPIRED'] });
    return;
  }
  
  try {
    const detail = await repos.MASTER_USER.findOne('username', user.username);
    if (!detail) {
      res.status(404).json({ success: false, message: 'User record not found.', errors: ['USER_NOT_FOUND'] });
      return;
    }

    res.json({
      success: true,
      message: 'User session verified.',
      data: {
        username: detail.username,
        full_name: detail.full_name || detail.username,
        employee_id: detail.employee_id,
        role: detail.role,
        branch: detail.branch,
        area: detail.area,
        department: detail.department,
        permissions: detail.permissions || []
      }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message, errors: ['DATABASE_ERROR'] });
  }
});

/* ==========================================================================
   POSTGRESQL DB CONSOLE ENDPOINTS (RAW CRUD)
   ========================================================================== */

// Get all database tables list and metadata
app.get('/api/sheets/metadata', requireAuth, async (req, res) => {
  try {
    const tableNames = Object.keys(repos);
    const metadata = [];
    
    for (const name of tableNames) {
      const repo = (repos as any)[name];
      const rows = await repo.findAll();
      metadata.push({
        name,
        rowCount: rows.length,
        columns: rows.length > 0 ? Object.keys(rows[0]) : []
      });
    }

    res.json({
      success: true,
      message: 'PostgreSQL tables schema metadata loaded.',
      data: metadata
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message, errors: ['METADATA_ERROR'] });
  }
});

// Fetch all rows of a specific table
app.get('/api/sheets/:tableName', requireAuth, async (req, res) => {
  const { tableName } = req.params;
  const repo = (repos as any)[tableName];
  
  if (!repo) {
    res.status(404).json({
      success: false,
      message: `Table ${tableName} does not exist.`,
      errorCode: 'TABLE_NOT_FOUND',
      timestamp: new Date().toISOString(),
      errors: ['TABLE_NOT_FOUND']
    });
    return;
  }

  try {
    // TASK 5: Memory cache for master data tables with 60s TTL
    const isCacheable = masterCache.isCacheable(tableName);
    let data = null;
    if (isCacheable) {
      data = masterCache.get(tableName);
    }

    if (data === null) {
      data = await repo.findAll();
      if (isCacheable) {
        masterCache.set(tableName, data);
      }
    }

    Logger.info(`[Sheets] GET /api/sheets/${tableName}: Successfully fetched ${data.length} rows.`);
    res.json({
      success: true,
      message: `Fetched rows from ${tableName} successfully.`,
      data
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: err.message,
      errorCode: 'READ_TABLE_ERROR',
      timestamp: new Date().toISOString(),
      errors: ['READ_TABLE_ERROR']
    });
  }
});

// Insert row into a specific table
app.post('/api/sheets/:tableName', requireAuth, async (req, res) => {
  const { tableName } = req.params;
  const repo = (repos as any)[tableName];

  if (!repo) {
    res.status(404).json({
      success: false,
      message: `Table ${tableName} does not exist.`,
      errorCode: 'TABLE_NOT_FOUND',
      timestamp: new Date().toISOString(),
      errors: ['TABLE_NOT_FOUND']
    });
    return;
  }

  const manualPkTables = ['MASTER_BRANCH', 'MASTER_CUSTOMER', 'MASTER_DRIVER', 'MASTER_VOC_SOURCE'];
  if (manualPkTables.includes(tableName)) {
    const rawId = req.body.id;
    if (rawId === undefined || rawId === null || String(rawId).trim() === '') {
      res.status(400).json({
        success: false,
        message: 'ID tidak boleh kosong atau hanya berisi spasi.',
        errorCode: 'VALIDATION_ERROR',
        timestamp: new Date().toISOString(),
        errors: ['VALIDATION_ERROR']
      });
      return;
    }

    const cleanId = String(rawId).trim();

    // Validasi format: tidak boleh mengandung spasi, karakter aneh, maks 50 karakter
    const validFormatRegex = /^[A-Za-z0-9\-_.]+$/;
    if (!validFormatRegex.test(cleanId)) {
      res.status(400).json({
        success: false,
        message: 'Format ID tidak valid. ID hanya boleh mengandung huruf, angka, dash (-), underscore (_), dan titik (.), serta tidak boleh ada spasi.',
        errorCode: 'VALIDATION_ERROR',
        timestamp: new Date().toISOString(),
        errors: ['VALIDATION_ERROR']
      });
      return;
    }

    if (cleanId.length > 50) {
      res.status(400).json({
        success: false,
        message: 'ID terlalu panjang (maksimum 50 karakter).',
        errorCode: 'VALIDATION_ERROR',
        timestamp: new Date().toISOString(),
        errors: ['VALIDATION_ERROR']
      });
      return;
    }

    req.body.id = cleanId;

    try {
      const existing = await repo.findOne('id', cleanId);
      if (existing) {
        res.status(400).json({
          success: false,
          message: `ID '${cleanId}' sudah digunakan, silakan gunakan ID lain.`,
          errorCode: 'DUPLICATE_ID_ERROR',
          timestamp: new Date().toISOString(),
          errors: ['DUPLICATE_ID_ERROR']
        });
        return;
      }
    } catch (findErr) {
      console.error('[Duplicate Check Error]', findErr);
    }
  }

  try {
    const newRow = await repo.create(req.body);

    // TASK 5: Invalidate memory cache on create
    masterCache.invalidate(tableName);

    // TASK 9: Automatic Audit Log creation
    await PrismaService.logAudit({
      user_id: (req as any).user.employee_id,
      username: (req as any).user.username,
      action: 'CREATE_ROW',
      module: tableName,
      record_id: newRow.id || newRow.voc_number,
      new_value: newRow,
      ip_address: req.ip,
      user_agent: req.headers['user-agent']
    });

    await PrismaService.logEvent((req as any).user.username, 'INSERT_ROW', tableName, `Inserted row into database table ${tableName}. ID: ${newRow.id || newRow.voc_number}`);
    
    res.status(201).json({
      success: true,
      message: `Row successfully appended to ${tableName}.`,
      data: newRow
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: err.message,
      errorCode: 'INSERT_ERROR',
      timestamp: new Date().toISOString(),
      errors: ['INSERT_ERROR']
    });
  }
});

// Update cell row inside table
app.put('/api/sheets/:tableName/:idKey/:idValue', requireAuth, async (req, res) => {
  const { tableName, idKey, idValue } = req.params;
  const repo = (repos as any)[tableName];

  if (!repo) {
    res.status(404).json({
      success: false,
      message: `Table ${tableName} does not exist.`,
      errorCode: 'TABLE_NOT_FOUND',
      timestamp: new Date().toISOString(),
      errors: ['TABLE_NOT_FOUND']
    });
    return;
  }

  try {
    // TASK 9: Retrieve old value for comparative audit log
    let oldValue = null;
    try {
      oldValue = await repo.findOne(idKey, idValue);
    } catch (e) {
      // ignore
    }

    const updated = await repo.update(idKey, idValue, req.body);
    if (!updated) {
      res.status(404).json({
        success: false,
        message: 'Target cell row not found',
        errorCode: 'ROW_NOT_FOUND',
        timestamp: new Date().toISOString(),
        errors: ['ROW_NOT_FOUND']
      });
      return;
    }

    // TASK 5: Invalidate memory cache on edit
    masterCache.invalidate(tableName);

    // TASK 9: Audit Log
    await PrismaService.logAudit({
      user_id: (req as any).user.employee_id,
      username: (req as any).user.username,
      action: 'UPDATE_ROW',
      module: tableName,
      record_id: idValue,
      old_value: oldValue,
      new_value: updated,
      ip_address: req.ip,
      user_agent: req.headers['user-agent']
    });

    await PrismaService.logEvent((req as any).user.username, 'UPDATE_ROW', tableName, `Updated row in database table ${tableName}. ${idKey}: ${idValue}`);
    
    res.json({
      success: true,
      message: `Successfully updated row in ${tableName}.`,
      data: updated
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: err.message,
      errorCode: 'UPDATE_ERROR',
      timestamp: new Date().toISOString(),
      errors: ['UPDATE_ERROR']
    });
  }
});

// Delete row from table (Soft Delete)
app.delete('/api/sheets/:tableName/:idKey/:idValue', requireAuth, async (req, res) => {
  const { tableName, idKey, idValue } = req.params;
  const repo = (repos as any)[tableName];

  if (!repo) {
    res.status(404).json({
      success: false,
      message: `Table ${tableName} does not exist.`,
      errorCode: 'TABLE_NOT_FOUND',
      timestamp: new Date().toISOString(),
      errors: ['TABLE_NOT_FOUND']
    });
    return;
  }

  try {
    // TASK 9: Retrieve old value for audit logging
    let oldValue = null;
    try {
      oldValue = await repo.findOne(idKey, idValue);
    } catch (e) {
      // ignore
    }

    const isPermanent = req.query.permanent === 'true' || req.query.permanent === '1';
    let success = false;

    if (isPermanent && typeof repo.hardDelete === 'function') {
      // Clean up related sub-tables before deleting VOC_HEADER
      if (tableName === 'VOC_HEADER' && idKey === 'voc_number') {
        if (repos.VOC_PROGRESS && typeof (repos.VOC_PROGRESS as any).hardDelete === 'function') {
          await (repos.VOC_PROGRESS as any).hardDelete('voc_number', idValue).catch(() => {});
        }
        if (repos.VOC_APPROVAL && typeof (repos.VOC_APPROVAL as any).hardDelete === 'function') {
          await (repos.VOC_APPROVAL as any).hardDelete('voc_number', idValue).catch(() => {});
        }
        if (repos.VOC_FEEDBACK && typeof (repos.VOC_FEEDBACK as any).hardDelete === 'function') {
          await (repos.VOC_FEEDBACK as any).hardDelete('voc_number', idValue).catch(() => {});
        }
        if (repos.NOTIFICATION && typeof (repos.NOTIFICATION as any).hardDelete === 'function') {
          await (repos.NOTIFICATION as any).hardDelete('voc_number', idValue).catch(() => {});
        }
      }
      success = await repo.hardDelete(idKey, idValue);
    } else {
      success = await repo.delete(idKey, idValue);
    }

    if (!success) {
      res.status(404).json({
        success: false,
        message: 'Target row for deletion not found.',
        errorCode: 'ROW_NOT_FOUND',
        timestamp: new Date().toISOString(),
        errors: ['ROW_NOT_FOUND']
      });
      return;
    }

    // TASK 5: Invalidate memory cache on delete
    masterCache.invalidate(tableName);

    // TASK 9: Audit Log
    await PrismaService.logAudit({
      user_id: (req as any).user.employee_id,
      username: (req as any).user.username,
      action: 'DELETE_ROW',
      module: tableName,
      record_id: idValue,
      old_value: oldValue,
      ip_address: req.ip,
      user_agent: req.headers['user-agent']
    });

    await PrismaService.logEvent((req as any).user.username, 'DELETE_ROW', tableName, `Deleted row from database table ${tableName}. ${idKey}: ${idValue}`);
    
    res.json({ 
      success: true, 
      message: `Row with ${idKey}=${idValue} successfully deleted from ${tableName}.`,
      data: { id: idValue }
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: err.message,
      errorCode: 'DELETE_ERROR',
      timestamp: new Date().toISOString(),
      errors: ['DELETE_ERROR']
    });
  }
});

// Soft Delete Recovery (TASK 13)
app.post('/api/sheets/:tableName/:idKey/:idValue/restore', requireAuth, async (req, res) => {
  const { tableName, idKey, idValue } = req.params;
  const repo = (repos as any)[tableName];

  if (!repo) {
    res.status(404).json({
      success: false,
      message: `Table ${tableName} does not exist.`,
      errorCode: 'TABLE_NOT_FOUND',
      timestamp: new Date().toISOString(),
      errors: ['TABLE_NOT_FOUND']
    });
    return;
  }

  try {
    const success = await repo.restore(idKey, idValue);
    if (!success) {
      res.status(404).json({
        success: false,
        message: 'Target row for restoration not found.',
        errorCode: 'ROW_NOT_FOUND',
        timestamp: new Date().toISOString(),
        errors: ['ROW_NOT_FOUND']
      });
      return;
    }

    // TASK 5: Invalidate memory cache on restore
    masterCache.invalidate(tableName);

    // TASK 9: Audit Log
    await PrismaService.logAudit({
      user_id: (req as any).user.employee_id,
      username: (req as any).user.username,
      action: 'RESTORE_ROW',
      module: tableName,
      record_id: idValue,
      ip_address: req.ip,
      user_agent: req.headers['user-agent']
    });

    await PrismaService.logEvent((req as any).user.username, 'RESTORE_ROW', tableName, `Restored row in database table ${tableName}. ${idKey}: ${idValue}`);
    
    res.json({ 
      success: true, 
      message: `Row with ${idKey}=${idValue} successfully restored in ${tableName}.`,
      data: { id: idValue }
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: err.message,
      errorCode: 'RESTORE_ERROR',
      timestamp: new Date().toISOString(),
      errors: ['RESTORE_ERROR']
    });
  }
});


/* ==========================================================================
   VOC ENGINE LIFECYCLE WORKFLOWS
   ========================================================================== */

// Get all VOC tickets with SLA and Health status computed on the fly (with pagination, TASK 4)
app.get('/api/voc', requireAuth, async (req, res) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 100; // Safe default limit of 100 rows to prevent unbound reads
    const skip = (page - 1) * limit;

    const user = (req as any).user;
    const queryOptions: any = {
      take: limit,
      skip: skip
    };

    if (user && user.role === 'Operation Lead') {
      const userFullName = user.full_name || user.username;
      const userUsername = user.username;
      const orConditions: any[] = [
        { operation_lead: { equals: userFullName, mode: 'insensitive' } },
        { operation_lead: '' }
      ];
      if (userUsername && userUsername !== userFullName) {
        orConditions.push({ operation_lead: { equals: userUsername, mode: 'insensitive' } });
      }
      queryOptions.where = {
        OR: orConditions
      };
    }

    const processedTickets = await VocService.getProcessedTicketsWithDetails(queryOptions);
    const totalRecords = await repos.VOC_HEADER.count({ where: queryOptions.where });
    const totalPages = Math.ceil(totalRecords / limit) || 1;

    Logger.info(`[VOC] GET /api/voc: Successfully fetched ${processedTickets.length} complete processed tickets on page ${page} of ${totalPages} (totalRecords: ${totalRecords}).`);
    res.json({
      success: true,
      message: 'Successfully loaded processed VOC tickets with on-the-fly SLA metrics.',
      data: processedTickets,
      pagination: {
        page,
        limit,
        totalRecords,
        totalPages
      }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message, errors: ['GET_VOC_ERROR'] });
  }
});

// Bulk Import VOC tickets from parsed excel rows (Administrator only)
app.post('/api/voc/bulk-import', requireAuth, async (req, res) => {
  const user = (req as any).user;
  if (user.role !== 'Administrator') {
    res.status(403).json({ success: false, message: 'Forbidden. Only Administrator role is allowed to import.' });
    return;
  }

  const { rows } = req.body;
  if (!Array.isArray(rows)) {
    res.status(400).json({ success: false, message: 'Invalid payload. "rows" array is required.' });
    return;
  }

  const username = user.username;
  const importedTickets: any[] = [];
  const errors: string[] = [];

  const createdMasterSummary = {
    drivers: 0,
    sources: 0,
    customers: 0,
    categories: 0,
    branches: 0,
    details: {
      drivers: [] as string[],
      sources: [] as string[],
      customers: [] as string[],
      categories: [] as string[],
      branches: [] as string[],
    }
  };

  // Helper to generate unique 4-digit formatted ID
  const generateUniqueMasterId = async (repo: any, idKey: string, prefix: string) => {
    for (let attempt = 0; attempt < 20; attempt++) {
      const num = Math.floor(1000 + Math.random() * 9000);
      const candidateId = `${prefix}-${num}`;
      const exists = await repo.findOne(idKey, candidateId);
      if (!exists) return candidateId;
    }
    return `${prefix}-${Date.now().toString().slice(-4)}`;
  };

  try {
    // Load existing master data into memory for fast lookup & in-flight updates
    const rawSources = (await repos.MASTER_VOC_SOURCE.findAll().catch(() => [])) || [];
    const masterSources: any[] = Array.isArray(rawSources) ? rawSources : [];

    const rawBranches = (await repos.MASTER_BRANCH.findAll().catch(() => [])) || [];
    const masterBranches: any[] = Array.isArray(rawBranches) ? rawBranches : [];

    const rawCustomers = (await repos.MASTER_CUSTOMER.findAll().catch(() => [])) || [];
    const masterCustomers: any[] = Array.isArray(rawCustomers) ? rawCustomers : [];

    const rawCategories = (await repos.MASTER_CATEGORY.findAll().catch(() => [])) || [];
    const masterCategories: any[] = Array.isArray(rawCategories) ? rawCategories : [];

    const rawDrivers = (await repos.MASTER_DRIVER.findAll().catch(() => [])) || [];
    const masterDrivers: any[] = Array.isArray(rawDrivers) ? rawDrivers : [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 1;

      // 1. Validate required fields
      const requiredFields = ['voc_type', 'branch', 'received_date', 'source', 'customer', 'customer_pic', 'priority', 'category', 'complaint_detail', 'operation_lead'];
      const missing = requiredFields.filter(f => !row[f] || String(row[f]).trim() === '');
      if (missing.length > 0) {
        errors.push(`Row ${rowNum}: Missing required fields: ${missing.join(', ')}`);
        continue;
      }

      // Check driver_id or driver_name
      if ((!row.driver_id || String(row.driver_id).trim() === '') && (!row.driver_name || String(row.driver_name).trim() === '')) {
        errors.push(`Row ${rowNum}: Either driver_id or driver_name must be filled.`);
        continue;
      }

      // --- AUTO-PROVISION MASTER BRANCH ---
      const rowBranch = String(row.branch).trim();
      let branchMatch = masterBranches.find((b: any) =>
        String(b.name || '').trim().toLowerCase() === rowBranch.toLowerCase() ||
        String(b.code || '').trim().toLowerCase() === rowBranch.toLowerCase()
      );
      if (!branchMatch) {
        const brnId = await generateUniqueMasterId(repos.MASTER_BRANCH, 'id', 'BRN');
        const code = rowBranch.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'BRN';
        const newBranchObj = {
          id: brnId,
          name: rowBranch,
          code,
          area: 'Central',
          status: 'ACTIVE',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        };
        await repos.MASTER_BRANCH.create(newBranchObj).catch(() => {});
        masterBranches.push(newBranchObj);
        createdMasterSummary.branches++;
        if (!createdMasterSummary.details.branches.includes(rowBranch)) {
          createdMasterSummary.details.branches.push(rowBranch);
        }
      }

      // --- AUTO-PROVISION MASTER VOC SOURCE ---
      const rowSource = String(row.source).trim();
      let sourceMatch = masterSources.find((s: any) =>
        String(s.name || '').trim().toLowerCase() === rowSource.toLowerCase()
      );
      if (!sourceMatch) {
        const srcId = await generateUniqueMasterId(repos.MASTER_VOC_SOURCE, 'id', 'SRC');
        const newSourceObj = {
          id: srcId,
          name: rowSource,
          description: 'Auto-generated dari import data historis',
          status: 'ACTIVE',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        };
        await repos.MASTER_VOC_SOURCE.create(newSourceObj).catch(() => {});
        masterSources.push(newSourceObj);
        createdMasterSummary.sources++;
        if (!createdMasterSummary.details.sources.includes(rowSource)) {
          createdMasterSummary.details.sources.push(rowSource);
        }
      }

      // --- AUTO-PROVISION MASTER CUSTOMER ---
      const rowCustomer = String(row.customer).trim();
      const rowCustomerPic = String(row.customer_pic).trim();
      let customerMatch = masterCustomers.find((c: any) =>
        String(c.name || '').trim().toLowerCase() === rowCustomer.toLowerCase()
      );
      if (!customerMatch) {
        const custId = await generateUniqueMasterId(repos.MASTER_CUSTOMER, 'id', 'CUST');
        const newCustObj = {
          id: custId,
          name: rowCustomer,
          industry: 'General / Lainnya',
          contact_person: rowCustomerPic,
          status: 'ACTIVE',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        };
        await repos.MASTER_CUSTOMER.create(newCustObj).catch(() => {});
        masterCustomers.push(newCustObj);
        createdMasterSummary.customers++;
        if (!createdMasterSummary.details.customers.includes(rowCustomer)) {
          createdMasterSummary.details.customers.push(rowCustomer);
        }
      }

      // --- AUTO-PROVISION MASTER CATEGORY ---
      const rowCategory = String(row.category).trim();
      let categoryMatch = masterCategories.find((c: any) =>
        String(c.name || '').trim().toLowerCase() === rowCategory.toLowerCase()
      );
      if (!categoryMatch) {
        const catId = await generateUniqueMasterId(repos.MASTER_CATEGORY, 'id', 'CAT');
        const newCatObj = {
          id: catId,
          name: rowCategory,
          description: 'Auto-generated dari import data historis',
          status: 'ACTIVE',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        };
        await repos.MASTER_CATEGORY.create(newCatObj).catch(() => {});
        masterCategories.push(newCatObj);
        createdMasterSummary.categories++;
        if (!createdMasterSummary.details.categories.includes(rowCategory)) {
          createdMasterSummary.details.categories.push(rowCategory);
        }
      }

      // --- AUTO-PROVISION MASTER DRIVER ---
      let driver_id = String(row.driver_id || '').trim();
      let driver_name = String(row.driver_name || '').trim();

      let driverMatch: any = null;
      if (driver_id) {
        driverMatch = masterDrivers.find((d: any) => String(d.id || '').trim().toLowerCase() === driver_id.toLowerCase());
      }
      if (!driverMatch && driver_name) {
        driverMatch = masterDrivers.find((d: any) => String(d.name || '').trim().toLowerCase() === driver_name.toLowerCase());
      }

      if (driverMatch) {
        driver_id = driverMatch.id || driver_id;
        driver_name = driverMatch.name || driver_name;
      } else {
        // Auto-create new Master Driver
        if (!driver_id) {
          driver_id = await generateUniqueMasterId(repos.MASTER_DRIVER, 'id', 'DRV');
        }
        if (!driver_name) {
          driver_name = driver_id;
        }
        const newDriverObj = {
          id: driver_id,
          name: driver_name,
          license_no: '-',
          phone_number: '-',
          status: 'ACTIVE',
          branch: rowBranch,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        };
        await repos.MASTER_DRIVER.create(newDriverObj).catch(() => {});
        masterDrivers.push(newDriverObj);
        createdMasterSummary.drivers++;
        const driverLabel = `${driver_name} (${driver_id})`;
        if (!createdMasterSummary.details.drivers.includes(driverLabel)) {
          createdMasterSummary.details.drivers.push(driverLabel);
        }
      }

      // Resolve or Generate voc_number
      let voc_number = String(row.voc_number || '').trim();
      if (voc_number) {
        const existing = await repos.VOC_HEADER.findOne('voc_number', voc_number);
        if (existing) {
          errors.push(`Row ${rowNum}: Duplicate VOC Number ${voc_number} already exists.`);
          continue;
        }
      } else {
        voc_number = await PrismaService.generateVocNumber();
      }

      // Calculate estimated due date from priority SLA
      const priority = String(row.priority).trim().toUpperCase();
      const slaHours = (await repos.MASTER_SLA.findOne('priority', priority))?.resolution_hours || 48;
      
      let received_date = String(row.received_date).trim();
      let parsedReceivedDate = received_date;
      try {
        const d = new Date(received_date);
        if (!isNaN(d.getTime())) {
          parsedReceivedDate = d.toISOString().slice(0, 16);
        }
      } catch (e) {}

      const receivedTime = new Date(parsedReceivedDate).getTime();
      const estimated_due_date = new Date(receivedTime + slaHours * 3600 * 1000).toISOString();

      // Build ticket object
      const rating = (row.rating === undefined || row.rating === null || String(row.rating).trim() === '') ? null : parseInt(row.rating, 10);

      let importStatus = String(row.status || 'Open').trim();
      const normImp = importStatus.toUpperCase();
      if (normImp === 'NEW') {
        importStatus = 'Open';
      } else if (['WAITING APPROVAL', 'WAITING_APPROVAL', 'NEED REVIEW', 'NEED_REVIEW', 'PENDING REVIEW', 'PENDING_REVIEW'].includes(normImp)) {
        importStatus = 'Review';
      } else if (normImp === 'CLOSED') {
        importStatus = 'Done';
      }

      const newTicket = {
        voc_number,
        voc_type: String(row.voc_type || 'Komplain').trim(),
        branch: rowBranch,
        received_date: parsedReceivedDate,
        source: rowSource,
        customer: rowCustomer,
        customer_pic: rowCustomerPic,
        driver_id,
        driver_name,
        priority,
        category: rowCategory,
        complaint_detail: String(row.complaint_detail).trim(),
        operation_lead: String(row.operation_lead).trim(),
        status: importStatus,
        smart_value: String(row.smart_value || '').trim(),
        rating,
        feedback_comment: String(row.feedback_comment || '').trim(),
        attachment_url: '',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        estimated_due_date,
        created_by: username,
        updated_by: username,
        assigned_coordinator: '',
        problem_id: '',
        root_cause_category: '',
        investigation_notes: '',
        validation_result: '',
        validation_status: 'Open',
        corrective_action: '',
        preventive_action: '',
        solution: '',
        progress_notes: '',
        progress_status: 'Pending',
        response_date: null,
        completion_date: null,
        agreement_date: null,
        execution_date: null,
        review_date: null,
        closing_notes: '',
        escalated: false,
        escalation_level: '',
        sent_reminders: ''
      };

      // Insert ticket into database
      const created = await repos.VOC_HEADER.create(newTicket);
      importedTickets.push(created);

      // Add timeline record for each ticket
      await PrismaService.addTimelineRecord(
        voc_number,
        username,
        'VOC Imported',
        `Complaint bulk-imported by administrator ${username}.`
      );
    }

    // Invalidate masterCache if master entities were auto-created
    if (
      createdMasterSummary.drivers > 0 ||
      createdMasterSummary.sources > 0 ||
      createdMasterSummary.customers > 0 ||
      createdMasterSummary.categories > 0 ||
      createdMasterSummary.branches > 0
    ) {
      masterCache.clear();
    }

    // Log the bulk action to SYSTEM_LOG
    if (importedTickets.length > 0) {
      await PrismaService.logEvent(
        username,
        'BULK_IMPORT_VOC',
        'VOC_MODULE',
        `Successfully bulk-imported ${importedTickets.length} VOC tickets. Auto-added Master Data: Drivers(${createdMasterSummary.drivers}), Sources(${createdMasterSummary.sources}), Customers(${createdMasterSummary.customers}), Categories(${createdMasterSummary.categories}), Branches(${createdMasterSummary.branches}).`
      );
    }

    res.json({
      success: true,
      message: `Successfully imported ${importedTickets.length} tickets. ${errors.length} rows skipped due to errors.`,
      importedCount: importedTickets.length,
      skippedCount: errors.length,
      createdMaster: createdMasterSummary,
      errors
    });

  } catch (err: any) {
    console.error('Bulk import error:', err);
    res.status(500).json({
      success: false,
      message: `Failed to complete bulk import: ${err.message}`,
      errors: [err.message]
    });
  }
});

// Get a single VOC ticket with timeline, approval logs, and feedback details
app.get('/api/voc/:vocNumber', async (req, res) => {
  const { vocNumber } = req.params;
  
  try {
    const processedTickets = await VocService.getProcessedTickets({ where: { voc_number: vocNumber } });
    const ticket = processedTickets[0];
    if (!ticket) {
      res.status(404).json({ success: false, message: `VOC Ticket ${vocNumber} not found.`, errors: ['TICKET_NOT_FOUND'] });
      return;
    }

    // Optional guard: If caller has a valid session and is Operation Lead, verify ticket ownership
    const sessionUser = await getSessionUser(req);
    if (sessionUser && sessionUser.role === 'Operation Lead') {
      const ticketOpLead = ticket.operation_lead ? String(ticket.operation_lead).trim().toLowerCase() : '';
      const userFullName = sessionUser.full_name ? String(sessionUser.full_name).trim().toLowerCase() : '';
      const userUsername = sessionUser.username ? String(sessionUser.username).trim().toLowerCase() : '';
      if (ticketOpLead && ticketOpLead !== userFullName && ticketOpLead !== userUsername) {
        res.status(403).json({
          success: false,
          message: 'Anda tidak memiliki akses ke tiket VOC ini.',
          errors: ['FORBIDDEN_TICKET_ACCESS']
        });
        return;
      }
    }

    // Join timeline progress & approvals using direct Prisma queries
    const prisma = getPrismaClient();
    const rawTimeline = await prisma.vocProgress.findMany({
      where: { voc_number: vocNumber },
      orderBy: { timestamp: 'asc' }
    });

    const allUsers = await repos.MASTER_USER.findAll({ take: 1000 }).catch(() => []);
    const userMap: Record<string, string> = {};
    (allUsers || []).forEach((u: any) => {
      if (u.username) {
        userMap[String(u.username).trim().toLowerCase()] = u.full_name || u.username;
        userMap[String(u.username).trim()] = u.full_name || u.username;
      }
      if (u.employee_id) {
        userMap[String(u.employee_id).trim().toLowerCase()] = u.full_name || u.username;
      }
      if (u.full_name) {
        userMap[String(u.full_name).trim().toLowerCase()] = u.full_name;
      }
    });

    const timeline = rawTimeline.map((p: any) => {
      const uRaw = String(p.user || '').trim();
      const resolved = userMap[uRaw.toLowerCase()] || userMap[uRaw] || uRaw;
      return {
        ...p,
        user: resolved,
        user_name: resolved
      };
    });

    const approvals = await prisma.vocApproval.findMany({
      where: { voc_number: vocNumber },
      orderBy: { request_date: 'asc' }
    });

    // Join feedbacks
    const feedback = await repos.VOC_FEEDBACK.findOne('voc_number', vocNumber);

    // SLA details
    const slas = await repos.MASTER_SLA.findAll();
    const slaConfig = slas.find(s => s.priority === ticket.priority) || { response_hours: 24, resolution_hours: 48 };
    
    res.json({
      success: true,
      message: `VOC details loaded successfully for ${vocNumber}.`,
      data: {
        ticket,
        timeline,
        approvals,
        feedback,
        slaConfig
      }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message, errors: ['GET_VOC_DETAIL_ERROR'] });
  }
});

// Direct file upload handler for VOC Attachments (complaint, attendance, minutes - supports local storage & Vercel Blob)
app.post('/api/voc/:vocNumber/attachment/direct-upload', requireAuth, upload.single('file'), async (req, res) => {
  const { vocNumber } = req.params;
  const username = (req as any).user.username;
  const docType = (req.query.type as string) || (req.body?.type as string) || 'complaint';

  let targetField: 'attachment_url' | 'attendance_doc_url' | 'minutes_doc_url' = 'attachment_url';
  let labelDoc = 'Lampiran bukti keluhan';
  let activityLog = 'Attachment Uploaded';

  if (docType === 'attendance') {
    targetField = 'attendance_doc_url';
    labelDoc = 'Dokumen Absen';
    activityLog = 'Attendance Document Uploaded';
  } else if (docType === 'minutes') {
    targetField = 'minutes_doc_url';
    labelDoc = 'Dokumen Notulensi';
    activityLog = 'Minutes Document Uploaded';
  }

  try {
    if (!req.file) {
      res.status(400).json({ success: false, message: 'File tidak ditemukan.' });
      return;
    }

    const ticket = await repos.VOC_HEADER.findOne('voc_number', vocNumber);
    if (!ticket) {
      if (req.file.path && fs.existsSync(req.file.path)) {
        try { fs.unlinkSync(req.file.path); } catch (e) {}
      }
      res.status(404).json({ success: false, message: `VOC Ticket ${vocNumber} tidak ditemukan.` });
      return;
    }

    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(req.file.mimetype)) {
      if (req.file.path && fs.existsSync(req.file.path)) {
        try { fs.unlinkSync(req.file.path); } catch (e) {}
      }
      res.status(400).json({ success: false, message: 'Tipe file tidak diizinkan! Hanya PDF, JPG, PNG, atau WEBP.' });
      return;
    }

    if (req.file.size > 5 * 1024 * 1024) {
      if (req.file.path && fs.existsSync(req.file.path)) {
        try { fs.unlinkSync(req.file.path); } catch (e) {}
      }
      res.status(400).json({ success: false, message: 'Ukuran file melebihi batas maksimal 5MB.' });
      return;
    }

    let attachmentUrl = `/uploads/${req.file.filename}`;

    if (process.env.BLOB_READ_WRITE_TOKEN) {
      try {
        const { put } = await import('@vercel/blob');
        const fileBuffer = fs.readFileSync(req.file.path);
        let blobResult;
        try {
          blobResult = await put(req.file.originalname, fileBuffer, {
            access: 'public',
            contentType: req.file.mimetype,
          });
        } catch (pubErr: any) {
          if (pubErr.message?.includes('private store') || pubErr.message?.includes('access')) {
            blobResult = await put(req.file.originalname, fileBuffer, {
              access: 'private',
              contentType: req.file.mimetype,
            });
          } else {
            throw pubErr;
          }
        }
        attachmentUrl = blobResult.url;
        if (req.file.path && fs.existsSync(req.file.path)) {
          try { fs.unlinkSync(req.file.path); } catch (e) {}
        }
      } catch (blobErr) {
        console.warn('[Upload] Vercel Blob upload failed or disabled, falling back to local storage:', blobErr);
      }
    }

    const previousUrl = (ticket as any)[targetField];
    if (previousUrl) {
      if (previousUrl.startsWith('http') && process.env.BLOB_READ_WRITE_TOKEN) {
        try {
          await del(previousUrl);
        } catch (delErr) {
          console.error(`Failed to delete previous Vercel Blob file:`, delErr);
        }
      } else if (previousUrl.startsWith('/uploads/')) {
        const localPath = path.join(process.cwd(), 'public', previousUrl);
        if (fs.existsSync(localPath)) {
          try { fs.unlinkSync(localPath); } catch (e) {}
        }
      }
    }

    const updated = await repos.VOC_HEADER.update('voc_number', vocNumber, {
      [targetField]: attachmentUrl,
      updated_at: new Date().toISOString(),
      updated_by: username,
    });

    await PrismaService.addTimelineRecord(
      vocNumber,
      username,
      activityLog,
      `${labelDoc} (${req.file.originalname}) berhasil diunggah.`
    );

    res.json({
      success: true,
      message: `${labelDoc} berhasil diunggah.`,
      data: updated,
      url: attachmentUrl,
      field: targetField,
    });
  } catch (err: any) {
    console.error('Direct upload error:', err);
    if (req.file?.path && fs.existsSync(req.file.path)) {
      try { fs.unlinkSync(req.file.path); } catch (e) {}
    }
    res.status(500).json({ success: false, message: err.message || 'Gagal mengunggah file.' });
  }
});

// Serve private Vercel Blob attachments through an authenticated proxy.
// Private blob URLs are not directly fetchable by the browser — every read needs an auth token.
// This route fetches the blob server-side (using BLOB_READ_WRITE_TOKEN) and streams it back,
// so <img src> / <a href> in the UI can keep pointing at a normal same-origin URL.
app.get('/api/attachments/proxy', requireAuth, async (req, res) => {
  try {
    const rawUrl = req.query.url as string;
    if (!rawUrl) {
      res.status(400).json({ success: false, message: 'Parameter url wajib diisi.' });
      return;
    }

    let pathname: string;
    try {
      const parsed = new URL(rawUrl);
      if (!parsed.hostname.endsWith('.private.blob.vercel-storage.com')) {
        res.status(400).json({ success: false, message: 'URL bukan private blob storage yang valid.' });
        return;
      }
      pathname = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
    } catch {
      res.status(400).json({ success: false, message: 'URL tidak valid.' });
      return;
    }

    const result = await getBlob(pathname, { access: 'private' } as any);
    if (!result || (result as any).statusCode !== 200 || !(result as any).stream) {
      res.status(404).json({ success: false, message: 'File tidak ditemukan di storage.' });
      return;
    }

    res.setHeader('Content-Type', (result as any).blob?.contentType || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-cache');

    const { Readable } = await import('node:stream');
    Readable.fromWeb((result as any).stream as any).pipe(res);
  } catch (err: any) {
    console.error('Attachment proxy error:', err);
    res.status(500).json({ success: false, message: 'Gagal mengambil lampiran dari storage.' });
  }
});

// File upload handler for VOC Wizard Attachments (Generating signed upload URL via Vercel Blob)
app.post('/api/voc/:vocNumber/attachment/upload-url', requireAuth, async (req, res) => {
  const { vocNumber } = req.params;
  try {
    const jsonResponse = await handleUpload({
      body: req.body,
      request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        if (!clientPayload) {
          throw new Error('File payload is missing.');
        }

        let payload;
        try {
          payload = JSON.parse(clientPayload);
        } catch (e) {
          throw new Error('Invalid file payload format.');
        }

        const { contentType, size } = payload;

        // 1. Validasi tipe file
        const allowedContentTypes = ['application/pdf', 'image/jpeg', 'image/png'];
        if (!allowedContentTypes.includes(contentType)) {
          throw new Error('Tipe file tidak diizinkan! Hanya PDF, JPG, atau PNG yang diperbolehkan.');
        }

        // 2. Validasi ukuran file (maks 3MB)
        if (size > 3 * 1024 * 1024) {
          throw new Error('Ukuran file melebihi batas maksimal 3MB.');
        }

        return {
          allowedContentTypes,
          tokenPayload: JSON.stringify({
            vocNumber,
            username: (req as any).user.username,
          }),
        };
      },
      onUploadCompleted: async ({ blob, tokenPayload }) => {
        // Handled directly via client save API call to ensure robust offline/local-dev support
      },
    });

    res.json(jsonResponse);
  } catch (err: any) {
    console.error('Upload URL generation error:', err);
    res.status(400).json({ success: false, message: err.message });
  }
});

// Save attachment URL to database and delete previous attachment from Vercel Blob if any
app.post('/api/voc/:vocNumber/attachment', requireAuth, async (req, res) => {
  const { vocNumber } = req.params;
  const { attachment_url } = req.body;
  const username = (req as any).user.username;

  if (!attachment_url) {
    res.status(400).json({ success: false, message: 'Attachment URL is required.' });
    return;
  }

  try {
    const ticket = await repos.VOC_HEADER.findOne('voc_number', vocNumber);
    if (!ticket) {
      res.status(404).json({ success: false, message: `VOC Ticket ${vocNumber} not found.` });
      return;
    }

    // Delete previous attachment from Vercel Blob if present
    if (ticket.attachment_url && ticket.attachment_url.startsWith('http')) {
      try {
        await del(ticket.attachment_url);
        console.log(`Successfully deleted previous Vercel Blob file: ${ticket.attachment_url}`);
      } catch (delErr: any) {
        console.error(`Failed to delete previous Vercel Blob file (${ticket.attachment_url}):`, delErr);
      }
    }

    // Update ticket in database
    const updated = await repos.VOC_HEADER.update('voc_number', vocNumber, {
      attachment_url,
      updated_at: new Date().toISOString(),
      updated_by: username,
    });

    // Add progress timeline entry
    await PrismaService.addTimelineRecord(
      vocNumber,
      username,
      'Attachment Updated',
      `Attachment file updated successfully.`
    );

    res.json({
      success: true,
      message: 'Attachment saved successfully.',
      data: updated,
    });
  } catch (err: any) {
    console.error('Save attachment error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// Delete attachment URL (complaint, attendance, or minutes) and delete file from storage
app.delete('/api/voc/:vocNumber/attachment', requireAuth, async (req, res) => {
  const { vocNumber } = req.params;
  const username = (req as any).user.username;
  const docType = (req.query.type as string) || (req.body?.type as string) || 'complaint';

  let targetField: 'attachment_url' | 'attendance_doc_url' | 'minutes_doc_url' = 'attachment_url';
  let labelDoc = 'Lampiran bukti keluhan';

  if (docType === 'attendance') {
    targetField = 'attendance_doc_url';
    labelDoc = 'Dokumen Absen';
  } else if (docType === 'minutes') {
    targetField = 'minutes_doc_url';
    labelDoc = 'Dokumen Notulensi';
  }

  try {
    const ticket = await repos.VOC_HEADER.findOne('voc_number', vocNumber);
    if (!ticket) {
      res.status(404).json({ success: false, message: `VOC Ticket ${vocNumber} not found.` });
      return;
    }

    const currentUrl = (ticket as any)[targetField];
    if (currentUrl) {
      if (currentUrl.startsWith('http') && process.env.BLOB_READ_WRITE_TOKEN) {
        try {
          await del(currentUrl);
          console.log(`Successfully deleted Vercel Blob file: ${currentUrl}`);
        } catch (delErr: any) {
          console.error(`Failed to delete Vercel Blob file (${currentUrl}):`, delErr);
        }
      } else if (currentUrl.startsWith('/uploads/')) {
        const localPath = path.join(process.cwd(), 'public', currentUrl);
        if (fs.existsSync(localPath)) {
          try { fs.unlinkSync(localPath); } catch (e) {}
        }
      }
    }

    // Update ticket in database to remove attachment URL
    const updated = await repos.VOC_HEADER.update('voc_number', vocNumber, {
      [targetField]: '',
      updated_at: new Date().toISOString(),
      updated_by: username,
    });

    // Add progress timeline entry
    await PrismaService.addTimelineRecord(
      vocNumber,
      username,
      `${labelDoc} Removed`,
      `${labelDoc} dihapus.`
    );

    res.json({
      success: true,
      message: `${labelDoc} berhasil dihapus.`,
      data: updated,
      field: targetField,
    });
  } catch (err: any) {
    console.error('Delete attachment error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// Create new VOC Complaint (Wizard Step 1 Save / Create) via Transaction Engine
app.post('/api/voc', requireAuth, requirePermission('Create VOC'), async (req, res) => {
  const username = (req as any).user.username;

  try {
    const ticket = await VocService.executeSaveStep1Transaction(username, null, req.body, (req as any).user);
    const fullTicket = (await VocService.getProcessedTicketsWithDetails({ where: { voc_number: ticket.voc_number } }))[0];
    res.status(201).json({
      success: true,
      message: 'VOC ticket registered successfully in Step 1 Transaction.',
      data: fullTicket
    });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message, errors: ['CREATE_VOC_ERROR'] });
  }
});

// Update specific wizard steps via Transaction Engine
app.put('/api/voc/:vocNumber/step/:stepNum', requireAuth, async (req, res) => {
  const { vocNumber, stepNum } = req.params;
  const step = parseInt(stepNum, 10);
  const username = (req as any).user.username;

  try {
    let ticket;
    if (step === 1) {
      ticket = await VocService.executeSaveStep1Transaction(username, vocNumber, req.body, (req as any).user);
    } else if (step === 2) {
      ticket = await VocService.executeSaveStep2Transaction(username, vocNumber, req.body, (req as any).user);
    } else if (step === 3) {
      ticket = await VocService.executeSaveStep3Transaction(username, vocNumber, req.body, (req as any).user);
    } else if (step === 4) {
      ticket = await VocService.executeSaveStep4Transaction(username, vocNumber, req.body, (req as any).user);
    } else {
      res.status(400).json({ success: false, message: 'Step must be 1, 2, 3, or 4', errors: ['INVALID_STEP'] });
      return;
    }

    const fullTicket = (await VocService.getProcessedTicketsWithDetails({ where: { voc_number: vocNumber } }))[0];
    res.json({
      success: true,
      message: `Step ${step} transaction complete.`,
      data: { ticket: fullTicket }
    });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message, errors: ['STEP_SAVE_ERROR'] });
  }
});

// Section Head Approval Workflow
app.post('/api/voc/:vocNumber/approve', requireAuth, requirePermission('Approve VOC'), async (req, res) => {
  const { vocNumber } = req.params;
  const { decision, comment, rating } = req.body;
  const username = (req as any).user.username;

  if (!decision) {
    res.status(400).json({ success: false, message: 'Decision is required.', errors: ['INVALID_INPUT'] });
    return;
  }

  try {
    await PrismaService.processApproval(username, vocNumber, decision, comment, rating ? parseInt(String(rating), 10) : undefined);
    const fullTicket = (await VocService.getProcessedTicketsWithDetails({ where: { voc_number: vocNumber } }))[0];
    res.json({
      success: true,
      message: `Approval decision '${decision}' successfully logged.`,
      data: fullTicket
    });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message, errors: ['APPROVAL_ERROR'] });
  }
});

// Start Investigation workflow endpoint
app.post('/api/voc/:vocNumber/start-investigation', requireAuth, async (req, res) => {
  const { vocNumber } = req.params;
  const username = (req as any).user.username;

  try {
    const existing = await repos.VOC_HEADER.findOne('voc_number', vocNumber);
    if (!existing) {
      res.status(404).json({ success: false, message: 'VOC ticket not found.' });
      return;
    }

    const updated = await repos.VOC_HEADER.update('voc_number', vocNumber, {
      status: 'ON PROGRESS',
      updated_at: new Date().toISOString()
    });

    await PrismaService.addTimelineRecord(vocNumber, username, 'Investigation Started', 'Investigation process has been initiated and status is set to On Progress.');
    await PrismaService.logEvent(username, 'START_INVESTIGATION', 'VOC_MODULE', `Initiated investigation for VOC ${vocNumber}`);

    const fullTicket = (await VocService.getProcessedTicketsWithDetails({ where: { voc_number: vocNumber } }))[0];
    res.json({ success: true, message: `Investigation started for VOC ${vocNumber}.`, data: fullTicket });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// Complete VOC workflow endpoint
app.post('/api/voc/:vocNumber/complete', requireAuth, async (req, res) => {
  const { vocNumber } = req.params;
  const username = (req as any).user.username;

  try {
    const existing = await repos.VOC_HEADER.findOne('voc_number', vocNumber);
    if (!existing) {
      res.status(404).json({ success: false, message: 'VOC ticket not found.' });
      return;
    }

    const updated = await repos.VOC_HEADER.update('voc_number', vocNumber, {
      status: 'COMPLETE',
      completion_date: new Date().toISOString(),
      updated_at: new Date().toISOString()
    });

    await PrismaService.addTimelineRecord(vocNumber, username, 'VOC Completed', 'VOC marked as Completed. Status set to Complete and awaiting reviewer approval.');
    await PrismaService.logEvent(username, 'COMPLETE_VOC', 'VOC_MODULE', `Completed VOC ${vocNumber}`);

    const fullTicket = (await VocService.getProcessedTicketsWithDetails({ where: { voc_number: vocNumber } }))[0];
    res.json({ success: true, message: `VOC ${vocNumber} successfully marked as Complete.`, data: fullTicket });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// Review VOC workflow endpoint
app.post('/api/voc/:vocNumber/review', requireAuth, async (req, res) => {
  const { vocNumber } = req.params;
  const { review_notes, reviewNotes, rating, decision, comment } = req.body;
  const username = (req as any).user.username;

  try {
    const existing = await repos.VOC_HEADER.findOne('voc_number', vocNumber);
    if (!existing) {
      res.status(404).json({ success: false, message: 'VOC ticket not found.' });
      return;
    }

    const dec = (decision === 'Reject' || decision === 'Return') ? 'Return' : 'Approve';
    const notes = comment || review_notes || reviewNotes || '';
    const numRating = rating ? parseInt(String(rating), 10) : undefined;

    await PrismaService.processApproval(username, vocNumber, dec, notes, numRating);
    const fullTicket = (await VocService.getProcessedTicketsWithDetails({ where: { voc_number: vocNumber } }))[0];
    res.json({ success: true, message: `Review decision '${dec}' processed successfully.`, data: fullTicket });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
});


/* ==========================================================================
   PUBLIC CUSTOMER FEEDBACK GATEWAY (NO SECURITY AUTHENTICATION REQUIRED!)
   ========================================================================== */

// Submit Customer Feedback on ticket
app.post('/api/voc/:vocNumber/feedback', async (req, res) => {
  const { vocNumber } = req.params;
  const { customer_pic, rating, comment } = req.body;

  if (!rating || !customer_pic) {
    res.status(400).json({ success: false, message: 'Rating and Customer PIC are required.', errors: ['INVALID_INPUT'] });
    return;
  }

  try {
    await PrismaService.submitFeedback(vocNumber, customer_pic, parseInt(rating, 10), comment);
    const fullTicket = (await VocService.getProcessedTicketsWithDetails({ where: { voc_number: vocNumber } }))[0];
    res.json({ 
      success: true, 
      message: 'Thank you! Your feedback has been registered.',
      data: { ticket: fullTicket }
    });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message, errors: ['FEEDBACK_ERROR'] });
  }
});


/* ==========================================================================
   DASHBOARD KPI & AGGREGATION STATISTICS ENDPOINTS
   ========================================================================== */

app.get('/api/dashboard/stats', requireAuth, async (req, res) => {
  try {
    const stats = await VocService.getDashboardStats();
    res.json({
      success: true,
      message: 'Dashboard stats aggregated successfully.',
      data: stats
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message, errors: ['DASHBOARD_STATS_ERROR'] });
  }
});


/* ==========================================================================
   NOTIFICATION CENTER ENDPOINTS
   ========================================================================== */

// Get notifications for logged-in user's role
app.get('/api/notifications', requireAuth, async (req, res) => {
  try {
    const user = (req as any).user;
    const notifications = await repos.NOTIFICATION.findAll();
    
    // Filter notifications: must match user role OR explicitly target user's username
    const filtered = notifications.filter(n => {
      if (!n.roles || n.roles.length === 0) return true;
      if (n.roles.includes('All') || n.roles.includes(user.role)) return true;
      if (n.users && n.users.includes(user.username)) return true;
      return false;
    }).sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    res.json({
      success: true,
      message: 'Notifications retrieved successfully.',
      data: filtered
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Mark single notification as read
app.post('/api/notifications/:id/read', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const user = (req as any).user;
    const notification = await repos.NOTIFICATION.findOne('id', id);
    if (!notification) {
      res.status(404).json({ success: false, message: 'Notification not found.' });
      return;
    }

    const readBy = notification.read_by || [];
    if (!readBy.includes(user.username)) {
      readBy.push(user.username);
      await repos.NOTIFICATION.update('id', id, { read_by: readBy });
    }

    res.json({
      success: true,
      message: 'Notification marked as read.'
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Mark all notifications as read
app.post('/api/notifications/read-all', requireAuth, async (req, res) => {
  try {
    const user = (req as any).user;
    const notifications = await repos.NOTIFICATION.findAll();
    
    for (const n of notifications) {
      const matchRole = !n.roles || n.roles.length === 0 || n.roles.includes('All') || n.roles.includes(user.role);
      const matchUser = n.users && n.users.includes(user.username);
      
      if (matchRole || matchUser) {
        const readBy = n.read_by || [];
        if (!readBy.includes(user.username)) {
          readBy.push(user.username);
          await repos.NOTIFICATION.update('id', n.id, { read_by: readBy });
        }
      }
    }

    res.json({
      success: true,
      message: 'All notifications marked as read.'
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});


/* ==========================================================================
   DYNAMIC SLA CONFIGURATION ENDPOINTS
   ========================================================================= */

// Get all dynamic SLA records
app.get('/api/admin/sla', requireAuth, async (req, res) => {
  try {
    const slas = await repos.MASTER_SLA.findAll();
    res.json({ success: true, data: slas });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Update specific SLA threshold priority configuration
app.put('/api/admin/sla/:priority', requireAuth, requirePermission('Manage Users'), async (req, res) => {
  try {
    const { priority } = req.params;
    const { response_hours, resolution_hours, reminder_triggers, escalation_hours, escalation_role } = req.body;
    
    const existing = await repos.MASTER_SLA.findOne('priority', priority);
    if (!existing) {
      res.status(404).json({ success: false, message: 'SLA priority configuration not found.' });
      return;
    }

    const updated = {
      response_hours: response_hours !== undefined ? parseInt(response_hours, 10) : existing.response_hours,
      resolution_hours: resolution_hours !== undefined ? parseInt(resolution_hours, 10) : existing.resolution_hours,
      reminder_triggers: reminder_triggers !== undefined ? reminder_triggers : existing.reminder_triggers,
      escalation_hours: escalation_hours !== undefined ? parseInt(escalation_hours, 10) : existing.escalation_hours,
      escalation_role: escalation_role !== undefined ? escalation_role : existing.escalation_role
    };

    await repos.MASTER_SLA.update('priority', priority, updated);

    // Log SLA update audit event
    await PrismaService.logEvent(
      (req as any).user.username,
      'UPDATE_SLA',
      'SLA_ENGINE',
      `Updated SLA configuration for priority ${priority}.`,
      'SUCCESS'
    );

    res.json({ success: true, message: 'SLA configuration updated successfully.', data: updated });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});


/* ==========================================================================
   ENTERPRISE EXCEL BACKUP & RESTORE UPLOADER
   ========================================================================== */

// Download full database as ExcelJS
app.get('/api/reports/excel', requireAuth, async (req, res) => {
  const username = (req as any).user.username;
  try {
    const workbook = await generateExcelBackup(username);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="DMS_VOC_Database_Backup_${new Date().toISOString().slice(0,10)}.xlsx"`
    );
    
    await workbook.xlsx.write(res);
    res.end();
  } catch (err: any) {
    console.error('Error generating Excel file:', err);
    res.status(500).json({ success: false, message: err.message, errors: ['EXCEL_GEN_ERROR'] });
  }
});

// Restore database from Excel Upload
app.post('/api/reports/restore', requireAuth, requirePermission('restore_backup'), upload.single('backup_file'), async (req, res) => {
  const username = (req as any).user.username;
  if (!req.file) {
    res.status(400).json({ success: false, message: 'No backup file selected.', errors: ['NO_FILE'] });
    return;
  }

  try {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(req.file.path);
    
    const result = await restoreDatabaseFromWorkbook(workbook, username);
    
    // Clean up temp file
    fs.unlinkSync(req.file.path);

    if (result.success) {
      res.json({
        success: true,
        message: 'Database backup workbook successfully restored.',
        data: result
      });
    } else {
      res.status(400).json({
        success: false,
        message: result.message,
        errors: ['RESTORE_VALIDATION_FAILED']
      });
    }
  } catch (err: any) {
    console.error('Error importing backup workbook:', err);
    res.status(500).json({ success: false, message: err.message, errors: ['RESTORE_ERROR'] });
  }
});


/* ==========================================================================
   ADMIN AUDIT LOGS & USER MANAGEMENT ENDPOINTS
   ========================================================================== */

// Get system logs and login history
app.get('/api/admin/logs', requireAuth, requirePermission('View Logs'), async (req, res) => {
  try {
    const systemLogs = await repos.SYSTEM_LOG.findAll();
    const loginLogs = await repos.LOGIN_LOG.findAll();
    res.json({
      success: true,
      message: 'System logs fetched successfully.',
      data: {
        systemLogs: systemLogs || [],
        loginLogs: loginLogs || []
      }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Helper to normalize area names
function normalizeArea(areaInput?: string, fallbackArea: string = 'Central'): string {
  let cleanArea = areaInput || fallbackArea;
  if (cleanArea === 'Western') cleanArea = 'Central';
  if (cleanArea === 'Eastern') cleanArea = 'Timur';
  return cleanArea;
}

// Bulk Import System Users
app.post('/api/admin/users/bulk-import', requireAuth, requirePermission('Manage Users'), async (req, res) => {
  const { users } = req.body;
  if (!Array.isArray(users) || users.length === 0) {
    res.status(400).json({ success: false, message: 'Data user tidak boleh kosong.', errors: ['INVALID_INPUT'] });
    return;
  }

  try {
    const existingUsers = await repos.MASTER_USER.findAll();
    const existingUsernames = new Set(existingUsers.map((u: any) => String(u.username || '').toLowerCase().trim()));
    const existingEmpIds = new Set(existingUsers.map((u: any) => String(u.employee_id || '').toUpperCase().trim()));

    let maxEmpNum = 0;
    existingUsers.forEach((usr: any) => {
      if (usr.employee_id && String(usr.employee_id).toUpperCase().startsWith('EMP-')) {
        const num = parseInt(String(usr.employee_id).replace(/^EMP-/i, ''), 10);
        if (!isNaN(num) && num > maxEmpNum) {
          maxEmpNum = num;
        }
      }
    });

    let createdCount = 0;
    let failedCount = 0;
    const errors: Array<{ username: string; message: string }> = [];
    const createdUsers: any[] = [];

    for (let i = 0; i < users.length; i++) {
      const u = users[i];
      const rawUsername = String(u.username || '').trim();
      const rawFullName = String(u.full_name || '').trim();
      const rawPassword = String(u.password || '').trim();
      const rawRole = String(u.role || '').trim();
      const rawStatus = String(u.status || 'ACTIVE').trim().toUpperCase();

      if (!rawUsername || !rawPassword || !rawRole) {
        failedCount++;
        errors.push({ username: rawUsername || `Baris #${i + 1}`, message: 'Username, password, dan role wajib diisi.' });
        continue;
      }

      if (existingUsernames.has(rawUsername.toLowerCase())) {
        failedCount++;
        errors.push({ username: rawUsername, message: 'Username sudah terdaftar dalam sistem.' });
        continue;
      }

      if (rawPassword.length < 8) {
        failedCount++;
        errors.push({ username: rawUsername, message: 'Password minimal 8 karakter.' });
        continue;
      }

      const cleanArea = normalizeArea(u.area, 'Central');
      
      let empId = u.employee_id && String(u.employee_id).trim() !== ''
        ? String(u.employee_id).trim()
        : '';

      if (!empId) {
        do {
          maxEmpNum++;
          empId = `EMP-${String(maxEmpNum).padStart(3, '0')}`;
        } while (existingEmpIds.has(empId.toUpperCase()));
      }

      if (existingEmpIds.has(empId.toUpperCase())) {
        failedCount++;
        errors.push({ username: rawUsername, message: `Employee ID "${empId}" sudah digunakan.` });
        continue;
      }

      const rolePerms = defaultRolePermissions[rawRole] || defaultRolePermissions['Operation Lead'] || [];

      const newUser = {
        employee_id: empId,
        username: rawUsername,
        full_name: rawFullName || rawUsername,
        password_hash: hashPassword(rawPassword),
        role: rawRole,
        branch: u.branch ? String(u.branch).trim() : 'Jakarta',
        area: cleanArea,
        department: u.department ? String(u.department).trim() : 'Operations',
        status: ['ACTIVE', 'INACTIVE'].includes(rawStatus) ? rawStatus : 'ACTIVE',
        failed_attempts: 0,
        locked_until: null,
        permissions: Array.isArray(u.permissions) && u.permissions.length > 0 ? u.permissions : rolePerms
      };

      await repos.MASTER_USER.create(newUser);
      existingUsernames.add(rawUsername.toLowerCase());
      existingEmpIds.add(empId.toUpperCase());
      createdUsers.push({ username: rawUsername, full_name: newUser.full_name, role: rawRole, employee_id: empId });
      createdCount++;
    }

    masterCache.invalidate('MASTER_USER');
    masterCache.clear();

    await PrismaService.logEvent(
      (req as any).user.username,
      'BULK_IMPORT_USERS',
      'ADMIN_MODULE',
      `Bulk imported ${createdCount} users successfully. ${failedCount} skipped.`
    );

    res.status(200).json({
      success: true,
      message: `Berhasil mengimpor ${createdCount} user baru.`,
      data: {
        created_count: createdCount,
        failed_count: failedCount,
        created_users: createdUsers,
        errors
      }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Create new system user
app.post('/api/admin/users', requireAuth, requirePermission('Manage Users'), async (req, res) => {
  const { employee_id, username, full_name, password, role, branch, area, department, permissions } = req.body;
  if (!username || !password || !role) {
    res.status(400).json({ success: false, message: 'Username, password, and role are required.', errors: ['INVALID_INPUT'] });
    return;
  }

  try {
    const exists = await repos.MASTER_USER.findOne('username', username);
    if (exists) {
      res.status(409).json({ success: false, message: 'Username already taken.', errors: ['USER_EXISTS'] });
      return;
    }

    const allUsers = await repos.MASTER_USER.findAll();
    const cleanArea = normalizeArea(area, 'Central');

    const newUser = {
      employee_id: employee_id || `EMP-${String(allUsers.length + 1).padStart(3, '0')}`,
      username,
      full_name: full_name || username,
      password_hash: hashPassword(password),
      role,
      branch: branch || 'Jakarta',
      area: cleanArea,
      department: department || 'Operations',
      status: 'ACTIVE',
      failed_attempts: 0,
      locked_until: null,
      permissions: permissions || []
    };

    await repos.MASTER_USER.create(newUser);
    
    await PrismaService.logEvent((req as any).user.username, 'CREATE_USER', 'ADMIN_MODULE', `Created new system user: ${username} with role ${role}`);
    res.status(201).json({
      success: true,
      message: 'User created successfully.',
      data: { username, full_name: newUser.full_name, role, employee_id: newUser.employee_id }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Edit user status or roles
app.put('/api/admin/users/:username', requireAuth, requirePermission('Manage Users'), async (req, res) => {
  const { username } = req.params;
  const { full_name, role, branch, area, department, status, permissions, password } = req.body;

  try {
    const user = await repos.MASTER_USER.findOne('username', username);
    if (!user) {
      res.status(404).json({ success: false, message: 'User record not found.', errors: ['USER_NOT_FOUND'] });
      return;
    }

    const cleanArea = normalizeArea(area, user.area || 'Central');

    const updated: any = {
      full_name: full_name !== undefined ? full_name : (user.full_name || user.username),
      role: role || user.role,
      branch: branch || user.branch,
      area: cleanArea,
      department: department || user.department,
      status: status || user.status,
      permissions: permissions || user.permissions
    };

    if (password) {
      updated.password_hash = hashPassword(password);
    }

    await repos.MASTER_USER.update('username', username, updated);
    masterCache.invalidate('MASTER_USER');
    masterCache.clear();

    await PrismaService.logEvent((req as any).user.username, 'UPDATE_USER', 'ADMIN_MODULE', `Updated user profiles for: ${username}`);
    res.json({
      success: true,
      message: 'User updated successfully',
      data: { username }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Delete system user
app.delete('/api/admin/users/:username', requireAuth, requirePermission('Manage Users'), async (req, res) => {
  const { username } = req.params;
  
  if (username === 'admin') {
    res.status(400).json({ success: false, message: 'Root admin account cannot be deleted.', errors: ['FORBIDDEN'] });
    return;
  }

  try {
    const exists = await repos.MASTER_USER.findOne('username', username);
    if (!exists) {
      res.status(404).json({ success: false, message: 'User record not found.', errors: ['USER_NOT_FOUND'] });
      return;
    }

    await repos.MASTER_USER.delete('username', username);
    masterCache.invalidate('MASTER_USER');
    masterCache.clear();
    await PrismaService.logEvent((req as any).user.username, 'DELETE_USER', 'ADMIN_MODULE', `Deleted system user: ${username}`);
    res.json({ 
      success: true, 
      message: `User ${username} successfully deleted.`,
      data: { success: true }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Fetch RBAC summary matrix for all database users
app.get('/api/admin/rbac-summary', requireAuth, async (req, res) => {
  try {
    const report = await MigrationService.migrateAllUsersRbac();
    res.json({
      success: true,
      message: 'Fetched RBAC user migration summary report',
      userCount: report.length,
      data: report
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});


// Global API Error Handler Middleware (Never leak stack traces in production)
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  Logger.error('[GLOBAL ERROR HANDLER]', err);
  const status = err.status || err.statusCode || 500;
  res.status(status).json({
    success: false,
    message: process.env.NODE_ENV === 'production' ? 'Internal Server Error' : err.message,
    errors: [err.code || 'INTERNAL_SERVER_ERROR']
  });
});


/* ==========================================================================
   VITE DEV MIDDLEWARE & SPA FALLBACK SETUP
   ========================================================================== */

async function startServer() {
  // 1. Verify Database Connectivity and Prisma Initialization
  try {
    const prisma = getPrismaClient();
    if (!prisma) throw new Error('Prisma client not initialized.');
    await prisma.$queryRaw`SELECT 1`;
    Logger.info('✓ PostgreSQL Connected');
    Logger.info('✓ Prisma Ready');
    isInitializing = false;
  } catch (err: any) {
    Logger.error('❌ PostgreSQL Connection Failed:', err.message);
    Logger.error('[CRITICAL STARTUP ERROR] Database is unavailable. Exiting startup.');
    process.exit(1);
  }

  // 2. Log Routes & Auth Status
  Logger.info('✓ Routes Registered');
  Logger.info('✓ Authentication Ready');

  // Automatically sync schema to PostgreSQL if DATABASE_URL is configured
  if (process.env.DATABASE_URL) {
    try {
      // Safely extract host from connection string without credentials
      const match = process.env.DATABASE_URL.match(/@([^/:]+)/);
      const host = match ? match[1] : 'unknown-host';
      Logger.info(`[DATABASE_URL Validation] Connecting to PostgreSQL Host: ${host}`);
    } catch (urlErr: any) {
      Logger.warn('[DATABASE_URL Validation] Failed to parse DATABASE_URL host:', urlErr.message);
    }

    if (process.env.VERCEL) {
      Logger.info('[Prisma Startup] Running on Vercel. Skipping background database push and seeding (it is handled during build or lazily).');
      isInitializing = false;
    } else {
      // Run schema synchronization and auto-seeding in the background so Express port binding is not blocked
      Logger.info('[Prisma Startup] Launching database schema synchronization in background...');
      exec('npx prisma db push --accept-data-loss', async (error, stdout, stderr) => {
        if (error) {
          Logger.error('[Prisma Startup] Schema synchronization failed:', error.message);
        } else {
          Logger.info('[Prisma Startup] Schema synchronization complete.');
        }

        // Check users and run auto-seed if needed
        try {
          const allUsers = await repos.MASTER_USER.findAll();
          if (allUsers.length === 0) {
            Logger.info('[Prisma Startup] No users found. Seeding initial database structure...');
            await MigrationService.runMigration('system_auto_seed_startup');
          } else {
            Logger.info('[Prisma Startup] Database already populated with users.');
          }

          // Run master UUID conversion to short readable PREFIX-NNNN IDs
          Logger.info('[Prisma Startup] Checking for master UUID key conversion...');
          await MigrationService.convertUuidIdsToShortIds();

          // Run operational status and role name updates
          Logger.info('[Prisma Startup] Checking for status and role name updates...');
          await MigrationService.runPostgresUpdates();
        } catch (dbErr: any) {
          Logger.error('[Prisma Startup] Failed to check users or run auto-seed:', dbErr.message);
        } finally {
          isInitializing = false;
          Logger.info('[System Initialization] Ready to handle database operations.');
        }
      });
    }
  }

  if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  if (!process.env.VERCEL) {
    app.listen(PORT, '0.0.0.0', () => {
      Logger.info(`✓ Server Started on http://localhost:${PORT}`);
    });
  }
}

startServer();
