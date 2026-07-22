import React, { useState, useEffect } from 'react';
import {
  Users, Key, Shield, ShieldCheck, Trash2, Edit, Plus, X, Search, Clock,
  Terminal, ShieldAlert, Check, RefreshCw, FileSpreadsheet, Lock
} from 'lucide-react';
import { User, AuditLog, LoginLog } from '../types.js';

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

  // Debounce search input (TASK 7)
  useEffect(() => {
    const handler = setTimeout(() => {
      setSearchQuery(searchVal);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchVal]);

  // User form modal states
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [editingUsername, setEditingUsername] = useState<string | null>(null);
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
    permissions: []
  });

  const availablePermissions = [
    "View Dashboard", "Create VOC", "Edit Wizard Step 1", "Edit Wizard Step 2",
    "Edit Wizard Step 3", "Edit Wizard Step 4", "Approve VOC", "Manage Users",
    "View Logs", "Export Reports"
  ];

  const translatePermission = (perm: string) => {
    switch(perm) {
      case "View Dashboard": return "Lihat Dashboard";
      case "Create VOC": return "Buat VOC Baru";
      case "Edit Wizard Step 1": return "Ubah Wizard Langkah 1";
      case "Edit Wizard Step 2": return "Ubah Wizard Langkah 2";
      case "Edit Wizard Step 3": return "Ubah Wizard Langkah 3";
      case "Edit Wizard Step 4": return "Ubah Wizard Langkah 4";
      case "Approve VOC": return "Setujui VOC (Function Head)";
      case "Manage Users": return "Kelola Operator Sistem";
      case "View Logs": return "Lihat Log Sistem";
      case "Export Reports": return "Ekspor Laporan Bisnis";
      default: return perm;
    }
  };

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

  // Handle User form save
  const handleUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const isEdit = !!editingUsername;
      const url = isEdit ? `/api/admin/users/${editingUsername}` : '/api/admin/users';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userFormData)
      });

      if (res.ok) {
        onShowToast(`Operator ${userFormData.username} berhasil disimpan!`, 'success');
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
  const handleDeleteUser = async (targetUsername: string) => {
    if (targetUsername === 'admin') {
      onShowToast('Akun root admin utama tidak dapat dihapus.', 'error');
      return;
    }
    if (!window.confirm(`Apakah Anda yakin ingin menghapus akun operator: ${targetUsername} secara permanen?`)) {
      return;
    }

    try {
      const res = await fetch(`/api/admin/users/${targetUsername}`, { method: 'DELETE' });
      if (res.ok) {
        onShowToast('Akun operator berhasil dihapus secara permanen.', 'success');
        fetchUsers();
      } else {
        onShowToast('Gagal menghapus akun operator', 'error');
      }
    } catch (err) {
      onShowToast('Kesalahan menghubungkan ke server API', 'error');
    }
  };

  // Toggle checklist permission
  const handleTogglePermission = (perm: string) => {
    const current = userFormData.permissions || [];
    if (current.includes(perm)) {
      setUserFormData({
        ...userFormData,
        permissions: current.filter((p: string) => p !== perm)
      });
    } else {
      setUserFormData({
        ...userFormData,
        permissions: [...current, perm]
      });
    }
  };

  // Filter logs or users based on query
  const getFilteredData = () => {
    if (activeTab === 'users') {
      return usersList.filter(u => 
        u.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (u.full_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (u.employee_id || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.role.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.branch.toLowerCase().includes(searchQuery.toLowerCase())
      );
    } else if (activeTab === 'sys_logs') {
      return systemLogs.filter(l => 
        l.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
        l.action.toLowerCase().includes(searchQuery.toLowerCase()) ||
        l.detail.toLowerCase().includes(searchQuery.toLowerCase())
      );
    } else {
      return loginLogs.filter(l => 
        l.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
        l.role.toLowerCase().includes(searchQuery.toLowerCase()) ||
        l.status.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }
  };

  const filteredData = getFilteredData();

  return (
    <div className="space-y-6">
      {/* Top Banner Control Section */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-6 rounded-2xl border border-slate-100 shadow-xs">
        <div>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <Shield className="w-5 h-5 text-blue-500" />
            Portal Administrator Sistem
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Kelola operator sistem, konfigurasi hak akses keamanan, dan pantau log audit sistem secara transparan.
          </p>
        </div>

        {/* Tab switcher buttons */}
        <div className="flex gap-1.5 bg-slate-50 p-1 rounded-xl border border-slate-200 shrink-0">
          <button
            onClick={() => { setActiveTab('users'); setSearchQuery(''); }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
              activeTab === 'users' ? 'bg-white text-slate-800 shadow-xs border border-slate-100' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Operator Sistem
          </button>
          
          <button
            onClick={() => { setActiveTab('sys_logs'); setSearchQuery(''); }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
              activeTab === 'sys_logs' ? 'bg-white text-slate-800 shadow-xs border border-slate-100' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            Log Audit Sistem
          </button>

          <button
            onClick={() => { setActiveTab('login_logs'); setSearchQuery(''); }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
              activeTab === 'login_logs' ? 'bg-white text-slate-800 shadow-xs border border-slate-100' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            Riwayat Keamanan Login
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

        {activeTab === 'users' && (
          <button
            onClick={() => {
              setEditingUsername(null);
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
                permissions: ["View Dashboard"]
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
          <div className="py-24 flex flex-col items-center justify-center text-slate-400 gap-2">
            <RefreshCw className="w-8 h-8 animate-spin text-blue-500" />
            <span className="text-xs font-semibold">Membaca tabel audit sistem...</span>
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
                              setUserFormData({ ...u, area: normalizedArea, full_name: u.full_name || u.username, password: '' });
                              setIsUserModalOpen(true);
                            }}
                            className="p-1.5 text-slate-400 hover:text-blue-500 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Edit operator"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          {u.username !== 'admin' && (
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
                    <th className="px-4 py-4">Detail</th>
                    <th className="px-5 py-4 text-center">Hasil</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-600">
                  {filteredData.map((log: any) => (
                    <tr key={log.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-5 py-4 font-mono text-slate-400 text-[10px]">
                        {new Date(log.timestamp).toLocaleString('id-ID')}
                      </td>
                      <td className="px-4 py-4 font-bold text-slate-800">{log.username}</td>
                      <td className="px-4 py-4 text-center font-mono text-[10px] text-blue-600 font-bold">
                        {log.action}
                      </td>
                      <td className="px-4 py-4 text-slate-500 italic max-w-sm truncate">"{log.detail}"</td>
                      <td className="px-5 py-4 text-center">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          log.status === 'SUCCESS' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                        }`}>
                          {log.status === 'SUCCESS' ? 'SUKSES' : 'GAGAL'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {/* 3. LOGIN SECURITY HISTORY LOGS TABLE */}
            {activeTab === 'login_logs' && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-slate-500 font-bold tracking-wider uppercase text-[10px]">
                    <th className="px-5 py-4">Waktu Login</th>
                    <th className="px-4 py-4">Nama Pengguna</th>
                    <th className="px-4 py-4">Peran Operator</th>
                    <th className="px-4 py-4">Cakupan IP Address</th>
                    <th className="px-5 py-4 text-center">Hasil Keamanan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-600">
                  {filteredData.map((log: any) => (
                    <tr key={log.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-5 py-4 font-mono text-slate-400 text-[10px]">
                        {new Date(log.timestamp).toLocaleString('id-ID')}
                      </td>
                      <td className="px-4 py-4 font-bold text-slate-800">{log.username}</td>
                      <td className="px-4 py-4">{log.role}</td>
                      <td className="px-4 py-4 font-mono text-[10px] text-slate-400">{log.ip_address}</td>
                      <td className="px-5 py-4 text-center">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          log.status === 'SUCCESS' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                        }`}>
                          {log.status === 'SUCCESS' ? 'SUKSES' : 'GAGAL'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {/* Operator Add/Edit Modal Dialog */}
      {isUserModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleUserSubmit}
            className="bg-white rounded-3xl border border-slate-100 shadow-xl max-w-xl w-full p-6 space-y-5 animate-in fade-in zoom-in duration-200 overflow-y-auto max-h-[90vh]"
          >
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-bold text-slate-400 block uppercase">Manajemen Catatan Operator</span>
                <h3 className="text-base font-bold text-slate-800">
                  {editingUsername ? `Ubah Profil Operator: ${editingUsername}` : 'Buat Akun Operator Baru'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsUserModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">ID Karyawan *</label>
                <input
                  type="text"
                  required
                  placeholder="misal. EMP-005"
                  value={userFormData.employee_id || ''}
                  onChange={e => setUserFormData({ ...userFormData, employee_id: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:border-blue-500 transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nama Pengguna (ID / Login) *</label>
                <input
                  type="text"
                  required
                  disabled={!!editingUsername}
                  placeholder="misal. syukra_13"
                  value={userFormData.username || ''}
                  onChange={e => setUserFormData({ ...userFormData, username: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:border-blue-500 transition-colors disabled:bg-slate-100 disabled:text-slate-400 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nama Lengkap *</label>
                <input
                  type="text"
                  required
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
                  onChange={e => setUserFormData({ ...userFormData, role: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:border-blue-500 transition-colors font-bold"
                >
                  <option value="Administrator">Administrator (Akses Penuh Root)</option>
                  <option value="Function Head">Function Head (Peninjau / Penyetuju)</option>
                  <option value="Operation Lead">Operation Lead (Pembuat / Koordinator)</option>
                  <option value="Koordinator Area">Koordinator Area (Pelaksana CAP)</option>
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
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:border-blue-500 transition-colors"
                >
                  <option value="ACTIVE">STATUS AKTIF</option>
                  <option value="BLOCKED">DIBLOKIR SEMENTARA</option>
                </select>
              </div>
            </div>

            {/* Permissions checklist checklist */}
            <div className="space-y-2 border-t border-slate-100 pt-4">
              <label className="text-xs font-bold text-slate-600 flex items-center gap-1">
                <Lock className="w-3.5 h-3.5 text-blue-500" />
                Tetapkan Cakupan Izin Khusus (RBAC)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {availablePermissions.map(perm => {
                  const isChecked = (userFormData.permissions || []).includes(perm);
                  return (
                    <label key={perm} className="flex items-center gap-2.5 p-2 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer hover:bg-slate-100 transition-colors">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleTogglePermission(perm)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span>{translatePermission(perm)}</span>
                    </label>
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
              <button
                type="submit"
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-colors shadow-md shadow-blue-100"
              >
                Simpan Operator
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
