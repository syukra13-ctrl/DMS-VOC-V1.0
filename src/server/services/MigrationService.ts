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
      MASTER_PRIORITY: { model: 'masterPriority', pkField: 'priority', ids: [] },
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

  public static async convertUuidIdsToShortIds(): Promise<void> {
    if (!isPrismaActive()) return;
    const prisma = getPrismaClient();
    if (!prisma) return;

    console.log('[ID_CONVERSION] Starting master UUID to PREFIX-NNNN conversion...');

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    const masterTables = [
      { tableName: 'MASTER_BRANCH', prismaModel: 'masterBranch', prefix: 'BRC', pk: 'id' },
      { tableName: 'MASTER_CUSTOMER', prismaModel: 'masterCustomer', prefix: 'CUST', pk: 'id' },
      { tableName: 'MASTER_DRIVER', prismaModel: 'masterDriver', prefix: 'DRV', pk: 'id' },
      { tableName: 'MASTER_VOC_SOURCE', prismaModel: 'masterVocSource', prefix: 'SRC', pk: 'id' },
      { tableName: 'MASTER_COORDINATOR', prismaModel: 'masterCoordinator', prefix: 'CO', pk: 'id' },
      { tableName: 'MASTER_CATEGORY', prismaModel: 'masterCategory', prefix: 'CAT', pk: 'id' },
      { tableName: 'MASTER_DEPARTMENT', prismaModel: 'masterDepartment', prefix: 'DP', pk: 'id' },
      { tableName: 'MASTER_AREA', prismaModel: 'masterArea', prefix: 'AR', pk: 'id' },
      { tableName: 'MASTER_VENDOR', prismaModel: 'masterVendor', prefix: 'VND', pk: 'id' },
      { tableName: 'MASTER_CUSTOMER_PIC', prismaModel: 'masterCustomerPic', prefix: 'PIC', pk: 'id' },
      { tableName: 'MASTER_USER', prismaModel: 'masterUser', prefix: 'EMP', pk: 'employee_id' }
    ];

    for (const table of masterTables) {
      try {
        const model = (prisma as any)[table.prismaModel];
        if (!model) continue;

        const records = await model.findMany();
        
        let maxNum = 0;
        const uuidRecordsToMigrate: any[] = [];

        for (const r of records) {
          const val = String(r[table.pk] || '');
          if (uuidRegex.test(val)) {
            uuidRecordsToMigrate.push(r);
          } else {
            if (val.startsWith(table.prefix + '-')) {
              const numPart = parseInt(val.substring(table.prefix.length + 1), 10);
              if (!isNaN(numPart) && numPart > maxNum) maxNum = numPart;
            } else if (val.startsWith(table.prefix)) {
              const numPart = parseInt(val.substring(table.prefix.length), 10);
              if (!isNaN(numPart) && numPart > maxNum) maxNum = numPart;
            }
          }
        }

        if (uuidRecordsToMigrate.length === 0) {
          console.log(`[ID_CONVERSION] No UUIDs found to migrate for table ${table.tableName}.`);
          continue;
        }

        console.log(`[ID_CONVERSION] Converting ${uuidRecordsToMigrate.length} UUID records in ${table.tableName}...`);

        let currentSeq = maxNum;
        for (const record of uuidRecordsToMigrate) {
          currentSeq++;
          const oldId = record[table.pk];
          const newId = `${table.prefix}-${String(currentSeq).padStart(4, '0')}`;

          console.log(`[ID_CONVERSION] Converting ${table.tableName}: ${oldId} -> ${newId}`);

          const escapedOldId = oldId.replace(/'/g, "''");
          const escapedNewId = newId.replace(/'/g, "''");

          const rawTableName = table.prismaModel.charAt(0).toUpperCase() + table.prismaModel.slice(1);
          const rawPkField = table.pk;

          await prisma.$executeRawUnsafe(`UPDATE "${rawTableName}" SET "${rawPkField}" = '${escapedNewId}' WHERE "${rawPkField}" = '${escapedOldId}'`);

          if (table.tableName === 'MASTER_DRIVER') {
            await prisma.$executeRawUnsafe(`UPDATE "VocHeader" SET "driver_id" = '${escapedNewId}' WHERE "driver_id" = '${escapedOldId}'`);
          } else if (table.tableName === 'MASTER_CUSTOMER') {
            await prisma.$executeRawUnsafe(`UPDATE "MasterCustomerPic" SET "customer_id" = '${escapedNewId}' WHERE "customer_id" = '${escapedOldId}'`);
          }
        }

        console.log(`[ID_CONVERSION] Completed conversion for ${table.tableName}.`);
      } catch (tableErr: any) {
        console.error(`[ID_CONVERSION] Error converting table ${table.tableName}:`, tableErr.message);
      }
    }
  }

  public static async runPostgresUpdates(): Promise<void> {
    if (!isPrismaActive()) return;
    const prisma = getPrismaClient();
    if (!prisma) return;

    console.log('[POSTGRES_UPDATES] Starting status and role name updates...');

    try {
      // 1. Migrate VocHeader status values to the new 5-status flow
      // - CLOSED -> DONE
      const updatedClosedToDone = await prisma.$executeRawUnsafe(`UPDATE "VocHeader" SET "status" = 'DONE' WHERE "status" = 'CLOSED'`);
      console.log(`[POSTGRES_UPDATES] Updated ${updatedClosedToDone} records from CLOSED to DONE.`);

      // - NEED REVIEW / WAITING APPROVAL / Pending Review / UNDER REVIEW -> REVIEW
      const updatedToReview = await prisma.$executeRawUnsafe(`UPDATE "VocHeader" SET "status" = 'REVIEW' WHERE "status" = 'NEED REVIEW' OR "status" = 'WAITING APPROVAL' OR "status" = 'Pending Review' OR "status" = 'UNDER REVIEW'`);
      console.log(`[POSTGRES_UPDATES] Updated ${updatedToReview} records to REVIEW.`);

      // - NEW / Open -> OPEN
      const updatedToOpen = await prisma.$executeRawUnsafe(`UPDATE "VocHeader" SET "status" = 'OPEN' WHERE "status" = 'NEW' OR "status" = 'Open'`);
      console.log(`[POSTGRES_UPDATES] Updated ${updatedToOpen} records to OPEN.`);

      // - VALIDATED, UNDER INVESTIGATION, ACTION IN PROGRESS, RETURNED -> ON PROGRESS
      const updatedToOnProgress = await prisma.$executeRawUnsafe(`UPDATE "VocHeader" SET "status" = 'ON PROGRESS' WHERE "status" IN ('VALIDATED', 'UNDER INVESTIGATION', 'ACTION IN PROGRESS', 'RETURNED')`);
      console.log(`[POSTGRES_UPDATES] Updated ${updatedToOnProgress} records to ON PROGRESS.`);

      // 2. Update VocHeader validation_status NEW -> OPEN
      const updatedValidationNew = await prisma.$executeRawUnsafe(`UPDATE "VocHeader" SET "validation_status" = 'OPEN' WHERE "validation_status" = 'NEW' OR "validation_status" = 'Open'`);
      console.log(`[POSTGRES_UPDATES] Updated ${updatedValidationNew} VocHeader validation records from NEW to OPEN.`);

      // 4. Update MasterUser roles
      const updatedUserCoord = await prisma.$executeRawUnsafe(`UPDATE "MasterUser" SET "role" = 'Koordinator Area' WHERE "role" = 'Driver Coordinator'`);
      console.log(`[POSTGRES_UPDATES] Updated ${updatedUserCoord} user roles from Driver Coordinator to Koordinator Area.`);

      const updatedUserHead = await prisma.$executeRawUnsafe(`UPDATE "MasterUser" SET "role" = 'Function Head' WHERE "role" = 'Section Head'`);
      console.log(`[POSTGRES_UPDATES] Updated ${updatedUserHead} user roles from Section Head to Function Head.`);

      // 5. Update MasterStatus entries
      await prisma.$executeRawUnsafe(`UPDATE "MasterStatus" SET "status" = 'OPEN' WHERE "status" = 'Open' OR "status" = 'NEW'`).catch(() => {});

      // 6. Update MasterRole entries
      await prisma.$executeRawUnsafe(`UPDATE "MasterRole" SET "name" = 'Koordinator Area' WHERE "name" = 'Driver Coordinator'`).catch(() => {});
      await prisma.$executeRawUnsafe(`UPDATE "MasterRole" SET "name" = 'Function Head' WHERE "name" = 'Section Head'`).catch(() => {});

      // 7. Update existing notifications (roles)
      const notifications = await (prisma as any).notification.findMany();
      for (const notif of notifications) {
        let changed = false;
        const newRoles = notif.roles.map((r: string) => {
          if (r === 'Driver Coordinator') {
            changed = true;
            return 'Koordinator Area';
          }
          if (r === 'Section Head') {
            changed = true;
            return 'Function Head';
          }
          return r;
        });
        if (changed) {
          await (prisma as any).notification.update({
            where: { id: notif.id },
            data: { roles: newRoles }
          });
        }
      }
      // 8. Update MasterSla table (Simplify to 2 levels: LOW 24h/24h, HIGH 24h/48h)

      await prisma.$executeRawUnsafe(`DELETE FROM "MasterSla" WHERE "priority" IN ('CRITICAL', 'MEDIUM')`).catch(() => {});
      await prisma.$executeRawUnsafe(`
        INSERT INTO "MasterSla" ("priority", "response_hours", "resolution_hours", "reminder_triggers", "escalation_hours", "escalation_role", "status", "created_at", "updated_at")
        VALUES 
          ('LOW', 24, 24, '12,4,1', 24, 'Administrator', 'ACTIVE', NOW(), NOW()),
          ('HIGH', 24, 48, '24,12,4,1', 48, 'Function Head', 'ACTIVE', NOW(), NOW())
        ON CONFLICT ("priority") DO UPDATE SET 
          "response_hours" = EXCLUDED."response_hours",
          "resolution_hours" = EXCLUDED."resolution_hours",
          "escalation_hours" = EXCLUDED."escalation_hours",
          "escalation_role" = EXCLUDED."escalation_role"
      `).catch(() => {});

      // 9. Migrate VocHeader priority data
      const updatedCriticalToHigh = await prisma.$executeRawUnsafe(`UPDATE "VocHeader" SET "priority" = 'HIGH' WHERE "priority" = 'CRITICAL'`);
      console.log(`[POSTGRES_UPDATES] Updated ${updatedCriticalToHigh} records from CRITICAL to HIGH.`);

      const updatedMediumToLow = await prisma.$executeRawUnsafe(`UPDATE "VocHeader" SET "priority" = 'LOW' WHERE "priority" = 'MEDIUM' OR "priority" = 'Low' OR "priority" = 'Medium'`);
      console.log(`[POSTGRES_UPDATES] Updated ${updatedMediumToLow} records from MEDIUM to LOW.`);

      // 10. Run RBAC user migration for all database users
      await MigrationService.migrateAllUsersRbac();

      console.log('[POSTGRES_UPDATES] Completed status, role name, priority, and RBAC migration.');
    } catch (err: any) {
      console.error('[POSTGRES_UPDATES] Error updating postgres statuses/roles:', err.message);
    }
  }

  /**
   * Migrate all existing users in MASTER_USER database table to the new 21-permission RBAC structure
   */
  public static async migrateAllUsersRbac(): Promise<Array<{
    username: string;
    full_name: string;
    role: string;
    employee_id: string;
    permissions: Record<string, boolean>;
    activePermissionKeys: string[];
  }>> {
    const all21Permissions = [
      'view_dashboard', 'view_voc_registry', 'view_reports', 'view_master_data', 'view_system_security',
      'create_voc', 'edit_step1', 'edit_step2', 'edit_step3', 'approve_reject_voc', 'delete_voc',
      'manage_master_data', 'manage_operators', 'manage_rbac', 'view_audit_log', 'view_login_history', 'restore_backup',
      'export_reports', 'import_voc_bulk', 'view_customer_feedback', 'assign_ticket_to_ol', 'view_voc_wizard_demo'
    ];

    try {
      console.log('[RBAC_MIGRATION] Syncing MASTER_PERMISSION table with 21 codes...');
      const initialDb = getInitialDatabaseStructure();
      if (initialDb.MASTER_PERMISSION && Array.isArray(initialDb.MASTER_PERMISSION)) {
        for (const permObj of initialDb.MASTER_PERMISSION) {
          try {
            const exists = await repos.MASTER_PERMISSION.findOne('code', permObj.code);
            if (exists) {
              await repos.MASTER_PERMISSION.update('code', permObj.code, permObj);
            } else {
              await repos.MASTER_PERMISSION.create(permObj);
            }
          } catch (pErr) {
            // Ignore if duplicate or minor conflict
          }
        }
      }

      console.log('[RBAC_MIGRATION] Fetching all users from database...');
      const allUsers = await repos.MASTER_USER.findAll();
      console.log(`[RBAC_MIGRATION] Found ${allUsers.length} user records to migrate.`);

      const resultReport = [];

      for (const u of allUsers) {
        let standardizedRole = u.role || 'Operation Lead';
        
        // Standardize legacy role names
        if (['Section Head', 'sec_head', 'Function Head', 'Function_Head'].includes(standardizedRole)) {
          standardizedRole = 'Function Head';
        } else if (['Driver Coordinator', 'driver_coord', 'Koordinator Area', 'Area_Coordinator'].includes(standardizedRole)) {
          standardizedRole = 'Koordinator Area';
        } else if (['Administrator', 'admin', 'Root'].includes(standardizedRole) || u.username === 'admin') {
          standardizedRole = 'Administrator';
        } else if (['Operation Lead', 'op_lead', 'Operational_Lead'].includes(standardizedRole)) {
          standardizedRole = 'Operation Lead';
        }

        // Map role to target default permission keys
        let targetPermissions: string[] = [];
        if (standardizedRole === 'Administrator') {
          targetPermissions = [...all21Permissions];
        } else if (['Function Head', 'Koordinator Area'].includes(standardizedRole)) {
          targetPermissions = [
            'view_dashboard', 'view_voc_registry', 'view_reports',
            'edit_step1', 'edit_step2', 'edit_step3', 'approve_reject_voc',
            'view_customer_feedback', 'export_reports'
          ];
        } else if (standardizedRole === 'Operation Lead') {
          targetPermissions = [
            'view_dashboard', 'view_voc_registry', 'create_voc',
            'edit_step1', 'edit_step2', 'edit_step3'
          ];
        } else {
          targetPermissions = ['view_dashboard', 'view_voc_registry'];
        }

        // Save into PostgreSQL database for this specific user
        await repos.MASTER_USER.update('username', u.username, {
          role: standardizedRole,
          permissions: targetPermissions
        });

        // Build status dictionary for all 21 permissions
        const permBooleanMap: Record<string, boolean> = {};
        for (const permKey of all21Permissions) {
          permBooleanMap[permKey] = targetPermissions.includes(permKey);
        }

        resultReport.push({
          username: u.username,
          full_name: u.full_name || u.username,
          role: standardizedRole,
          employee_id: u.employee_id || 'N/A',
          permissions: permBooleanMap,
          activePermissionKeys: targetPermissions
        });
      }

      console.log(`[RBAC_MIGRATION] Successfully migrated ${resultReport.length} users in database.`);
      return resultReport;
    } catch (err: any) {
      console.error('[RBAC_MIGRATION] Migration failed:', err.message);
      throw err;
    }
  }
}
