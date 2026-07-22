import React, { useState, useEffect, useRef } from 'react';
import { formatDate } from '../locales/id.js';
import { 
  Database, RefreshCw, Download, Upload, AlertCircle, CheckCircle, 
  Clock, ShieldAlert, Activity, FileText, ChevronRight, Server, FileSpreadsheet, Play, Terminal
} from 'lucide-react';

interface DatabaseManagementProps {
  user: any;
  onShowToast: (msg: string, type: 'success' | 'error') => void;
}

export default function DatabaseManagement({ user, onShowToast }: DatabaseManagementProps) {
  const [config, setConfig] = useState<any>(null);
  const [postgresConfig, setPostgresConfig] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [migrationReport, setMigrationReport] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'status' | 'logs' | 'postgres'>('status');
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fetch both metadata/config, postgres status, and audit logs
  const fetchData = async () => {
    setLoading(true);
    
    // 1. Fetch metadata config
    try {
      const resMeta = await fetch('/api/sheets/metadata');
      if (resMeta.ok) {
        const json = await resMeta.json();
        if (json.config) {
          setConfig(json.config);
        }
      }
    } catch (err) {
      console.error('Error loading metadata config:', err);
    }

    // 2. Fetch postgres status
    try {
      const resPg = await fetch('/api/database/status');
      if (resPg.ok) {
        const jsonPg = await resPg.json();
        if (jsonPg.success && jsonPg.data) {
          setPostgresConfig(jsonPg.data);
        }
      }
    } catch (err) {
      console.error('Error loading postgres status:', err);
    }

    // 3. Fetch logs
    try {
      const resLogs = await fetch('/api/admin/logs');
      if (resLogs.ok) {
        const json = await resLogs.json();
        if (json.success && json.data) {
          const sysLogs = json.data.systemLogs || [];
          // Filter logs that are related to database/sync/seed actions
          const dbLogs = sysLogs.filter((log: any) => 
            ['INITIALIZE_SYSTEM', 'SEED_DATABASE', 'RESTORE_DATABASE', 'SYNC', 'PUT', 'POST', 'DELETE', 'UPDATE', 'MIGRATION']
              .some(keyword => log.action?.toUpperCase().includes(keyword) || log.detail?.toUpperCase().includes(keyword))
          );
          setLogs(dbLogs);
        }
      }
    } catch (err) {
      console.error('Error loading audit logs:', err);
    }

    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);


  // Handle PostgreSQL Data Migration
  const handleMigrateToPostgres = async () => {
    const confirmed = window.confirm(
      "Apakah Anda yakin ingin memulai migrasi database penuh ke PostgreSQL (Neon)?\nTindakan ini akan memetakan, memvalidasi, memformat ulang nilai NULL, dan menyalin seluruh 23 tabel secara sekuensial. Jika ada kesalahan, database akan di-rollback penuh."
    );
    if (!confirmed) return;

    setMigrating(true);
    setMigrationReport(null);
    try {
      const res = await fetch('/api/database/migrate', { method: 'POST' });
      const json = await res.json();
      setMigrationReport(json);
      if (res.ok && json.success) {
        onShowToast('Migrasi ke PostgreSQL (Neon) berhasil dituntaskan!', 'success');
        fetchData();
      } else {
        onShowToast(`Migrasi Gagal: ${json.message || 'Terjadi kesalahan saat migrasi database.'}`, 'error');
      }
    } catch (err) {
      onShowToast('Koneksi terputus saat memproses migrasi database.', 'error');
    } finally {
      setMigrating(false);
    }
  };

  // Full spreadsheet backup download
  const handleDownloadBackup = () => {
    window.location.href = '/api/reports/excel';
    onShowToast('Mengunduh backup database terenkripsi...', 'success');
  };

  // Handle Drag & Drop Backup Restore
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      await uploadBackupFile(files[0]);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      await uploadBackupFile(files[0]);
    }
  };

  const triggerFileSelect = () => {
    fileInputRef.current?.click();
  };

  const uploadBackupFile = async (file: File) => {
    if (!file.name.endsWith('.xlsx')) {
      onShowToast('Format file tidak valid. Harap unggah file backup berformat .xlsx (Excel Worksheets).', 'error');
      return;
    }

    const confirmed = window.confirm(
      `Apakah Anda yakin ingin memulihkan (Restore) database dari file: ${file.name}?\nTindakan ini akan menggantikan seluruh tabel lokal dan disinkronisasikan secara sekuensial.`
    );
    if (!confirmed) return;

    setLoading(true);
    const formData = new FormData();
    formData.append('backup_file', file);

    try {
      const res = await fetch('/api/reports/restore', {
        method: 'POST',
        body: formData
      });
      const json = await res.json();
      if (res.ok && json.success) {
        onShowToast('Database berhasil dipulihkan dari file backup Excel!', 'success');
        fetchData();
      } else {
        onShowToast(`Gagal: ${json.message || 'Gagal memulihkan database.'}`, 'error');
      }
    } catch (err) {
      onShowToast('Terjadi kesalahan koneksi saat memproses file backup.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top Breadcrumb */}
      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400">
        <span>Sistem</span>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-blue-600 font-extrabold">Manajemen Database</span>
      </div>

      {/* Header Banner */}
      <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <Server className="w-5 h-5 text-blue-600" />
            Integrasi Database & Kontrol PostgreSQL
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Konfigurasi PostgreSQL (Neon) dengan Prisma ORM, kontrol migrasi satu-klik (One-click migration), dan alat diagnostik.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={fetchData}
            disabled={loading}
            className="p-2.5 bg-slate-50 hover:bg-slate-100 disabled:bg-slate-50 text-slate-600 rounded-xl border border-slate-200 transition-colors"
            title="Refresh Diagnostics"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Quick Diagnostics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* PostgreSQL Status Card */}
        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex items-center gap-4">
          <div className={`p-3 rounded-xl ${
            postgresConfig?.isPostgresActive ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-amber-50 text-amber-600 border border-amber-100'
          }`}>
            <Database className="w-5 h-5" />
          </div>
          <div>
            <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">PostgreSQL (Neon)</span>
            <span className="block text-sm font-black text-slate-800 mt-0.5">
              {postgresConfig?.isPostgresActive ? 'SSOT (ONLINE)' : 'STAGING / MEMORY'}
            </span>
          </div>
        </div>

        {/* ORM Card */}
        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex items-center gap-4">
          <div className="p-3 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100">
            <Server className="w-5 h-5" />
          </div>
          <div>
            <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">ORM Aktif</span>
            <span className="block text-sm font-black text-slate-800 mt-0.5">
              Prisma Client v5
            </span>
          </div>
        </div>

        {/* Database Mode Card */}
        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex items-center gap-4">
          <div className="p-3 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Mode Database</span>
            <span className="block text-sm font-black text-slate-800 mt-0.5">
              POSTGRESQL MURNI
            </span>
          </div>
        </div>

        {/* Last Successful Sync Card */}
        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex items-center gap-4">
          <div className="p-3 rounded-xl bg-slate-50 text-slate-600 border border-slate-100">
            <CheckCircle className="w-5 h-5" />
          </div>
          <div>
            <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Kesehatan Migrasi</span>
            <span className="block text-xs font-black text-slate-800 mt-0.5 truncate max-w-[150px]">
              {postgresConfig?.isPostgresActive ? 'Terkonfigurasi Penuh' : 'Staging / Memori'}
            </span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-100 no-print">
        <button
          onClick={() => setActiveTab('status')}
          className={`px-5 py-3 text-xs font-bold transition-all border-b-2 -mb-[2px] ${
            activeTab === 'status' 
              ? 'border-blue-600 text-blue-600 font-extrabold' 
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          Operasi & Diagnostik
        </button>
        <button
          onClick={() => setActiveTab('postgres')}
          className={`px-5 py-3 text-xs font-bold transition-all border-b-2 -mb-[2px] ${
            activeTab === 'postgres' 
              ? 'border-blue-600 text-blue-600 font-extrabold' 
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          Panel Migrasi PostgreSQL
        </button>
        <button
          onClick={() => setActiveTab('logs')}
          className={`px-5 py-3 text-xs font-bold transition-all border-b-2 -mb-[2px] ${
            activeTab === 'logs' 
              ? 'border-blue-600 text-blue-600 font-extrabold' 
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          Audit Trail Database ({logs.length})
        </button>
      </div>

      {/* Tab 1: Operations */}
      {activeTab === 'status' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Operations Controls */}
          <div className="lg:col-span-2 space-y-6">
            {/* Initialize & Seed */}
            <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs space-y-4">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <Database className="w-4.5 h-4.5 text-blue-600" />
                Inisialisasi & Seeding Database PostgreSQL
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Tindakan ini akan memuat seluruh skema tabel default dan data master default (cabang Jakarta/Surabaya, user administrator awal, data driver, SLA prioritasi, dll.) langsung ke database PostgreSQL Neon Anda.
              </p>
              
              <div className="flex items-center gap-3 pt-2">
                <button
                  onClick={handleMigrateToPostgres}
                  disabled={migrating || !postgresConfig?.isPostgresActive}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-2 shadow-sm shadow-blue-100"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${migrating ? 'animate-spin' : ''}`} />
                  {migrating ? 'Proses Seed...' : 'Mulai Inisialisasi & Seed PostgreSQL'}
                </button>
              </div>
            </div>

            {/* Backup and Restore Controls */}
            <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs space-y-4">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <Download className="w-4.5 h-4.5 text-emerald-500" />
                Backup & Disaster Recovery
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Ekspor seluruh data transaksi VOC, log keamanan, dan 15 skema master table ke satu workbook Excel (.xlsx) terpadu. Unggah kembali file backup untuk memulihkan seluruh struktur data.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                {/* Download Backup */}
                <div className="p-4 rounded-xl border border-slate-100 bg-slate-50/50 space-y-2">
                  <span className="block text-xs font-bold text-slate-700">Download Excel Backup</span>
                  <span className="block text-[10px] text-slate-400">Unduh seluruh state database dalam format .xlsx</span>
                  <button
                    onClick={handleDownloadBackup}
                    className="mt-2 w-full px-3 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Unduh File Backup (.xlsx)
                  </button>
                </div>

                {/* Upload Restore Drag Area */}
                <div 
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`p-4 rounded-xl border-2 border-dashed flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
                    dragOver 
                      ? 'border-blue-500 bg-blue-50/20 text-blue-600' 
                      : 'border-slate-200 bg-slate-50/50 text-slate-500'
                  }`}
                  onClick={triggerFileSelect}
                >
                  <Upload className="w-6 h-6 text-slate-400 mb-1.5" />
                  <span className="block text-xs font-bold text-slate-700">Restore Backup File</span>
                  <span className="block text-[10px] text-slate-400 mt-0.5">Tarik & lepas file .xlsx atau Klik untuk memilih</span>
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileSelect}
                    accept=".xlsx"
                    className="hidden"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Connection Detail & Health Card */}
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs space-y-4">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2 border-b border-slate-50 pb-2">
                <Server className="w-4.5 h-4.5 text-blue-600" />
                Konektivitas Database
              </h3>

              <div className="space-y-3.5 text-xs">
                <div>
                  <span className="block text-[10px] font-bold text-slate-400 uppercase">Primary Engine</span>
                  <span className="font-semibold text-indigo-700 block mt-0.5">PostgreSQL via Neon Cloud</span>
                </div>
                <div>
                  <span className="block text-[10px] font-bold text-slate-400 uppercase">PostgreSQL URL Connection</span>
                  <span className="font-mono text-slate-600 block mt-0.5 break-all text-[11px] bg-slate-50 p-2 rounded-lg border border-slate-100">
                    {postgresConfig?.connectionStringObfuscated || 'DATABASE_URL Tidak Dikonfigurasi'}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-bold text-slate-400 uppercase">Database Status</span>
                  <span className={`font-semibold block mt-0.5 ${postgresConfig?.isPostgresActive ? 'text-emerald-600' : 'text-amber-500'}`}>
                    {postgresConfig?.isPostgresActive ? 'Active (PostgreSQL SSOT)' : 'Fallback Mode (Using Cache)'}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-bold text-slate-400 uppercase">Database Mode</span>
                  <span className="font-semibold text-emerald-600 block mt-0.5">
                    PostgreSQL Pure Connection (SSOT Active)
                  </span>
                </div>
              </div>

              {!postgresConfig?.isPostgresActive && (
                <div className="p-3.5 bg-amber-50 text-amber-800 rounded-xl border border-amber-100 flex items-start gap-2.5 text-xs">
                  <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                  <div>
                    <span className="font-bold">Langkah Lanjutan: Masukkan DATABASE_URL</span>
                    <p className="text-[11px] text-amber-700 mt-1 leading-relaxed">
                      Silakan atur variabel lingkungan `DATABASE_URL` di halaman pengaturan (Settings) platform AI Studio Anda agar system dapat terhubung langsung ke database PostgreSQL Neon Anda secara permanen.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: PostgreSQL Migration Panel */}
      {activeTab === 'postgres' && (
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs space-y-4">
            <div className="flex items-start gap-4">
              <div className="p-3 bg-indigo-50 text-indigo-600 border border-indigo-100 rounded-xl">
                <Activity className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-800">Panduan Inisialisasi PostgreSQL (Neon)</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Lakukan inisialisasi dan seed database sekuensial penuh pada PostgreSQL (Neon) Cloud. Fitur ini secara otomatis memetakan skema database, memvalidasi integritas data, mendeteksi dan menyelesaikan data bernilai NULL, serta memiliki fungsi rollback otomatis jika terjadi gangguan transmisi.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={handleMigrateToPostgres}
                disabled={migrating || !postgresConfig?.isPostgresActive}
                className={`px-4 py-2.5 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-2 shadow-sm ${
                  postgresConfig?.isPostgresActive 
                    ? 'bg-indigo-600 hover:bg-indigo-700 cursor-pointer' 
                    : 'bg-slate-300 cursor-not-allowed'
                }`}
              >
                <Play className={`w-3.5 h-3.5 ${migrating ? 'animate-pulse' : ''}`} />
                {migrating ? 'Memigrasikan Data...' : 'Mulai Inisialisasi & Seed PostgreSQL Neon'}
              </button>
              
              {!postgresConfig?.isPostgresActive && (
                <span className="text-xs text-amber-600 font-bold flex items-center gap-1 bg-amber-50 border border-amber-100 px-3 py-1.5 rounded-lg">
                  <AlertCircle className="w-3.5 h-3.5" />
                  DATABASE_URL harus dikonfigurasi dan aktif untuk memulai inisialisasi.
                </span>
              )}
            </div>
          </div>

          {/* Real-time Migration Logs Terminal */}
          {(migrating || migrationReport) && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Terminal Logs (Col 1 & 2) */}
              <div className="lg:col-span-2 bg-slate-950 text-slate-200 p-5 rounded-2xl border border-slate-800 shadow-xl font-mono text-xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2 text-indigo-400">
                    <Terminal className="w-4 h-4" />
                    <span>Terminal Konsol Migrasi</span>
                  </div>
                  <div className="flex gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-red-500"></div>
                    <div className="w-2.5 h-2.5 rounded-full bg-yellow-500"></div>
                    <div className="w-2.5 h-2.5 rounded-full bg-green-500"></div>
                  </div>
                </div>

                <div className="space-y-1.5 max-h-[350px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-slate-800">
                  {migrating && (
                    <div className="text-slate-400 animate-pulse">
                      &gt; Mempersiapkan koneksi sekuensial PostgreSQL...
                    </div>
                  )}

                  {migrationReport?.logs?.map((log: any, idx: number) => (
                    <div key={idx} className={`leading-relaxed ${
                      log.level === 'SUCCESS' ? 'text-emerald-400' :
                      log.level === 'WARNING' ? 'text-amber-400 font-semibold' :
                      log.level === 'ERROR' ? 'text-rose-500 font-black' :
                      'text-slate-300'
                    }`}>
                      <span className="text-slate-500 mr-2">[{formatDate(log.timestamp, true)}]</span>
                      <span className="font-bold mr-1">[{log.level}]</span>
                      {log.message}
                    </div>
                  ))}
                </div>
              </div>

              {/* Stats Summary (Col 3) */}
              <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs space-y-4">
                <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider border-b border-slate-50 pb-2">
                  Hasil Pemetaan & Migrasi
                </h4>

                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                      <span className="block text-[10px] text-slate-400 font-bold uppercase">Duplikasi Digabungkan</span>
                      <span className="block text-lg font-black text-slate-700 mt-1">
                        {migrationReport?.duplicatesHandled ?? 0}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                      <span className="block text-[10px] text-slate-400 font-bold uppercase">Nilai Null Diformat</span>
                      <span className="block text-lg font-black text-slate-700 mt-1">
                        {migrationReport?.nullsResolved ?? 0}
                      </span>
                    </div>
                  </div>

                  <div>
                    <span className="block text-[10px] text-slate-400 font-bold uppercase mb-2">Baris yang Dimigrasikan per Tabel Skema</span>
                    <div className="border border-slate-100 rounded-xl overflow-hidden text-xs max-h-[180px] overflow-y-auto">
                      <table className="w-full text-left">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-100 text-[10px] text-slate-400 font-bold uppercase">
                            <th className="p-2">Nama Model</th>
                            <th className="p-2 text-right">Baris</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50 text-slate-600">
                          {migrationReport && Object.entries(migrationReport.insertedCount || {}).map(([tbl, count]: any) => (
                            <tr key={tbl} className="hover:bg-slate-50/50">
                              <td className="p-2 font-mono text-[10px]">{tbl}</td>
                              <td className="p-2 text-right font-bold">{count}</td>
                            </tr>
                          ))}
                          {!migrationReport && (
                            <tr>
                              <td colSpan={2} className="p-4 text-center text-slate-400 text-xs">Belum ada data termigrasi.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {migrationReport && (
                    <div className={`p-3.5 rounded-xl border flex items-start gap-2.5 text-xs ${
                      migrationReport.success 
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-100' 
                        : 'bg-rose-50 text-rose-800 border-rose-100'
                    }`}>
                      {migrationReport.success ? (
                        <>
                          <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold">Migrasi Sukses</span>
                            <p className="text-[10px] text-emerald-700 mt-0.5">PostgreSQL Neon telah aktif sepenuhnya sebagai database utama aplikasi.</p>
                          </div>
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold">Migrasi Gagal / Dirollback</span>
                            <p className="text-[10px] text-rose-700 mt-0.5">Seluruh skema data telah dirollback penuh ke state asalnya agar menghindari partial data loss.</p>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Transaction Audit Logs */}
      {activeTab === 'logs' && (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-50 bg-slate-50/50 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600">Sinkronisasi Log Histori ({logs.length} Log)</span>
            <span className="text-[10px] bg-slate-200 text-slate-700 px-2 py-0.5 rounded-full font-mono">SYSTEM_LOG MODULE</span>
          </div>

          <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto">
            {logs.length === 0 ? (
              <div className="py-16 text-center text-slate-400 space-y-2">
                <FileText className="w-8 h-8 mx-auto text-slate-300 animate-pulse" />
                <span className="text-xs">Belum ada transaksi sinkronisasi database tercatat.</span>
              </div>
            ) : (
              logs.map((log) => (
                <div key={log.id} className="p-4 hover:bg-slate-50/50 flex items-start justify-between gap-4 transition-colors">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded text-[9px] font-bold tracking-wider font-mono uppercase ${
                        log.status === 'SUCCESS' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-red-50 text-red-700 border border-red-100'
                      }`}>
                        {log.status}
                      </span>
                      <span className="text-xs font-black text-slate-800">{log.action}</span>
                      <span className="text-[10px] text-slate-400 font-mono">by @{log.username}</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{log.detail}</p>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-[10px] text-slate-400 font-mono block">
                      {formatDate(log.timestamp, true)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
