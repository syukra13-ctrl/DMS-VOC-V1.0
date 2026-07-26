import React, { useState, useEffect } from 'react';
import {
  Users, Key, Shield, ShieldCheck, Trash2, Edit, Plus, X, Search, Clock,
  Terminal, ShieldAlert, Check, RefreshCw, FileSpreadsheet, Lock, RotateCcw
} from 'lucide-react';
import { User, AuditLog, LoginLog } from '../types.js';
import { SkeletonLoader } from './SkeletonLoader.js';
import { RBAC_CATEGORIES, getDefaultPermissionsForRole, hasPermission } from '../utils/rbac.js';

interface AdminPanelProps {
  user: User;
  onShowToast: (msg: string, type: 'success' | 'error') => void;
}

export default function AdminPanel({ user, onShowToast }: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<'users' | 'sys_logs' | 'login_logs'>('users');
  const [usersList, setUsersList] = useState<User[]>([]);
  const [systemLogs, setSystemLogs] = useState<AuditLog[]>([]);
  const [loginLogs, setLoginLogs] = useState<LoginLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchVal, setSearchVal] = useState('');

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
        (l.operator || '').toLowerCase().includes(q) ||
        (l.operation || '').toLowerCase().includes(q) ||
        (l.details || '').toLowerCase().includes(q)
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
    <div className="space-y-6 font-sans no-print">
      {/* Top Header Card */}
      <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="w-6 h-6 text-blue-600" />
            <h1 className="text-xl font-bold text-slate-800">Sistem Keamanan & Operator</h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Manajemen kredensial operator, pengawasan matriks RBAC (Role-Based Access Control), dan jejak audit log.
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex bg-slate-100 p-1 rounded-xl gap-1 self-start md:self-center">
          <button
            onClick={() => setActiveTab('users')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'users' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Operator System ({usersList.length})
          </button>
          <button
            onClick={() => setActiveTab('sys_logs')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'sys_logs' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            Audit Log Sistem
          </button>
          <button
            onClick={() => setActiveTab('login_logs')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'login_logs' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            Riwayat Log Masuk
          </button>
        </div>
      </div>

      {/* Toolbar filter */}
      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs flex flex-col sm:flex-row justify-between items-center gap-4">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder={activeTab === 'users' ? 'Cari operator...' : 'Cari catatan log...'}
            value={searchVal}
            onChange={e => setSearchVal(e.target.value)}
            className="pl-9 pr-4 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs w-full focus:outline-hidden focus:border-blue-500 transition-colors"
          />
        </div>

        {activeTab === 'users' && canManageRBAC && (
          <button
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
            className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs w-full sm:w-auto justify-center"
          >
            <Plus className="w-4 h-4" />
            Tambah Operator Baru
          </button>
        )}
      </div>

      {/* Main Grid Content Table */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden">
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
                  <tr className="bg-slate-50 border-b border-slate-100 text-slate-500 font-bold tracking-wider uppercase text-[10px]">
                    <th className="px-5 py-4">ID Karyawan</th>
                    <th className="px-4 py-4">Nama Pengguna & Lengkap</th>
                    <th className="px-4 py-4">Cakupan Organisasi</th>
                    <th className="px-4 py-4 text-center">Peran Sistem</th>
                    <th className="px-4 py-4 text-center">Status</th>
                    <th className="px-5 py-4 text-center">Tindakan</th>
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
                  <tr className="bg-slate-50 border-b border-slate-100 text-slate-500 font-bold tracking-wider uppercase text-[10px]">
                    <th className="px-5 py-4">Waktu</th>
                    <th className="px-4 py-4">Operator</th>
                    <th className="px-4 py-4 text-center">Operasi</th>
                    <th className="px-4 py-4">Modul</th>
                    <th className="px-5 py-4">Detail Catatan Aktivitas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-600">
                  {filteredData.map((l: any, i) => (
                    <tr key={i} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-5 py-4 text-slate-400 font-mono text-[11px] whitespace-nowrap">
                        {new Date(l.timestamp).toLocaleString('id-ID')}
                      </td>
                      <td className="px-4 py-4 font-bold text-slate-700">@{l.operator}</td>
                      <td className="px-4 py-4 text-center">
                        <span className="px-2 py-0.5 bg-slate-100 text-slate-700 font-mono font-bold text-[10px] rounded">
                          {l.operation}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-slate-500 font-semibold">{l.module}</td>
                      <td className="px-5 py-4 text-slate-600 max-w-md truncate">{l.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {/* 3. LOGIN HISTORY TABLE */}
            {activeTab === 'login_logs' && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-slate-500 font-bold tracking-wider uppercase text-[10px]">
                    <th className="px-5 py-4">Waktu Kejadian</th>
                    <th className="px-4 py-4">Nama Pengguna</th>
                    <th className="px-4 py-4 text-center">Hasil Otentikasi</th>
                    <th className="px-4 py-4 font-mono">Alamat IP Client</th>
                    <th className="px-5 py-4">Perangkat & User Agent</th>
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
    </div>
  );
}
