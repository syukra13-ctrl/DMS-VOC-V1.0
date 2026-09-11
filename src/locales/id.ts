// Translation Dictionary for Duta Mitra Solusindo VOC System - Mixed Language Schema
export const t = {
  app: {
    title: "DUTA MITRA SOLUSINDO",
    subtitle: "Voice of Customer Management Console",
    enterprisePortal: "Enterprise Portal",
    carePortal: "Care Portal Duta Mitra Solusindo",
    securingEnv: "Securing system and authenticating session...",
    quickAccess: "Role Quick Access (RBAC):",
    verifying: "Verifying Credentials...",
    signIn: "Sign In to Portal",
    usernameLabel: "Username",
    passwordLabel: "Password",
    sessionExpired: "Your session has expired or is invalid. Please login again.",
  },
  menus: {
    dashboard: "Dashboard",
    masterData: "Master Data",
    registry: "VOC Registry",
    reports: "Reports",
    feedback: "Customer Feedback",
    security: "System Security",
    settings: "Settings",
    profile: "Profile",
    logout: "Logout",
  },
  buttons: {
    create: "Create",
    save: "Save",
    update: "Update",
    delete: "Delete",
    edit: "Edit",
    view: "View",
    search: "Search",
    filter: "Filter",
    reset: "Reset",
    cancel: "Cancel",
    submit: "Submit",
    close: "Close",
    back: "Back",
    next: "Next",
    previous: "Previous",
    refresh: "Refresh",
    download: "Download",
    upload: "Upload",
    import: "Import",
    export: "Export",
    approve: "Approve",
    reject: "Reject",
    return: "Return",
  },
  form: {
    driver_name: "Nama Lengkap Pengemudi",
    driver_id: "ID Pengemudi",
    customer: "Nama Customer",
    customer_pic: "PIC Customer",
    branch: "Cabang",
    source: "Sumber VOC",
    category: "Kategori Keluhan",
    priority: "Tingkat Prioritas",
    complaint_detail: "Detail VOC",
    received_date: "Tanggal Diterima",
    estimated_due_date: "Tenggat Waktu Penyelesaian",
    operation_lead: "Nama Operation Lead",
    root_cause_category: "Kategori Akar Masalah",
    investigation_notes: "Catatan Investigasi",
    corrective_action: "Tindakan Korektif",
    preventive_action: "Tindakan Preventif",
    solution: "Solusi",
    progress_notes: "Catatan Progress",
    attachment_url: "Lampiran Bukti",
    attendance_doc_url: "Dokumen Absen Driver",
    minutes_doc_url: "Dokumen Notulensi Driver",
    closing_notes: "Catatan Penutupan",
    rating: "Penilaian Pelanggan",
    feedback_comment: "Komentar Pelanggan",
    
    // Camelcase backups for backward compatibility
    vocNumber: "Nomor VOC",
    vocSource: "Sumber VOC",
    vocCategory: "Kategori Keluhan",
    vendor: "Vendor",
    driver: "Nama Lengkap Pengemudi",
    smart: "Nilai SMART",
    rootCause: "Kategori Akar Masalah",
    description: "Detail VOC",
    createdDate: "Tanggal Diterima",
    updatedDate: "Tanggal Diperbarui",
    completedDate: "Tenggat Waktu Penyelesaian",
    reviewDate: "Tanggal Tinjauan Operasional",
    status: "Status",
    attachment: "Lampiran Bukti",
    comment: "Komentar Pelanggan",
    followUp: "Tindakan Korektif",
    resolution: "Solusi",
    responseTime: "Waktu Respons",
    resolutionTime: "Waktu Penyelesaian",
  },
  status: {
    open: "Open",
    inProgress: "In Progress",
    waitingApproval: "Waiting Approval",
    approved: "Approved",
    rejected: "Rejected",
    closed: "Closed",
    cancelled: "Cancelled",
    overSla: "Over SLA",
    completed: "Completed",
  },
  priority: {
    critical: "Critical",
    high: "High",
    medium: "Medium",
    low: "Low",
  },
  table: {
    showing: "Showing",
    rows: "Rows",
    page: "Page",
    previous: "Previous",
    next: "Next",
    noData: "No Data Available",
    loading: "Loading Data...",
    searchPlaceholder: "Search...",
  },
  placeholders: {
    searchVocNumber: "Search VOC Number...",
    selectBranch: "Select Branch",
    selectCustomer: "Select Customer",
    selectDriver: "Select Driver",
    selectStatus: "Select Status",
    selectDate: "Select Date",
    writeDescription: "Enter description...",
    chooseFile: "Choose file...",
  },
  messages: {
    savedSuccessfully: "Data saved successfully.",
    updatedSuccessfully: "Data updated successfully.",
    deletedSuccessfully: "Data deleted successfully.",
    vocCreatedSuccessfully: "VOC created successfully.",
    vocUpdatedSuccessfully: "VOC updated successfully.",
    requiredField: "This field is required.",
    dataNotFound: "Data not found.",
    serverError: "Server error occurred.",
    connectionFailed: "Failed to connect to server.",
    invalidInput: "Invalid data input.",
  }
};

// Map status from Database model value to English label (App Shell remains in English)
export const translateStatus = (dbStatus: string): string => {
  if (!dbStatus) return "";
  const upper = dbStatus.toUpperCase();
  switch (upper) {
    case "OPEN":
    case "NEW":
      return "Open";
    case "ON PROGRESS":
    case "ON_PROGRESS":
    case "UNDER INVESTIGATION":
    case "ACTION IN PROGRESS":
    case "RETURNED":
      return "On Progress";
    case "COMPLETE":
      return "Complete";
    case "REVIEW":
    case "NEED REVIEW":
    case "NEED_REVIEW":
    case "PENDING REVIEW":
    case "PENDING_REVIEW":
    case "WAITING APPROVAL":
    case "WAITING_APPROVAL":
      return "Review";
    case "DONE":
    case "CLOSED":
    case "APPROVED":
      return "Done";
    default:
      return dbStatus;
  }
};

// Map priority from Database model value to English label (App Shell remains in English)
export const translatePriority = (dbPriority: string): string => {
  if (!dbPriority) return "";
  const upper = dbPriority.toUpperCase();
  switch (upper) {
    case "CRITICAL":
    case "HIGH":
      return "High";
    case "MEDIUM":
    case "LOW":
      return "Low";
    default:
      return dbPriority;
  }
};

// Helper to safely parse string/Date into a UTC Date object for timezone conversion
function parseToUTCDate(dateInput: string | Date): Date {
  if (dateInput instanceof Date) return dateInput;
  let str = String(dateInput).trim();
  if (!str) return new Date(NaN);

  // Date only (YYYY-MM-DD) -> assume UTC midnight
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return new Date(`${str}T00:00:00Z`);
  }

  // ISO or space separated datetime without timezone offset
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(str)) {
    let iso = str.replace(' ', 'T');
    if (!iso.endsWith('Z') && !/[+-]\d{2}:\d{2}$/.test(iso)) {
      iso += 'Z';
    }
    return new Date(iso);
  }

  return new Date(str);
}

// Format Date & Time in Asia/Jakarta (WIB, UTC+7) timezone as DD/MM/YYYY HH:mm (24h)
export const formatDateTimeWIB = (
  dateInput: string | Date | null | undefined,
  fallback = "—"
): string => {
  if (!dateInput) return fallback;
  try {
    const d = parseToUTCDate(dateInput);
    if (isNaN(d.getTime())) return String(dateInput);

    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    });

    const parts = formatter.formatToParts(d);
    let day = "", month = "", year = "", hour = "", minute = "";
    for (const part of parts) {
      if (part.type === "day") day = part.value;
      if (part.type === "month") month = part.value;
      if (part.type === "year") year = part.value;
      if (part.type === "hour") hour = part.value;
      if (part.type === "minute") minute = part.value;
    }

    if (!day || !month || !year) return String(dateInput);
    if (hour === "24") hour = "00";
    return `${day}/${month}/${year} ${hour}:${minute}`;
  } catch {
    return fallback;
  }
};

// Format Time only in Asia/Jakarta (WIB, UTC+7) timezone as HH:mm (24h)
export const formatTimeWIB = (
  dateInput: string | Date | null | undefined,
  fallback = "—"
): string => {
  if (!dateInput) return fallback;
  try {
    const d = parseToUTCDate(dateInput);
    if (isNaN(d.getTime())) return String(dateInput);

    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    });

    const parts = formatter.formatToParts(d);
    let hour = "", minute = "";
    for (const part of parts) {
      if (part.type === "hour") hour = part.value;
      if (part.type === "minute") minute = part.value;
    }

    if (!hour || !minute) return String(dateInput);
    if (hour === "24") hour = "00";
    return `${hour}:${minute}`;
  } catch {
    return fallback;
  }
};

// Format Date only in Asia/Jakarta (WIB, UTC+7) timezone as DD/MM/YYYY
export const formatDateWIB = (
  dateInput: string | Date | null | undefined,
  fallback = "—"
): string => {
  if (!dateInput) return fallback;
  try {
    const d = parseToUTCDate(dateInput);
    if (isNaN(d.getTime())) return String(dateInput);

    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    });

    const parts = formatter.formatToParts(d);
    let day = "", month = "", year = "";
    for (const part of parts) {
      if (part.type === "day") day = part.value;
      if (part.type === "month") month = part.value;
      if (part.type === "year") year = part.value;
    }

    if (!day || !month || !year) return String(dateInput);
    return `${day}/${month}/${year}`;
  } catch {
    return fallback;
  }
};

// Backwards-compatible formatDate helper delegating to WIB functions
export const formatDate = (
  dateInput: string | Date | null | undefined,
  includeTime = false,
  fallback = "—"
): string => {
  if (includeTime) {
    return formatDateTimeWIB(dateInput, fallback);
  }
  return formatDateWIB(dateInput, fallback);
};

// Format Number with standard thousand separator
export const formatNumber = (num: number | null | undefined, decimals = 0): string => {
  if (num === null || num === undefined) return "0";
  try {
    return num.toLocaleString("en-US", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  } catch (err) {
    return String(num);
  }
};

// Format Currency to Indonesian Rupiah (Rp) as requested or general format
export const formatCurrency = (num: number | null | undefined): string => {
  if (num === null || num === undefined) return "Rp 0";
  try {
    return "Rp " + formatNumber(num);
  } catch (err) {
    return "Rp " + String(num);
  }
};
