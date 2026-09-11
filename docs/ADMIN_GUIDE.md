# DMS Voice of Customer (VOC) Portal — Administrator & Technical Guide

This guide is designed for Portal Administrators and IT Engineers responsible for managing security, user access, auditing, and backup restoration of the DMS VOC system.

---

## 👥 1. User Management & Security Policies

The administrator has the exclusive capability to create, update, and manage user identities:

- **Create Users**: Access the **Security & Logs** panel (Admin tab) and click **Create User Account**. Fill in the Employee ID, Username, Password, Role, Branch location, Area, and Department.
- **Permission Matrix Assignment**: Assign explicit permissions like `Create VOC`, `Edit Wizard Step 1-4`, `Approve VOC`, `Manage Users`, `View Logs`, or `Export Reports`.
- **Lock / Unlock Accounts**: The system tracks failed attempts. If an operator fails authentication 5 times, the system updates `failed_attempts` and sets a `locked_until` timestamp. To manually unlock:
  - Locate the user row.
  - Reset failed attempts to 0 and clear the locked_until field.

---

## 🗄️ 2. Google Sheets Configuration & Sync Engine

The application implements a unique, resilient **bi-directional synchronization** framework between the Express server memory cache and Google Sheets.

### Applet In-Memory Database (`db.ts`)
To achieve microsecond response times and support offline fallback, all master and transaction registries are cached in-memory inside the Node.js container instance.

### Synchronization Calls (`SyncEngine.ts`)
Every create, update, or delete transaction executed in the UI triggers an asynchronous REST pipeline to the **Google Apps Script Web App**:
- **Retry Mechanism**: If a sync call fails (e.g., due to Google API rate limits or network issues), the Sync Engine automatically retries up to **3 times** with a 500ms delay.
- **Timeout Handling**: Calls are capped at a **5-second timeout** per attempt to prevent process blockings.
- **Error Recovery & Statuses**:
  - If all 3 attempts fail, the transaction remains saved in the local memory cache, but the sync status updates to `CONNECTION_FAILED` or `LOCAL_FALLBACK_ACTIVE`.
  - The System Audit Log records the failure and schedules the next synchronization opportunity.
  - Average response time metrics, total retries, and failed transaction tallies are logged and visible on the **Google Sheets DB Console** tab.

---

## 📥 3. Excel Workbook Ingestion & Database Restores

To facilitate easy bulk data loading, disaster recovery, or offline auditing, the portal features a robust **Excel Backup & Restore Engine** utilizing `exceljs`:

### Export Database (Excel Backup)
1. Go to the **Google Sheets DB** tab.
2. Click **Download Excel Backup (.xlsx)**.
3. The server generates a structured Excel workbook with sheet tabs corresponding to all master and transaction spreadsheets.

### Ingest Workbook (Database Restore)
1. If the database requires a complete reset or restore from an audited offline spreadsheet:
2. Click **Upload and Restore DB** under the sheet console.
3. Select a valid `.xlsx` backup workbook.
4. The server's upload endpoint parses the sheet headers, validates columns for data type consistency, cleans empty values, and restores the records into the database.
5. All operations are logged to the `SYSTEM_LOG` with the operator's ID.

---

## 🔍 4. System Auditing & Forensic Logs

Every activity is captured under two dedicated auditing registries:

- **LOGIN_LOG**:
  - Captures: Unique Log ID, Timestamp, Operator Username, Role, IP Address, browser User Agent, and Status (SUCCESS, FAILED, LOCKED).
  - Used to analyze unauthorized access attempts or suspicious login patterns.
- **SYSTEM_LOG**:
  - Captures: Unique Log ID, Timestamp, Username, Action performed, detailed Description, Status (SUCCESS, ERROR), IP Address, and User Agent.
  - Records every CRUD operation on sheet rows, workflow step transitions, and configuration updates.
