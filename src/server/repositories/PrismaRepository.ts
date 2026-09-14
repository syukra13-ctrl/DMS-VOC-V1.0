import { getPrismaClient, isPrismaActive } from '../dbPrisma.js';
import { generateUUID } from '../db.js';
import { Logger } from '../logger.js';

export interface BaseRow {
  [key: string]: any;
}

const modelMap: Record<string, string> = {
  MASTER_USER: 'masterUser',
  MASTER_BRANCH: 'masterBranch',
  MASTER_AREA: 'masterArea',
  MASTER_DEPARTMENT: 'masterDepartment',
  MASTER_CUSTOMER: 'masterCustomer',
  MASTER_CUSTOMER_PIC: 'masterCustomerPic',
  MASTER_DRIVER: 'masterDriver',
  MASTER_COORDINATOR: 'masterCoordinator',
  MASTER_CATEGORY: 'masterCategory',
  MASTER_PRIORITY: 'masterPriority',
  MASTER_SMART: 'masterSmart',
  MASTER_STATUS: 'masterStatus',
  MASTER_SLA: 'masterSla',
  MASTER_ROLE: 'masterRole',
  MASTER_PERMISSION: 'masterPermission',
  MASTER_VENDOR: 'masterVendor',
  MASTER_VOC_SOURCE: 'masterVocSource',
  MASTER_ROOT_CAUSE: 'masterRootCause',
  MASTER_SOLUTION: 'masterSolution',
  VOC_HEADER: 'vocHeader',
  VOC_PROGRESS: 'vocProgress',
  VOC_APPROVAL: 'vocApproval',
  VOC_FEEDBACK: 'vocFeedback',
  LOGIN_LOG: 'loginLog',
  SYSTEM_LOG: 'systemLog',
  NOTIFICATION: 'notification',
  SETTINGS: 'settings',
  AUDIT_LOG: 'auditLog'
};

const tablePKMap: Record<string, string> = {
  MASTER_USER: 'employee_id',
  MASTER_BRANCH: 'id',
  MASTER_AREA: 'id',
  MASTER_DEPARTMENT: 'id',
  MASTER_CUSTOMER: 'id',
  MASTER_CUSTOMER_PIC: 'id',
  MASTER_DRIVER: 'id',
  MASTER_COORDINATOR: 'id',
  MASTER_CATEGORY: 'id',
  MASTER_PRIORITY: 'priority',
  MASTER_SMART: 'smart_code',
  MASTER_STATUS: 'status',
  MASTER_SLA: 'priority',
  MASTER_ROLE: 'name',
  MASTER_PERMISSION: 'code',
  MASTER_VENDOR: 'id',
  MASTER_VOC_SOURCE: 'id',
  MASTER_ROOT_CAUSE: 'id',
  MASTER_SOLUTION: 'id',
  VOC_HEADER: 'voc_number',
  VOC_PROGRESS: 'id',
  VOC_APPROVAL: 'id',
  VOC_FEEDBACK: 'id',
  LOGIN_LOG: 'id',
  SYSTEM_LOG: 'id',
  NOTIFICATION: 'id',
  SETTINGS: 'key',
  AUDIT_LOG: 'id'
};

const masterPrefixes: Record<string, string> = {
  MASTER_BRANCH: 'BRC',
  MASTER_CUSTOMER: 'CUST',
  MASTER_DRIVER: 'DRV',
  MASTER_VOC_SOURCE: 'SRC',
  MASTER_COORDINATOR: 'CO',
  MASTER_CATEGORY: 'CAT',
  MASTER_DEPARTMENT: 'DP',
  MASTER_AREA: 'AR',
  MASTER_CUSTOMER_PIC: 'PIC',
  MASTER_VENDOR: 'VND',
  MASTER_USER: 'EMP'
};

export async function generateMasterId(tableName: string, prefix: string): Promise<string> {
  const prisma = getPrismaClient();
  if (!prisma) {
    return generateUUID();
  }

  const modelName = modelMap[tableName];
  if (!modelName) {
    return generateUUID();
  }

  const model = (prisma as any)[modelName];
  if (!model) {
    return generateUUID();
  }

  const pkField = tablePKMap[tableName] || 'id';

  try {
    const records = await model.findMany({
      select: { [pkField]: true }
    });

    let maxNum = 0;
    for (const r of records) {
      const val = String(r[pkField] || '');
      if (val.startsWith(prefix + '-')) {
        const numPart = parseInt(val.substring(prefix.length + 1), 10);
        if (!isNaN(numPart) && numPart > maxNum) {
          maxNum = numPart;
        }
      } else if (val.startsWith(prefix)) {
        const numPart = parseInt(val.substring(prefix.length), 10);
        if (!isNaN(numPart) && numPart > maxNum) {
          maxNum = numPart;
        }
      }
    }

    const nextNum = maxNum + 1;
    const paddedNum = String(nextNum).padStart(4, '0');
    return `${prefix}-${paddedNum}`;
  } catch (err) {
    Logger.error(`[generateMasterId] Failed to compute next sequential ID for table ${tableName}:`, err);
    return generateUUID();
  }
}

const allowedFieldsMap: Record<string, Set<string>> = {
  MASTER_USER: new Set([
    'employee_id', 'username', 'full_name', 'password_hash', 'role', 'branch', 'area',
    'department', 'status', 'failed_attempts', 'locked_until', 'permissions',
    'created_at', 'updated_at', 'deleted_at'
  ]),
  MASTER_BRANCH: new Set(['id', 'name', 'code', 'area', 'status', 'created_at', 'updated_at', 'deleted_at']),
  MASTER_AREA: new Set(['id', 'name', 'description', 'created_at', 'updated_at', 'deleted_at']),
  MASTER_DEPARTMENT: new Set(['id', 'name', 'code', 'description', 'created_at', 'updated_at', 'deleted_at']),
  MASTER_CUSTOMER: new Set(['id', 'name', 'industry', 'contact_person', 'status', 'created_at', 'updated_at', 'deleted_at']),
  MASTER_CUSTOMER_PIC: new Set(['id', 'customer_id', 'name', 'email', 'phone', 'status', 'created_at', 'updated_at', 'deleted_at']),
  MASTER_DRIVER: new Set(['id', 'name', 'license_no', 'phone_number', 'status', 'branch', 'created_at', 'updated_at', 'deleted_at']),
  MASTER_COORDINATOR: new Set(['id', 'name', 'email', 'branch', 'status', 'created_at', 'updated_at', 'deleted_at']),
  MASTER_CATEGORY: new Set(['id', 'name', 'description', 'status', 'created_at', 'updated_at', 'deleted_at']),
  MASTER_PRIORITY: new Set(['priority', 'response_sla_hours', 'resolution_sla_hours', 'status', 'created_at', 'updated_at', 'deleted_at']),
  MASTER_SMART: new Set(['smart_code', 'smart_value', 'description', 'status', 'created_at', 'updated_at', 'deleted_at']),
  MASTER_STATUS: new Set(['status', 'seq', 'description', 'status_active', 'created_at', 'updated_at', 'deleted_at']),
  MASTER_SLA: new Set(['priority', 'response_hours', 'resolution_hours', 'reminder_triggers', 'escalation_hours', 'escalation_role', 'status', 'created_at', 'updated_at', 'deleted_at']),
  MASTER_ROLE: new Set(['name', 'dashboard_view', 'can_write', 'created_at', 'updated_at', 'deleted_at']),
  MASTER_PERMISSION: new Set(['code', 'name', 'created_at', 'updated_at', 'deleted_at']),
  MASTER_VENDOR: new Set(['id', 'name', 'contact', 'status', 'created_at', 'updated_at', 'deleted_at']),
  MASTER_VOC_SOURCE: new Set(['id', 'name', 'description', 'status', 'created_at', 'updated_at', 'deleted_at']),
  MASTER_ROOT_CAUSE: new Set(['id', 'name', 'description', 'status', 'created_at', 'updated_at', 'deleted_at']),
  MASTER_SOLUTION: new Set(['id', 'name', 'description', 'status', 'created_at', 'updated_at', 'deleted_at']),
  VOC_HEADER: new Set([
    'voc_number', 'branch', 'received_date', 'source', 'customer', 'customer_pic',
    'driver_id', 'driver_name', 'priority', 'category', 'complaint_detail',
    'attachment_url', 'attendance_doc_url', 'minutes_doc_url', 'operation_lead', 'status', 'created_at', 'updated_at',
    'estimated_due_date', 'assigned_coordinator', 'problem_id', 'smart_value',
    'root_cause_category', 'investigation_notes', 'validation_result', 'validation_status',
    'corrective_action', 'preventive_action', 'solution', 'progress_notes',
    'progress_status', 'progress_percent', 'response_date', 'completion_date',
    'submitted_for_approval_date',
    'agreement_date', 'execution_date', 'review_date', 'closing_notes', 'rating', 'reviewer_rating',
    'feedback_comment', 'escalated', 'escalation_level', 'sent_reminders', 'deleted_at',
    'created_by', 'updated_by', 'voc_type', 'pic_followup_role', 'pic_followup',
    'pic_followup_notes', 'internal_notes', 'review_notes', 'reviewer'
  ]),
  VOC_PROGRESS: new Set(['id', 'voc_number', 'timestamp', 'user', 'activity', 'comment', 'deleted_at']),
  VOC_APPROVAL: new Set(['id', 'voc_number', 'request_date', 'requested_by', 'approval_date', 'approved_by', 'decision', 'comment', 'deleted_at']),
  VOC_FEEDBACK: new Set(['id', 'voc_number', 'customer_pic', 'rating', 'comment', 'submitted_at', 'status', 'deleted_at']),
  LOGIN_LOG: new Set(['id', 'timestamp', 'username', 'role', 'ip_address', 'user_agent', 'status', 'deleted_at']),
  SYSTEM_LOG: new Set(['id', 'timestamp', 'username', 'action', 'detail', 'status', 'ip_address', 'user_agent', 'moduleName', 'execution_time_ms', 'success', 'failure_reason', 'deleted_at']),
  NOTIFICATION: new Set(['id', 'timestamp', 'title', 'message', 'type', 'voc_number', 'roles', 'users', 'read_by', 'deleted_at']),
  SETTINGS: new Set(['key', 'value', 'description', 'deleted_at']),
  AUDIT_LOG: new Set(['id', 'user_id', 'username', 'action', 'module', 'record_id', 'old_value', 'new_value', 'ip_address', 'user_agent', 'created_at'])
};

const intFields = new Set([
  'progress_percent',
  'rating',
  'failed_attempts',
  'response_sla_hours',
  'resolution_sla_hours',
  'response_hours',
  'resolution_hours',
  'escalation_hours',
  'execution_time_ms',
  'seq'
]);

const booleanFields = new Set([
  'escalated',
  'success'
]);

export class PrismaRepository<T extends BaseRow> {
  protected tableName: string;
  protected modelName: string;

  constructor(tableName: string) {
    this.tableName = tableName;
    this.modelName = modelMap[tableName] || tableName;
  }

  private checkDatabaseConnection() {
    if (!process.env.DATABASE_URL || !isPrismaActive()) {
      throw new Error(
        'POSTGRESQL CONNECTION ERROR: DATABASE_URL is not configured or PostgreSQL connection is inactive. Google Sheets fallback is strictly disabled.'
      );
    }
  }

  // Find all rows directly from PostgreSQL (with default pagination limits to avoid unbound reads)
  public async findAll(options?: { take?: number; skip?: number; where?: any }): Promise<T[]> {
    this.checkDatabaseConnection();
    const prisma = getPrismaClient();
    if (!prisma) {
      throw new Error('PostgreSQL Connection Error: Prisma Client could not be instantiated.');
    }

    try {
      const rows = await (prisma as any)[this.modelName].findMany({
        where: {
          deleted_at: null,
          ...(options?.where || {})
        },
        take: options?.take ?? 100, // Defend against unbound reads (TASK 4)
        skip: options?.skip
      });
      return rows as T[];
    } catch (err: any) {
      Logger.error(`[PrismaRepository] findAll failed for ${this.tableName}:`, err);
      throw new Error(`Database read error on ${this.tableName}: ${err.message}`);
    }
  }

  // Count rows directly from PostgreSQL
  public async count(options?: { where?: any }): Promise<number> {
    this.checkDatabaseConnection();
    const prisma = getPrismaClient();
    if (!prisma) {
      throw new Error('PostgreSQL Connection Error: Prisma Client could not be instantiated.');
    }

    try {
      const cnt = await (prisma as any)[this.modelName].count({
        where: {
          deleted_at: null,
          ...(options?.where || {})
        }
      });
      return cnt;
    } catch (err: any) {
      Logger.error(`[PrismaRepository] count failed for ${this.tableName}:`, err);
      throw new Error(`Database count error on ${this.tableName}: ${err.message}`);
    }
  }

  // Find single row by dynamic key
  public async findOne(key: string, value: any): Promise<T | null> {
    this.checkDatabaseConnection();
    const prisma = getPrismaClient();
    if (!prisma) {
      throw new Error('PostgreSQL Connection Error: Prisma Client could not be instantiated.');
    }

    try {
      const row = await (prisma as any)[this.modelName].findFirst({
        where: {
          [key]: value,
          deleted_at: null
        }
      });
      return row as T | null;
    } catch (err: any) {
      Logger.error(`[PrismaRepository] findOne failed for ${this.tableName}:`, err);
      throw new Error(`Database read error on ${this.tableName}: ${err.message}`);
    }
  }

  // Helper to sanitize payload dates and deleted_at
  private sanitizePayload(data: any): any {
    const rawClean = { ...data };
    const allowed = allowedFieldsMap[this.tableName];
    const clean: any = {};

    // Only allow fields that exist in the database model
    for (const key of Object.keys(rawClean)) {
      if (allowed && !allowed.has(key)) {
        continue;
      }
      clean[key] = rawClean[key];
    }

    // Dynamic type coercion based on target database types
    for (const key of Object.keys(clean)) {
      if (intFields.has(key)) {
        if (clean[key] === '' || clean[key] === 'null' || clean[key] === 'undefined' || clean[key] === null || clean[key] === undefined) {
          clean[key] = null;
        } else {
          const parsed = parseInt(clean[key], 10);
          clean[key] = isNaN(parsed) ? null : parsed;
        }
      } else if (booleanFields.has(key)) {
        if (clean[key] === 'true' || clean[key] === true) {
          clean[key] = true;
        } else if (clean[key] === 'false' || clean[key] === false) {
          clean[key] = false;
        } else {
          clean[key] = false;
        }
      }
    }

    if ('deleted_at' in clean) {
      if (clean.deleted_at === '' || clean.deleted_at === 'null' || clean.deleted_at === 'undefined' || clean.deleted_at === null) {
        clean.deleted_at = null;
      } else if (typeof clean.deleted_at === 'string') {
        const d = new Date(clean.deleted_at);
        clean.deleted_at = isNaN(d.getTime()) ? null : d;
      }
    }
    return clean;
  }

  // Create/Insert a row
  public async create(data: Partial<T>): Promise<T> {
    this.checkDatabaseConnection();
    const prisma = getPrismaClient();
    if (!prisma) {
      throw new Error('PostgreSQL Connection Error: Prisma Client could not be instantiated.');
    }

    const primaryKey = tablePKMap[this.tableName] || 'id';
    let finalId: any = data[primaryKey];
    if (!finalId) {
      const prefix = masterPrefixes[this.tableName];
      if (prefix) {
        finalId = await generateMasterId(this.tableName, prefix);
      } else {
        finalId = generateUUID();
      }
    }
    
    const finalData = {
      ...data,
      [primaryKey]: finalId
    } as unknown as T;

    try {
      // Clean payload for JSON string array mapping and sanitize dates
      const cleanPayload: any = this.sanitizePayload(finalData);
      
      // Normalize dates or nested structures if needed, else directly insert
      const created = await (prisma as any)[this.modelName].create({
        data: cleanPayload
      });
      return created as T;
    } catch (err: any) {
      Logger.error(`[PrismaRepository] create failed for ${this.tableName}:`, err);
      throw new Error(`Database insert error on ${this.tableName}: ${err.message}`);
    }
  }

  // Update a row
  public async update(idKey: string, idValue: any, data: Partial<T>): Promise<T | null> {
    this.checkDatabaseConnection();
    const prisma = getPrismaClient();
    if (!prisma) {
      throw new Error('PostgreSQL Connection Error: Prisma Client could not be instantiated.');
    }

    try {
      const cleanPayload = this.sanitizePayload(data);
      delete cleanPayload[idKey];
      
      await (prisma as any)[this.modelName].updateMany({
        where: { [idKey]: idValue },
        data: cleanPayload
      });

      const updated = await (prisma as any)[this.modelName].findFirst({
        where: { [idKey]: idValue }
      });
      return updated as T | null;
    } catch (err: any) {
      Logger.error(`[PrismaRepository] update failed for ${this.tableName}:`, err);
      throw new Error(`Database update error on ${this.tableName}: ${err.message}`);
    }
  }

  // Delete a row (Soft Delete)
  public async delete(idKey: string, idValue: any): Promise<boolean> {
    this.checkDatabaseConnection();
    const prisma = getPrismaClient();
    if (!prisma) {
      throw new Error('PostgreSQL Connection Error: Prisma Client could not be instantiated.');
    }

    try {
      const result = await (prisma as any)[this.modelName].updateMany({
        where: { [idKey]: idValue },
        data: {
          deleted_at: new Date()
        }
      });
      return result.count > 0;
    } catch (err: any) {
      Logger.error(`[PrismaRepository] delete failed for ${this.tableName}:`, err);
      throw new Error(`Database delete error on ${this.tableName}: ${err.message}`);
    }
  }

  // Restore a soft-deleted row (TASK 13)
  public async restore(idKey: string, idValue: any): Promise<boolean> {
    this.checkDatabaseConnection();
    const prisma = getPrismaClient();
    if (!prisma) {
      throw new Error('PostgreSQL Connection Error: Prisma Client could not be instantiated.');
    }

    try {
      const result = await (prisma as any)[this.modelName].updateMany({
        where: { [idKey]: idValue },
        data: {
          deleted_at: null
        }
      });
      return result.count > 0;
    } catch (err: any) {
      Logger.error(`[PrismaRepository] restore failed for ${this.tableName}:`, err);
      throw new Error(`Database restore error on ${this.tableName}: ${err.message}`);
    }
  }

  // Permanent Delete (Hard Delete)
  public async hardDelete(idKey: string, idValue: any): Promise<boolean> {
    this.checkDatabaseConnection();
    const prisma = getPrismaClient();
    if (!prisma) {
      throw new Error('PostgreSQL Connection Error: Prisma Client could not be instantiated.');
    }

    try {
      const result = await (prisma as any)[this.modelName].deleteMany({
        where: { [idKey]: idValue }
      });
      return result.count > 0;
    } catch (err: any) {
      Logger.error(`[PrismaRepository] hardDelete failed for ${this.tableName}:`, err);
      throw new Error(`Database hardDelete error on ${this.tableName}: ${err.message}`);
    }
  }
}

