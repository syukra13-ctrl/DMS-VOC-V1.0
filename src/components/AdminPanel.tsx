import React, { useState, useEffect } from 'react';
import {
  Users, Key, Shield, ShieldCheck, Trash2, Edit, Plus, X, Search, Clock,
  Terminal, ShieldAlert, Check, RefreshCw, FileSpreadsheet, Lock, RotateCcw,
  Download, Upload, AlertCircle, CheckCircle2, HelpCircle, Info, Database
} from 'lucide-react';
import ExcelJS from 'exceljs';
import { User, AuditLog, LoginLog } from '../types.js';
import { SkeletonLoader } from './SkeletonLoader.js';
import { RBAC_CATEGORIES, getDefaultPermissionsForRole, hasPermission } from '../utils/rbac.js';
import DatabaseManagement from './DatabaseManagement.js';

interface ParsedUserRow {
  rowNumber: number;
  employee_id: string;
  username: string;
  full_name: string;
  password: string;
  role: string;
  branch: string;
  area: string;
  department: string;
  status: string;
  isValid: boolean;
  errors: string[];
}

const VALID_ROLES = [
  'Administrator',
  'Function Head',
  'Koordinator Area',
  'Operation Lead',
  'Operation Support',
  'Head Of Business Operation',
  'System Support',
  'Driver Section Head'
];

interface AdminPanelProps {
  user: User;
  onShowToast: (msg: string, type: 'success' | 'error') => void;
}

export default function AdminPanel({ user, onShowToast }: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<'users' | 'sys_logs' | 'login_logs' | 'database'>('users');
  const [usersList, setUsersList] = useState<User[]>([]);
  const [systemLogs, setSystemLogs] = useState<AuditLog[]>([]);
  const [loginLogs, setLoginLogs] = useState<LoginLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchVal, setSearchVal] = useState('');

  // Import modal states
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [parsedImportRows, setParsedImportRows] = useState<ParsedUserRow[]>([]);
  const [isImporting, setIsImporting] = useState(false);

  const canManageRBAC = hasPermission(user, 'manage_rbac') || hasPermission(user, 'manage_operators');

  // Debounce search input
  useEffect(() => {
    const handler = setTimeout(() => {
      setSearchQuery(searchVal);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchVal]);

  // User form modal states
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [editingUsername, setEditingUsername] = useState<string | null>(null);
  const [deletingUser, setDeletingUser] = useState<string | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);
  const [userFormData, setUserFormData] = useState<any>({
    employee_id: '',
    username: '',
    full_name: '',
    password: '',
    role: 'Operation Lead',
    branch: 'Jakarta',
    area: 'Central',
    department: 'Customer Care',
    status: 'ACTIVE',
    permissions: getDefaultPermissionsForRole('Operation Lead')
  });

  // Fetch all users
  const fetchUsers = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/sheets/MASTER_USER');
      if (res.ok) {
        const json = await res.json();
        setUsersList(json.success ? json.data : json);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch logs
  const fetchLogs = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/logs');
      if (res.ok) {
        const json = await res.json();
        const data = json.success ? json.data : json;
        setSystemLogs(data.systemLogs || []);
        setLoginLogs(data.loginLogs || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'users') {
      fetchUsers();
    } else {
      fetchLogs();
    }
  }, [activeTab]);

  // Handle Save User
  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userFormData.username || !userFormData.role) {
      onShowToast('Nama pengguna dan peran sistem wajib diisi!', 'error');
      return;
    }

    // Check if editing self and unchecking manage_rbac
    const isSelfEdit = (user.username === userFormData.username) || (editingUsername && user.username === editingUsername);
    const hasManageRbac = Array.isArray(userFormData.permissions) && userFormData.permissions.includes('manage_rbac');

    if (isSelfEdit && !hasManageRbac) {
      const confirmSelfLock = window.confirm('Anda akan kehilangan akses ke halaman ini setelah disimpan, lanjutkan?');
      if (!confirmSelfLock) {
        return;
      }
    }

    try {
      const endpoint = editingUsername ? `/api/admin/users/${editingUsername}` : '/api/admin/users';
      const method = editingUsername ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userFormData)
      });

      if (res.ok) {
        const targetName = userFormData.full_name || userFormData.username;
        onShowToast(`Hak akses ${targetName} berhasil diperbarui`, 'success');
        setIsUserModalOpen(false);
        setEditingUsername(null);
        fetchUsers();
      } else {
        const err = await res.json();
        onShowToast(err.message || 'Gagal menyimpan data operator', 'error');
      }
    } catch (err) {
      onShowToast('Kesalahan koneksi jaringan', 'error');
    }
  };

  // Delete User account
  const handleDeleteUser = (targetUsername: string) => {
    if (targetUsername === 'admin') {
      onShowToast('Akun root admin utama tidak dapat dihapus.', 'error');
      return;
    }
    setDeletingUser(targetUsername);
  };

  const executeDeleteUser = async () => {
    if (!deletingUser) return;
    setIsDeletingUser(true);
    const targetUsername = deletingUser;

    try {
      const res = await fetch(`/api/admin/users/${targetUsername}`, { method: 'DELETE' });
      if (res.ok) {
        onShowToast('Akun operator berhasil dihapus secara permanen.', 'success');
        setDeletingUser(null);
        fetchUsers();
      } else {
        const errJson = await res.json().catch(() => ({}));
        onShowToast(errJson.message || 'Gagal menghapus akun operator', 'error');
      }
    } catch (err) {
      onShowToast('Kesalahan koneksi jaringan', 'error');
    } finally {
      setIsDeletingUser(false);
    }
  };

  // Role change handler in user modal
  const handleRoleChange = (newRole: string) => {
    const defaultPerms = getDefaultPermissionsForRole(newRole);
    setUserFormData({
      ...userFormData,
      role: newRole,
      permissions: defaultPerms
    });
  };

  // Toggle single permission key
  const handleTogglePermission = (permKey: string) => {
    if (!canManageRBAC) return;
    const current = userFormData.permissions || [];
    let updated: string[];
    if (current.includes(permKey)) {
      updated = current.filter((p: string) => p !== permKey);
    } else {
      updated = [...current, permKey];
    }
    setUserFormData({ ...userFormData, permissions: updated });
  };

  // Toggle category permissions (Select All / Deselect All)
  const handleToggleCategory = (categoryKeys: string[]) => {
    if (!canManageRBAC) return;
    const current = userFormData.permissions || [];
    const allInCatSelected = categoryKeys.every(k => current.includes(k));
    let updated: string[];
    if (allInCatSelected) {
      updated = current.filter((p: string) => !categoryKeys.includes(p));
    } else {
      const set = new Set([...current, ...categoryKeys]);
      updated = Array.from(set);
    }
    setUserFormData({ ...userFormData, permissions: updated });
  };

  // Reset to default permissions for current role
  const handleApplyDefaultRolePermissions = () => {
    if (!canManageRBAC) return;
    const defaultPerms = getDefaultPermissionsForRole(userFormData.role);
    setUserFormData({ ...userFormData, permissions: defaultPerms });
    onShowToast(`Hak akses dikembalikan ke preset default role: ${userFormData.role}`, 'success');
  };

  // Export Master User to Excel
  const handleExportUsers = async () => {
    if (usersList.length === 0) {
      onShowToast('Tidak ada data operator untuk diekspor', 'error');
      return;
    }

    try {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Master User');
      worksheet.views = [{ showGridLines: true }];

      worksheet.columns = [
        { header: 'Employee ID', key: 'employee_id', width: 18 },
        { header: 'Username', key: 'username', width: 22 },
        { header: 'Nama Lengkap', key: 'full_name', width: 30 },
        { header: 'Role / Peran', key: 'role', width: 30 },
        { header: 'Cabang', key: 'branch', width: 18 },
        { header: 'Area', key: 'area', width: 16 },
        { header: 'Departemen', key: 'department', width: 24 },
        { header: 'Status Account', key: 'status', width: 16 }
      ];

      usersList.forEach(u => {
        worksheet.addRow({
          employee_id: u.employee_id || '',
          username: u.username || '',
          full_name: u.full_name || u.username || '',
          role: u.role || '',
          branch: u.branch || '',
          area: u.area || '',
          department: u.department || '',
          status: u.status || 'ACTIVE'
        });
      });

      // Style Header Row
      const headerRow = worksheet.getRow(1);
      headerRow.height = 26;
      worksheet.columns.forEach((col, idx) => {
        const cell = headerRow.getCell(idx + 1);
        cell.font = { bold: true, color: { argb: 'FFFFFF' }, name: 'Inter', size: 10 };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: '1E293B' } // Dark Slate
        };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        cell.border = {
          top: { style: 'thin', color: { argb: 'CBD5E1' } },
          left: { style: 'thin', color: { argb: 'CBD5E1' } },
          bottom: { style: 'medium', color: { argb: '0F172A' } },
          right: { style: 'thin', color: { argb: 'CBD5E1' } }
        };
      });

      // Style Data Rows
      worksheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;
        row.height = 20;
        row.eachCell((cell) => {
          cell.font = { name: 'Inter', size: 9 };
          cell.alignment = { vertical: 'middle' };
          cell.border = {
            top: { style: 'thin', color: { argb: 'E2E8F0' } },
            left: { style: 'thin', color: { argb: 'E2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'E2E8F0' } },
            right: { style: 'thin', color: { argb: 'E2E8F0' } }
          };
        });
      });

      const pad = (n: number) => String(n).padStart(2, '0');
      const now = new Date();
      const timestamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Master_User_${timestamp}.xlsx`;
      a.click();
      window.URL.revokeObjectURL(url);

      onShowToast('Data Master User berhasil diekspor ke Excel', 'success');
    } catch (err: any) {
      console.error(err);
      onShowToast('Gagal mengekspor data user', 'error');
    }
  };

  // Download Template Excel for Import
  const handleDownloadTemplate = async () => {
    try {
      const workbook = new ExcelJS.Workbook();
      
      // Sheet 1: Template Master User
      const sheet1 = workbook.addWorksheet('Template Master User');
      sheet1.views = [{ showGridLines: true }];

      sheet1.columns = [
        { header: 'Employee ID (opsional)', key: 'employee_id', width: 22 },
        { header: 'Username *', key: 'username', width: 20 },
        { header: 'Nama Lengkap *', key: 'full_name', width: 28 },
        { header: 'Password Sementara *', key: 'password', width: 22 },
        { header: 'Role *', key: 'role', width: 28 },
        { header: 'Cabang *', key: 'branch', width: 18 },
        { header: 'Area *', key: 'area', width: 16 },
        { header: 'Departemen *', key: 'department', width: 22 },
        { header: 'Status *', key: 'status', width: 16 }
      ];

      // Add example row 2
      sheet1.addRow({
        employee_id: 'EMP-001',
        username: 'budi_santoso',
        full_name: 'Budi Santoso',
        password: 'Password123!',
        role: 'Operation Lead',
        branch: 'Jakarta',
        area: 'Central',
        department: 'Customer Care',
        status: 'ACTIVE'
      });

      // Style Header Row
      const headerRow = sheet1.getRow(1);
      headerRow.height = 28;
      sheet1.columns.forEach((col, idx) => {
        const cell = headerRow.getCell(idx + 1);
        cell.font = { bold: true, color: { argb: 'FFFFFF' }, name: 'Inter', size: 10 };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: '2563EB' } // Primary Blue
        };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        cell.border = {
          top: { style: 'thin', color: { argb: '93C5FD' } },
          left: { style: 'thin', color: { argb: '93C5FD' } },
          bottom: { style: 'medium', color: { argb: '1E40AF' } },
          right: { style: 'thin', color: { argb: '93C5FD' } }
        };
      });

      // Sheet 2: Petunjuk & Referensi
      const sheet2 = workbook.addWorksheet('Petunjuk');
      sheet2.views = [{ showGridLines: true }];

      sheet2.columns = [
        { header: 'Nama Kolom', key: 'col_name', width: 24 },
        { header: 'Status Wajib', key: 'col_req', width: 16 },
        { header: 'Aturan & Daftar Nilai Valid', key: 'col_desc', width: 65 }
      ];

      sheet2.addRow({ col_name: 'Employee ID', col_req: 'Opsional', col_desc: 'ID Pegawai. Jika dikosongkan, sistem akan meng-generate ID otomatis.' });
      sheet2.addRow({ col_name: 'Username', col_req: 'Wajib (*)', col_desc: 'ID login unik tanpa spasi. Harus unik di database.' });
      sheet2.addRow({ col_name: 'Nama Lengkap', col_req: 'Wajib (*)', col_desc: 'Nama lengkap operator.' });
      sheet2.addRow({ col_name: 'Password Sementara', col_req: 'Wajib (*)', col_desc: 'Minimal 8 karakter. Otomatis di-encrypt (bcrypt hash).' });
      sheet2.addRow({ col_name: 'Role', col_req: 'Wajib (*)', col_desc: 'Pilihan valid: Administrator, Function Head, Koordinator Area, Operation Lead, Operation Support, Head Of Business Operation, System Support, Driver Section Head' });
      sheet2.addRow({ col_name: 'Cabang', col_req: 'Wajib (*)', col_desc: 'Nama cabang operasional (contoh: Jakarta, Bandung, Surabaya).' });
      sheet2.addRow({ col_name: 'Area', col_req: 'Wajib (*)', col_desc: 'Area operasional (contoh: Central, Timur, Barat, Utara).' });
      sheet2.addRow({ col_name: 'Departemen', col_req: 'Wajib (*)', col_desc: 'Nama departemen (contoh: Customer Care, Operations).' });
      sheet2.addRow({ col_name: 'Status', col_req: 'Wajib (*)', col_desc: 'Status akun operator. Pilihan valid: ACTIVE atau INACTIVE (default: ACTIVE).' });

      const sheet2HeaderRow = sheet2.getRow(1);
      sheet2HeaderRow.height = 26;
      sheet2.columns.forEach((col, idx) => {
        const cell = sheet2HeaderRow.getCell(idx + 1);
        cell.font = { bold: true, color: { argb: 'FFFFFF' }, name: 'Inter', size: 10 };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: '475569' }
        };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Template_Import_Master_User.xlsx';
      a.click();
      window.URL.revokeObjectURL(url);

      onShowToast('Template Import Master User berhasil diunduh', 'success');
    } catch (err: any) {
      console.error(err);
      onShowToast('Gagal mengunduh template import', 'error');
    }
  };

  // Parse Excel file for Import Preview
  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const arrayBuffer = await file.arrayBuffer();
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(arrayBuffer);

      const worksheet = workbook.worksheets[0];
      if (!worksheet) {
        onShowToast('Sheet tidak ditemukan dalam file Excel', 'error');
        return;
      }

      const existingUsernames = new Set(usersList.map(u => String(u.username || '').toLowerCase().trim()));
      const seenUsernamesInFile = new Set<string>();
      const rows: ParsedUserRow[] = [];

      worksheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return; // Skip header

        const getValue = (colIdx: number): string => {
          const cell = row.getCell(colIdx);
          if (cell.value && typeof cell.value === 'object' && 'text' in cell.value) {
            return String((cell.value as any).text || '').trim();
          }
          return cell.value !== undefined && cell.value !== null ? String(cell.value).trim() : '';
        };

        const employee_id = getValue(1);
        const username = getValue(2);
        const full_name = getValue(3);
        const password = getValue(4);
        const role = getValue(5);
        const branch = getValue(6) || 'Jakarta';
        const area = getValue(7) || 'Central';
        const department = getValue(8) || 'Operations';
        const rawStatus = getValue(9) || 'ACTIVE';
        const status = rawStatus.toUpperCase();

        // Skip empty rows
        if (!username && !full_name && !password && !role) return;

        const errors: string[] = [];

        // Validation logic
        if (!username) {
          errors.push('Username wajib diisi');
        } else {
          const lowerU = username.toLowerCase();
          if (existingUsernames.has(lowerU)) {
            errors.push(`Username "${username}" sudah terdaftar di database`);
          }
          if (seenUsernamesInFile.has(lowerU)) {
            errors.push(`Username "${username}" duplikat dalam file Excel ini`);
          }
          seenUsernamesInFile.add(lowerU);
        }

        if (!full_name) {
          errors.push('Nama Lengkap wajib diisi');
        }

        if (!password) {
          errors.push('Password Sementara wajib diisi');
        } else if (password.length < 8) {
          errors.push('Password minimal 8 karakter');
        }

        if (!role) {
          errors.push('Role wajib diisi');
        } else if (!VALID_ROLES.includes(role)) {
          errors.push(`Role "${role}" tidak valid`);
        }

        if (status && !['ACTIVE', 'INACTIVE'].includes(status)) {
          errors.push(`Status "${status}" tidak valid (gunakan ACTIVE/INACTIVE)`);
        }

        rows.push({
          rowNumber,
          employee_id,
          username,
          full_name,
          password,
          role,
          branch,
          area,
          department,
          status: status || 'ACTIVE',
          isValid: errors.length === 0,
          errors
        });
      });

      if (rows.length === 0) {
        onShowToast('Tidak ada data baris yang ditemukan dalam file Excel', 'error');
        return;
      }

      setParsedImportRows(rows);
      setIsImportModalOpen(true);
    } catch (err: any) {
      console.error(err);
      onShowToast('Gagal membaca file Excel. Pastikan format file .xlsx valid', 'error');
    }
  };

  // Submit valid rows to backend bulk-import endpoint
  const handleConfirmBulkImport = async () => {
    const validRows = parsedImportRows.filter(r => r.isValid);
    if (validRows.length === 0) {
      onShowToast('Tidak ada baris valid untuk diimpor', 'error');
      return;
    }

    setIsImporting(true);
    try {
      const res = await fetch('/api/admin/users/bulk-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          users: validRows.map(r => ({
            employee_id: r.employee_id,
            username: r.username,
            full_name: r.full_name,
            password: r.password,
            role: r.role,
            branch: r.branch,
            area: r.area,
            department: r.department,
            status: r.status
          }))
        })
      });

      const json = await res.json();
      if (res.ok && json.success) {
        onShowToast(`Berhasil mengimpor ${json.data?.created_count || validRows.length} user baru!`, 'success');
        setIsImportModalOpen(false);
        setParsedImportRows([]);
        fetchUsers();
      } else {
        onShowToast(json.message || 'Gagal melakukan import user', 'error');
      }
    } catch (err: any) {
      console.error(err);
      onShowToast('Kesalahan koneksi saat mengimpor data user', 'error');
    } finally {
      setIsImporting(false);
    }
  };

  // Filter logs or users based on query
  const getFilteredData = () => {
    const q = (searchQuery || '').toLowerCase();
    if (activeTab === 'users') {
      return usersList.filter(u =>
        (u.username || '').toLowerCase().includes(q) ||
        (u.full_name || '').toLowerCase().includes(q) ||
        (u.role || '').toLowerCase().includes(q) ||
        (u.employee_id || '').toLowerCase().includes(q)
      );
    } else if (activeTab === 'sys_logs') {
      return systemLogs.filter(l =>
        (l.username || l.operator || '').toLowerCase().includes(q) ||
        (l.action || l.operation || '').toLowerCase().includes(q) ||
        (l.moduleName || l.module || '').toLowerCase().includes(q) ||
        (l.detail || l.details || '').toLowerCase().includes(q)
      );
    } else {
      return loginLogs.filter(l =>
        (l.username || '').toLowerCase().includes(q) ||
        (l.status || '').toLowerCase().includes(q) ||
        (l.ip_address || '').toLowerCase().includes(q)
      );
    }
  };

  const filteredData = getFilteredData();

  return (
    <div className="space-y-3 font-sans no-print">
      {/* Unified Security & Operator Toolbar */}
      <div className="flex flex-col gap-2.5 bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200/80 shadow-xs font-sans text-xs">
        {/* Row 1: Tab Switcher di Kiri & Action Buttons di Kanan (Sejajar Sempurna 1 Baris) */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          {/* Sisi Kiri: Tab Switcher */}
          <div className="flex bg-slate-100 p-1 rounded-xl gap-1 flex-wrap sm:flex-nowrap">
            <button
              type="button"
              onClick={() => setActiveTab('users')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'users' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Operator System</span>
              <span className="px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-600 text-[10px] font-mono">
                {usersList.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sys_logs')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'sys_logs' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>Audit Log Sistem</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('login_logs')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'login_logs' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Riwayat Log Masuk</span>
            </button>
            {hasPermission(user, 'restore_backup') && (
              <button
                type="button"
                onClick={() => setActiveTab('database')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'database' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <Database className="w-3.5 h-3.5" />
                <span>Backup & Restore DB</span>
              </button>
            )}
          </div>

          {/* Sisi Kanan: Action Buttons (Saat tab Operator aktif) */}
          {activeTab === 'users' && canManageRBAC && (
            <div className="flex items-center gap-2 shrink-0">
              {/* Segmented Utility Buttons: Template, Import, Export */}
              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white shadow-2xs overflow-hidden divide-x divide-slate-200">
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="px-2.5 py-1.5 hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-semibold"
                  title="Download template Excel untuk Import User"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500" />
                  <span className="hidden sm:inline">Template</span>
                </button>

                <label className="px-2.5 py-1.5 hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-semibold">
                  <Upload className="w-3.5 h-3.5 text-slate-500" />
                  <span className="hidden sm:inline">Import</span>
                  <input
                    type="file"
                    accept=".xlsx, .xls"
                    onChange={handleFileImport}
                    className="hidden"
                    value=""
                  />
                </label>

                <button
                  type="button"
                  onClick={handleExportUsers}
                  className="px-2.5 py-1.5 hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-semibold"
                  title="Export data Master User ke file Excel"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-slate-500" />
                  <span className="hidden sm:inline">Export</span>
                </button>
              </div>

              {/* Primary Action Button */}
              <button
                type="button"
                onClick={() => {
                  setEditingUsername(null);
                  const defaultPerms = getDefaultPermissionsForRole('Operation Lead');
                  setUserFormData({
                    employee_id: `EMP-${String(usersList.length + 1).padStart(3, '0')}`,
                    username: '',
                    full_name: '',
                    password: '',
                    role: 'Operation Lead',
                    branch: 'Jakarta',
                    area: 'Central',
                    department: 'Customer Care',
                    status: 'ACTIVE',
                    permissions: defaultPerms
                  });
                  setIsUserModalOpen(true);
                }}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs shadow-emerald-600/20 shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Operator</span>
              </button>
            </div>
          )}
        </div>

        {/* Row 2: Search Bar di Bawah */}
        {activeTab !== 'database' && (
          <div className="relative w-full">
            <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-slate-400">
              <Search className="w-3.5 h-3.5 text-slate-400/80" />
            </div>
            <input
              type="text"
              placeholder={activeTab === 'users' ? 'Cari berdasarkan nama, username, NIK, atau role operator...' : 'Cari catatan riwayat audit / login log...'}
              value={searchVal}
              onChange={e => setSearchVal(e.target.value)}
              className="w-full pl-9 pr-8 py-1.5 bg-slate-50/70 hover:bg-slate-50 focus:bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-xs font-normal focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-all text-slate-800 placeholder:text-slate-400 shadow-2xs"
            />
            {searchVal && (
              <button
                type="button"
                onClick={() => setSearchVal('')}
                className="absolute inset-y-0 right-2.5 flex items-center text-[10px] font-semibold text-slate-400 hover:text-slate-600 transition-colors"
              >
                Clear
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Grid Content Table */}
      {activeTab !== 'database' && (
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-6">
            <SkeletonLoader type="table" />
          </div>
        ) : filteredData.length === 0 ? (
          <div className="py-24 text-center text-slate-400 gap-2">
            <ShieldAlert className="w-8 h-8 mx-auto text-amber-500 animate-bounce" />
            <span className="text-xs font-semibold block">Operator atau log yang cocok tidak ditemukan.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            {/* 1. OPERATORS TAB TABLE */}
            {activeTab === 'users' && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold tracking-wider uppercase text-[11px] select-none">
                    <th className="px-5 py-3">ID Karyawan</th>
                    <th className="px-4 py-3">Nama Pengguna & Lengkap</th>
                    <th className="px-4 py-3">Cakupan Organisasi</th>
                    <th className="px-4 py-3 text-center">Peran Sistem</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-5 py-3 text-center">Tindakan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-600">
                  {filteredData.map((u: any) => (
                    <tr key={u.username} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-5 py-4 font-bold font-mono text-slate-700">{u.employee_id}</td>
                      <td className="px-4 py-4">
                        <div className="font-bold text-slate-800">{u.full_name || u.username}</div>
                        <div className="text-[10px] text-slate-400 font-mono">@{u.username}</div>
                      </td>
                      <td className="px-4 py-4 text-slate-500 leading-relaxed">
                        Dept: {u.department}
                        <span className="block text-[10px] text-slate-400">Cabang: {u.branch} ({u.area === 'Western' ? 'Barat' : u.area === 'Eastern' ? 'Timur' : u.area || 'Central'})</span>
                      </td>
                      <td className="px-4 py-4 text-center">
                        <span className="px-2.5 py-0.5 bg-blue-50 text-blue-600 border border-blue-100 rounded-full font-bold text-[10px]">
                          {u.role}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-center">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          u.status === 'ACTIVE' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                        }`}>
                          {u.status === 'ACTIVE' ? 'AKTIF' : 'TERBLOKIR'}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-center whitespace-nowrap">
                        <div className="flex justify-center gap-1">
                          <button
                            onClick={() => {
                              setEditingUsername(u.username);
                              const normalizedArea = u.area === 'Western' ? 'Barat' : u.area === 'Eastern' ? 'Timur' : (u.area || 'Central');
                              const loadedPerms = (Array.isArray(u.permissions) && u.permissions.length > 0)
                                ? u.permissions
                                : getDefaultPermissionsForRole(u.role);
                              setUserFormData({ ...u, area: normalizedArea, full_name: u.full_name || u.username, password: '', permissions: loadedPerms });
                              setIsUserModalOpen(true);
                            }}
                            className="p-1.5 text-slate-400 hover:text-blue-500 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Detail & Hak Akses Operator"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          {u.username !== 'admin' && canManageRBAC && (
                            <button
                              onClick={() => handleDeleteUser(u.username)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title="Hapus akun"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {/* 2. SYSTEM AUDIT LOGS TABLE */}
            {activeTab === 'sys_logs' && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold tracking-wider uppercase text-[11px] select-none">
                    <th className="px-5 py-3">Waktu</th>
                    <th className="px-4 py-3">Operator</th>
                    <th className="px-4 py-3 text-center">Operasi</th>
                    <th className="px-4 py-3">Modul</th>
                    <th className="px-5 py-3">Detail Catatan Aktivitas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-600">
                  {filteredData.map((l: any, i) => (
                    <tr key={i} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-5 py-4 text-slate-400 font-mono text-[11px] whitespace-nowrap">
                        {new Date(l.timestamp).toLocaleString('id-ID')}
                      </td>
                      <td className="px-4 py-4 font-bold text-slate-700">@{l.username || l.operator}</td>
                      <td className="px-4 py-4 text-center">
                        <span className="px-2 py-0.5 bg-slate-100 text-slate-700 font-mono font-bold text-[10px] rounded">
                          {l.action || l.operation}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-slate-500 font-semibold">{l.moduleName || l.module || 'SYSTEM'}</td>
                      <td className="px-5 py-4 text-slate-600 max-w-md truncate">{l.detail || l.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {/* 3. LOGIN HISTORY TABLE */}
            {activeTab === 'login_logs' && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold tracking-wider uppercase text-[11px] select-none">
                    <th className="px-5 py-3">Waktu Kejadian</th>
                    <th className="px-4 py-3">Nama Pengguna</th>
                    <th className="px-4 py-3 text-center">Hasil Otentikasi</th>
                    <th className="px-4 py-3 font-mono">Alamat IP Client</th>
                    <th className="px-5 py-3">Perangkat & User Agent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-600">
                  {filteredData.map((l: any, i) => (
                    <tr key={i} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-5 py-4 text-slate-400 font-mono text-[11px] whitespace-nowrap">
                        {new Date(l.timestamp).toLocaleString('id-ID')}
                      </td>
                      <td className="px-4 py-4 font-bold text-slate-700">@{l.username}</td>
                      <td className="px-4 py-4 text-center">
                        <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                          l.status === 'SUCCESS' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                        }`}>
                          {l.status === 'SUCCESS' ? 'BERHASIL' : 'GAGAL'}
                        </span>
                      </td>
                      <td className="px-4 py-4 font-mono text-slate-500">{l.ip_address || '127.0.0.1'}</td>
                      <td className="px-5 py-4 text-slate-400 text-[10px] max-w-xs truncate">{l.user_agent || 'Client App'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
      )}

      {activeTab === 'database' && (
        <DatabaseManagement user={user} onShowToast={onShowToast} />
      )}

      {/* Operator Add/Edit & RBAC Matrix Modal */}
      {isUserModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <form onSubmit={handleSaveUser} className="bg-white rounded-2xl shadow-xl border border-slate-100 w-full max-w-3xl p-6 space-y-5 animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-600" />
                  {editingUsername ? `Pengaturan Operator: @${editingUsername}` : 'Tambah Operator Sistem Baru'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Atur identitas akun, peran fungsional, dan matriks hak akses khusus (RBAC).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsUserModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Account Details Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">ID Karyawan / NIK *</label>
                <input
                  type="text"
                  required
                  placeholder="EMP-001"
                  value={userFormData.employee_id || ''}
                  onChange={e => setUserFormData({ ...userFormData, employee_id: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:border-blue-500 transition-colors font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nama Pengguna (Username) *</label>
                <input
                  type="text"
                  required
                  disabled={!!editingUsername}
                  placeholder="misal. op_lead1"
                  value={userFormData.username || ''}
                  onChange={e => setUserFormData({ ...userFormData, username: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:border-blue-500 transition-colors font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nama Lengkap Operator</label>
                <input
                  type="text"
                  placeholder="misal. Akhmad Syukra"
                  value={userFormData.full_name || ''}
                  onChange={e => setUserFormData({ ...userFormData, full_name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:border-blue-500 transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {editingUsername ? 'Perbarui Kata Sandi (kosongkan jika tidak diubah)' : 'Kata Sandi Default *'}
                </label>
                <input
                  type="password"
                  required={!editingUsername}
                  placeholder="••••••••"
                  value={userFormData.password || ''}
                  onChange={e => setUserFormData({ ...userFormData, password: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:border-blue-500 transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Peran Sistem *</label>
                <select
                  value={userFormData.role || 'Operation Lead'}
                  onChange={e => handleRoleChange(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:border-blue-500 transition-colors font-bold text-blue-700"
                >
                  <option value="Administrator">Administrator (Akses Penuh Root)</option>
                  <option value="Function Head">Function Head (Peninjau / Penyetuju)</option>
                  <option value="Operation Support">Operation Support (Peninjau / Penyetuju)</option>
                  <option value="Head Of Business Operation">Head Of Business Operation (Peninjau / Penyetuju)</option>
                  <option value="System Support">System Support (Peninjau / Penyetuju)</option>
                  <option value="Driver Section Head">Driver Section Head (Peninjau / Penyetuju)</option>
                  <option value="Koordinator Area">Koordinator Area (Pelaksana CAP)</option>
                  <option value="Driver Coordinator">Driver Coordinator (Koordinator Pengemudi)</option>
                  <option value="Operation Lead">Operation Lead (Pembuat / Operational Lead)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Pilih Lokasi Cabang</label>
                <select
                  value={userFormData.branch || 'Jakarta'}
                  onChange={e => {
                    const selectedBranch = e.target.value;
                    const defaultAreaMap: Record<string, string> = {
                      Jakarta: 'Central',
                      Surabaya: 'Timur',
                      Bandung: 'Barat',
                      Medan: 'Barat',
                      Makassar: 'Timur'
                    };
                    setUserFormData({
                      ...userFormData,
                      branch: selectedBranch,
                      area: defaultAreaMap[selectedBranch] || userFormData.area || 'Central'
                    });
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:border-blue-500 transition-colors"
                >
                  <option value="Jakarta">Jakarta</option>
                  <option value="Surabaya">Surabaya</option>
                  <option value="Bandung">Bandung</option>
                  <option value="Medan">Medan</option>
                  <option value="Makassar">Makassar</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Wilayah Regional</label>
                <select
                  value={userFormData.area || 'Central'}
                  onChange={e => setUserFormData({ ...userFormData, area: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:border-blue-500 transition-colors"
                >
                  <option value="Central">Central</option>
                  <option value="Barat">Barat</option>
                  <option value="Timur">Timur</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Departemen Fungsional</label>
                <input
                  type="text"
                  placeholder="misal. Layanan Pelanggan"
                  value={userFormData.department || ''}
                  onChange={e => setUserFormData({ ...userFormData, department: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:border-blue-500 transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Status Operator</label>
                <select
                  value={userFormData.status || 'ACTIVE'}
                  onChange={e => setUserFormData({ ...userFormData, status: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:border-blue-500 transition-colors font-bold"
                >
                  <option value="ACTIVE">STATUS AKTIF</option>
                  <option value="BLOCKED">DIBLOKIR SEMENTARA</option>
                </select>
              </div>
            </div>

            {/* Categorized RBAC Matrix Section */}
            <div className="space-y-4 border-t border-slate-100 pt-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div>
                  <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-blue-600" />
                    Matriks Hak Akses & Izin Khusus (RBAC)
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Konfigurasi terperinci 21 hak akses yang dikelompokkan ke dalam 6 kategori utama (A - F).
                  </p>
                </div>
                {canManageRBAC && (
                  <button
                    type="button"
                    onClick={handleApplyDefaultRolePermissions}
                    className="px-3 py-1.5 bg-white hover:bg-slate-100 text-blue-600 border border-slate-200 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 shadow-2xs transition-colors shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Default Role
                  </button>
                )}
              </div>

              {!canManageRBAC && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    Anda tidak memiliki izin (<strong>manage_rbac</strong>) untuk mengubah matriks hak akses ini. Tampilan dalam mode baca-saja.
                  </span>
                </div>
              )}

              <div className="space-y-3.5 max-h-[380px] overflow-y-auto pr-1">
                {RBAC_CATEGORIES.map(category => {
                  const categoryKeys = category.permissions.map(p => p.key);
                  const currentPerms = userFormData.permissions || [];
                  const activeCount = categoryKeys.filter(k => currentPerms.includes(k)).length;
                  const allSelected = categoryKeys.length > 0 && activeCount === categoryKeys.length;

                  return (
                    <div key={category.id} className="bg-slate-50/70 rounded-xl border border-slate-200/80 p-3.5 space-y-2.5">
                      {/* Category Header */}
                      <div className="flex items-center justify-between pb-2 border-b border-slate-200/60">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-900 tracking-wide">{category.title}</span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                              activeCount > 0 ? 'bg-blue-100 text-blue-700' : 'bg-slate-200 text-slate-500'
                            }`}>
                              {activeCount} / {category.permissions.length} Aktif
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-500 mt-0.5">{category.description}</p>
                        </div>

                        {canManageRBAC && (
                          <button
                            type="button"
                            onClick={() => handleToggleCategory(categoryKeys)}
                            className="text-[11px] font-bold text-blue-600 hover:text-blue-800 bg-white hover:bg-blue-50 px-2.5 py-1 rounded-lg border border-slate-200 transition-colors shrink-0"
                          >
                            {allSelected ? 'Hapus Semua' : 'Pilih Semua'}
                          </button>
                        )}
                      </div>

                      {/* Category Permissions Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {category.permissions.map(perm => {
                          const isChecked = (userFormData.permissions || []).includes(perm.key);
                          return (
                            <label
                              key={perm.key}
                              className={`flex items-start gap-2.5 p-2.5 rounded-xl border transition-all ${
                                isChecked
                                  ? 'bg-blue-50/80 border-blue-200 text-slate-900 shadow-2xs'
                                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                              } ${!canManageRBAC ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
                            >
                              <input
                                type="checkbox"
                                disabled={!canManageRBAC}
                                checked={isChecked}
                                onChange={() => handleTogglePermission(perm.key)}
                                className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-xs font-bold">{perm.label}</span>
                                  <code className="text-[9px] font-mono px-1.5 py-0.2 bg-slate-100 border border-slate-200 text-slate-500 rounded">
                                    {perm.key}
                                  </code>
                                </div>
                                <p className="text-[10px] text-slate-500 leading-tight mt-0.5">
                                  {perm.description}
                                </p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsUserModalOpen(false)}
                className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-semibold rounded-xl transition-colors"
              >
                Batal
              </button>
              {canManageRBAC && (
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-colors shadow-md shadow-blue-100"
                >
                  Simpan Operator
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Delete User Confirmation Modal */}
      {deletingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-rose-100 text-rose-600 rounded-xl shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-base">Hapus Akun Operator</h3>
                <p className="text-xs text-slate-500 font-mono mt-0.5">@{deletingUser}</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-200/60">
              Apakah Anda yakin ingin <strong className="text-rose-600 font-semibold">MENGHAPUS PERMANEN</strong> akun operator <span className="font-bold text-slate-900">@{deletingUser}</span>? Pengguna tidak akan dapat login lagi ke dalam sistem.
            </p>

            <div className="flex justify-end items-center gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeletingUser(null)}
                disabled={isDeletingUser}
                className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold rounded-xl border border-slate-200 transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={executeDeleteUser}
                disabled={isDeletingUser}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isDeletingUser ? 'Menghapus...' : 'Ya, Hapus Akun'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Preview Modal */}
      {isImportModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-5xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-blue-100 text-blue-600 rounded-xl">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-base">Preview Import Data Master User</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tinjau data operator sebelum disimpan ke database sistem.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-medium rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-amber-600" />
                  <span>Download Template</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsImportModalOpen(false);
                    setParsedImportRows([]);
                  }}
                  className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Stats Summary Bar */}
            <div className="px-5 py-3 bg-slate-100/70 border-b border-slate-200/60 flex flex-wrap items-center justify-between text-xs gap-3">
              <div className="flex items-center gap-4">
                <span className="font-semibold text-slate-700">
                  Total Baris: <strong className="text-slate-900">{parsedImportRows.length}</strong>
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 bg-emerald-100/80 px-2.5 py-0.5 rounded-full border border-emerald-200">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  {parsedImportRows.filter(r => r.isValid).length} Baris Valid
                </span>
                {parsedImportRows.filter(r => !r.isValid).length > 0 && (
                  <span className="inline-flex items-center gap-1 font-semibold text-rose-700 bg-rose-100/80 px-2.5 py-0.5 rounded-full border border-rose-200">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                    {parsedImportRows.filter(r => !r.isValid).length} Baris Error (Akan Dilewati)
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 italic">
                * Password sementara akan di-hash secara aman menggunakan bcrypt.
              </p>
            </div>

            {/* Table Content */}
            <div className="flex-1 overflow-auto p-5">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 font-bold border-b border-slate-200 uppercase text-[10px] tracking-wider sticky top-0">
                    <th className="p-3 w-10 text-center">#</th>
                    <th className="p-3">Employee ID</th>
                    <th className="p-3">Username</th>
                    <th className="p-3">Nama Lengkap</th>
                    <th className="p-3">Role</th>
                    <th className="p-3">Cabang / Area / Dept</th>
                    <th className="p-3 text-center">Status</th>
                    <th className="p-3 min-w-[200px]">Status Validasi & Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {parsedImportRows.map((row) => (
                    <tr
                      key={row.rowNumber}
                      className={row.isValid ? 'bg-emerald-50/30 hover:bg-emerald-50/60' : 'bg-rose-50/40 hover:bg-rose-50/70'}
                    >
                      <td className="p-3 text-center font-mono text-slate-400 font-semibold">{row.rowNumber}</td>
                      <td className="p-3 font-mono font-medium text-slate-700">
                        {row.employee_id || <span className="text-slate-400 italic">(Auto)</span>}
                      </td>
                      <td className="p-3 font-semibold text-slate-900">{row.username || '-'}</td>
                      <td className="p-3 text-slate-800">{row.full_name || '-'}</td>
                      <td className="p-3 text-slate-700 font-medium">{row.role || '-'}</td>
                      <td className="p-3 text-slate-600">
                        {row.branch} / {row.area} / {row.department}
                      </td>
                      <td className="p-3 text-center">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          row.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                        }`}>
                          {row.status}
                        </span>
                      </td>
                      <td className="p-3">
                        {row.isValid ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 bg-emerald-100/90 px-2 py-0.5 rounded-md text-[11px]">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            Valid
                          </span>
                        ) : (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-md text-[11px]">
                              <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                              Error
                            </span>
                            <ul className="text-[11px] text-rose-600 font-medium list-disc list-inside space-y-0.5 mt-1">
                              {row.errors.map((err, idx) => (
                                <li key={idx}>{err}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Footer Actions */}
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Baris bertanda <strong className="text-rose-600">Error</strong> akan otomatis dilewati dan tidak diimpor.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsImportModalOpen(false);
                    setParsedImportRows([]);
                  }}
                  disabled={isImporting}
                  className="px-4 py-2 border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleConfirmBulkImport}
                  disabled={isImporting || parsedImportRows.filter(r => r.isValid).length === 0}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-bold rounded-xl transition-colors shadow-sm flex items-center gap-2 cursor-pointer"
                >
                  {isImporting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Mengimpor Data...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Import {parsedImportRows.filter(r => r.isValid).length} Baris Valid</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
