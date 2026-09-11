export interface PermissionItem {
  key: string;
  label: string;
  description: string;
}

export interface PermissionCategory {
  id: string;
  title: string;
  description: string;
  permissions: PermissionItem[];
}

export const RBAC_CATEGORIES: PermissionCategory[] = [
  {
    id: 'A',
    title: 'A. VISIBILITAS MENU',
    description: 'Mengontrol kemunculan/akses item menu di sidebar navigasi utama',
    permissions: [
      { key: 'view_dashboard', label: 'Lihat Dashboard', description: 'Akses menu Dashboard & statistik ringkas' },
      { key: 'view_voc_registry', label: 'Lihat Registri VOC', description: 'Akses daftar & tabel pencarian tiket VOC' },
      { key: 'view_reports', label: 'Lihat Laporan & Analisis', description: 'Akses menu Laporan, SLA, & Analisis' },
      { key: 'view_master_data', label: 'Lihat & Kelola Data Master', description: 'Akses menu Data Master (Cabang, Driver, Pelanggan, dll)' },
      { key: 'view_system_security', label: 'Akses Keamanan Sistem', description: 'Akses menu Keamanan Sistem & Operator' },
    ]
  },
  {
    id: 'B',
    title: 'B. AKSI TIKET VOC',
    description: 'Izin untuk membuat, mengubah, menyetujui, dan menghapus tiket VOC',
    permissions: [
      { key: 'create_voc', label: 'Buat Tiket VOC Baru', description: 'Dapat membuat registrasi VOC baru (Step 1)' },
      { key: 'view_voc_wizard_demo', label: 'Lihat Form VOC Wizard (Mode Demo)', description: 'Dapat membuka & mencoba form VOC dalam mode demo tanpa dapat menyimpan data' },
      { key: 'edit_step1', label: 'Edit Step 1 (Registrasi)', description: 'Mengubah detail data registrasi VOC' },
      { key: 'edit_step2', label: 'Edit Step 2 (Investigasi & Resolusi)', description: 'Mengisi investigasi, akar masalah & rencana tindakan' },
      { key: 'edit_step3', label: 'Edit Step 3 (Penutupan & Bimbingan)', description: 'Mengisi bimbingan driver & evaluasi penutupan' },
      { key: 'approve_reject_voc', label: 'Persetujuan / Penolakan VOC', description: 'Melakukan Approval atau Rejection terhadap tiket' },
      { key: 'delete_voc', label: 'Hapus Tiket VOC', description: 'Dapat menghapus secara permanen data tiket VOC' },
    ]
  },
  {
    id: 'C',
    title: 'C. MASTER DATA',
    description: 'Izin manipulasi tabel data acuan sistem',
    permissions: [
      { key: 'manage_master_data', label: 'Kelola & Edit Tabel Master Data', description: 'Tambah, ubah, atau hapus entitas di Master Data Center' },
    ]
  },
  {
    id: 'D',
    title: 'D. ADMINISTRASI SISTEM',
    description: 'Hak akses tingkat tinggi manajemen pengguna & pemeliharaan sistem',
    permissions: [
      { key: 'manage_operators', label: 'Kelola Akun Operator Sistem', description: 'Tambah, edit, dan atur status akun operator' },
      { key: 'manage_rbac', label: 'Kelola Hak Akses / Matriks RBAC', description: 'Mengubah matriks izin (self-referential protection)' },
      { key: 'view_audit_log', label: 'Lihat Audit Log Aktivitas Sistem', description: 'Memantau catatan log aktivitas pengguna' },
      { key: 'view_login_history', label: 'Lihat Riwayat Log Masuk', description: 'Memantau log masuk dan status autentikasi' },
      { key: 'restore_backup', label: 'Restorasi Cadangan Database', description: 'Akses fitur restorasi database dari workbook backup' },
    ]
  },
  {
    id: 'E',
    title: 'E. DATA & LAPORAN',
    description: 'Pengolahan ekspor, impor massal, dan umpan balik pelanggan',
    permissions: [
      { key: 'export_reports', label: 'Ekspor Data & Laporan (Excel/PDF)', description: 'Mendownload data tiket VOC Registry & laporan format Excel/PDF' },
      { key: 'import_voc_bulk', label: 'Impor Bulk Tiket VOC', description: 'Mengunggah dan mengimpor tiket massal dari Excel' },
      { key: 'view_customer_feedback', label: 'Lihat Ulasan Pelanggan', description: 'Melihat skor CSAT dan umpan balik pelanggan' },
    ]
  },
  {
    id: 'F',
    title: 'F. KHUSUS ADMINISTRATOR',
    description: 'Penugasan dan kontrol khusus level Administrator',
    permissions: [
      { key: 'assign_ticket_to_ol', label: 'Tugaskan Tiket ke Operation Lead', description: 'Dapat mendelegasikan penanganan tiket ke OL tertentu' },
    ]
  }
];

export const ALL_PERMISSIONS: string[] = RBAC_CATEGORIES.flatMap(cat => cat.permissions.map(p => p.key));

export function getDefaultPermissionsForRole(role?: string): string[] {
  if (role === 'Administrator') {
    return [...ALL_PERMISSIONS];
  }
  const reviewerRoles = [
    'Function Head',
    'Koordinator Area',
    'Driver Coordinator',
    'Operation Support',
    'Head Of Business Operation',
    'System Support',
    'Driver Section Head'
  ];
  if (role && reviewerRoles.includes(role)) {
    return [
      'view_dashboard',
      'view_voc_registry',
      'view_reports',
      'edit_step1',
      'edit_step2',
      'edit_step3',
      'approve_reject_voc',
      'view_customer_feedback',
      'export_reports'
    ];
  }
  if (role === 'Operation Lead') {
    return [
      'view_dashboard',
      'view_voc_registry',
      'view_reports',
      'create_voc',
      'edit_step1',
      'edit_step2',
      'edit_step3',
      'export_reports'
    ];
  }
  return ['view_dashboard', 'view_voc_registry', 'view_reports', 'export_reports'];
}

export function hasPermission(
  user: { role?: string; permissions?: string[] } | null | undefined,
  permissionKey: string
): boolean {
  if (!user) return false;

  const role = user.role || '';
  if (role === 'Administrator' || role === 'Admin' || role === 'SUPERADMIN') {
    return true;
  }

  const userPerms = Array.isArray(user.permissions) && user.permissions.length > 0
    ? user.permissions
    : getDefaultPermissionsForRole(role);

  if (userPerms.includes(permissionKey)) return true;

  // Legacy alias fallback
  const legacyMap: Record<string, string[]> = {
    'view_dashboard': ['View Dashboard'],
    'create_voc': ['Create VOC'],
    'edit_step1': ['Edit Wizard Step 1'],
    'edit_step2': ['Edit Wizard Step 2'],
    'edit_step3': ['Edit Wizard Step 3'],
    'approve_reject_voc': ['Approve VOC'],
    'manage_operators': ['Manage Users'],
    'manage_rbac': ['Manage Users'],
    'view_audit_log': ['View Logs'],
    'view_login_history': ['View Logs'],
    'export_reports': ['Export Reports']
  };

  const aliases = legacyMap[permissionKey] || [];
  return aliases.some(alias => userPerms.includes(alias));
}
