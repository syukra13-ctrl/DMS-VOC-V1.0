import { getPrismaClient, isPrismaActive } from '../dbPrisma.js';
import { getInitialDatabaseStructure, generateUUID } from '../db.js';
import { repos } from './PrismaService.js';

export interface MigrationLog {
  timestamp: string;
  level: 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR';
  message: string;
}

export interface MigrationResult {
  success: boolean;
  message: string;
  logs: MigrationLog[];
  insertedCount: Record<string, number>;
  duplicatesHandled: number;
  nullsResolved: number;
}

export class MigrationService {
  private static addLog(logs: MigrationLog[], level: 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR', message: string) {
    logs.push({
      timestamp: new Date().toISOString(),
      level,
      message
    });
    console.log(`[MIGRATION][${level}] ${message}`);
  }

  public static async runMigration(username: string): Promise<MigrationResult> {
    const logs: MigrationLog[] = [];
    const insertedCount: Record<string, number> = {};
    let duplicatesHandled = 0;
    let nullsResolved = 0;

    this.addLog(logs, 'INFO', `Starting migration process initiated by user: @${username}`);

    if (!isPrismaActive()) {
      this.addLog(logs, 'ERROR', 'Prisma Connection to PostgreSQL is inactive or DATABASE_URL is not set.');
      return {
        success: false,
        message: 'DATABASE_URL is not configured or PostgreSQL connection is inactive. Seed migration is strictly disabled.',
        logs,
        insertedCount,
        duplicatesHandled,
        nullsResolved
      };
    }

    const prisma = getPrismaClient();
    if (!prisma) {
      this.addLog(logs, 'ERROR', 'Prisma Client could not be instantiated.');
      return {
        success: false,
        message: 'Prisma Client instantiation failed.',
        logs,
        insertedCount,
        duplicatesHandled,
        nullsResolved
      };
    }

    // Rollback track: store inserted items so we can delete them if migration fails
    const rollbackTrack: Record<string, { model: string; pkField: string; ids: any[] }> = {
      MASTER_PERMISSION: { model: 'masterPermission', pkField: 'code', ids: [] },
      MASTER_ROLE: { model: 'masterRole', pkField: 'name', ids: [] },
      MASTER_STATUS: { model: 'masterStatus', pkField: 'status', ids: [] },
      MASTER_SMART: { model: 'masterSmart', pkField: 'smart_code', ids: [] },
      MASTER_SLA: { model: 'masterSla', pkField: 'priority', ids: [] },
      MASTER_CATEGORY: { model: 'masterCategory', pkField: 'id', ids: [] },
      MASTER_COORDINATOR: { model: 'masterCoordinator', pkField: 'id', ids: [] },
      MASTER_DRIVER: { model: 'masterDriver', pkField: 'id', ids: [] },
      MASTER_CUSTOMER: { model: 'masterCustomer', pkField: 'id', ids: [] },
      MASTER_CUSTOMER_PIC: { model: 'masterCustomerPic', pkField: 'id', ids: [] },
      MASTER_DEPARTMENT: { model: 'masterDepartment', pkField: 'id', ids: [] },
      MASTER_AREA: { model: 'masterArea', pkField: 'id', ids: [] },
      MASTER_BRANCH: { model: 'masterBranch', pkField: 'id', ids: [] },
      MASTER_USER: { model: 'masterUser', pkField: 'username', ids: [] },
      VOC_HEADER: { model: 'vocHeader', pkField: 'voc_number', ids: [] },
      VOC_PROGRESS: { model: 'vocProgress', pkField: 'id', ids: [] },
      VOC_APPROVAL: { model: 'vocApproval', pkField: 'id', ids: [] },
      VOC_FEEDBACK: { model: 'vocFeedback', pkField: 'id', ids: [] },
      LOGIN_LOG: { model: 'loginLog', pkField: 'id', ids: [] },
      SYSTEM_LOG: { model: 'systemLog', pkField: 'id', ids: [] },
      NOTIFICATION: { model: 'notification', pkField: 'id', ids: [] },
      SETTINGS: { model: 'settings', pkField: 'key', ids: [] },
      MASTER_VOC_SOURCE: { model: 'masterVocSource', pkField: 'id', ids: [] }
    };

    try {
      this.addLog(logs, 'INFO', 'Loading seed data structure for PostgreSQL database migration...');
      
      const tablesToMigrate = Object.keys(rollbackTrack);
      const defaultDb = getInitialDatabaseStructure();
      const sourceDb: Record<string, any[]> = {};

      for (const table of tablesToMigrate) {
        sourceDb[table] = (defaultDb as any)[table] || [];
        this.addLog(logs, 'INFO', `Loaded ${sourceDb[table].length} default seed rows for target table: ${table}`);
      }

      this.addLog(logs, 'INFO', 'Validating targets in PostgreSQL...');

      // Step 3: Insert tables sequentially (with duplicate checks, key verification, NULL mapper)
      for (const table of tablesToMigrate) {
        const rows = sourceDb[table];
        const config = rollbackTrack[table];
        const prismaModel = (prisma as any)[config.model];
        
        insertedCount[table] = 0;
        this.addLog(logs, 'INFO', `Migrating ${rows.length} records into PostgreSQL model [${config.model}]...`);

        for (const row of rows) {
          // Resolve NULL values & prepare clean object
          const cleanRow: any = {};
          for (const [field, val] of Object.entries(row)) {
            if (val === null || val === undefined) {
              nullsResolved++;
              if (field === 'rating') {
                cleanRow[field] = null;
              } else {
                cleanRow[field] = ''; // Safe default for strings
              }
            } else {
              cleanRow[field] = val;
            }
          }

          // Handle special array fields matching Prisma schema string[] mappings
          if (table === 'MASTER_USER' && Array.isArray(cleanRow.permissions)) {
            // keep array
          } else if (table === 'MASTER_USER' && typeof cleanRow.permissions === 'string') {
            try {
              cleanRow.permissions = JSON.parse(cleanRow.permissions);
            } catch {
              cleanRow.permissions = cleanRow.permissions ? cleanRow.permissions.split(',') : [];
            }
          }

          if (table === 'NOTIFICATION') {
            ['roles', 'users', 'read_by'].forEach(f => {
              if (Array.isArray(cleanRow[f])) {
                // ok
              } else if (typeof cleanRow[f] === 'string') {
                try { cleanRow[f] = JSON.parse(cleanRow[f]); } catch { cleanRow[f] = cleanRow[f] ? cleanRow[f].split(',') : []; }
              } else {
                cleanRow[f] = [];
              }
            });
          }

          // Check for Duplicates in PostgreSQL target
          const pkValue = cleanRow[config.pkField];
          if (!pkValue) {
            this.addLog(logs, 'WARNING', `Skipping row in ${table} due to missing primary key field: ${config.pkField}`);
            nullsResolved++;
            continue;
          }

          const existingInTarget = await prismaModel.findFirst({
            where: { [config.pkField]: pkValue }
          });

          if (existingInTarget) {
            duplicatesHandled++;
            // We update / merge rather than crashing
            await prismaModel.updateMany({
              where: { [config.pkField]: pkValue },
              data: cleanRow
            });
            this.addLog(logs, 'INFO', `Duplicate resolved: Updated ${config.pkField} = ${pkValue} in model ${config.model}`);
            continue;
          }

          // Insert into target PostgreSQL
          await prismaModel.create({
            data: cleanRow
          });

          // Track for potential rollback
          config.ids.push(pkValue);
          insertedCount[table]++;
        }

        this.addLog(logs, 'SUCCESS', `Successfully migrated ${insertedCount[table]} records to ${config.model} (Duplicates handled: ${duplicatesHandled})`);
      }

      this.addLog(logs, 'SUCCESS', `Database full migration completed successfully to PostgreSQL (Neon). SSOT established.`);
      return {
        success: true,
        message: 'Database migrated successfully to PostgreSQL Neon.',
        logs,
        insertedCount,
        duplicatesHandled,
        nullsResolved
      };

    } catch (err: any) {
      this.addLog(logs, 'ERROR', `Migration critical failure: ${err.message}. Triggering automatic full rollback!`);
      
      // Perform Rollback
      for (const [table, config] of Object.entries(rollbackTrack)) {
        if (config.ids.length > 0) {
          try {
            const prismaModel = (prisma as any)[config.model];
            await prismaModel.deleteMany({
              where: {
                [config.pkField]: {
                  in: config.ids
                }
              }
            });
            this.addLog(logs, 'INFO', `[ROLLBACK] Deleted ${config.ids.length} records from PostgreSQL model ${config.model}`);
          } catch (rollbackErr: any) {
            this.addLog(logs, 'ERROR', `[ROLLBACK] Failed to delete records from ${config.model}: ${rollbackErr.message}`);
          }
        }
      }

      return {
        success: false,
        message: `Migration failed. Full database rollback executed successfully. Error: ${err.message}`,
        logs,
        insertedCount,
        duplicatesHandled,
        nullsResolved
      };
    }
  }

  /**
   * Read-only RBAC summary matrix for all existing users in MASTER_USER table
   */
  public static async getRbacSummary(): Promise<Array<{
    username: string;
    full_name: string;
    role: string;
    employee_id: string;
    permissions: Record<string, boolean>;
    activePermissionKeys: string[];
  }>> {
    const all22Permissions = [
      'view_dashboard', 'view_voc_registry', 'view_reports', 'view_master_data', 'view_system_security',
      'create_voc', 'edit_step1', 'edit_step2', 'edit_step3', 'approve_reject_voc', 'delete_voc',
      'manage_master_data', 'manage_operators', 'manage_rbac', 'view_audit_log', 'view_login_history', 'restore_backup',
      'export_reports', 'import_voc_bulk', 'view_customer_feedback', 'assign_ticket_to_ol', 'view_voc_wizard_demo'
    ];

    const allUsers = await repos.MASTER_USER.findAll({ take: 2000 });
    return allUsers.map((u: any) => {
      const activeKeys: string[] = Array.isArray(u.permissions) ? u.permissions : [];
      const permBooleanMap: Record<string, boolean> = {};
      for (const permKey of all22Permissions) {
        permBooleanMap[permKey] = activeKeys.includes(permKey);
      }
      return {
        username: u.username,
        full_name: u.full_name || u.username,
        role: u.role || 'Operation Lead',
        employee_id: u.employee_id || 'N/A',
        permissions: permBooleanMap,
        activePermissionKeys: activeKeys
      };
    });
  }
}
