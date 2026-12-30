import crypto from 'crypto';
import bcrypt from 'bcryptjs';

// bcrypt hashing helper
export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

// verify helper with legacy SHA-256 fallback
export function verifyPassword(password: string, hash: string): boolean {
  if (hash.startsWith('$2a$') || hash.startsWith('$2b$') || hash.startsWith('$2y$')) {
    try {
      return bcrypt.compareSync(password, hash);
    } catch {
      return false;
    }
  }
  const sha256 = crypto.createHash('sha256').update(password).digest('hex');
  return sha256 === hash;
}

// Generate a random ID (matching UUID standard)
export function generateUUID(): string {
  return crypto.randomUUID();
}

// Base PostgreSQL Seed Structure (Development / Initial Setup Only)
export function getInitialDatabaseStructure() {
  const seedPassword = process.env.SEED_DEFAULT_PASSWORD || crypto.randomBytes(12).toString('base64url');
  return {
    MASTER_USER: [
      {
        employee_id: "EMP-001",
        username: "admin",
        full_name: "Administrator System",
        password_hash: hashPassword(seedPassword),
        role: "Administrator",
        branch: "Jakarta",
        area: "Central",
        department: "IT Operations",
        status: "ACTIVE",
        failed_attempts: 0,
        locked_until: null,
        permissions: [
          'view_dashboard', 'view_voc_registry', 'view_reports', 'view_master_data', 'view_system_security',
          'create_voc', 'edit_step1', 'edit_step2', 'edit_step3', 'approve_reject_voc', 'delete_voc',
          'manage_master_data', 'manage_operators', 'manage_rbac', 'view_audit_log', 'view_login_history', 'restore_backup',
          'export_reports', 'import_voc_bulk', 'view_customer_feedback', 'assign_ticket_to_ol', 'view_voc_wizard_demo'
        ]
      },
      {
        employee_id: "EMP-002",
        username: "sec_head",
        full_name: "Section / Function Head",
        password_hash: hashPassword(seedPassword),
        role: "Function Head",
        branch: "Surabaya",
        area: "Timur",
        department: "Driver Management",
        status: "ACTIVE",
        failed_attempts: 0,
        locked_until: null,
        permissions: [
          'view_dashboard', 'view_voc_registry', 'view_reports',
          'edit_step1', 'edit_step2', 'edit_step3', 'approve_reject_voc',
          'view_customer_feedback', 'export_reports'
        ]
      },
      {
        employee_id: "EMP-003",
        username: "op_lead",
        full_name: "Operation Lead User",
        password_hash: hashPassword(seedPassword),
        role: "Operation Lead",
        branch: "Jakarta",
        area: "Central",
        department: "Customer Care",
        status: "ACTIVE",
        failed_attempts: 0,
        locked_until: null,
        permissions: [
          'view_dashboard', 'view_voc_registry', 'create_voc',
          'edit_step1', 'edit_step2', 'edit_step3'
        ]
      },
      {
        employee_id: "EMP-004",
        username: "driver_coord",
        full_name: "Koordinator Area User",
        password_hash: hashPassword(seedPassword),
        role: "Koordinator Area",
        branch: "Jakarta",
        area: "Central",
        department: "Operations",
        status: "ACTIVE",
        failed_attempts: 0,
        locked_until: null,
        permissions: [
          'view_dashboard', 'view_voc_registry', 'view_reports',
          'edit_step1', 'edit_step2', 'edit_step3', 'approve_reject_voc',
          'view_customer_feedback', 'export_reports'
        ]
      }
    ],
    MASTER_BRANCH: [
      { id: "BR-001", name: "Jakarta", code: "JKT", area: "Central" },
      { id: "BR-002", name: "Surabaya", code: "SUB", area: "Timur" },
      { id: "BR-003", name: "Bandung", code: "BDO", area: "Barat" },
      { id: "BR-004", name: "Medan", code: "MES", area: "Barat" },
      { id: "BR-005", name: "Makassar", code: "UPG", area: "Timur" }
    ],
    MASTER_AREA: [
      { id: "AR-001", name: "Central", description: "Wilayah Central" },
      { id: "AR-002", name: "Barat", description: "Wilayah Barat" },
      { id: "AR-003", name: "Timur", description: "Wilayah Timur" }
    ],
    MASTER_DEPARTMENT: [
      { id: "DP-001", name: "Operations", code: "OPS", description: "Field and transit management" },
      { id: "DP-002", name: "Driver Management", code: "DMD", description: "SLA, compliance, and training" },
      { id: "DP-003", name: "Customer Care", code: "CC", description: "VOC support and investigation" },
      { id: "DP-004", name: "IT Operations", code: "IT", description: "Infrastructure and core systems" }
    ],
    MASTER_CUSTOMER: [
      { id: "CU-001", name: "PT Sinar Mas", industry: "FMCG", contact_person: "Budi Wijaya" },
      { id: "CU-002", name: "PT Astra International", industry: "Automotive", contact_person: "Rian Pratama" },
      { id: "CU-003", name: "PT Unilever Indonesia", industry: "Consumer Goods", contact_person: "Sari Indah" },
      { id: "CU-004", name: "PT Indofood", industry: "Food & Beverage", contact_person: "Agus Hadi" },
      { id: "CU-005", name: "PT GoTo", industry: "Technology", contact_person: "Nadya Utami" }
    ],
    MASTER_CUSTOMER_PIC: [
      { id: "PIC-001", customer_id: "CU-001", name: "Budi Wijaya", email: "budi.wijaya@sinarmas.com", phone: "+62811223344", status: "ACTIVE" },
      { id: "PIC-002", customer_id: "CU-002", name: "Rian Pratama", email: "rian.p@astra.co.id", phone: "+62811556677", status: "ACTIVE" },
      { id: "PIC-003", customer_id: "CU-003", name: "Sari Indah", email: "sari.indah@unilever.com", phone: "+62811889900", status: "ACTIVE" },
      { id: "PIC-004", customer_id: "CU-004", name: "Agus Hadi", email: "agus.hadi@indofood.com", phone: "+62811443322", status: "ACTIVE" },
      { id: "PIC-005", customer_id: "CU-005", name: "Nadya Utami", email: "nadya.utami@goto.com", phone: "+62811990011", status: "ACTIVE" }
    ],
    MASTER_DRIVER: [
      { id: "DR-001", name: "Bambang Susanto", license_no: "SIM-A-8728", status: "ACTIVE", branch: "Jakarta" },
      { id: "DR-002", name: "Joko Widodo", license_no: "SIM-B1-9281", status: "ACTIVE", branch: "Surabaya" },
      { id: "DR-003", name: "Hendra Wijaya", license_no: "SIM-B2-0192", status: "ACTIVE", branch: "Jakarta" },
      { id: "DR-004", name: "Ahmad Yani", license_no: "SIM-A-3829", status: "ACTIVE", branch: "Bandung" },
      { id: "DR-005", name: "Budi Santoso", license_no: "SIM-B1-2839", status: "ACTIVE", branch: "Medan" }
    ],
    MASTER_COORDINATOR: [
      { id: "CO-001", name: "driver_coord", email: "coordinator.jkt@dms.com", branch: "Jakarta", status: "ACTIVE" },
      { id: "CO-002", name: "sec_head", email: "coordinator.sub@dms.com", branch: "Surabaya", status: "ACTIVE" }
    ],
    MASTER_CATEGORY: [
      { id: "CAT-001", name: "Late Delivery", description: "Driver arrived after promised time" },
      { id: "CAT-002", name: "Damaged Cargo", description: "Cargo is physically damaged or missing items" },
      { id: "CAT-003", name: "Driver Misbehavior", description: "Improper attitude, unsafe driving, or argument" },
      { id: "CAT-004", name: "Route Deviation", description: "Driver took unauthorized route or delay without notice" },
      { id: "CAT-005", name: "Billing Error", description: "Incorrect toll or fuel claims" },
      { id: "CAT-006", name: "Documentation Issue", description: "Missing delivery receipt (Surat Jalan)" }
    ],
    MASTER_PRIORITY: [
      { priority: "LOW", response_sla_hours: 24, resolution_sla_hours: 24, description: "Kasus sederhana, harus segera direspon dan diselesaikan" },
      { priority: "HIGH", response_sla_hours: 24, resolution_sla_hours: 48, description: "Kasus fatal atau perlu penanganan hingga level manajerial" }
    ],
    MASTER_SMART: [
      { smart_code: "S", smart_value: "Sehat", description: "Safety awareness, physical readiness, health, and compliance with operational health standards.", status: "ACTIVE" },
      { smart_code: "M", smart_value: "Melayani", description: "Customer service, communication, responsiveness, and service quality.", status: "ACTIVE" },
      { smart_code: "A", smart_value: "Ahli", description: "Operational competence, technical capability, driving skill, and professionalism.", status: "ACTIVE" },
      { smart_code: "R", smart_value: "Rapi", description: "Appearance, documentation, vehicle cleanliness, administrative discipline, and work organization.", status: "ACTIVE" },
      { smart_code: "T", smart_value: "Terpercaya", description: "Integrity, responsibility, honesty, commitment, reliability, and customer trust.", status: "ACTIVE" }
    ],
    MASTER_STATUS: [
      { status: "DRAFT", seq: 0, description: "Draft VOC not yet submitted" },
      { status: "OPEN", seq: 1, description: "VOC newly received" },
      { status: "ON PROGRESS", seq: 2, description: "OL/Coordinator working on investigation & resolution" },
      { status: "COMPLETE", seq: 3, description: "Investigation and actions completed by Operation Lead" },
      { status: "REVIEW", seq: 4, description: "Awaiting operational review and approval" },
      { status: "DONE", seq: 5, description: "Case successfully reviewed and finalized" }
    ],
    MASTER_SLA: [
      { priority: "LOW", response_hours: 24, resolution_hours: 24, reminder_triggers: "12,4,1", escalation_hours: 24, escalation_role: "Administrator" },
      { priority: "HIGH", response_hours: 24, resolution_hours: 48, reminder_triggers: "24,12,4,1", escalation_hours: 48, escalation_role: "Function Head" }
    ],
    MASTER_ROLE: [
      { name: "Administrator", dashboard_view: "FULL", can_write: "YES" },
      { name: "Function Head", dashboard_view: "SECTION", can_write: "YES" },
      { name: "Head Of Business Operation", dashboard_view: "SECTION", can_write: "YES" },
      { name: "Operation Support", dashboard_view: "SECTION", can_write: "YES" },
      { name: "System Support", dashboard_view: "SECTION", can_write: "YES" },
      { name: "Driver Section Head", dashboard_view: "SECTION", can_write: "YES" },
      { name: "Operation Lead", dashboard_view: "BRANCH", can_write: "YES" },
      { name: "Koordinator Area", dashboard_view: "PERSONAL", can_write: "YES" },
      { name: "Customer", dashboard_view: "NONE", can_write: "FEEDBACK_ONLY" }
    ],
    MASTER_PERMISSION: [
      { code: "PERM-01", name: "view_dashboard", category: "A. VISIBILITAS MENU", description: "Lihat Dashboard" },
      { code: "PERM-02", name: "view_voc_registry", category: "A. VISIBILITAS MENU", description: "Lihat Registri VOC" },
      { code: "PERM-03", name: "view_reports", category: "A. VISIBILITAS MENU", description: "Lihat Laporan & Analisis" },
      { code: "PERM-04", name: "view_master_data", category: "A. VISIBILITAS MENU", description: "Lihat & Kelola Data Master" },
      { code: "PERM-05", name: "view_system_security", category: "A. VISIBILITAS MENU", description: "Akses Keamanan Sistem" },
      { code: "PERM-06", name: "create_voc", category: "B. AKSI TIKET VOC", description: "Buat Tiket VOC Baru" },
      { code: "PERM-07", name: "edit_step1", category: "B. AKSI TIKET VOC", description: "Edit Step 1 (Registrasi)" },
      { code: "PERM-08", name: "edit_step2", category: "B. AKSI TIKET VOC", description: "Edit Step 2 (Investigasi & Resolusi)" },
      { code: "PERM-09", name: "edit_step3", category: "B. AKSI TIKET VOC", description: "Edit Step 3 (Penutupan & Bimbingan)" },
      { code: "PERM-10", name: "approve_reject_voc", category: "B. AKSI TIKET VOC", description: "Persetujuan / Penolakan VOC" },
      { code: "PERM-11", name: "delete_voc", category: "B. AKSI TIKET VOC", description: "Hapus Tiket VOC" },
      { code: "PERM-12", name: "manage_master_data", category: "C. MASTER DATA", description: "Kelola & Edit Tabel Master Data" },
      { code: "PERM-13", name: "manage_operators", category: "D. ADMINISTRASI SISTEM", description: "Kelola Akun Operator Sistem" },
      { code: "PERM-14", name: "manage_rbac", category: "D. ADMINISTRASI SISTEM", description: "Kelola Hak Akses / Matriks RBAC" },
      { code: "PERM-15", name: "view_audit_log", category: "D. ADMINISTRASI SISTEM", description: "Lihat Audit Log Aktivitas Sistem" },
      { code: "PERM-16", name: "view_login_history", category: "D. ADMINISTRASI SISTEM", description: "Lihat Riwayat Log Masuk" },
      { code: "PERM-17", name: "restore_backup", category: "D. ADMINISTRASI SISTEM", description: "Restorasi Cadangan Database" },
      { code: "PERM-18", name: "export_reports", category: "E. DATA & LAPORAN", description: "Ekspor Laporan Bisnis" },
      { code: "PERM-19", name: "import_voc_bulk", category: "E. DATA & LAPORAN", description: "Impor Bulk Tiket VOC" },
      { code: "PERM-20", name: "view_customer_feedback", category: "E. DATA & LAPORAN", description: "Lihat Ulasan Pelanggan" },
      { code: "PERM-21", name: "assign_ticket_to_ol", category: "F. KHUSUS ADMINISTRATOR", description: "Tugaskan Tiket ke Operation Lead" },
      { code: "PERM-22", name: "view_voc_wizard_demo", category: "B. AKSI TIKET VOC", description: "Lihat Form VOC Wizard (Mode Demo)" }
    ],
    VOC_HEADER: [
      {
        voc_number: "VOC-20260715-0001",
        branch: "Jakarta",
        received_date: "2026-07-15T10:00:00.000Z",
        source: "WhatsApp",
        customer: "PT Sinar Mas",
        customer_pic: "Budi Wijaya",
        driver_id: "DR-001",
        driver_name: "Bambang Susanto",
        priority: "HIGH",
        category: "Damaged Cargo",
        complaint_detail: "Box of cargo arrived crushed, several retail items water damaged inside the truck.",
        attachment_url: "damaged_box_evidence.jpg",
        operation_lead: "op_lead",
        status: "DONE",
        created_at: "2026-07-15T10:05:00.000Z",
        updated_at: "2026-07-15T16:00:00.000Z",
        estimated_due_date: "2026-07-15T22:00:00.000Z",
        assigned_coordinator: "driver_coord",
        problem_id: "Crushed packing box due to sliding stacks inside truck during high-speed turn",
        smart_value: "Ahli",
        root_cause_category: "Process / Cargo stacking",
        investigation_notes: "Checked driver telematics. Driver made sudden high speed turns. Stack straps were loose.",
        validation_result: "VALID",
        validation_status: "VALIDATED",
        corrective_action: "Repacked undamaged cargo, issued insurance claim for water-damaged cargo, driver coaching.",
        preventive_action: "Enforce safety straps check checklist before leaving transit dock Jakarta.",
        solution: "Immediate replacement cargo delivered to customer on 2026-07-15T14:00:00.000Z.",
        progress_notes: "Replacement delivered, checklist implemented.",
        progress_status: "Completed",
        response_date: "2026-07-15T11:30:00.000Z",
        completion_date: "2026-07-15T15:00:00.000Z",
        agreement_date: "2026-07-15T15:30:00.000Z",
        execution_date: "2026-07-15T15:45:00.000Z",
        review_date: "2026-07-15T16:00:00.000Z",
        closing_notes: "Customer PT Sinar Mas signed coaching agreement. Driver Bambang committed to stack safety check.",
        rating: 5,
        feedback_comment: "Very quick resolution. Replacement arrived the same day! Thank you."
      },
      {
        voc_number: "VOC-20260716-0002",
        branch: "Surabaya",
        received_date: "2026-07-16T04:30:00.000Z",
        source: "Email",
        customer: "PT Unilever Indonesia",
        customer_pic: "Sari Indah",
        driver_id: "DR-002",
        driver_name: "Joko Widodo",
        priority: "HIGH",
        category: "Late Delivery",
        complaint_detail: "Driver arrived 3 hours late to Surabaya distribution center without proactively informing our dock lead.",
        attachment_url: "late_gps_record.png",
        operation_lead: "op_lead",
        status: "ON PROGRESS",
        created_at: "2026-07-16T04:45:00.000Z",
        updated_at: "2026-07-16T06:00:00.000Z",
        estimated_due_date: "2026-07-17T04:45:00.000Z",
        assigned_coordinator: "driver_coord",
        problem_id: "Driver overslept at toll rest area KM 200.",
        smart_value: "Melayani",
        root_cause_category: "Human Error",
        investigation_notes: "Driver admitted sleeping through alarms. Checked trip logs.",
        validation_result: "VALID",
        validation_status: "VALIDATED",
        corrective_action: "Issue official warning letter (SP1) to driver for sleeping without status updates.",
        preventive_action: "Install rest-stop call checking mechanism every 2 hours during long overnight haul.",
        solution: "Driver coaching in progress.",
        progress_notes: "First warning draft completed, scheduled for coaching tomorrow morning.",
        progress_status: "In Progress",
        response_date: "2026-07-16T05:30:00.000Z",
        completion_date: null,
        agreement_date: null,
        execution_date: null,
        review_date: null,
        closing_notes: "",
        rating: null,
        feedback_comment: ""
      },
      {
        voc_number: "VOC-20260716-0003",
        branch: "Jakarta",
        received_date: "2026-07-16T06:10:00.000Z",
        source: "Phone",
        customer: "PT Astra International",
        customer_pic: "Rian Pratama",
        driver_id: "DR-003",
        driver_name: "Hendra Wijaya",
        priority: "LOW",
        category: "Driver Misbehavior",
        complaint_detail: "Driver was impolite to the security guard during entry check-in, refusing to show ID cards.",
        attachment_url: "",
        operation_lead: "op_lead",
        status: "OPEN",
        created_at: "2026-07-16T06:15:00.000Z",
        updated_at: "2026-07-16T06:15:00.000Z",
        estimated_due_date: "2026-07-18T06:15:00.000Z",
        assigned_coordinator: "",
        problem_id: "",
        smart_value: "",
        root_cause_category: "",
        investigation_notes: "",
        validation_result: "",
        validation_status: "Open",
        corrective_action: "",
        preventive_action: "",
        solution: "",
        progress_notes: "",
        progress_status: "Pending",
        response_date: null,
        completion_date: null,
        agreement_date: null,
        execution_date: null,
        review_date: null,
        closing_notes: "",
        rating: null,
        feedback_comment: ""
      },
      {
        voc_number: "VOC-20260716-0004",
        branch: "Bandung",
        received_date: "2026-07-16T08:00:00.000Z",
        source: "WhatsApp",
        customer: "PT Indofood",
        customer_pic: "Agus Hadi",
        driver_id: "DR-004",
        driver_name: "Ahmad Yani",
        priority: "HIGH",
        category: "Route Deviation",
        complaint_detail: "Driver took unauthorized detour for personal business, causing 2 hours delay in Bandung factory delivery.",
        attachment_url: "route_deviation_gps.png",
        operation_lead: "op_lead",
        status: "ON PROGRESS",
        created_at: "2026-07-16T08:10:00.000Z",
        updated_at: "2026-07-16T09:00:00.000Z",
        estimated_due_date: "2026-07-17T08:00:00.000Z",
        assigned_coordinator: "driver_coord",
        problem_id: "Driver took exit road KM 120 to visit relative's home.",
        smart_value: "Terpercaya",
        root_cause_category: "Human Error / Discipline",
        investigation_notes: "Checked GPS route log. Driver admitted taking detour.",
        validation_result: "VALID",
        validation_status: "VALIDATED",
        corrective_action: "Warning letter issued. Driver scheduled for counseling.",
        preventive_action: "Set up geo-fencing alert on the main transport route.",
        solution: "Detour identified and corrected. Package delivered.",
        progress_notes: "Coordinating with supervisor.",
        progress_status: "In Progress",
        response_date: "2026-07-16T08:45:00.000Z",
        completion_date: null,
        agreement_date: null,
        execution_date: null,
        review_date: null,
        closing_notes: "",
        rating: null,
        feedback_comment: ""
      },
      {
        voc_number: "VOC-20260716-0005",
        branch: "Medan",
        received_date: "2026-07-16T09:30:00.000Z",
        source: "Email",
        customer: "PT GoTo",
        customer_pic: "Nadya Utami",
        driver_id: "DR-005",
        driver_name: "Budi Santoso",
        priority: "LOW",
        category: "Documentation Issue",
        complaint_detail: "Driver lost the original delivery receipt (Surat Jalan), stalling customer's accounting system.",
        attachment_url: "",
        operation_lead: "op_lead",
        status: "REVIEW",
        created_at: "2026-07-16T09:40:00.000Z",
        updated_at: "2026-07-16T10:15:00.000Z",
        estimated_due_date: "2026-07-18T09:30:00.000Z",
        assigned_coordinator: "driver_coord",
        problem_id: "Receipt fell from folder at the delivery gate.",
        smart_value: "Rapi",
        root_cause_category: "Process / Documentation Management",
        investigation_notes: "The document fell while driver was handling cargo check.",
        validation_result: "VALID",
        validation_status: "VALIDATED",
        corrective_action: "Requested a digital duplicate receipt from dispatcher to send to customer.",
        preventive_action: "Provide zipped waterproof folders for all original physical documents.",
        solution: "Duplicate PDF sent to Nadya Utami.",
        progress_notes: "Awaiting physical copy dispatch.",
        progress_status: "In Progress",
        response_date: "2026-07-16T10:10:00.000Z",
        completion_date: null,
        agreement_date: null,
        execution_date: null,
        review_date: null,
        closing_notes: "",
        rating: null,
        feedback_comment: ""
      }
    ],
    VOC_PROGRESS: [
      {
        id: generateUUID(),
        voc_number: "VOC-20260715-0001",
        timestamp: "2026-07-15T10:05:00.000Z",
        user: "op_lead",
        activity: "Created",
        comment: "Ticket registered with WhatsApp attachment"
      },
      {
        id: generateUUID(),
        voc_number: "VOC-20260715-0001",
        timestamp: "2026-07-15T10:30:00.000Z",
        user: "op_lead",
        activity: "Validated",
        comment: "Validated complaint and assigned coordinator driver_coord"
      },
      {
        id: generateUUID(),
        voc_number: "VOC-20260715-0001",
        timestamp: "2026-07-15T11:00:00.000Z",
        user: "driver_coord",
        activity: "Investigation",
        comment: "Analyzed driver sliding stacking, corrective action written"
      },
      {
        id: generateUUID(),
        voc_number: "VOC-20260715-0001",
        timestamp: "2026-07-15T14:30:00.000Z",
        user: "driver_coord",
        activity: "Corrective Action",
        comment: "Cargo replaced, coaching agreement drafted"
      },
      {
        id: generateUUID(),
        voc_number: "VOC-20260715-0001",
        timestamp: "2026-07-15T14:45:00.000Z",
        user: "driver_coord",
        activity: "Request Approval",
        comment: "Sent to Function Head for final review and approval"
      },
      {
        id: generateUUID(),
        voc_number: "VOC-20260715-0001",
        timestamp: "2026-07-15T15:10:00.000Z",
        user: "sec_head",
        activity: "Approved",
        comment: "Approved. Ready for customer feedback registration"
      },
      {
        id: generateUUID(),
        voc_number: "VOC-20260715-0001",
        timestamp: "2026-07-15T15:50:00.000Z",
        user: "customer",
        activity: "Customer Feedback",
        comment: "Customer rated 5 stars and written glowing feedback"
      },
      {
        id: generateUUID(),
        voc_number: "VOC-20260715-0001",
        timestamp: "2026-07-15T16:00:00.000Z",
        user: "op_lead",
        activity: "Closed",
        comment: "Coaching finalized. Document locked."
      },
      {
        id: generateUUID(),
        voc_number: "VOC-20260716-0002",
        timestamp: "2026-07-16T04:45:00.000Z",
        user: "op_lead",
        activity: "Created",
        comment: "Late delivery complaint logged"
      },
      {
        id: generateUUID(),
        voc_number: "VOC-20260716-0002",
        timestamp: "2026-07-16T05:30:00.000Z",
        user: "op_lead",
        activity: "Validated",
        comment: "Overslept incident validated. Assigned driver_coord"
      },
      {
        id: generateUUID(),
        voc_number: "VOC-20260716-0002",
        timestamp: "2026-07-16T06:00:00.000Z",
        user: "driver_coord",
        activity: "Investigation",
        comment: "Driver warnings being drafted"
      },
      {
        id: generateUUID(),
        voc_number: "VOC-20260716-0003",
        timestamp: "2026-07-16T06:15:00.000Z",
        user: "op_lead",
        activity: "Created",
        comment: "Security guard dispute recorded"
      },
      {
        id: generateUUID(),
        voc_number: "VOC-20260716-0004",
        timestamp: "2026-07-16T08:10:00.000Z",
        user: "op_lead",
        activity: "Created",
        comment: "Detour and delay complaint registered"
      },
      {
        id: generateUUID(),
        voc_number: "VOC-20260716-0004",
        timestamp: "2026-07-16T08:45:00.000Z",
        user: "op_lead",
        activity: "Validated",
        comment: "Assigned driver_coord for Bandung route deviation review"
      },
      {
        id: generateUUID(),
        voc_number: "VOC-20260716-0005",
        timestamp: "2026-07-16T09:40:00.000Z",
        user: "op_lead",
        activity: "Created",
        comment: "Lost delivery receipt ticket opened"
      },
      {
        id: generateUUID(),
        voc_number: "VOC-20260716-0005",
        timestamp: "2026-07-16T10:10:00.000Z",
        user: "op_lead",
        activity: "Validated",
        comment: "Incident validated. Duplicate requested by driver_coord"
      },
      {
        id: generateUUID(),
        voc_number: "VOC-20260716-0005",
        timestamp: "2026-07-16T10:30:00.000Z",
        user: "driver_coord",
        activity: "Request Approval",
        comment: "Proposed corrective and preventive actions. Sent to Function Head for review."
      }
    ],
    VOC_APPROVAL: [
      {
        id: generateUUID(),
        voc_number: "VOC-20260715-0001",
        request_date: "2026-07-15T14:45:00.000Z",
        requested_by: "driver_coord",
        approval_date: "2026-07-15T15:10:00.000Z",
        approved_by: "sec_head",
        decision: "Approve",
        comment: "All measures satisfy critical delivery agreement. Excellent job."
      }
    ],
    VOC_FEEDBACK: [
      {
        id: generateUUID(),
        voc_number: "VOC-20260715-0001",
        customer_pic: "Budi Wijaya",
        rating: 5,
        comment: "Very quick resolution. Replacement arrived the same day! Thank you.",
        submitted_at: "2026-07-15T15:50:00.000Z",
        status: "SUBMITTED"
      }
    ],
    LOGIN_LOG: [
      {
        id: generateUUID(),
        timestamp: "2026-07-16T06:00:00.000Z",
        username: "admin",
        role: "Administrator",
        ip_address: "127.0.0.1",
        user_agent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        status: "SUCCESS"
      }
    ],
    SYSTEM_LOG: [
      {
        id: generateUUID(),
        timestamp: "2026-07-16T06:00:05.000Z",
        username: "admin",
        action: "INITIALIZE_SYSTEM",
        detail: "System started and loaded default configurations.",
        status: "SUCCESS",
        ip_address: "127.0.0.1",
        user_agent: "System Startup Engine"
      }
    ],
    NOTIFICATION: [
      {
        id: generateUUID(),
        timestamp: "2026-07-16T12:00:00.000Z",
        title: "Critical Escalation",
        message: "VOC-20260715-0001 has been escalated to Function Head due to 2 hours with no response.",
        type: "escalated",
        voc_number: "VOC-20260715-0001",
        roles: ["Function Head", "Administrator"],
        users: [],
        read_by: []
      },
      {
        id: generateUUID(),
        timestamp: "2026-07-16T14:30:00.000Z",
        title: "Feedback Received",
        message: "Customer feedback rating of 5/5 stars received for VOC-20260715-0001",
        type: "feedback",
        voc_number: "VOC-20260715-0001",
        roles: ["Operation Lead", "Administrator", "Function Head"],
        users: [],
        read_by: []
      },
      {
        id: generateUUID(),
        timestamp: "2026-07-16T16:00:00.000Z",
        title: "Waiting Action Alert",
        message: "VOC-20260715-0002 has transitioned to UNDER INVESTIGATION and requires Coordinator action.",
        type: "validation",
        voc_number: "VOC-20260715-0002",
        roles: ["Koordinator Area", "Administrator"],
        users: [],
        read_by: []
      }
    ],
    SETTINGS: [
      { key: "SLA_ALARM_PERCENT", value: "80", description: "Trigger warning color at 80% SLA time elapsed" },
      { key: "COMPANY_NAME", value: "DUTA MITRA SOLUSINDO", description: "Enterprise Organization Name" },
      { key: "BACKUP_SCHEDULE", value: "Daily 23:00", description: "Automated spreadsheet backup interval" }
    ],
    MASTER_VOC_SOURCE: [
      { id: "SRC-0001", name: "WhatsApp", description: "Laporan keluhan melalui pesan WhatsApp resmi", status: "ACTIVE" },
      { id: "SRC-0002", name: "Email", description: "Laporan keluhan melalui email support/care", status: "ACTIVE" },
      { id: "SRC-0003", name: "Phone", description: "Laporan keluhan melalui sambungan telepon/call center", status: "ACTIVE" },
      { id: "SRC-0004", name: "Direct", description: "Laporan keluhan secara langsung di lapangan/counter", status: "ACTIVE" },
      { id: "SRC-0005", name: "Solcen", description: "Customer Service perusahaan meneruskan ke Operational Lead", status: "ACTIVE" },
      { id: "SRC-0006", name: "Visit Customer", description: "Laporan keluhan yang dicatat saat kunjungan rutin ke customer", status: "ACTIVE" }
    ]
  };
}
