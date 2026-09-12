import React, { useState, useEffect, useRef } from 'react';
import {
  Database, Plus, Edit, Trash2, Search, RefreshCw, X, Check, ShieldAlert,
  FileSpreadsheet, Info, Download, Upload, ChevronLeft, ChevronRight
} from 'lucide-react';
import { User } from '../types.js';
import { SkeletonLoader } from './SkeletonLoader.js';
import { toProperCase, toUpperCaseText } from '../utils/textFormat.js';

interface MasterDataCenterProps {
  user: User;
  onShowToast: (msg: string, type: 'success' | 'error') => void;
}

interface FieldDef {
  key: string;
  label: string;
  type: 'string' | 'number' | 'select';
  options?: string[];
  required?: boolean;
}

interface TableDef {
  name: string;
  label: string;
  pk: string;
  fields: FieldDef[];
  manualPk?: boolean;
  placeholderPk?: string;
}

const tablesConfig: Record<string, TableDef> = {
  MASTER_BRANCH: {
    name: 'MASTER_BRANCH',
    label: 'Master Cabang (Branch)',
    pk: 'id',
    manualPk: true,
    placeholderPk: 'Contoh: JKT-RAYA',
    fields: [
      { key: 'name', label: 'Nama Cabang', type: 'string', required: true },
      { key: 'code', label: 'Kode Cabang', type: 'string', required: true },
      { key: 'area', label: 'Wilayah (Area)', type: 'string', required: true },
      { key: 'status', label: 'Status', type: 'select', options: ['ACTIVE', 'INACTIVE'], required: true }
    ]
  },
  MASTER_DRIVER: {
    name: 'MASTER_DRIVER',
    label: 'Master Driver',
    pk: 'id',
    manualPk: true,
    placeholderPk: 'Contoh: DRV-JKT-001',
    fields: [
      { key: 'name', label: 'Nama Driver', type: 'string', required: true },
      { key: 'phone_number', label: 'Nomor HP', type: 'string', required: true },
      { key: 'branch', label: 'Cabang Penugasan', type: 'string', required: true },
      { key: 'status', label: 'Status', type: 'select', options: ['ACTIVE', 'INACTIVE'], required: true }
    ]
  },
  MASTER_CUSTOMER: {
    name: 'MASTER_CUSTOMER',
    label: 'Master Customer',
    pk: 'id',
    manualPk: true,
    placeholderPk: 'Contoh: CUST-PTSINARMAS',
    fields: [
      { key: 'name', label: 'Nama Perusahaan', type: 'string', required: true },
      { 
        key: 'industry', 
        label: 'Sektor Industri', 
        type: 'select', 
        options: [
          'Logistik & Transportasi',
          'Manufaktur & Pabrikasi',
          'Barang Konsumsi / FMCG',
          'Ritel & Perdagangan',
          'E-Commerce',
          'Otomotif & Komponen',
          'Pertanian & Perkebunan',
          'Pertambangan & Energi',
          'Konstruksi & Infrastruktur',
          'Kesehatan & Farmasi',
          'Jasa & Keuangan',
          'General / Lainnya'
        ], 
        required: true 
      },
      { key: 'contact_person', label: 'Contact Person', type: 'string', required: true },
      { key: 'status', label: 'Status', type: 'select', options: ['ACTIVE', 'INACTIVE'], required: true }
    ]
  },
  MASTER_VENDOR: {
    name: 'MASTER_VENDOR',
    label: 'Master Vendor',
    pk: 'id',
    fields: [
      { key: 'name', label: 'Nama Vendor', type: 'string', required: true },
      { key: 'contact', label: 'Kontak Vendor', type: 'string', required: true },
      { key: 'status', label: 'Status', type: 'select', options: ['ACTIVE', 'INACTIVE'], required: true }
    ]
  },
  MASTER_CUSTOMER_PIC: {
    name: 'MASTER_CUSTOMER_PIC',
    label: 'Master PIC Customer',
    pk: 'id',
    fields: [
      { key: 'customer_id', label: 'ID/Nama Customer', type: 'string', required: true },
      { key: 'name', label: 'Nama PIC', type: 'string', required: true },
      { key: 'email', label: 'Email PIC', type: 'string', required: true },
      { key: 'phone', label: 'Telepon PIC', type: 'string', required: true },
      { key: 'status', label: 'Status', type: 'select', options: ['ACTIVE', 'INACTIVE'], required: true }
    ]
  },
  MASTER_SLA: {
    name: 'MASTER_SLA',
    label: 'Master Aturan SLA Kerja',
    pk: 'priority',
    fields: [
      { key: 'priority', label: 'Prioritas (LOW/HIGH)', type: 'string', required: true },
      { key: 'response_hours', label: 'Response SLA (Jam)', type: 'number', required: true },
      { key: 'resolution_hours', label: 'Resolution SLA (Jam)', type: 'number', required: true },
      { key: 'reminder_triggers', label: 'Triggers (e.g. 50%,80%)', type: 'string', required: true },
      { key: 'escalation_hours', label: 'Eskalasi SLA (Jam)', type: 'number', required: true },
      { key: 'escalation_role', label: 'Escalation Target Role', type: 'string', required: true },
      { key: 'status', label: 'Status', type: 'select', options: ['ACTIVE', 'INACTIVE'], required: true }
    ]
  },
  MASTER_CATEGORY: {
    name: 'MASTER_CATEGORY',
    label: 'Master Kategori Komplain',
    pk: 'id',
    fields: [
      { key: 'name', label: 'Nama Kategori', type: 'string', required: true },
      { key: 'description', label: 'Deskripsi Kategori', type: 'string', required: true },
      { key: 'status', label: 'Status', type: 'select', options: ['ACTIVE', 'INACTIVE'], required: true }
    ]
  },
  MASTER_VOC_SOURCE: {
    name: 'MASTER_VOC_SOURCE',
    label: 'Master VOC Source',
    pk: 'id',
    manualPk: true,
    placeholderPk: 'Contoh: SRC-WA',
    fields: [
      { key: 'name', label: 'Sumber Komplain', type: 'string', required: true },
      { key: 'description', label: 'Deskripsi', type: 'string', required: true },
      { key: 'status', label: 'Status', type: 'select', options: ['ACTIVE', 'INACTIVE'], required: true }
    ]
  },
  MASTER_ROOT_CAUSE: {
    name: 'MASTER_ROOT_CAUSE',
    label: 'Master Root Cause',
    pk: 'id',
    fields: [
      { key: 'name', label: 'Kategori Root Cause', type: 'string', required: true },
      { key: 'description', label: 'Deskripsi', type: 'string', required: true },
      { key: 'status', label: 'Status', type: 'select', options: ['ACTIVE', 'INACTIVE'], required: true }
    ]
  },
  MASTER_SOLUTION: {
    name: 'MASTER_SOLUTION',
    label: 'Master Solusi (Solution)',
    pk: 'id',
    fields: [
      { key: 'name', label: 'Nama Solusi', type: 'string', required: true },
      { key: 'description', label: 'Deskripsi Solusi', type: 'string', required: true },
      { key: 'status', label: 'Status', type: 'select', options: ['ACTIVE', 'INACTIVE'], required: true }
    ]
  },
  MASTER_SMART: {
    name: 'MASTER_SMART',
    label: 'Master Nilai SMART',
    pk: 'smart_code',
    fields: [
      { key: 'smart_code', label: 'Kode SMART (e.g. S1, M1)', type: 'string', required: true },
      { key: 'smart_value', label: 'Nilai SMART', type: 'string', required: true },
      { key: 'description', label: 'Deskripsi SMART', type: 'string', required: true },
      { key: 'status', label: 'Status', type: 'select', options: ['ACTIVE', 'INACTIVE'], required: true }
    ]
  },
  MASTER_STATUS: {
    name: 'MASTER_STATUS',
    label: 'Master Status Tiket',
    pk: 'status',
    fields: [
      { key: 'status', label: 'Status Alur Kerja', type: 'string', required: true },
      { key: 'seq', label: 'Nomor Urut Sequence', type: 'number', required: true },
      { key: 'description', label: 'Deskripsi Status', type: 'string', required: true },
      { key: 'status_active', label: 'Status Keaktifan', type: 'select', options: ['ACTIVE', 'INACTIVE'], required: true }
    ]
  },
  MASTER_PRIORITY: {
    name: 'MASTER_PRIORITY',
    label: 'Master SLA Prioritas',
    pk: 'priority',
    fields: [
      { key: 'priority', label: 'Prioritas (LOW/HIGH)', type: 'string', required: true },
      { key: 'response_sla_hours', label: 'SLA Respon (Jam)', type: 'number', required: true },
      { key: 'resolution_sla_hours', label: 'SLA Resolusi (Jam)', type: 'number', required: true },
      { key: 'status', label: 'Status', type: 'select', options: ['ACTIVE', 'INACTIVE'], required: true }
    ]
  }
};

const tablePrefixes: Record<string, string> = {
  MASTER_BRANCH: 'BRC',
  MASTER_DRIVER: 'DRV',
  MASTER_CUSTOMER: 'CUST',
  MASTER_VENDOR: 'VND',
  MASTER_CUSTOMER_PIC: 'PIC',
  MASTER_CATEGORY: 'CAT',
  MASTER_VOC_SOURCE: 'SRC',
  MASTER_ROOT_CAUSE: 'RC',
  MASTER_SOLUTION: 'SOL',
  MASTER_SMART: 'SMT',
  MASTER_STATUS: 'ST',
  MASTER_PRIORITY: 'PR',
  MASTER_SLA: 'SLA',
  MASTER_DEPARTMENT: 'DP',
  MASTER_AREA: 'AR',
  MASTER_COORDINATOR: 'CO'
};

const getNextId = (tableKey: string, currentData: any[]) => {
  const prefix = tablePrefixes[tableKey] || 'ID';
  const pkField = tablesConfig[tableKey]?.pk || 'id';
  let maxNum = 0;
  
  if (Array.isArray(currentData)) {
    currentData.forEach(row => {
      const val = String(row[pkField] || '');
      if (val.startsWith(prefix + '-')) {
        const numPart = parseInt(val.substring(prefix.length + 1), 10);
        if (!isNaN(numPart) && numPart > maxNum) {
          maxNum = numPart;
        }
      } else if (val.startsWith(prefix)) {
        const numPart = parseInt(val.substring(prefix.length), 10);
        if (!isNaN(numPart) && numPart > maxNum) {
          maxNum = numPart;
        }
      }
    });
  }
  
  const nextNum = maxNum + 1;
  const paddedNum = String(nextNum).padStart(4, '0');
  return `${prefix}-${paddedNum}`;
};

export default function MasterDataCenter({ user, onShowToast }: MasterDataCenterProps) {
  const [selectedTableKey, setSelectedTableKey] = useState<string>('MASTER_DRIVER');
  const [tableData, setTableData] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [loading, setLoading] = useState(false);

  // Debounce search input (TASK 7)
  useEffect(() => {
    const handler = setTimeout(() => {
      setSearchQuery(searchInput);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchInput]);

  // Form Modal States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [formData, setFormData] = useState<any>({});

  // Custom Delete Confirm States
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [rowToDelete, setRowToDelete] = useState<any>(null);

  // Pagination States
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // Import Dialog State
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeTableDef = tablesConfig[selectedTableKey];

  // Fetch Rows
  const fetchTableData = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/sheets/${selectedTableKey}`);
      if (res.ok) {
        const json = await res.json();
        setTableData(json.success ? json.data : json);
        setCurrentPage(1); // Reset page on table switch
      } else {
        const errJson = await res.json().catch(() => ({ message: 'Gagal memparsing respons server.' }));
        onShowToast(`Gagal memuat data master dari ${selectedTableKey}: ${errJson.message || 'Error'}`, 'error');
      }
    } catch (err: any) {
      console.error(err);
      onShowToast(`Kesalahan koneksi saat mengambil data master: ${err.message || err}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTableData();
  }, [selectedTableKey]);

  // Handle Edit Click
  const handleEditClick = (row: any) => {
    const pkValue = row[activeTableDef.pk];
    setSelectedRowId(pkValue);
    setIsEditMode(true);

    const initialFormData: any = {};
    activeTableDef.fields.forEach(f => {
      initialFormData[f.key] = row[f.key] !== undefined ? row[f.key] : '';
    });
    // Store original PK value for the input field
    initialFormData[activeTableDef.pk] = pkValue;
    setFormData(initialFormData);
    setIsModalOpen(true);
  };

  // Handle Add Click
  const handleAddClick = () => {
    setIsEditMode(false);
    setSelectedRowId(null);
    const initialFormData: any = {};
    
    const pkField = activeTableDef.pk;
    if (activeTableDef.manualPk === true) {
      initialFormData[pkField] = '';
    } else {
      // Auto-generate next PK
      const nextPkVal = getNextId(selectedTableKey, tableData);
      initialFormData[pkField] = nextPkVal;
    }

    activeTableDef.fields.forEach(f => {
      if (f.key === pkField) return;
      if (f.type === 'select') {
        initialFormData[f.key] = f.options ? f.options[0] : 'ACTIVE';
      } else if (f.type === 'number') {
        initialFormData[f.key] = 0;
      } else {
        initialFormData[f.key] = '';
      }
    });
    setFormData(initialFormData);
    setIsModalOpen(true);
  };

  // Save Record
  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Prepare payload and parse fields correctly
    const payload: any = {};
    activeTableDef.fields.forEach(f => {
      let val = formData[f.key];
      if (f.type === 'number') {
        val = Number(val) || 0;
      }
      payload[f.key] = val;
    });

    // Copy primary key value when creating a new record
    if (!isEditMode) {
      payload[activeTableDef.pk] = formData[activeTableDef.pk];
    }

    if (selectedTableKey === 'MASTER_DRIVER' || selectedTableKey === 'MASTER_CUSTOMER' || selectedTableKey === 'MASTER_CUSTOMER_PIC') {
      if (payload.name) {
        payload.name = String(payload.name).trim().replace(/\s+/g, ' ').toUpperCase();
      }
    }

    if (selectedTableKey === 'MASTER_DRIVER') {
      const phone = String(payload.phone_number || '').trim();
      if (!phone.startsWith('08') && !phone.startsWith('+62')) {
        onShowToast('Nomor HP driver harus diawali dengan 08 atau +62.', 'error');
        return;
      }
      const digitsOnly = phone.replace(/[^0-9+]/g, '');
      if (digitsOnly.length < 10) {
        onShowToast('Nomor HP driver minimal harus terdiri dari 10 digit.', 'error');
        return;
      }
    }

    try {
      let url = `/api/sheets/${selectedTableKey}`;
      let method = 'POST';

      if (isEditMode && selectedRowId) {
        url = `/api/sheets/${selectedTableKey}/${activeTableDef.pk}/${selectedRowId}`;
        method = 'PUT';
      }

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        onShowToast(`Data master ${selectedTableKey} berhasil disimpan!`, 'success');
        setIsModalOpen(false);
        fetchTableData();
      } else {
        const errJson = await res.json();
        onShowToast(errJson.message || 'Gagal menyimpan rekaman data master.', 'error');
      }
    } catch (err) {
      onShowToast('Gagal terhubung ke server', 'error');
    }
  };

  // Delete Record
  const handleDeleteClick = (row: any) => {
    setRowToDelete(row);
    setIsDeleteConfirmOpen(true);
  };

  // Filtered rows
  const filteredRows = tableData.filter(row => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return activeTableDef.fields.some(f => {
      const val = row[f.key];
      if (val === null || val === undefined) return false;
      return String(val).toLowerCase().includes(q);
    });
  });

  // Pagination calculations
  const totalItems = filteredRows.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage) || 1;
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedRows = filteredRows.slice(startIndex, startIndex + itemsPerPage);

  const handlePageChange = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
    }
  };

  // Export to CSV (Excel compatible)
  const handleExportExcel = () => {
    if (tableData.length === 0) {
      onShowToast('Tidak ada data untuk diekspor.', 'error');
      return;
    }

    const headers = [activeTableDef.pk, ...activeTableDef.fields.map(f => f.key)];
    const csvRows = [];

    // Header row
    csvRows.push(headers.join(','));

    // Data rows
    tableData.forEach(row => {
      const values = headers.map(header => {
        let val = row[header];
        if (val === null || val === undefined) {
          val = '';
        }
        // Escape quotes
        const escaped = String(val).replace(/"/g, '""');
        return `"${escaped}"`;
      });
      csvRows.push(values.join(','));
    });

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + csvRows.join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${selectedTableKey}_export_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    onShowToast(`Export excel untuk ${activeTableDef.label} sukses!`, 'success');
  };

  // Import from CSV File
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      setImportText(text);
    };
    reader.readAsText(file);
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importText.trim()) {
      onShowToast('Silakan masukkan data text CSV atau pilih file terlebih dahulu.', 'error');
      return;
    }

    const lines = importText.split('\n').map(line => line.trim()).filter(Boolean);
    if (lines.length < 2) {
      onShowToast('Data tidak valid. Harus memiliki baris header dan minimal 1 baris data.', 'error');
      return;
    }

    // Simple CSV Parser
    const headers = lines[0].split(',').map(h => h.replace(/^"|"$/g, '').trim());
    const dataRows = lines.slice(1);

    setLoading(true);
    let successCount = 0;
    let failCount = 0;

    for (const row of dataRows) {
      const cols = row.split(',').map(c => c.replace(/^"|"$/g, '').trim());
      if (cols.length < headers.length) continue;

      const record: any = {};
      headers.forEach((header, index) => {
        record[header] = cols[index];
      });

      // Format types (number parsing)
      activeTableDef.fields.forEach(f => {
        if (f.type === 'number' && record[f.key]) {
          record[f.key] = Number(record[f.key]) || 0;
        }
      });

      try {
        const res = await fetch(`/api/sheets/${selectedTableKey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(record)
        });
        if (res.ok) {
          successCount++;
        } else {
          failCount++;
        }
      } catch (err) {
        failCount++;
      }
    }

    setLoading(false);
    setIsImportOpen(false);
    setImportText('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    if (successCount > 0) {
      onShowToast(`Impor Sukses: ${successCount} baris berhasil dimasukkan. ${failCount} baris gagal.`, 'success');
      fetchTableData();
    } else {
      onShowToast(`Impor Gagal: Semua ${failCount} baris data gagal diimpor ke PostgreSQL.`, 'error');
    }
  };

  return (
    <div className="space-y-3 font-sans no-print">
      {/* Unified Operational Toolbar: Selector, Actions & Search */}
      <div className="flex flex-col gap-2.5 bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200/80 shadow-xs font-sans text-xs">
        {/* Row 1: Selector Master di Kiri & Action Buttons di Kanan */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {/* Sisi Kiri: Dropdown Selector Table */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider shrink-0">Pilih Master:</span>
            <select
              value={selectedTableKey}
              onChange={(e) => setSelectedTableKey(e.target.value)}
              className="px-3 py-1.5 bg-slate-50/70 hover:bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-xs font-bold text-slate-800 focus:outline-none focus:border-emerald-500 transition-colors w-full sm:w-64 cursor-pointer shadow-2xs"
            >
              {Object.keys(tablesConfig).map(key => (
                <option key={key} value={key}>
                  {tablesConfig[key].label}
                </option>
              ))}
            </select>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-mono font-medium border border-slate-200/80 hidden md:inline-flex">
              {tableData.length} Data
            </span>
          </div>

          {/* Sisi Kanan: Action Buttons */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Segmented Utility Buttons: Import, Export */}
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white shadow-2xs overflow-hidden divide-x divide-slate-200">
              <button
                type="button"
                onClick={() => setIsImportOpen(true)}
                className="px-2.5 py-1.5 hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-semibold"
                title="Import Excel / CSV"
              >
                <Upload className="w-3.5 h-3.5 text-slate-500" />
                <span className="hidden sm:inline">Import</span>
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="px-2.5 py-1.5 hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-semibold"
                title="Export Excel / CSV"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span className="hidden sm:inline">Export</span>
              </button>
            </div>

            {/* Primary Action Button */}
            <button
              type="button"
              onClick={handleAddClick}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs shadow-emerald-600/20 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Baru</span>
            </button>
          </div>
        </div>

        {/* Row 2: Search Bar di Bawah */}
        <div className="relative w-full">
          <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-slate-400">
            <Search className="w-3.5 h-3.5 text-slate-400/80" />
          </div>
          <input
            type="text"
            placeholder={`Cari dalam ${activeTableDef.label}...`}
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
            className="w-full pl-9 pr-8 py-1.5 bg-slate-50/70 hover:bg-slate-50 focus:bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-xs font-normal focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-all text-slate-800 placeholder:text-slate-400 shadow-2xs"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => setSearchInput('')}
              className="absolute inset-y-0 right-2.5 flex items-center text-[10px] font-semibold text-slate-400 hover:text-slate-600 transition-colors"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-4">
            <SkeletonLoader type="master" />
          </div>
        ) : paginatedRows.length === 0 ? (
          <div className="py-24 text-center text-slate-400">
            <ShieldAlert className="w-8 h-8 mx-auto text-amber-500 mb-2 animate-bounce" />
            <span className="text-xs font-bold block text-slate-500">Tidak ada data master ditemukan.</span>
            <span className="text-[10px] text-slate-400 mt-1 block">Silakan tambahkan data baru melalui tombol di atas.</span>
          </div>
        ) : (
          <div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold tracking-wider uppercase text-[11px] select-none">
                    {/* Primary Key Header */}
                    <th className="px-4 py-3 w-40">Identitas ID</th>
                    {/* Dynamic Fields headers */}
                    {activeTableDef.fields.map(f => (
                      <th key={f.key} className="px-4 py-4">{f.label}</th>
                    ))}
                    <th className="px-5 py-4 text-right w-32">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-600">
                  {paginatedRows.map((row, idx) => {
                    const pkVal = row[activeTableDef.pk];
                    return (
                      <tr key={pkVal || idx} className="hover:bg-slate-50/50 transition-colors">
                        {/* PK cell */}
                        <td className="px-5 py-4 font-black font-mono text-slate-700" title={pkVal}>
                          {pkVal ? (pkVal.length > 15 ? `${pkVal.substring(0, 8)}...` : pkVal) : <span className="text-slate-300 italic">AUTO_GEN</span>}
                        </td>
                        {/* Dynamic Columns cells */}
                        {activeTableDef.fields.map(f => {
                          const val = row[f.key];
                          const isStatusField = f.key === 'status' || f.key === 'status_active';
                          return (
                            <td key={f.key} className="px-4 py-4 max-w-xs truncate">
                              {isStatusField ? (
                                <span className={`px-2 py-0.5 rounded-full font-bold text-[9px] border ${
                                  val === 'ACTIVE'
                                    ? 'bg-emerald-50 text-emerald-600 border-emerald-100'
                                    : 'bg-slate-50 text-slate-400 border-slate-100'
                                }`}>
                                  {val || 'ACTIVE'}
                                </span>
                              ) : (
                                String(val !== undefined && val !== null ? val : '')
                              )}
                            </td>
                          );
                        })}
                        {/* Actions */}
                        <td className="px-5 py-4 text-right">
                          <div className="flex justify-end gap-1.5">
                            <button
                              onClick={() => handleEditClick(row)}
                              className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                              title="Edit Record"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteClick(row)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title="Hapus Record"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            <div className="bg-slate-50 border-t border-slate-100 px-5 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-xs text-slate-500 font-semibold">
                Menampilkan <span className="text-slate-700">{startIndex + 1}</span> -{' '}
                <span className="text-slate-700">
                  {Math.min(startIndex + itemsPerPage, totalItems)}
                </span>{' '}
                dari <span className="text-slate-700">{totalItems}</span> data
              </div>

              <div className="flex items-center gap-4">
                {/* Items per Page Dropdown */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Per Halaman:</span>
                  <select
                    value={itemsPerPage}
                    onChange={(e) => {
                      setItemsPerPage(Number(e.target.value));
                      setCurrentPage(1);
                    }}
                    className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-700"
                  >
                    {[5, 10, 25, 50, 100].map(size => (
                      <option key={size} value={size}>{size}</option>
                    ))}
                  </select>
                </div>

                {/* Page Navigation */}
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handlePageChange(currentPage - 1)}
                    disabled={currentPage === 1}
                    className="p-1.5 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-xs font-bold text-slate-600 px-2">
                    {currentPage} / {totalPages}
                  </span>
                  <button
                    onClick={() => handlePageChange(currentPage + 1)}
                    disabled={currentPage === totalPages}
                    className="p-1.5 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Short Guidelines */}
      <div className="bg-slate-50 border border-slate-100 p-4 rounded-2xl flex items-start gap-3">
        <Info className="w-4.5 h-4.5 text-blue-500 mt-0.5 shrink-0" />
        <div className="text-[11px] text-slate-500 leading-relaxed">
          <span className="block font-bold text-slate-700">Petunjuk Singkat Manajemen Master Data:</span>
          Koneksi Master Data Center ini terhubung secara langsung menggunakan mekanisme SSOT (Single Source of Truth) PostgreSQL. Setiap penambahan atau perubahan data driver, customer, cabang, maupun SLA akan langsung mempengaruhi pilihan drop-down di Wizard Pengaduan baru secara instan.
        </div>
      </div>

      {/* FORM MODAL POPUP */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-100 shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="bg-slate-50 px-5 py-4 border-b border-slate-100 flex justify-between items-center">
              <h3 className="font-bold text-slate-800 flex items-center gap-2 text-sm">
                <Database className="w-4 h-4 text-blue-600" />
                {isEditMode ? 'Edit Data Master' : 'Tambah Data Master Baru'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleFormSubmit} className="p-5 space-y-4">
              {/* Primary Key Input (Only show if manual PK is configured) */}
              {activeTableDef.manualPk === true && (
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                    ID/Kode Unik Kunci (PK) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    disabled={isEditMode}
                    placeholder={activeTableDef.placeholderPk || `e.g. ${activeTableDef.pk.toUpperCase()}_NAME`}
                    value={isEditMode ? selectedRowId || '' : formData[activeTableDef.pk] || ''}
                    onChange={e => {
                      if (!isEditMode) {
                        setFormData({ ...formData, [activeTableDef.pk]: e.target.value });
                      }
                    }}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 rounded-xl text-xs font-semibold focus:outline-hidden focus:border-blue-600 transition-colors"
                  />
                  <p className="text-[9px] text-slate-400 mt-1">Identitas kunci primer tidak dapat diubah setelah disimpan.</p>
                </div>
              )}

              {/* Dynamic inputs */}
              {activeTableDef.fields.map(f => {
                // If this is the pk, skip rendering it twice
                if (f.key === activeTableDef.pk) return null;

                return (
                  <div key={f.key}>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                      {f.label} {f.required && <span className="text-red-500">*</span>}
                    </label>

                    {f.type === 'select' ? (
                      <select
                        required={f.required}
                        value={formData[f.key] || ''}
                        onChange={e => setFormData({ ...formData, [f.key]: e.target.value })}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-hidden focus:border-blue-600 transition-colors cursor-pointer"
                      >
                        {f.options?.map(opt => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={f.type === 'number' ? 'number' : 'text'}
                        required={f.required}
                        placeholder={`Masukkan ${f.label.toLowerCase()}...`}
                        value={formData[f.key] === undefined ? '' : formData[f.key]}
                        onChange={e => {
                          setFormData({ ...formData, [f.key]: e.target.value });
                        }}
                        onBlur={() => {
                          if (formData[f.key]) {
                            if ((selectedTableKey === 'MASTER_DRIVER' || selectedTableKey === 'MASTER_CUSTOMER' || selectedTableKey === 'MASTER_CUSTOMER_PIC') && f.key === 'name') {
                              setFormData(prev => ({ ...prev, [f.key]: toUpperCaseText(prev[f.key]) }));
                            }
                          }
                        }}
                        className={`w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-hidden focus:border-blue-600 transition-colors ${
                          (selectedTableKey === 'MASTER_DRIVER' || selectedTableKey === 'MASTER_CUSTOMER' || selectedTableKey === 'MASTER_CUSTOMER_PIC') && f.key === 'name' ? 'uppercase' : ''
                        }`}
                      />
                    )}
                  </div>
                );
              })}

              {/* Buttons */}
              <div className="flex gap-2.5 pt-4">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 py-2 border border-slate-200 hover:bg-slate-50 text-slate-500 rounded-xl text-xs font-bold transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-colors shadow-xs shadow-blue-100 flex items-center justify-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  Simpan Rekaman
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* IMPORT EXCEL MODAL */}
      {isImportOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-100 shadow-xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-slate-50 px-5 py-4 border-b border-slate-100 flex justify-between items-center">
              <h3 className="font-bold text-slate-800 flex items-center gap-2 text-sm">
                <Upload className="w-4 h-4 text-blue-600" />
                Import Excel ke {activeTableDef.label}
              </h3>
              <button
                onClick={() => {
                  setIsImportOpen(false);
                  setImportText('');
                }}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleImportSubmit} className="p-5 space-y-4">
              <p className="text-xs text-slate-500 leading-relaxed">
                Pilih file CSV/Excel atau tempel teks berformat CSV (pisahkan dengan koma) di bawah. Header baris pertama harus berisi kolom-kolom yang sesuai: 
                <code className="bg-slate-100 px-1.5 py-0.5 rounded text-blue-600 font-mono text-[10px] ml-1">
                  {[activeTableDef.pk, ...activeTableDef.fields.map(f => f.key)].join(',')}
                </code>
              </p>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                  Pilih File Excel / CSV
                </label>
                <input
                  type="file"
                  accept=".csv,.txt"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  className="w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                  Preview / Paste CSV Data
                </label>
                <textarea
                  rows={6}
                  value={importText}
                  onChange={e => setImportText(e.target.value)}
                  placeholder={`Contoh data:\n${[activeTableDef.pk, ...activeTableDef.fields.map(f => f.key)].join(',')}\n${activeTableDef.pk === 'id' ? 'ID_01' : 'PRIORITY_01'},${activeTableDef.fields.map(f => f.type === 'number' ? '12' : f.key === 'status' || f.key === 'status_active' ? 'ACTIVE' : 'TestValue').join(',')}`}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:outline-hidden focus:border-blue-600 transition-colors"
                />
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsImportOpen(false);
                    setImportText('');
                  }}
                  className="flex-1 py-2 border border-slate-200 hover:bg-slate-50 text-slate-500 rounded-xl text-xs font-bold transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-colors shadow-xs shadow-blue-100 flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  Mulai Impor
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {isDeleteConfirmOpen && rowToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-100 shadow-xl w-full max-w-sm overflow-hidden p-6 space-y-4">
            <div className="flex items-center gap-3 text-red-600">
              <div className="p-2 bg-red-50 border border-red-100 rounded-xl">
                <Trash2 className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-slate-800 text-sm">Konfirmasi Hapus Data</h3>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              Apakah Anda yakin ingin menghapus rekaman data master ini? Tindakan ini tidak dapat dibatalkan.
            </p>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 font-mono text-[11px] text-slate-600 break-all">
              <span className="font-bold text-slate-400 block text-[9px] uppercase tracking-wider mb-0.5">Identitas Kunci (PK)</span>
              {rowToDelete[activeTableDef.pk]}
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsDeleteConfirmOpen(false);
                  setRowToDelete(null);
                }}
                className="flex-1 py-2 border border-slate-200 hover:bg-slate-50 text-slate-500 rounded-xl text-xs font-bold transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  const pkValue = rowToDelete[activeTableDef.pk];
                  setIsDeleteConfirmOpen(false);
                  setRowToDelete(null);
                  try {
                    const res = await fetch(`/api/sheets/${selectedTableKey}/${activeTableDef.pk}/${pkValue}`, {
                      method: 'DELETE'
                    });

                    if (res.ok) {
                      onShowToast('Data master berhasil dihapus secara aman.', 'success');
                      fetchTableData();
                    } else {
                      const errJson = await res.json();
                      onShowToast(errJson.message || 'Gagal menghapus rekaman data master.', 'error');
                    }
                  } catch (err: any) {
                    onShowToast('Gagal terhubung ke database', 'error');
                  }
                }}
                className="flex-1 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition-colors shadow-xs shadow-red-100 flex items-center justify-center gap-1.5"
              >
                Hapus Sekarang
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
