# DMS Voice of Customer (VOC) Portal — REST API Documentation

The Express backend exposes a collection of secure, tokenized API endpoints. All requests must provide session cookies unless they are public gateway routes.

---

## 🔑 Authentication Endpoints

### 1. User Authentication
- **URL**: `/api/auth/login`
- **Method**: `POST`
- **Headers**: `Content-Type: application/json`
- **Request Body**:
  ```json
  {
    "username": "op_lead",
    "password": "lead123"
  }
  ```
- **Success Response** (HTTP `200 OK`): Sets a secure, HttpOnly cookie `session_token` containing the session token.
  ```json
  {
    "success": true,
    "message": "Authentication successful.",
    "data": {
      "username": "op_lead",
      "employee_id": "EMP-003",
      "role": "Operation Lead",
      "branch": "Jakarta",
      "area": "Western",
      "department": "Customer Care",
      "permissions": ["View Dashboard", "Create VOC", ...]
    }
  }
  ```
- **Account Locked Response** (HTTP `423 Locked`): Returns lock duration.
  ```json
  {
    "success": false,
    "message": "Account is temporarily locked due to 5 failed attempts. Try again in 15 minutes.",
    "errors": ["ACCOUNT_LOCKED"]
  }
  ```

### 2. Session Revocation
- **URL**: `/api/auth/logout`
- **Method**: `POST`
- **Success Response** (HTTP `200 OK`): Clears the session token cookie.

### 3. Check Session Status
- **URL**: `/api/auth/me`
- **Method**: `GET`
- **Success Response** (HTTP `200 OK`):
  ```json
  {
    "success": true,
    "message": "User session verified.",
    "data": { "username": "op_lead", "role": "Operation Lead", ... }
  }
  ```

---

## 📋 Core VOC Operational Endpoints

### 1. Get Processed Tickets Registry
- **URL**: `/api/voc`
- **Method**: `GET`
- **Description**: Fetches all VOC header records. Dynamically computes countdown timers, warnings, escalation levels, and health scores server-side.
- **Success Response**:
  ```json
  {
    "success": true,
    "data": [
      {
        "voc_number": "VOC-20260715-0001",
        "branch": "Jakarta",
        "customer": "PT Sinar Mas",
        "priority": "CRITICAL",
        "status": "CLOSED",
        "healthScore": 100,
        "responseSLAStatus": "MET",
        "resolutionSLAStatus": "MET"
      }
    ]
  }
  ```

### 2. Get Single Ticket Details
- **URL**: `/api/voc/:voc_number`
- **Method**: `GET`
- **Description**: Fetches single ticket header data alongside full progress logs timeline.

### 3. Submit Step-by-Step Wizard Forms
- **URL**: `/api/voc/wizard/:step`
- **Method**: `POST`
- **Parameters**: `step` can be `1`, `2`, `3`, or `4`.
- **Description**: Performs strict data validation and permission checks on the requested workflow phase before saving.

### 4. Record Section Head Review
- **URL**: `/api/voc/:voc_number/approve`
- **Method**: `POST`
- **Request Body**:
  ```json
  {
    "decision": "Approve",
    "comment": "Actions checked. Approved for client review."
  }
  ```

### 5. Submit Customer Feedback (Public Link)
- **URL**: `/api/voc/:voc_number/feedback`
- **Method**: `POST`
- **Description**: PUBLIC ENDPOINT. Allows external clients to submit ratings and comments without logging in.
- **Request Body**:
  ```json
  {
    "rating": 5,
    "feedback_comment": "Service resolved within 4 hours. Excellent team!"
  }
  ```

---

## 🗄️ Google Sheets Raw CRUD Endpoints

These endpoints provide direct database-style operations on underlying spreadsheet tables.

- **GET `/api/sheets/metadata`**: Lists all sheet table names, row counts, and schema columns.
- **GET `/api/sheets/:tableName`**: Fetches all rows from the specified table.
- **POST `/api/sheets/:tableName`**: Appends a new row to the table.
- **PUT `/api/sheets/:tableName/:idKey/:idValue`**: Updates specific row cells.
- **DELETE `/api/sheets/:tableName/:idKey/:idValue`**: Deletes a specific row.

---

## 📊 Platform Health & Backups

### 1. Platform Health Monitoring
- **URL**: `/api/platform/health`
- **Method**: `GET`
- **Description**: Fetches real-time status of Express server connectivity, Google Apps Script latency, total transactions synced, and retries.

### 2. Export Excel Backup Workbook
- **URL**: `/api/backup/export`
- **Method**: `GET`
- **Description**: Downloads a custom compiled multi-sheet `.xlsx` workbook containing the entire local database.

### 3. Import Excel Workbook (Restore)
- **URL**: `/api/backup/import`
- **Method**: `POST`
- **Headers**: `Content-Type: multipart/form-data`
- **Description**: Erases existing databases and restores all sheet structures and contents from the uploaded `.xlsx` file.
