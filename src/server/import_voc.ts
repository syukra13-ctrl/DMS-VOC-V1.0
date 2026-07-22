import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { parse } from 'csv-parse/sync';

// Setup __dirname fallback for ES Modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

async function run() {
  const isCommit = process.argv.includes('--commit');
  
  console.log('==================================================');
  console.log(`🚀 VOC HISTORICAL DATA IMPORT SERVICE`);
  console.log(`📅 Execution Time: ${new Date().toLocaleString()}`);
  console.log(`⚙️  Mode: ${isCommit ? '🔴 COMMIT (REAL INSERT)' : '🟡 DRY RUN (VALIDATION MODE)'}`);
  console.log('==================================================\n');

  // 1. Verify Database Connection
  if (!process.env.DATABASE_URL) {
    console.error('❌ Error: DATABASE_URL environment variable is not defined.');
    process.exit(1);
  }

  const prisma = new PrismaClient({
    datasources: {
      db: {
        url: process.env.DATABASE_URL,
      },
    },
  });

  try {
    // Check initial row count in DB
    const initialCount = await prisma.vocHeader.count();
    console.log(`📊 Current VocHeader count in database: ${initialCount} rows\n`);

    // 2. Locate and Read CSV File
    const csvPath = path.resolve(__dirname, 'voc_header_import.csv');
    if (!fs.existsSync(csvPath)) {
      console.error(`❌ Error: Import CSV file not found at: ${csvPath}`);
      process.exit(1);
    }

    console.log(`📂 Reading historical CSV data from: ${csvPath}...`);
    const csvContent = fs.readFileSync(csvPath, 'utf8');

    // 3. Parse CSV with csv-parse (handles multiline cells, double quotes properly)
    const records = parse(csvContent, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    }) as any[];

    const totalCsvRows = records.length;
    console.log(`✅ Successfully parsed CSV! Total rows found: ${totalCsvRows}\n`);

    // 4. Fetch all existing voc_numbers from DB to check duplicates
    const existingVocNumbers = new Set(
      (await prisma.vocHeader.findMany({
        select: { voc_number: true },
      })).map(v => v.voc_number)
    );

    const rowsToInsert: any[] = [];
    const skippedRows: any[] = [];

    // Helper for safe string conversion
    const parseString = (val: any, defaultVal: string = ''): string => {
      if (val === undefined || val === null) return defaultVal;
      return String(val).trim();
    };

    // Helper for safe nullable string conversion
    const parseNullableString = (val: any): string | null => {
      if (val === undefined || val === null) return null;
      const cleanVal = String(val).trim();
      return cleanVal === '' ? null : cleanVal;
    };

    // Helper for safe integer conversion
    const parseInteger = (val: any, defaultVal: number | null = null): number | null => {
      if (val === undefined || val === null) return defaultVal;
      const cleanVal = String(val).trim();
      if (cleanVal === '' || cleanVal.toLowerCase() === 'null' || cleanVal.toLowerCase() === 'undefined') {
        return defaultVal;
      }
      const parsed = parseInt(cleanVal, 10);
      return isNaN(parsed) ? defaultVal : parsed;
    };

    // Helper for safe boolean conversion
    const parseBoolean = (val: any, defaultVal: boolean = false): boolean => {
      if (val === undefined || val === null) return defaultVal;
      const cleanVal = String(val).trim().toLowerCase();
      if (cleanVal === 'true' || cleanVal === '1' || cleanVal === 'yes') return true;
      if (cleanVal === 'false' || cleanVal === '0' || cleanVal === 'no') return false;
      return defaultVal;
    };

    const comparisonTargets = ['VOC-2026-000001', 'VOC-2026-000002', 'VOC-2026-000003'];
    const comparisonData: { [key: string]: { raw: any, mapped: any } } = {};

    // 5. Process and Map Each Row
    for (let i = 0; i < records.length; i++) {
      const row = records[i];
      const vocNumber = row.voc_number ? String(row.voc_number).trim() : '';

      if (!vocNumber) {
        skippedRows.push({
          index: i + 1,
          reason: 'Missing voc_number',
          row,
        });
        continue;
      }

      // Check Duplicates against DB
      if (existingVocNumbers.has(vocNumber)) {
        skippedRows.push({
          index: i + 1,
          voc_number: vocNumber,
          reason: `Duplicate voc_number in database`,
        });
        continue;
      }

      // Check Duplicates within the CSV itself
      if (rowsToInsert.some(item => item.voc_number === vocNumber)) {
        skippedRows.push({
          index: i + 1,
          voc_number: vocNumber,
          reason: `Duplicate voc_number within CSV file`,
        });
        continue;
      }

      // Map row to VocHeader model structure
      const mappedRecord = {
        voc_number: vocNumber,
        branch: parseString(row.branch),
        received_date: parseString(row.received_date),
        source: parseString(row.source),
        customer: parseString(row.customer),
        customer_pic: parseString(row.customer_pic),
        driver_id: parseString(row.driver_id),
        driver_name: parseString(row.driver_name),
        priority: (parseString(row.priority).toUpperCase() === 'CRITICAL' || parseString(row.priority).toUpperCase() === 'HIGH') ? 'HIGH' : 'LOW',
        pic_followup_role: parseString(row.pic_followup_role || row.pic_followup_role_id),
        pic_followup: parseString(row.pic_followup || row.pic_pic),
        category: parseString(row.category),
        complaint_detail: parseString(row.complaint_detail),
        attachment_url: parseString(row.attachment_url),
        operation_lead: parseString(row.operation_lead),
        status: parseString(row.status),
        created_at: parseString(row.created_at),
        updated_at: parseString(row.updated_at),
        estimated_due_date: parseString(row.estimated_due_date),
        assigned_coordinator: '',
        problem_id: parseString(row.problem_id), // empty because it is not in CSV
        smart_value: parseString(row.smart_value),
        root_cause_category: parseString(row.root_cause_category),
        investigation_notes: parseString(row.investigation_notes),
        validation_result: parseString(row.validation_result),
        validation_status: parseString(row.validation_status), // taken exactly from CSV
        corrective_action: parseString(row.corrective_action),
        preventive_action: parseString(row.preventive_action),
        solution: parseString(row.solution),
        progress_notes: parseString(row.progress_notes),
        progress_status: parseString(row.progress_status),
        progress_percent: parseInteger(row.progress_percent, 0) ?? 0,
        response_date: parseNullableString(row.response_date),
        completion_date: parseNullableString(row.completion_date),
        agreement_date: parseNullableString(row.agreement_date),
        execution_date: parseNullableString(row.execution_date),
        review_date: parseNullableString(row.review_date),
        closing_notes: parseString(row.closing_notes),
        rating: parseInteger(row.rating, null),
        feedback_comment: parseString(row.feedback_comment),
        escalated: parseBoolean(row.escalated, false), // empty/default because not in CSV
        escalation_level: parseString(row.escalation_level), // empty because not in CSV
        sent_reminders: parseString(row.sent_reminders), // empty because not in CSV
        voc_type: parseString(row.voc_type, 'Komplain'),
        created_by: 'SYSTEM_IMPORT',
        updated_by: 'SYSTEM_IMPORT',
      };

      rowsToInsert.push(mappedRecord);

      if (comparisonTargets.includes(vocNumber)) {
        comparisonData[vocNumber] = {
          raw: { ...row },
          mapped: { ...mappedRecord }
        };
      }
    }

    // 6. Print Report of Duplicates / Clashes
    console.log('--------------------------------------------------');
    console.log(`📈 MAPPING & VALIDATION SUMMARY:`);
    console.log(`   - Total rows in CSV: ${totalCsvRows}`);
    console.log(`   - Rows ready to import: ${rowsToInsert.length}`);
    console.log(`   - Rows skipped/clashed: ${skippedRows.length}`);
    console.log('--------------------------------------------------');

    if (skippedRows.length > 0) {
      console.log(`\n⚠️ Skipped Row Details:`);
      skippedRows.forEach(skip => {
        console.log(`   - [Row #${skip.index}] VOC Number: ${skip.voc_number || 'N/A'} | Reason: ${skip.reason}`);
      });
    }

    // 7. Show Side-by-Side Comparison for Targets
    console.log('\n📊 SIDE-BY-SIDE COMPARISON: CSV RAW vs. DATABASE MAPPED VALUE');
    console.log('====================================================================================================');

    const formatForCompare = (val: any): string => {
      if (val === undefined) return '(not in CSV)';
      if (val === null) return 'null';
      const str = String(val).replace(/\r?\n/g, '\\n').replace(/\t/g, '\\t');
      if (str.length > 35) return `"${str.substring(0, 32)}..."`;
      return `"${str}"`;
    };

    const keysToCompare = [
      'voc_number',
      'branch',
      'received_date',
      'source',
      'customer',
      'customer_pic',
      'driver_id',
      'driver_name',
      'priority',
      'category',
      'complaint_detail',
      'attachment_url',
      'operation_lead',
      'status',
      'created_at',
      'updated_at',
      'estimated_due_date',
      'assigned_coordinator',
      'problem_id',
      'smart_value',
      'root_cause_category',
      'investigation_notes',
      'validation_result',
      'validation_status',
      'corrective_action',
      'preventive_action',
      'solution',
      'progress_notes',
      'progress_status',
      'response_date',
      'completion_date',
      'agreement_date',
      'execution_date',
      'review_date',
      'closing_notes',
      'rating',
      'feedback_comment',
      'escalated',
      'escalation_level',
      'sent_reminders',
      'voc_type',
      'created_by',
      'updated_by'
    ];

    for (const vocNum of comparisonTargets) {
      const data = comparisonData[vocNum];
      if (!data) {
        console.log(`⚠️ Warning: Target record ${vocNum} was not found/processed!`);
        continue;
      }
      
      console.log(`\n👉 RECORD: ${vocNum}`);
      console.log('-'.repeat(100));
      console.log(
        'Field Name'.padEnd(25) + ' | ' +
        'Raw CSV Value'.padEnd(37) + ' | ' +
        'Mapped DB Value'
      );
      console.log('-'.repeat(100));

      for (const key of keysToCompare) {
        const rawVal = formatForCompare(data.raw[key]);
        const dbVal = formatForCompare(data.mapped[key]);
        console.log(
          key.padEnd(25) + ' | ' +
          rawVal.padEnd(37) + ' | ' +
          dbVal
        );
      }
      console.log('-'.repeat(100));
    }

    if (!isCommit) {
      console.log('\n==================================================');
      console.log('🟡 DRY RUN COMPLETED SUCCESSFULLY!');
      console.log('   - No changes were made to the database.');
      console.log('   - To commit this import to PostgreSQL, run with the --commit flag.');
      console.log('==================================================');
    } else {
      // Perform Actual Commit / Database Write
      console.log('\n🔴 COMMITTING TO DATABASE...');
      console.log(`⌛ Saving ${rowsToInsert.length} VocHeader records...`);

      // We insert sequentially or in chunks to prevent connection fatigue and report errors clearly
      let successCount = 0;
      let errorCount = 0;

      for (const record of rowsToInsert) {
        try {
          await prisma.vocHeader.create({
            data: record,
          });
          successCount++;
        } catch (err: any) {
          console.error(`❌ Failed to insert ${record.voc_number}:`, err.message);
          errorCount++;
        }
      }

      const finalCount = await prisma.vocHeader.count();

      console.log('\n==================================================');
      console.log('🎉 COMMIT COMPLETED!');
      console.log(`   - Successfully imported: ${successCount} rows`);
      console.log(`   - Failed to insert: ${errorCount} rows`);
      console.log(`📊 Initial DB Row Count: ${initialCount}`);
      console.log(`📊 Final DB Row Count: ${finalCount}`);
      console.log('==================================================');
    }

  } catch (err: any) {
    console.error('❌ An unexpected error occurred during execution:', err);
  } finally {
    await prisma.$disconnect();
  }
}

run();
