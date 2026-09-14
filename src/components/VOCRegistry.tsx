import React, { useState, useMemo, useEffect } from 'react';
import {
  Edit3, Trash2, Shield, Eye, RefreshCw, Plus, AlertTriangle, X, Download,
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Upload,
  FileSpreadsheet, CheckCircle, XCircle, AlertCircle, Circle, Loader2, CheckCircle2, BadgeCheck,
  FileText, ExternalLink, ShieldCheck, Search, Wrench
} from 'lucide-react';
import ExcelJS from 'exceljs';
import { VOCTicket, User } from '../types.js';
import { hasPermission } from '../utils/rbac.js';
import GlobalFilterBar, { GlobalFilterState } from './GlobalFilterBar.js';
import { t, translateStatus, translatePriority, formatDate, formatDateWIB, formatDateTimeWIB, formatTimeWIB } from '../locales/id.js';

interface VOCRegistryProps {
  user: User;
  onShowToast: (msg: string, type: 'success' | 'error') => void;
  onNavigate: (route: string, ticketNum?: string | null) => void;
  tickets: VOCTicket[];
  loading: boolean;
  fetchTickets: () => Promise<void>;
  filteredTickets: VOCTicket[];
  onUpdateTicket?: (ticket: VOCTicket) => void;
  onDeleteTicket?: (vocNumber: string) => void;
  // Integrated Filter state props
  globalFilters: GlobalFilterState;
  setGlobalFilters: React.Dispatch<React.SetStateAction<GlobalFilterState>>;
  globalSearch: string;
  setGlobalSearch: (val: string) => void;
}

export default function VOCRegistry({
  user,
  onShowToast,
  onNavigate,
  tickets,
  loading,
  fetchTickets,
  filteredTickets,
  onUpdateTicket,
  onDeleteTicket,
  globalFilters,
  setGlobalFilters,
  globalSearch,
  setGlobalSearch
}: VOCRegistryProps) {
  // Dynamic permission checks from RBAC
  const canCreate = hasPermission(user, 'create_voc') || hasPermission(user, 'view_voc_wizard_demo');
  const canDelete = hasPermission(user, 'delete_voc');
  const canApprove = hasPermission(user, 'approve_reject_voc');
  const canStartInvestigation = hasPermission(user, 'edit_step2') || hasPermission(user, 'create_voc');
  const canImportBulk = hasPermission(user, 'import_voc_bulk');
  const canExportReports = hasPermission(user, 'export_reports');

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [jumpPageInput, setJumpPageInput] = useState('');

  // Sticky Action column toggle (Mobile friendly)
  const [enableStickyActions, setEnableStickyActions] = useState<boolean>(true);

  // Review Modal state
  const [reviewingTicket, setReviewingTicket] = useState<VOCTicket | null>(null);
  const [reviewDecision, setReviewDecision] = useState<'Approve' | 'Return'>('Approve');
  const [reviewNotes, setReviewNotes] = useState('');
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [activeReviewTab, setActiveReviewTab] = useState<'complaint' | 'attendance' | 'minutes'>('complaint');
  const [imageLoadError, setImageLoadError] = useState(false);

  const formatAttachmentUrl = (rawUrl?: string): string => {
    if (!rawUrl) return '';
    const trimmed = rawUrl.trim();
    if (!trimmed) return '';
    if (trimmed.includes('.private.blob.vercel-storage.com')) {
      return `/api/attachments/proxy?url=${encodeURIComponent(trimmed)}`;
    }
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) {
      return trimmed;
    }
    if (trimmed.startsWith('/uploads/')) {
      return trimmed;
    }
    if (trimmed.startsWith('uploads/')) {
      return '/' + trimmed;
    }
    return `/uploads/${trimmed}`;
  };

  // Delete Confirmation Modal state
  const [deletingVocNumber, setDeletingVocNumber] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // Import Summary Modal state
  const [importSummaryReport, setImportSummaryReport] = useState<any>(null);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingTicket) return;

    if (reviewDecision === 'Return' && !reviewNotes.trim()) {
      onShowToast('Alasan penolakan / pengembalian wajib diisi', 'error');
      return;
    }

    try {
      const res = await fetch(`/api/voc/${reviewingTicket.voc_number}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision: reviewDecision,
          comment: reviewNotes,
          review_notes: reviewNotes,
          rating: reviewDecision === 'Approve' ? reviewRating : undefined
        })
      });
      if (res.ok) {
        const json = await res.json();
        const updatedTicket = json.data || json;
        if (onUpdateTicket) onUpdateTicket(updatedTicket);
        await fetchTickets();
        if (reviewDecision === 'Approve') {
          onShowToast(`VOC ${reviewingTicket.voc_number} reviewed & approved. Status set to Done.`, 'success');
        } else {
          onShowToast(`VOC ${reviewingTicket.voc_number} rejected & returned to On Progress.`, 'success');
        }
        setReviewingTicket(null);
        setReviewNotes('');
        setReviewRating(5);
        setReviewDecision('Approve');
      } else {
        const err = await res.json().catch(() => ({}));
        onShowToast(err.message || 'Failed to submit review', 'error');
      }
    } catch (err) {
      onShowToast('Connection error', 'error');
    }
  };

  // Total pages calculation
  const totalRecords = filteredTickets.length;
  const totalPages = Math.ceil(totalRecords / rowsPerPage) || 1;

  // Reset page index if active ticket filters or lengths shift
  useEffect(() => {
    setCurrentPage(1);
  }, [totalRecords]);

  // Paginated data view
  const paginatedTickets = useMemo(() => {
    const startIdx = (currentPage - 1) * rowsPerPage;
    return filteredTickets.slice(startIdx, startIdx + rowsPerPage);
  }, [filteredTickets, currentPage, rowsPerPage]);

  const handlePageJump = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(jumpPageInput, 10);
    if (!isNaN(parsed) && parsed >= 1 && parsed <= totalPages) {
      setCurrentPage(parsed);
    }
    setJumpPageInput('');
  };

  // Delete VOC Row
  const handleDeleteTicket = (vocNumber: string) => {
    setDeletingVocNumber(vocNumber);
  };

  const executeDeleteTicket = async () => {
    if (!deletingVocNumber) return;
    setIsDeleting(true);
    const targetVocNumber = deletingVocNumber;

    try {
      const res = await fetch(`/api/sheets/VOC_HEADER/voc_number/${targetVocNumber}?permanent=true`, {
        method: 'DELETE'
      });
      if (res.ok) {
        onShowToast(`Tiket VOC ${targetVocNumber} berhasil dihapus secara permanen.`, 'success');
        setDeletingVocNumber(null);
        if (onDeleteTicket) {
          onDeleteTicket(targetVocNumber);
        } else {
          await fetchTickets();
        }
      } else {
        const errJson = await res.json().catch(() => ({}));
        onShowToast(errJson.message || 'Gagal menghapus tiket VOC.', 'error');
      }
    } catch (err) {
      onShowToast('Terjadi kesalahan koneksi saat menghapus tiket.', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  // --- Bulk Import States and Functions ---
  interface ParsedRow {
    rowNum: number;
    data: {
      voc_number?: string;
      voc_type: string;
      branch: string;
      received_date: string;
      source: string;
      customer: string;
      customer_pic: string;
      driver_id?: string;
      driver_name?: string;
      priority: string;
      pic_followup_role?: string;
      pic_followup?: string;
      category: string;
      complaint_detail: string;
      operation_lead: string;
      status?: string;
      smart_value?: string;
      rating?: number;
      feedback_comment?: string;
    };
    isValid: boolean;
    errors: string[];
  }

  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([]);
  const [masterBranches, setMasterBranches] = useState<any[]>([]);
  const [masterSources, setMasterSources] = useState<any[]>([]);
  const [isUploading, setIsUploading] = useState(false);

  // Fetch MASTER_BRANCH & MASTER_VOC_SOURCE on component mount and import modal open
  useEffect(() => {
    if (masterSources.length === 0) {
      fetch('/api/sheets/MASTER_VOC_SOURCE')
        .then(async res => {
          if (!res.ok) return null;
          const ct = res.headers.get('content-type');
          if (ct && ct.includes('application/json')) {
            return res.json();
          }
          return null;
        })
        .then(data => {
          if (!data) return;
          if (data.success && Array.isArray(data.data)) {
            setMasterSources(data.data);
          } else if (Array.isArray(data)) {
            setMasterSources(data);
          }
        })
        .catch(err => console.error('Failed to fetch MASTER_VOC_SOURCE:', err));
    }
  }, [masterSources.length]);

  useEffect(() => {
    if (isImportModalOpen && masterBranches.length === 0) {
      fetch('/api/sheets/MASTER_BRANCH')
        .then(async res => {
          if (!res.ok) return null;
          const ct = res.headers.get('content-type');
          if (ct && ct.includes('application/json')) {
            return res.json();
          }
          return null;
        })
        .then(data => {
          if (!data) return;
          if (data.success && Array.isArray(data.data)) {
            setMasterBranches(data.data);
          } else if (Array.isArray(data)) {
            setMasterBranches(data);
          }
        })
        .catch(err => console.error('Failed to fetch MASTER_BRANCH:', err));
    }
  }, [isImportModalOpen, masterBranches.length]);

  // Download Excel Template for bulk import
  const handleDownloadTemplate = async () => {
    try {
      const workbook = new ExcelJS.Workbook();
      
      // Sheet 1: Template
      const worksheet = workbook.addWorksheet('VOC Template');
      
      const cols = [
        { header: 'VOC Number (Optional)', key: 'voc_number', width: 22 },
        { header: 'VOC Type (Komplain/Pujian/Kritik/Saran) *', key: 'voc_type', width: 38 },
        { header: 'Branch *', key: 'branch', width: 15 },
        { header: 'Received Date (YYYY-MM-DD HH:mm) *', key: 'received_date', width: 32 },
        { header: 'Source (WhatsApp/Email/Phone/etc) *', key: 'source', width: 30 },
        { header: 'Customer *', key: 'customer', width: 25 },
        { header: 'Customer PIC *', key: 'customer_pic', width: 20 },
        { header: 'Driver ID *', key: 'driver_id', width: 15 },
        { header: 'Driver Name *', key: 'driver_name', width: 22 },
        { header: 'Priority (HIGH/LOW) *', key: 'priority', width: 25 },
        { header: 'Jabatan PIC Follow UP *', key: 'pic_followup_role', width: 26 },
        { header: 'Nama PIC Follow UP *', key: 'pic_followup', width: 26 },
        { header: 'Category *', key: 'category', width: 20 },
        { header: 'Complaint Detail *', key: 'complaint_detail', width: 45 },
        { header: 'Operation Lead *', key: 'operation_lead', width: 20 },
        { header: 'Status (Optional)', key: 'status', width: 15 },
        { header: 'SMART Value (Optional)', key: 'smart_value', width: 22 },
        { header: 'Rating (Optional 1-5)', key: 'rating', width: 20 }
      ];
      
      worksheet.columns = cols;
      
      // Style headers
      const headerRow = worksheet.getRow(1);
      headerRow.height = 28;
      headerRow.font = { name: 'Inter', size: 10, bold: true };
      headerRow.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      
      for (let c = 1; c <= cols.length; c++) {
        const cell = headerRow.getCell(c);
        if (c >= 2 && c <= 13) {
          // Yellow fill for required fields
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FEF08A' } // Yellow-200
          };
          cell.font = { name: 'Inter', size: 10, bold: true, color: { argb: '854D0E' } };
        } else {
          // Light gray fill for optional fields
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'F1F5F9' } // Slate-100
          };
          cell.font = { name: 'Inter', size: 10, bold: false, color: { argb: '475569' } };
        }
      }
      
      // Add one realistic example row
      worksheet.addRow({
        voc_number: '',
        voc_type: 'Komplain',
        branch: 'Jakarta',
        received_date: '2026-07-18 10:00',
        source: 'WhatsApp',
        customer: 'PT Sinar Mas',
        customer_pic: 'Budi Wijaya',
        driver_id: 'DR-001',
        driver_name: 'Bambang Susanto',
        priority: 'LOW',
        pic_followup_role: 'Operations',
        pic_followup: 'Budi Santoso',
        category: 'Late Delivery',
        complaint_detail: 'Pengiriman terlambat 3 jam dan tidak ada konfirmasi dari pengemudi.',
        operation_lead: 'Operations',
        status: 'Open',
        smart_value: 'Melayani',
        rating: ''
      });
      
      // Sheet 2: Guide
      const guideSheet = workbook.addWorksheet('Petunjuk Pengisian');
      guideSheet.columns = [
        { header: 'Nama Kolom', key: 'col_name', width: 25 },
        { header: 'Status', key: 'col_status', width: 15 },
        { header: 'Daftar Nilai Valid / Contoh Format', key: 'col_values', width: 60 }
      ];
      
      const guideHeader = guideSheet.getRow(1);
      guideHeader.height = 24;
      guideHeader.font = { name: 'Inter', size: 10, bold: true, color: { argb: 'FFFFFF' } };
      guideHeader.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: '0F172A' }
      };
      guideHeader.alignment = { vertical: 'middle', horizontal: 'center' };
      
      const branchNames = masterBranches.length > 0 
        ? masterBranches.map(b => b.name).join(', ') 
        : 'Jakarta, Surabaya, Bandung, Medan, Makassar';

      const sourceNames = masterSources.length > 0
        ? masterSources.filter((s: any) => (s.status || 'ACTIVE').toUpperCase() === 'ACTIVE').map((s: any) => s.name).join(', ')
        : 'WhatsApp, Email, Phone, Direct, Solcen, Visit Customer';
        
      const guides = [
        { col_name: 'VOC Number', col_status: 'Opsional', col_values: 'Kosongkan untuk auto-generate nomor (VOC-YYYY-XXXXXX)' },
        { col_name: 'VOC Type', col_status: 'WAJIB', col_values: 'Komplain, Pujian, Kritik, Saran' },
        { col_name: 'Branch', col_status: 'WAJIB', col_values: branchNames },
        { col_name: 'Received Date', col_status: 'WAJIB', col_values: 'Format: YYYY-MM-DD HH:mm (Contoh: 2026-07-18 10:00)' },
        { col_name: 'Source', col_status: 'WAJIB', col_values: sourceNames },
        { col_name: 'Customer', col_status: 'WAJIB', col_values: 'Nama Customer (Contoh: PT Sinar Mas)' },
        { col_name: 'Customer PIC', col_status: 'WAJIB', col_values: 'Nama PIC (Contoh: Budi Wijaya)' },
        { col_name: 'Driver ID', col_status: 'WAJIB (Salah Satu)', col_values: 'ID Pengemudi (Contoh: DR-001). Wajib jika Driver Name kosong.' },
        { col_name: 'Driver Name', col_status: 'WAJIB (Salah Satu)', col_values: 'Nama Pengemudi (Contoh: Bambang Susanto). Wajib jika Driver ID kosong.' },
        { col_name: 'Priority', col_status: 'WAJIB', col_values: 'HIGH, LOW' },
        { col_name: 'Category', col_status: 'WAJIB', col_values: 'Late Delivery, Damaged Cargo, Driver Misbehavior, Route Deviation, Billing Error, Documentation Issue' },
        { col_name: 'Complaint Detail', col_status: 'WAJIB', col_values: 'Detail keluhan / deskripsi kejadian secara lengkap' },
        { col_name: 'Operation Lead', col_status: 'WAJIB', col_values: 'Operations, Customer Care, IT Operations' },
        { col_name: 'Status', col_status: 'Opsional', col_values: 'Default: Open. Nilai lain: VALIDATED, UNDER INVESTIGATION, ACTION IN PROGRESS, Pending Review, APPROVED, CLOSED' },
        { col_name: 'SMART Value', col_status: 'Opsional', col_values: 'Sehat, Melayani, Ahli, Rapi, Terpercaya' },
        { col_name: 'Progress Percent', col_status: 'Opsional', col_values: 'Angka 0 - 100 (Contoh: 50)' },
        { col_name: 'Rating', col_status: 'Opsional', col_values: 'Angka rating kepuasan 1 - 5 (Contoh: 5)' }
      ];
      
      guides.forEach(g => guideSheet.addRow(g));
      
      guideSheet.eachRow((row, rNum) => {
        if (rNum > 1) {
          row.height = 20;
          row.font = { name: 'Inter', size: 9 };
          const statusCell = row.getCell(2);
          statusCell.alignment = { horizontal: 'center', vertical: 'middle' };
          if (statusCell.value === 'WAJIB') {
            statusCell.font = { name: 'Inter', size: 9, bold: true, color: { argb: '991B1B' } };
          } else if (statusCell.value?.toString().includes('Salah Satu')) {
            statusCell.font = { name: 'Inter', size: 9, bold: true, color: { argb: 'D97706' } };
          }
        }
      });
      
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `VOC_Bulk_Import_Template.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      
      onShowToast('Download Template berhasil!', 'success');
    } catch (err: any) {
      console.error('Error downloading template:', err);
      onShowToast(`Gagal mengunduh template: ${err.message}`, 'error');
    }
  };

  // Parse excel file in browser using exceljs
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const arrayBuffer = await file.arrayBuffer();
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(arrayBuffer);

      const worksheet = workbook.worksheets[0];
      if (!worksheet) {
        onShowToast('Worksheet tidak ditemukan dalam file', 'error');
        return;
      }

      const rows: ParsedRow[] = [];
      
      worksheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return; // Skip header

        const getValue = (colIdx: number): string => {
          const cell = row.getCell(colIdx);
          if (cell.value && typeof cell.value === 'object' && 'text' in cell.value) {
            return String((cell.value as any).text || '').trim();
          }
          if (cell.value instanceof Date) {
            const d = cell.value;
            const pad = (n: number) => String(n).padStart(2, '0');
            return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
          }
          return cell.value !== undefined && cell.value !== null ? String(cell.value).trim() : '';
        };

        const rowData = {
          voc_number: getValue(1),
          voc_type: getValue(2),
          branch: getValue(3),
          received_date: getValue(4),
          source: getValue(5),
          customer: getValue(6),
          customer_pic: getValue(7),
          driver_id: getValue(8),
          driver_name: getValue(9),
          priority: getValue(10),
          pic_followup_role: getValue(11),
          pic_followup: getValue(12),
          category: getValue(13),
          complaint_detail: getValue(14),
          operation_lead: getValue(15),
          status: getValue(16),
          smart_value: getValue(17),
          rating: getValue(18) ? parseInt(getValue(18), 10) : undefined
        };

        // Skip completely empty rows
        const isRowEmpty = Object.values(rowData).every(v => v === '' || v === 0 || v === undefined);
        if (isRowEmpty) return;

        const rowErrors: string[] = [];

        // Validate required
        const requiredMap: { [key: string]: string } = {
          voc_type: 'VOC Type',
          branch: 'Branch',
          received_date: 'Received Date',
          source: 'Source',
          customer: 'Customer',
          customer_pic: 'Customer PIC',
          priority: 'Priority',
          pic_followup_role: 'Jabatan PIC Follow UP',
          pic_followup: 'Nama PIC Follow UP',
          category: 'Category',
          complaint_detail: 'Complaint Detail',
          operation_lead: 'Operation Lead'
        };

        Object.entries(requiredMap).forEach(([key, label]) => {
          const val = rowData[key as keyof typeof rowData];
          if (val === undefined || val === null || String(val).trim() === '') {
            rowErrors.push(`${label} wajib diisi`);
          }
        });

        if (!rowData.driver_id && !rowData.driver_name) {
          rowErrors.push('Driver ID atau Driver Name harus diisi');
        }

        const validVocTypes = ['Komplain', 'Pujian', 'Kritik', 'Saran'];
        if (rowData.voc_type && !validVocTypes.some(t => t.toLowerCase() === rowData.voc_type.toLowerCase())) {
          rowErrors.push('VOC Type tidak valid (harus Komplain/Pujian/Kritik/Saran)');
        }

        const validPriorities = ['HIGH', 'LOW'];
        if (rowData.priority && !validPriorities.includes(rowData.priority.toUpperCase())) {
          rowErrors.push('Priority tidak valid (harus HIGH/LOW)');
        }

        if (rowData.received_date) {
          const d = new Date(rowData.received_date);
          if (isNaN(d.getTime())) {
            rowErrors.push('Format tanggal Received Date salah');
          }
        }

        if (rowData.voc_number) {
          const isDup = tickets.some(t => t.voc_number.toLowerCase() === rowData.voc_number.toLowerCase());
          if (isDup) {
            rowErrors.push(`Nomor VOC ${rowData.voc_number} sudah terdaftar di database (duplikat)`);
          }
        }

        rows.push({
          rowNum: rowNumber,
          data: rowData,
          isValid: rowErrors.length === 0,
          errors: rowErrors
        });
      });

      setParsedRows(rows);
    } catch (err: any) {
      console.error(err);
      onShowToast(`Gagal membaca file Excel: ${err.message}`, 'error');
    }
  };

  const handleBulkImportSubmit = async () => {
    const validRowsToImport = parsedRows.filter(r => r.isValid).map(r => r.data);
    if (validRowsToImport.length === 0) {
      onShowToast('Tidak ada baris data valid yang bisa diimpor.', 'error');
      return;
    }

    setIsUploading(true);
    try {
      const res = await fetch('/api/voc/bulk-import', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ rows: validRowsToImport })
      });

      const resData = await res.json();
      if (res.ok && resData.success) {
        setIsImportModalOpen(false);
        setParsedRows([]);
        await fetchTickets();

        if (resData.createdMaster) {
          setImportSummaryReport(resData);
        } else {
          onShowToast(`${resData.importedCount} tiket berhasil diimpor.`, 'success');
        }
      } else {
        onShowToast(resData.message || 'Gagal melakukan bulk import.', 'error');
      }
    } catch (err: any) {
      console.error(err);
      onShowToast(`Koneksi gagal: ${err.message}`, 'error');
    } finally {
      setIsUploading(false);
    }
  };

  // Real Export to XLSX utility using exceljs — Multi-sheet Executive Grade
  const handleExportXLSX = async () => {
    if (filteredTickets.length === 0) {
      onShowToast('Tidak ada data untuk diekspor', 'error');
      return;
    }

    try {
      // 1. Fetch User and Branch Maps for precise hierarchy resolution
      let userMap: Record<string, string> = {};
      let branchAreaMap: Record<string, string> = {};

      try {
        const [userRes, branchRes] = await Promise.all([
          fetch('/api/sheets/MASTER_USER').catch(() => null),
          fetch('/api/sheets/MASTER_BRANCH').catch(() => null)
        ]);

        if (userRes && userRes.ok) {
          const json = await userRes.json();
          const list = json.success ? json.data : (Array.isArray(json) ? json : []);
          if (Array.isArray(list)) {
            list.forEach((u: any) => {
              if (u.username) userMap[String(u.username).trim().toLowerCase()] = u.full_name || u.username;
              if (u.employee_id) userMap[String(u.employee_id).trim().toLowerCase()] = u.full_name || u.username;
              if (u.email) userMap[String(u.email).trim().toLowerCase()] = u.full_name || u.username;
              if (u.full_name) userMap[String(u.full_name).trim().toLowerCase()] = u.full_name;
            });
          }
        }

        if (branchRes && branchRes.ok) {
          const bJson = await branchRes.json();
          const bList = bJson.success ? bJson.data : (Array.isArray(bJson) ? bJson : []);
          if (Array.isArray(bList)) {
            bList.forEach((b: any) => {
              if (b.name) {
                const rawA = String(b.area || '').trim().toUpperCase();
                const cleanA = rawA === 'WESTERN' || rawA === 'BARAT' ? 'BARAT' : rawA === 'EASTERN' || rawA === 'TIMUR' ? 'TIMUR' : 'CENTRAL';
                branchAreaMap[String(b.name).trim().toLowerCase()] = cleanA;
                if (b.code) branchAreaMap[String(b.code).trim().toLowerCase()] = cleanA;
              }
            });
          }
        }
      } catch (e) {
        console.error("Failed to load reference maps for Excel export", e);
      }

      const getFullName = (raw?: string | null) => {
        if (!raw) return '';
        const trimmed = String(raw).trim();
        if (!trimmed) return '';
        return userMap[trimmed.toLowerCase()] || trimmed;
      };

      const getAreaForBranch = (branch?: string | null): string => {
        if (!branch) return 'CENTRAL';
        const trimmed = String(branch).trim().toLowerCase();
        return branchAreaMap[trimmed] || 'CENTRAL';
      };

      // Normalize raw category values for export display:
      // - For Komplain tickets: empty/'KOMPLAIN'/invalid → 'Lain-lain / Belum Terkategori'
      // - For Saran/Pujian/Kritik tickets: category is optional, show voc_type instead (e.g., 'Saran')
      const normalizeCategory = (raw?: string | null, vocType?: string | null): string => {
        const type = String(vocType || 'Komplain').trim();
        const isComplaint = type.toLowerCase() === 'komplain';

        const trimmed = String(raw || '').trim();
        const lower = trimmed.toLowerCase();

        // If the ticket is not a complaint type, category field is optional — show voc_type as label
        if (!isComplaint) {
          return type; // e.g. 'Saran', 'Pujian', 'Kritik'
        }

        // For Komplain tickets: reject invalid/empty values
        if (!trimmed || lower === 'komplain' || lower === 'n/a' || lower === '-' || lower === 'none' || lower === 'lain-lain') {
          return 'Lain-lain / Belum Terkategori';
        }

        return trimmed;
      };

      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'PT Duta Mitra Solusindo';
      workbook.lastModifiedBy = user?.full_name || user?.username || 'DMS Care Portal';
      workbook.created = new Date();
      workbook.modified = new Date();

      // =========================================================================
      // SHEET 1: DETAIL TRANSAKSI VOC (Raw Registry Data with Step Color Coding)
      // =========================================================================
      const worksheet = workbook.addWorksheet('Detail Transaksi VOC', {
        properties: { tabColor: { argb: 'FF0284C7' } }, // Sky Blue Tab
        views: [{ showGridLines: false }] // Clean executive look: no gridlines
      });

      // Define complete worksheet columns mapped to process steps
      worksheet.columns = [
        // Step 1 — Input & Informasi VOC
        { header: 'Nomor VOC', key: 'voc_number', width: 18 },
        { header: 'Jenis VOC', key: 'voc_type', width: 15 },
        { header: 'Tanggal Diterima', key: 'received_date', width: 18 },
        { header: 'Jam Kejadian', key: 'incident_time', width: 12 },
        { header: 'Cabang / Branch', key: 'branch', width: 18 },
        { header: 'Sumber Pengaduan', key: 'source', width: 18 },
        { header: 'Nama Customer', key: 'customer', width: 25 },
        { header: 'Customer PIC', key: 'customer_pic', width: 22 },
        { header: 'Driver ID', key: 'driver_id', width: 15 },
        { header: 'Nama Driver', key: 'driver_name', width: 22 },
        { header: 'Prioritas', key: 'priority', width: 14 },
        { header: 'Kategori', key: 'category', width: 20 },
        { header: 'Detail VOC', key: 'complaint_detail', width: 45 },
        { header: 'URL Lampiran Bukti', key: 'attachment_url', width: 35 },
        { header: 'Operation Lead', key: 'operation_lead', width: 22 },
        { header: 'Jabatan PIC Follow UP', key: 'pic_followup_role', width: 24 },
        { header: 'Nama PIC Follow UP', key: 'pic_followup', width: 24 },
        { header: 'Dibuat Oleh', key: 'created_by', width: 25 },
        { header: 'Diperbarui Oleh', key: 'updated_by', width: 25 },

        // Step 2 — Investigasi & Resolusi
        { header: 'Hasil Validasi', key: 'validation_result', width: 16 },
        { header: 'Problem ID / Issue', key: 'problem_id', width: 22 },
        { header: 'Kategori Akar Masalah', key: 'root_cause_category', width: 24 },
        { header: 'SMART Value', key: 'smart_value', width: 18 },
        { header: 'Catatan Investigasi', key: 'investigation_notes', width: 45 },
        { header: 'Tindakan Korektif (CAPA)', key: 'corrective_action', width: 45 },
        { header: 'Tindakan Preventif', key: 'preventive_action', width: 45 },
        { header: 'Solusi Akhir', key: 'solution', width: 40 },
        { header: 'Catatan Progress', key: 'progress_notes', width: 35 },
        { header: 'Status Progress', key: 'progress_status', width: 20 },
        { header: 'Tanggal Respon', key: 'response_date', width: 20 },

        // Step 3 — Closing / Penutupan & Bimbingan
        { header: 'Tanggal Kesepakatan', key: 'agreement_date', width: 20 },
        { header: 'Tanggal Pelaksanaan Bimbingan', key: 'execution_date', width: 25 },
        { header: 'Catatan Penutupan', key: 'closing_notes', width: 40 },
        { header: 'Catatan Internal', key: 'internal_notes', width: 35 },
        { header: 'Tanggal Selesai (Completion)', key: 'completion_date', width: 22 },

        // Review Operasional
        { header: 'Reviewer', key: 'reviewer', width: 25 },
        { header: 'Tanggal Review', key: 'review_date', width: 20 },
        { header: 'Catatan Review', key: 'review_notes', width: 40 },

        // Customer Feedback
        { header: 'Rating Customer', key: 'rating', width: 16 },
        { header: 'Komentar Feedback', key: 'feedback_comment', width: 40 },

        // Status & Timestamp Sistem / Eskalasi
        { header: 'Status VOC', key: 'status', width: 16 },
        { header: 'Status Eskalasi', key: 'escalated', width: 16 },
        { header: 'Tingkat Eskalasi', key: 'escalation_level', width: 18 },
        { header: 'Riwayat Reminder', key: 'sent_reminders', width: 25 },
        { header: 'Estimasi Due Date', key: 'estimated_due_date', width: 20 },
        { header: 'Waktu Dibuat', key: 'created_at', width: 22 },
        { header: 'Waktu Diperbarui', key: 'updated_at', width: 22 },
        { header: 'Waktu Dihapus (Soft Delete)', key: 'deleted_at', width: 22 },

        // SLA Performance Metrics
        { header: 'Response SLA', key: 'response_sla', width: 16 },
        { header: 'Resolution SLA', key: 'resolution_sla', width: 16 },
        { header: 'Health Score', key: 'health_score', width: 14 }
      ];

      // Add worksheet rows
      filteredTickets.forEach(t => {
        const creatorFullName = t.created_by_name || getFullName(t.created_by) || getFullName(t.timeline?.[0]?.user) || t.created_by || '';
        const reviewerFullName = t.reviewer_name || getFullName(t.reviewer) || t.reviewer || '';
        const updatedByFullName = t.updated_by_name || getFullName(t.updated_by) || t.updated_by || '';

        worksheet.addRow({
          voc_number: t.voc_number || '',
          voc_type: t.voc_type || 'Komplain',
          received_date: t.received_date ? formatDate(t.received_date, true) : '',
          incident_time: t.received_date ? formatTimeWIB(t.received_date) : '',
          branch: t.branch || '',
          source: t.source || '',
          customer: t.customer || '',
          customer_pic: t.customer_pic || '',
          driver_id: t.driver_id || '',
          driver_name: t.driver_name || '',
          priority: t.priority || '',
          category: normalizeCategory(t.category, t.voc_type),
          complaint_detail: t.complaint_detail || '',
          attachment_url: t.attachment_url || '',
          operation_lead: t.operation_lead || '',
          pic_followup_role: t.pic_followup_role || '',
          pic_followup: t.pic_followup || '',
          created_by: creatorFullName,
          updated_by: updatedByFullName,

          validation_result: t.validation_result || '',
          problem_id: t.problem_id || '',
          root_cause_category: t.root_cause_category || '',
          smart_value: t.smart_value || '',
          investigation_notes: t.investigation_notes || '',
          corrective_action: t.corrective_action || '',
          preventive_action: t.preventive_action || '',
          solution: t.solution || '',
          progress_notes: t.progress_notes || '',
          progress_status: t.progress_status || '',
          response_date: t.response_date ? formatDate(t.response_date, true) : '',

          agreement_date: t.agreement_date ? formatDate(t.agreement_date) : '',
          execution_date: t.execution_date ? formatDate(t.execution_date) : '',
          closing_notes: t.closing_notes || '',
          internal_notes: t.internal_notes || '',
          completion_date: t.completion_date ? formatDate(t.completion_date, true) : '',

          reviewer: reviewerFullName,
          review_date: t.review_date ? formatDate(t.review_date, true) : '',
          review_notes: t.review_notes || '',

          rating: t.rating !== undefined && t.rating !== null ? t.rating : '',
          feedback_comment: t.feedback_comment || t.feedback?.comment || '',

          status: t.status || '',
          escalated: t.escalated ? 'YA (Escalated)' : 'TIDAK',
          escalation_level: t.escalation_level || '-',
          sent_reminders: t.sent_reminders || '-',
          estimated_due_date: t.estimated_due_date ? formatDate(t.estimated_due_date) : '',
          created_at: t.created_at ? formatDate(t.created_at, true) : '',
          updated_at: t.updated_at ? formatDate(t.updated_at, true) : '',
          deleted_at: t.deleted_at ? formatDate(String(t.deleted_at), true) : '-',

          response_sla: t.responseSLAStatus || 'IN_PROGRESS',
          resolution_sla: t.resolutionSLAStatus || 'IN_PROGRESS',
          health_score: t.healthScore !== undefined ? t.healthScore : 100
        });
      });

      // Color mapping matching status badge colors:
      // Step 1: Open (Slate #475569)
      // Step 2: On Progress (Blue #2563EB)
      // Step 3: Complete (Green #16A34A)
      // Review: Review (Orange #EA580C)
      // Customer Feedback: Done (Emerald #047857)
      // Status & System Metrics: Teal (#0F766E)
      const colHeaderColors: Record<string, string> = {
        // Step 1 — Input & Informasi VOC
        voc_number: '475569', voc_type: '475569', received_date: '475569', incident_time: '475569', branch: '475569',
        source: '475569', customer: '475569', customer_pic: '475569', driver_id: '475569',
        driver_name: '475569', priority: '475569', category: '475569', complaint_detail: '475569',
        attachment_url: '475569', operation_lead: '475569', pic_followup_role: '475569', pic_followup: '475569',
        created_by: '475569', updated_by: '475569',

        // Step 2 — Investigasi & Resolusi
        validation_result: '2563EB', problem_id: '2563EB',
        root_cause_category: '2563EB', smart_value: '2563EB', investigation_notes: '2563EB',
        corrective_action: '2563EB', preventive_action: '2563EB', solution: '2563EB',
        progress_notes: '2563EB', progress_status: '2563EB', response_date: '2563EB',

        // Step 3 — Closing / Penutupan & Bimbingan
        agreement_date: '16A34A', execution_date: '16A34A', closing_notes: '16A34A',
        internal_notes: '16A34A', completion_date: '16A34A',

        // Review Operasional
        reviewer: 'EA580C', review_date: 'EA580C', review_notes: 'EA580C',

        // Customer Feedback
        rating: '047857', feedback_comment: '047857',

        // Status & Timestamp Sistem / Metrics / Eskalasi
        status: '0F766E', escalated: '0F766E', escalation_level: '0F766E', sent_reminders: '0F766E',
        estimated_due_date: '0F766E', created_at: '0F766E', updated_at: '0F766E', deleted_at: '0F766E',
        response_sla: '0F766E', resolution_sla: '0F766E', health_score: '0F766E'
      };

      // Style Header Row (First Row) with Step Group Colors
      const headerRow = worksheet.getRow(1);
      headerRow.height = 28;
      worksheet.columns.forEach((col, idx) => {
        const cell = headerRow.getCell(idx + 1);
        const key = (col.key || '') as string;
        const fillColor = colHeaderColors[key] || '0F766E';

        cell.font = { bold: true, color: { argb: 'FFFFFF' }, name: 'Inter', size: 10 };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: fillColor }
        };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFFFFF' } },
          left: { style: 'thin', color: { argb: 'FFFFFF' } },
          bottom: { style: 'medium', color: { argb: 'FFFFFF' } },
          right: { style: 'thin', color: { argb: 'FFFFFF' } }
        };
      });

      // Stylize standard data cells for clean executive look
      worksheet.eachRow((row, rowNumber) => {
        if (rowNumber > 1) {
          row.height = 20;
          row.font = { name: 'Inter', size: 9 };
          row.alignment = { vertical: 'middle' };
          
          row.eachCell(cell => {
            cell.border = {
              top: { style: 'thin', color: { argb: 'F1F5F9' } },
              left: { style: 'thin', color: { argb: 'F1F5F9' } },
              bottom: { style: 'thin', color: { argb: 'F1F5F9' } },
              right: { style: 'thin', color: { argb: 'F1F5F9' } }
            };
          });
        }
      });

      // =========================================================================
      // SHEET 2: RINGKASAN HIERARKI & EKSEKUTIF (Executive Summary & Hierarchy)
      // =========================================================================
      const summarySheet = workbook.addWorksheet('Ringkasan Hierarki & Eksekutif', {
        properties: { tabColor: { argb: 'FF0F172A' } }, // Dark Navy Tab
        views: [{ showGridLines: false }] // Clean executive look: no gridlines
      });

      // Define standard columns width for Sheet 2
      summarySheet.columns = [
        { key: 'colA', width: 6 },   // No
        { key: 'colB', width: 18 },  // Area
        { key: 'colC', width: 24 },  // Cabang
        { key: 'colD', width: 28 },  // Operation Lead
        { key: 'colE', width: 14 },  // Total
        { key: 'colF', width: 13 },  // Open
        { key: 'colG', width: 14 },  // On Progress
        { key: 'colH', width: 13 },  // In Review
        { key: 'colI', width: 14 },  // Closed
        { key: 'colJ', width: 16 },  // % Response SLA
        { key: 'colK', width: 16 },  // % Resolution SLA
        { key: 'colL', width: 17 },  // Health Score
        { key: 'colM', width: 15 },  // CSAT Rating
      ];

      // Format Date String for Header
      const exportDateStr = new Date().toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      }) + ' WIB';

      // -------------------------------------------------------------------------
      // SECTION 0: KOP LAPORAN EKSEKUTIF (Executive Report Header)
      // -------------------------------------------------------------------------
      let curRow = 1;

      const titleRow1 = summarySheet.getRow(curRow++);
      titleRow1.height = 24;
      titleRow1.getCell(1).value = 'PT DUTA MITRA SOLUSINDO — EXECUTIVE VOC PERFORMANCE & HIERARCHY REPORT';
      titleRow1.getCell(1).font = { name: 'Inter', size: 13, bold: true, color: { argb: 'FF0F172A' } };

      const titleRow2 = summarySheet.getRow(curRow++);
      titleRow2.height = 18;
      titleRow2.getCell(1).value = 'Rekapitulasi Kepatuhan Layanan, Resolusi Pelanggan, dan Distribusi Hierarki Operasional Lapangan';
      titleRow2.getCell(1).font = { name: 'Inter', size: 10, bold: true, color: { argb: 'FF334155' } };

      const metaRow = summarySheet.getRow(curRow++);
      metaRow.height = 18;
      metaRow.getCell(1).value = `Waktu Ekspor: ${exportDateStr}  |  Pengunduh: ${user?.full_name || user?.username} (@${user?.username || 'user'})  |  Total Sampel: ${filteredTickets.length} Kasus VOC`;
      metaRow.getCell(1).font = { name: 'Inter', size: 9, italic: true, color: { argb: 'FF64748B' } };

      curRow++; // Empty row spacer

      // -------------------------------------------------------------------------
      // AGGREGATION CALCULATIONS FOR HIERARCHY (Area -> Branch -> Operation Lead)
      // -------------------------------------------------------------------------
      interface HierarchyGroup {
        area: string;
        branch: string;
        lead: string;
        total: number;
        open: number;
        onProgress: number;
        inReview: number;
        closed: number;
        responseMet: number;
        resolutionMet: number;
        sumHealth: number;
        sumRating: number;
        ratingCount: number;
      }

      const hierarchyMap: Record<string, HierarchyGroup> = {};

      // SMART Value aggregates
      const smartPillars: Record<string, { total: number; closed: number; sumRating: number; ratingCount: number }> = {
        'Sehat': { total: 0, closed: 0, sumRating: 0, ratingCount: 0 },
        'Melayani': { total: 0, closed: 0, sumRating: 0, ratingCount: 0 },
        'Ahli': { total: 0, closed: 0, sumRating: 0, ratingCount: 0 },
        'Rapi': { total: 0, closed: 0, sumRating: 0, ratingCount: 0 },
        'Terpercaya': { total: 0, closed: 0, sumRating: 0, ratingCount: 0 },
        'Lainnya': { total: 0, closed: 0, sumRating: 0, ratingCount: 0 }
      };

      // Category aggregates
      const categoryMap: Record<string, { total: number; closed: number; sumHealth: number }> = {};
      const branchCountMap: Record<string, number> = {};

      filteredTickets.forEach(t => {
        const branchName = (t.branch || 'Tidak Diketahui').trim();
        const areaName = getAreaForBranch(branchName);
        const leadName = getFullName(t.operation_lead) || t.operation_lead || 'Belum Ditugaskan';
        const key = `${areaName}___${branchName}___${leadName}`;

        if (!hierarchyMap[key]) {
          hierarchyMap[key] = {
            area: areaName,
            branch: branchName,
            lead: leadName,
            total: 0,
            open: 0,
            onProgress: 0,
            inReview: 0,
            closed: 0,
            responseMet: 0,
            resolutionMet: 0,
            sumHealth: 0,
            sumRating: 0,
            ratingCount: 0
          };
        }

        const grp = hierarchyMap[key];
        grp.total++;

        // Status classification
        const st = (t.status || '').toUpperCase();
        if (st === 'OPEN' || st === 'DRAFT') {
          grp.open++;
        } else if (st === 'ON PROGRESS' || st === 'ON_PROGRESS' || st === 'INVESTIGATION') {
          grp.onProgress++;
        } else if (st === 'REVIEW' || st === 'UNDER REVIEW' || st === 'UNDER_REVIEW') {
          grp.inReview++;
        } else if (st === 'DONE' || st === 'CLOSED' || st === 'APPROVED') {
          grp.closed++;
        } else {
          grp.onProgress++;
        }

        // SLA & Health
        if (t.responseSLAStatus === 'MET') grp.responseMet++;
        if (t.resolutionSLAStatus === 'MET') grp.resolutionMet++;
        grp.sumHealth += (t.healthScore !== undefined ? t.healthScore : 100);

        if (t.rating && Number(t.rating) > 0) {
          grp.sumRating += Number(t.rating);
          grp.ratingCount++;
        }

        // Branch count
        branchCountMap[branchName] = (branchCountMap[branchName] || 0) + 1;

        // SMART aggregate
        const sVal = t.smart_value ? String(t.smart_value).trim() : 'Lainnya';
        let pillarKey = 'Lainnya';
        if (sVal.includes('Sehat')) pillarKey = 'Sehat';
        else if (sVal.includes('Melayani')) pillarKey = 'Melayani';
        else if (sVal.includes('Ahli')) pillarKey = 'Ahli';
        else if (sVal.includes('Rapi')) pillarKey = 'Rapi';
        else if (sVal.includes('Terpercaya')) pillarKey = 'Terpercaya';

        smartPillars[pillarKey].total++;
        if (st === 'DONE' || st === 'CLOSED' || st === 'APPROVED') smartPillars[pillarKey].closed++;
        if (t.rating && Number(t.rating) > 0) {
          smartPillars[pillarKey].sumRating += Number(t.rating);
          smartPillars[pillarKey].ratingCount++;
        }

        // Category aggregate — normalize with voc_type context
        const cat = normalizeCategory(t.category, t.voc_type);
        if (!categoryMap[cat]) categoryMap[cat] = { total: 0, closed: 0, sumHealth: 0 };
        categoryMap[cat].total++;
        if (st === 'DONE' || st === 'CLOSED' || st === 'APPROVED') categoryMap[cat].closed++;
        categoryMap[cat].sumHealth += (t.healthScore !== undefined ? t.healthScore : 100);
      });

      // Group hierarchy items by Area
      const areaGroups: Record<string, HierarchyGroup[]> = {};
      Object.values(hierarchyMap).forEach(item => {
        if (!areaGroups[item.area]) areaGroups[item.area] = [];
        areaGroups[item.area].push(item);
      });

      // -------------------------------------------------------------------------
      // SECTION 1: TABEL HIERARKI (Area -> Cabang -> Operation Lead)
      // -------------------------------------------------------------------------
      const sec1Header = summarySheet.getRow(curRow++);
      sec1Header.height = 24;
      sec1Header.getCell(1).value = 'I. REKAPITULASI HIERARKI OPERASIONAL (AREA → CABANG → OPERATION LEAD)';
      sec1Header.getCell(1).font = { name: 'Inter', size: 10.5, bold: true, color: { argb: 'FF0F172A' } };

      const thRow = summarySheet.getRow(curRow++);
      thRow.height = 28;
      const thLabels = [
        'No', 'Area Regional', 'Cabang Operasional', 'Operation Lead (PIC)',
        'Total VOC', 'Open / Draft', 'On Progress', 'In Review', 'Closed / Done',
        '% Respon SLA', '% Resolusi SLA', 'Health Score', 'CSAT Rating'
      ];
      thLabels.forEach((label, idx) => {
        const cell = thRow.getCell(idx + 1);
        cell.value = label;
        cell.font = { name: 'Inter', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } }; // Dark Navy
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFFFFFFF' } },
          bottom: { style: 'medium', color: { argb: 'FFFFFFFF' } },
          left: { style: 'thin', color: { argb: 'FFFFFFFF' } },
          right: { style: 'thin', color: { argb: 'FFFFFFFF' } }
        };
      });

      let overallRowIndex = 1;
      let natTotal = 0;
      let natOpen = 0;
      let natOnProg = 0;
      let natReview = 0;
      let natClosed = 0;
      let natRespMet = 0;
      let natResMet = 0;
      let natSumHealth = 0;
      let natSumRating = 0;
      let natRatingCount = 0;

      const borderSoft = {
        top: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } }
      };

      const sortedAreaNames = Object.keys(areaGroups).sort();

      sortedAreaNames.forEach(areaName => {
        const items = areaGroups[areaName];
        items.sort((a, b) => a.branch.localeCompare(b.branch) || a.lead.localeCompare(b.lead));

        let areaTotal = 0;
        let areaOpen = 0;
        let areaOnProg = 0;
        let areaReview = 0;
        let areaClosed = 0;
        let areaRespMet = 0;
        let areaResMet = 0;
        let areaSumHealth = 0;
        let areaSumRating = 0;
        let areaRatingCount = 0;

        items.forEach(item => {
          const r = summarySheet.getRow(curRow++);
          r.height = 20;

          const respPct = item.total > 0 ? (item.responseMet / item.total) * 100 : 100;
          const resPct = item.total > 0 ? (item.resolutionMet / item.total) * 100 : 100;
          const avgHealth = item.total > 0 ? item.sumHealth / item.total : 100;
          const avgCsat = item.ratingCount > 0 ? (item.sumRating / item.ratingCount).toFixed(1) + ' ⭐' : '-';

          const values = [
            overallRowIndex++,
            item.area,
            item.branch,
            item.lead,
            item.total,
            item.open,
            item.onProgress,
            item.inReview,
            item.closed,
            `${respPct.toFixed(1)}%`,
            `${resPct.toFixed(1)}%`,
            `${avgHealth.toFixed(1)}%`,
            avgCsat
          ];

          values.forEach((v, idx) => {
            const cell = r.getCell(idx + 1);
            cell.value = v;
            cell.font = { name: 'Inter', size: 9 };
            cell.border = borderSoft;
            cell.alignment = {
              vertical: 'middle',
              horizontal: idx === 0 ? 'center' : (idx >= 1 && idx <= 3 ? 'left' : 'center')
            };
            if (overallRowIndex % 2 === 0) {
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } }; // Zebra
            }
          });

          areaTotal += item.total;
          areaOpen += item.open;
          areaOnProg += item.onProgress;
          areaReview += item.inReview;
          areaClosed += item.closed;
          areaRespMet += item.responseMet;
          areaResMet += item.resolutionMet;
          areaSumHealth += item.sumHealth;
          areaSumRating += item.sumRating;
          areaRatingCount += item.ratingCount;
        });

        // Area Subtotal Row
        const subRow = summarySheet.getRow(curRow++);
        subRow.height = 22;
        summarySheet.mergeCells(curRow - 1, 1, curRow - 1, 4);

        const subRespPct = areaTotal > 0 ? (areaRespMet / areaTotal) * 100 : 100;
        const subResPct = areaTotal > 0 ? (areaResMet / areaTotal) * 100 : 100;
        const subAvgHealth = areaTotal > 0 ? areaSumHealth / areaTotal : 100;
        const subAvgCsat = areaRatingCount > 0 ? (areaSumRating / areaRatingCount).toFixed(1) + ' ⭐' : '-';

        const subVals: Record<number, any> = {
          1: `SUBTOTAL ${areaName.toUpperCase()}`,
          5: areaTotal,
          6: areaOpen,
          7: areaOnProg,
          8: areaReview,
          9: areaClosed,
          10: `${subRespPct.toFixed(1)}%`,
          11: `${subResPct.toFixed(1)}%`,
          12: `${subAvgHealth.toFixed(1)}%`,
          13: subAvgCsat
        };

        for (let colIdx = 1; colIdx <= 13; colIdx++) {
          const cell = subRow.getCell(colIdx);
          if (subVals[colIdx] !== undefined) cell.value = subVals[colIdx];
          cell.font = { name: 'Inter', size: 9.5, bold: true, color: { argb: 'FF0F172A' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } }; // Slate Tint
          cell.border = {
            top: { style: 'thin', color: { argb: 'FF94A3B8' } },
            bottom: { style: 'thin', color: { argb: 'FF94A3B8' } },
            left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
          };
          cell.alignment = { vertical: 'middle', horizontal: colIdx <= 4 ? 'left' : 'center' };
        }

        natTotal += areaTotal;
        natOpen += areaOpen;
        natOnProg += areaOnProg;
        natReview += areaReview;
        natClosed += areaClosed;
        natRespMet += areaRespMet;
        natResMet += areaResMet;
        natSumHealth += areaSumHealth;
        natSumRating += areaSumRating;
        natRatingCount += areaRatingCount;
      });

      // GRAND TOTAL ROW (Accounting Grade)
      const grandRow = summarySheet.getRow(curRow++);
      grandRow.height = 25;
      summarySheet.mergeCells(curRow - 1, 1, curRow - 1, 4);

      const natRespPct = natTotal > 0 ? (natRespMet / natTotal) * 100 : 100;
      const natResPct = natTotal > 0 ? (natResMet / natTotal) * 100 : 100;
      const natAvgHealth = natTotal > 0 ? natSumHealth / natTotal : 100;
      const natAvgCsat = natRatingCount > 0 ? (natSumRating / natRatingCount).toFixed(1) + ' ⭐' : '-';

      const grandVals: Record<number, any> = {
        1: 'GRAND TOTAL NASIONAL (PT DUTA MITRA SOLUSINDO)',
        5: natTotal,
        6: natOpen,
        7: natOnProg,
        8: natReview,
        9: natClosed,
        10: `${natRespPct.toFixed(1)}%`,
        11: `${natResPct.toFixed(1)}%`,
        12: `${natAvgHealth.toFixed(1)}%`,
        13: natAvgCsat
      };

      for (let colIdx = 1; colIdx <= 13; colIdx++) {
        const cell = grandRow.getCell(colIdx);
        if (grandVals[colIdx] !== undefined) cell.value = grandVals[colIdx];
        cell.font = { name: 'Inter', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } }; // Dark Navy
        cell.alignment = { vertical: 'middle', horizontal: colIdx <= 4 ? 'left' : 'center' };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          bottom: { style: 'double', color: { argb: 'FF0F172A' } }, // Accounting Double Bottom Border
          left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
        };
      }

      curRow += 2; // Spacer

      // -------------------------------------------------------------------------
      // SECTION 2: ANALITIK 5 PILAR SMART & TOP KATEGORI KELUHAN
      // -------------------------------------------------------------------------
      const sec2Header = summarySheet.getRow(curRow++);
      sec2Header.height = 24;
      sec2Header.getCell(1).value = 'II. DISTRIBUSI PILAR BUDAYA SMART & TOP KATEGORI KELUHAN VOC';
      sec2Header.getCell(1).font = { name: 'Inter', size: 10.5, bold: true, color: { argb: 'FF0F172A' } };

      // Table 2A: 5 Pilar SMART
      const smartTh = summarySheet.getRow(curRow++);
      smartTh.height = 24;
      const smartHeaders = ['Pilar Nilai SMART', 'Definisi Fokus Budaya Mutu', 'Total Kasus', '% Porsi Kasus', 'Kasus Selesai', 'Rata-rata CSAT'];
      smartHeaders.forEach((h, idx) => {
        const cell = smartTh.getCell(idx + 1);
        cell.value = h;
        cell.font = { name: 'Inter', size: 9, bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } }; // Slate 800
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.border = borderSoft;
      });

      const smartMeta: Record<string, { label: string; desc: string }> = {
        'Sehat': { label: '🟢 Sehat', desc: 'Keselamatan berkendara, kesehatan fisik, dan kepatuhan K3' },
        'Melayani': { label: '🔵 Melayani', desc: 'Sikap ramah, respon tanggap, empati, dan etika komunikasi' },
        'Ahli': { label: '🟣 Ahli', desc: 'Keterampilan teknis mengemudi, ketepatan waktu, dan rute' },
        'Rapi': { label: '🟠 Rapi', desc: 'Kebersihan unit armada, kelengkapan seragam, dan identitas' },
        'Terpercaya': { label: '🟡 Terpercaya', desc: 'Kejujuran muatan, integritas penanganan, dan SOP kerja' },
        'Lainnya': { label: '⚪ Lainnya / Umum', desc: 'Kategori masukan operasional umum tanpa tag pilar' }
      };

      Object.entries(smartPillars).forEach(([pKey, pData]) => {
        if (pData.total === 0 && pKey === 'Lainnya') return;
        const sr = summarySheet.getRow(curRow++);
        sr.height = 20;
        const pct = natTotal > 0 ? (pData.total / natTotal) * 100 : 0;
        const avgR = pData.ratingCount > 0 ? (pData.sumRating / pData.ratingCount).toFixed(1) + ' ⭐' : '-';

        const rowVals = [
          smartMeta[pKey]?.label || pKey,
          smartMeta[pKey]?.desc || '-',
          pData.total,
          `${pct.toFixed(1)}%`,
          pData.closed,
          avgR
        ];

        rowVals.forEach((v, idx) => {
          const cell = sr.getCell(idx + 1);
          cell.value = v;
          cell.font = { name: 'Inter', size: 9 };
          cell.alignment = { vertical: 'middle', horizontal: idx <= 1 ? 'left' : 'center' };
          cell.border = borderSoft;
        });
      });

      curRow += 2; // Spacer

      // Table 2B: Top Kategori Keluhan
      const catTh = summarySheet.getRow(curRow++);
      catTh.height = 24;
      const catHeaders = ['Peringkat', 'Kategori Keluhan VOC', 'Total Kasus', '% Kontribusi', 'Kasus Selesai', 'Rata-rata Health Score'];
      catHeaders.forEach((h, idx) => {
        const cell = catTh.getCell(idx + 1);
        cell.value = h;
        cell.font = { name: 'Inter', size: 9, bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0284C7' } }; // Sky Blue
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.border = borderSoft;
      });

      const sortedCategories = Object.entries(categoryMap).sort((a, b) => b[1].total - a[1].total);
      sortedCategories.slice(0, 8).forEach(([catName, catData], idx) => {
        const cr = summarySheet.getRow(curRow++);
        cr.height = 20;
        const pct = natTotal > 0 ? (catData.total / natTotal) * 100 : 0;
        const avgH = catData.total > 0 ? catData.sumHealth / catData.total : 100;

        const rowVals = [
          `#${idx + 1}`,
          catName,
          catData.total,
          `${pct.toFixed(1)}%`,
          catData.closed,
          `${avgH.toFixed(1)}%`
        ];

        rowVals.forEach((v, cIdx) => {
          const cell = cr.getCell(cIdx + 1);
          cell.value = v;
          cell.font = { name: 'Inter', size: 9 };
          cell.alignment = { vertical: 'middle', horizontal: cIdx === 1 ? 'left' : 'center' };
          cell.border = borderSoft;
        });
      });

      curRow += 2; // Spacer

      // -------------------------------------------------------------------------
      // SECTION 3: EXECUTIVE INSIGHTS & STRATEGIC GUIDANCE (Italic Gray Callout)
      // -------------------------------------------------------------------------
      const sec3Header = summarySheet.getRow(curRow++);
      sec3Header.height = 22;
      sec3Header.getCell(1).value = 'III. EXECUTIVE INSIGHTS & REKOMENDASI STRATEGIS (PANDUAN MANAJEMEN & DIREKSI)';
      sec3Header.getCell(1).font = { name: 'Inter', size: 10, bold: true, color: { argb: 'FF0F172A' } };

      // Top problem branch & pillar detection
      const topBranchEntry = Object.entries(branchCountMap).sort((a, b) => b[1] - a[1])[0];
      const topBranchName = topBranchEntry ? topBranchEntry[0] : 'Seluruh Wilayah';
      const topBranchCount = topBranchEntry ? topBranchEntry[1] : 0;

      const topSmartEntry = Object.entries(smartPillars)
        .filter(([k]) => k !== 'Lainnya')
        .sort((a, b) => b[1].total - a[1].total)[0];
      const topSmartName = topSmartEntry ? topSmartEntry[0] : 'Operasional';
      const topSmartCount = topSmartEntry ? topSmartEntry[1].total : 0;

      const completionRate = natTotal > 0 ? ((natClosed / natTotal) * 100).toFixed(1) : '100.0';
      const pendingCount = natOpen + natOnProg + natReview;

      const insightBullets = [
        `* Rekomendasi Taktis & Temuan Eksekutif untuk Jajaran Manajemen Puncak (CEO / BOD / Operation Head):`,
        `1. Tingkat Resolusi Keseluruhan: Dari total ${natTotal} kasus terdata, sebanyak ${completionRate}% telah tuntas diselesaikan (Status Closed/Done). Skor rata-rata Response SLA nasional berada pada ${natRespPct.toFixed(1)}% dan Resolution SLA pada ${natResPct.toFixed(1)}%.`,
        `2. Wilayah Fokus Perhatian: Konsentrasi keluhan tertinggi terpusat pada Cabang ${topBranchName} (${topBranchCount} kasus). Disarankan agar Operation Lead dan Koordinator Area setempat meningkatkan frekuensi inspeksi armada dan pre-trip briefing.`,
        `3. Evaluasi Pilar Budaya Pengemudi: Pilar SMART yang paling banyak mengalami komplain adalah '${topSmartName}' (${topSmartCount} kasus). Diperlukan program pembinaan terarah (coaching/refreshment) agar pengemudi mematuhi standar pelayanan prima.`,
        `4. Mitigasi SLA & Kasus Berjalan: Terdapat ${pendingCount} tiket berstatus Open/On Progress/Review. Reviewer dan Section Head diimbau mempercepat proses validasi approval agar tidak terjadi pembengkakan penalti SLA dan menjaga Health Score korporat tetap di atas 85%.`,
        `5. Kepuasan Pelanggan (CSAT): Skor rata-rata survei pelanggan mencapai ${natAvgCsat}. Pertahankan kontinuitas verifikasi penutupan keluhan agar loyalitas dan tingkat retensi customer korporat tetap terlindungi.`
      ];

      insightBullets.forEach((bullet, bIdx) => {
        const br = summarySheet.getRow(curRow++);
        br.height = bIdx === 0 ? 20 : 22;
        summarySheet.mergeCells(curRow - 1, 1, curRow - 1, 13);
        const cell = br.getCell(1);
        cell.value = bullet;
        cell.font = {
          name: 'Inter',
          size: bIdx === 0 ? 9.5 : 9,
          italic: true,
          bold: bIdx === 0,
          color: { argb: bIdx === 0 ? 'FF0F172A' : 'FF475569' } // Italic Gray/Slate
        };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
        cell.border = {
          left: { style: 'medium', color: { argb: 'FF0284C7' } }, // Accent Left Border (Sky Blue)
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          top: bIdx === 0 ? { style: 'thin', color: { argb: 'FFE2E8F0' } } : undefined,
          bottom: bIdx === insightBullets.length - 1 ? { style: 'thin', color: { argb: 'FFE2E8F0' } } : undefined
        };
      });

      curRow += 2; // Spacer

      // -------------------------------------------------------------------------
      // SECTION 4: * PANDUAN & DEFINISI INDIKATOR KINERJA (KPI Footnotes & Legend)
      // -------------------------------------------------------------------------
      const sec4Header = summarySheet.getRow(curRow++);
      sec4Header.height = 22;
      sec4Header.getCell(1).value = 'IV. * PANDUAN & DEFINISI INDIKATOR KINERJA (FOOTNOTES & KPI GUIDELINES)';
      sec4Header.getCell(1).font = { name: 'Inter', size: 10, bold: true, color: { argb: 'FF0F172A' } };

      const footnoteItems = [
        `* 1. Total VOC: Jumlah kumulatif keluhan, komplain, kritik, atau saran dari pelanggan yang terdata dalam sistem pada rentang waktu yang diekspor.`,
        `* 2. Status Penanganan Tiket:`,
        `     - Open / Draft: Tiket baru terdaftar di sistem dan sedang menunggu alokasi tindakan/investigasi (Step 1).`,
        `     - On Progress: Tiket sedang diinvestigasi di lapangan, analisis akar masalah (SMART), dan proses tindakan CAPA (Step 2 & Step 3).`,
        `     - In Review: Tindakan fisik telah 100% selesai oleh Operation Lead dan sedang menunggu validasi / keputusan persetujuan Reviewer (Section Head).`,
        `     - Closed / Done: Solusi disetujui (Approved) secara resmi oleh Reviewer, status tiket tuntas, dan proses Customer Feedback CSAT aktif.`,
        `* 3. % Response SLA: Persentase kepatuhan kecepatan respon awal (status beralih dari Open ke Investigasi) dalam batas waktu standar 24–48 jam sejak komplain diterima (Target Korporat: ≥ 90.0%).`,
        `* 4. % Resolution SLA: Persentase kepatuhan penyelesaian tuntas tiket hingga closing dalam batas waktu resolusi yang ditetapkan (Target Korporat: ≥ 85.0%).`,
        `* 5. Health Score (%): Indeks komposit kesehatan kualitas tiket dengan baseline 100%. Poin berkurang jika: Over SLA (-20 poin), Tiket Dikembalikan/Returned (-15 poin), atau Kasus Tereskalasi (-10 poin). Kategori: 🟢 Prima (≥85%), 🟡 Perhatian (70–84%), 🔴 Kritis (<70%).`,
        `* 6. CSAT (Customer Satisfaction): Rata-rata penilaian kepuasan langsung dari customer terhadap hasil penanganan komplain, berskala 1.0 s/d 5.0 bintang.`,
        `* 7. 5 Pilar SMART Value Budaya Pengemudi DMS:`,
        `     - Sehat: Menjaga keselamatan berkendara (defensive driving), kesehatan fisik prima, dan kepatuhan K3 operasional.`,
        `     - Melayani: Bersikap ramah, respon cepat, peduli, dan menjaga etika komunikasi profesional kepada pelanggan.`,
        `     - Ahli: Memiliki kecakapan teknis mengemudi, efisiensi rute, ketepatan waktu, dan pemahaman kendaraan yang baik.`,
        `     - Rapi: Menjaga kebersihan armada truk/kendaraan, kerapian seragam resmi, kelengkapan APD, dan dokumen pengiriman.`,
        `     - Terpercaya: Berintegritas tinggi, menjaga keutuhan & keamanan muatan customer, serta patuh pada SOP perusahaan.`,
        `* 8. Batasan Akses Data (RBAC Scope): Data yang disajikan dalam lembar rekapitulasi ini secara otomatis mematuhi batasan wewenang login pengguna (misal: OL hanya merangkum tiket miliknya, sedangkan Admin & Reviewer merangkum seluruh tiket nasional).`
      ];

      footnoteItems.forEach((fn, fIdx) => {
        const fnRow = summarySheet.getRow(curRow++);
        fnRow.height = 18;
        summarySheet.mergeCells(curRow - 1, 1, curRow - 1, 13);
        const cell = fnRow.getCell(1);
        cell.value = fn;
        cell.font = {
          name: 'Inter',
          size: 8.5,
          italic: true,
          color: { argb: 'FF64748B' } // Muted Gray/Slate
        };
        cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
      });

      // Write to a buffer and trigger browser download
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `VOC_Executive_Report_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      onShowToast('Berhasil mengekspor Laporan Eksekutif Multi-Sheet ke XLSX!', 'success');
    } catch (error) {
      console.error('Error generating XLSX file:', error);
      onShowToast('Gagal mengekspor data ke XLSX', 'error');
    }
  };

  // Render Skeleton rows to ensure stable layout when loading
  // Render Skeleton rows to ensure stable layout when loading (11 columns single-line)
  const renderSkeletons = () => {
    return Array.from({ length: 6 }).map((_, idx) => (
      <tr key={`skeleton-${idx}`} className="animate-pulse border-b border-slate-100 h-10">
        <td className="px-3.5 py-2"><div className="h-3.5 bg-slate-200 rounded w-24"></div></td>
        <td className="px-3 py-2"><div className="h-3 bg-slate-100 rounded w-20"></div></td>
        <td className="px-3 py-2"><div className="h-3 bg-slate-100 rounded w-16"></div></td>
        <td className="px-3 py-2"><div className="h-3 bg-slate-100 rounded w-20"></div></td>
        <td className="px-3 py-2"><div className="h-3 bg-slate-200 rounded w-28"></div></td>
        <td className="px-3 py-2"><div className="h-3 bg-slate-100 rounded w-28"></div></td>
        <td className="px-3.5 py-2"><div className="h-3 bg-slate-100 rounded w-44"></div></td>
        <td className="px-2 py-2 text-center"><div className="h-3 bg-slate-100 rounded w-10 mx-auto"></div></td>
        <td className="px-3 py-2 text-center"><div className="h-4 bg-slate-100 rounded-full w-16 mx-auto"></div></td>
        <td className="px-3 py-2"><div className="h-3 bg-slate-100 rounded w-20"></div></td>
        <td className="px-3 py-2 text-right"><div className="h-6 bg-slate-100 rounded w-14 ml-auto"></div></td>
      </tr>
    ));
  };

  return (
    <div className="space-y-3 font-sans no-print">
      {/* 1. Unified Operational Filter & Action Bar */}
      <GlobalFilterBar
        filters={globalFilters}
        setFilters={setGlobalFilters}
        search={globalSearch}
        setSearch={setGlobalSearch}
        tickets={tickets}
        rightActions={
          <div className="flex items-center gap-2">
            {/* Segmented Utility Buttons: Export, Import, Reload */}
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white shadow-2xs overflow-hidden divide-x divide-slate-200">
              {canExportReports && (
                <button
                  type="button"
                  onClick={handleExportXLSX}
                  className="px-2.5 py-1.5 hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-semibold"
                  title="Export list to XLSX (Excel)"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500" />
                  <span className="hidden sm:inline">Export</span>
                </button>
              )}

              {canImportBulk && (
                <button
                  type="button"
                  onClick={() => {
                    setParsedRows([]);
                    setIsImportModalOpen(true);
                  }}
                  className="px-2.5 py-1.5 hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-semibold"
                  title="Import from XLSX (Excel)"
                >
                  <Upload className="w-3.5 h-3.5 text-slate-500" />
                  <span className="hidden sm:inline">Import</span>
                </button>
              )}

              <button
                type="button"
                onClick={fetchTickets}
                className="px-2.5 py-1.5 hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-semibold"
                title="Refresh Live Database"
                disabled={loading}
              >
                <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Reload</span>
              </button>
            </div>

            {/* Primary Action Button */}
            {canCreate && (
              <button
                type="button"
                onClick={() => onNavigate('wizard')}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs shadow-emerald-600/20 shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Register New VOC</span>
              </button>
            )}
          </div>
        }
      />

      {/* 4. VOC Registry Workspace Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden flex flex-col">
        <div className="overflow-x-auto relative flex-1">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold text-[11px] uppercase tracking-wider sticky top-0 bg-slate-50 z-10 select-none">
                <th className="px-3.5 py-2.5 w-[140px] min-w-[130px]">No. Tiket</th>
                <th className="px-3 py-2.5 w-[115px] min-w-[110px]">Tanggal</th>
                <th className="px-3 py-2.5 w-[95px] min-w-[90px]">Jenis</th>
                <th className="px-3 py-2.5 w-[115px] min-w-[110px]">Cabang</th>
                <th className="px-3 py-2.5 w-[145px] min-w-[130px]">Driver</th>
                <th className="px-3 py-2.5 w-[160px] min-w-[140px]">Pelanggan</th>
                <th className="px-3.5 py-2.5 min-w-[220px] max-w-[320px]">Ringkasan</th>
                <th className="px-2 py-2.5 text-center w-[85px] min-w-[80px]">Prioritas</th>
                <th className="px-3 py-2.5 text-center w-[120px] min-w-[110px]">Status</th>
                <th className="px-3 py-2.5 w-[130px] min-w-[120px]">PIC Lead</th>
                <th className={`px-3 py-2.5 text-right w-[95px] min-w-[90px] bg-slate-50 text-slate-600 ${
                  enableStickyActions
                    ? 'md:sticky md:right-0 z-20 border-l border-slate-200/80 shadow-[-4px_0_6px_-2px_rgba(0,0,0,0.03)]'
                    : ''
                }`}>Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {loading ? (
                renderSkeletons()
              ) : paginatedTickets.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-16 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-3">
                      <AlertTriangle className="w-10 h-10 text-slate-300 animate-bounce" />
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-slate-800">No VOC tickets found</p>
                        <p className="text-xs text-slate-400">Try adjusting your active search filters or register a new complaint ticket.</p>
                      </div>
                      <button
                        onClick={() => onNavigate('wizard')}
                        className="mt-2 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Register Ticket</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedTickets.map(t => {
                  const normalizedStatus = t.status ? t.status.toUpperCase() : 'OPEN';

                  // Soft corporate status pill styles (Section 7.2 of Blueprint Guide)
                  let statusStyle = 'bg-slate-100 text-slate-700 border-slate-200';
                  if (normalizedStatus === 'OPEN' || normalizedStatus === 'NEW') {
                    statusStyle = 'bg-slate-100 text-slate-700 border-slate-200';
                  } else if (normalizedStatus === 'ON PROGRESS' || normalizedStatus === 'ON_PROGRESS' || normalizedStatus === 'UNDER INVESTIGATION' || normalizedStatus === 'ACTION IN PROGRESS' || normalizedStatus === 'RETURNED') {
                    statusStyle = 'bg-blue-50 text-blue-700 border-blue-200';
                  } else if (normalizedStatus === 'COMPLETE') {
                    statusStyle = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                  } else if (normalizedStatus === 'REVIEW' || normalizedStatus === 'NEED REVIEW' || normalizedStatus === 'NEED_REVIEW' || normalizedStatus === 'PENDING REVIEW' || normalizedStatus === 'PENDING_REVIEW' || normalizedStatus === 'WAITING APPROVAL') {
                    statusStyle = 'bg-amber-50 text-amber-800 border-amber-200';
                  } else if (normalizedStatus === 'DONE' || normalizedStatus === 'CLOSED' || normalizedStatus === 'APPROVED') {
                    statusStyle = 'bg-emerald-50 text-emerald-800 border-emerald-200';
                  }

                  // Subtle indicator for Jenis VOC
                  const getVocTypeIndicator = () => {
                    const vType = t.voc_type || 'Komplain';
                    if (vType === 'Pujian') {
                      return (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 whitespace-nowrap">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"></span>
                          Pujian
                        </span>
                      );
                    }
                    if (vType === 'Kritik') {
                      return (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-700 whitespace-nowrap">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0"></span>
                          Kritik
                        </span>
                      );
                    }
                    if (vType === 'Saran') {
                      return (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-sky-700 whitespace-nowrap">
                          <span className="w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0"></span>
                          Saran
                        </span>
                      );
                    }
                    return (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-rose-700 whitespace-nowrap">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0"></span>
                        Komplain
                      </span>
                    );
                  };

                  // Subtle indicator for Priority
                  const getPriorityIndicator = () => {
                    if (t.priority === 'HIGH') {
                      return (
                        <span className="inline-flex items-center gap-1 font-semibold text-[11px] text-rose-700 whitespace-nowrap">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0"></span>
                          High
                        </span>
                      );
                    }
                    return (
                      <span className="inline-flex items-center gap-1 font-normal text-[11px] text-slate-500 whitespace-nowrap">
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0"></span>
                        Low
                      </span>
                    );
                  };

                  return (
                    <tr key={t.voc_number} className="hover:bg-slate-50/80 transition-colors border-b border-slate-100 h-10 group">
                      {/* Column 1: No. Tiket */}
                      <td className="px-3.5 py-2 whitespace-nowrap">
                        <span
                          onClick={() => onNavigate('detail', t.voc_number)}
                          title="Lihat Detail Tiket VOC"
                          className="font-mono text-xs font-semibold text-slate-900 hover:text-emerald-600 hover:underline cursor-pointer transition-colors"
                        >
                          {t.voc_number}
                        </span>
                      </td>

                      {/* Column 2: Tanggal */}
                      <td className="px-3 py-2 whitespace-nowrap text-[11px] text-slate-500 font-normal">
                        {formatDate(t.received_date, true)}
                      </td>

                      {/* Column 3: Jenis */}
                      <td className="px-3 py-2 whitespace-nowrap">
                        {getVocTypeIndicator()}
                      </td>

                      {/* Column 4: Cabang */}
                      <td className="px-3 py-2 whitespace-nowrap text-xs text-slate-700 font-normal">
                        {t.branch || '-'}
                      </td>

                      {/* Column 5: Driver */}
                      <td className="px-3 py-2 whitespace-nowrap text-xs font-semibold text-slate-900 truncate max-w-[145px]" title={t.driver_name}>
                        {t.driver_name || '-'}
                      </td>

                      {/* Column 6: Pelanggan */}
                      <td className="px-3 py-2 whitespace-nowrap text-xs text-slate-600 font-normal truncate max-w-[160px]" title={t.customer}>
                        {t.customer || '-'}
                      </td>

                      {/* Column 7: Ringkasan (Single-line truncate) */}
                      <td className="px-3.5 py-2 whitespace-nowrap text-xs text-slate-600 truncate max-w-[320px]" title={t.complaint_detail}>
                        {t.category && (!t.voc_type || t.voc_type === 'Komplain') && t.category.toUpperCase() !== 'KOMPLAIN' && (
                          <span className="font-semibold text-slate-700 mr-1.5">
                            [{t.category}]
                          </span>
                        )}
                        <span>{t.complaint_detail || '-'}</span>
                      </td>

                      {/* Column 8: Prioritas */}
                      <td className="px-2 py-2 whitespace-nowrap text-center">
                        {getPriorityIndicator()}
                      </td>

                      {/* Column 9: Status (Soft Corporate Pill) */}
                      <td className="px-3 py-2 whitespace-nowrap text-center">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusStyle} whitespace-nowrap`}>
                          {translateStatus(t.status)}
                        </span>
                      </td>

                      {/* Column 10: PIC Lead */}
                      <td className="px-3 py-2 whitespace-nowrap text-xs text-slate-600 truncate max-w-[130px]" title={t.operation_lead || 'Unassigned'}>
                        {t.operation_lead || <span className="text-slate-400 italic font-normal">Unassigned</span>}
                      </td>

                      {/* Column 11: Aksi */}
                      <td className={`px-3 py-1.5 text-right whitespace-nowrap bg-white group-hover:bg-slate-50 ${
                        enableStickyActions
                          ? 'md:sticky md:right-0 z-10 border-l border-slate-200/80 shadow-[-4px_0_6px_-2px_rgba(0,0,0,0.03)]'
                          : ''
                      }`}>
                        <div className="flex justify-end items-center gap-1">
                          {/* Review button if needs approval */}
                          {(normalizedStatus === 'COMPLETE' || normalizedStatus === 'REVIEW' || normalizedStatus === 'NEED REVIEW' || normalizedStatus === 'NEED_REVIEW' || normalizedStatus === 'PENDING REVIEW' || normalizedStatus === 'PENDING_REVIEW' || normalizedStatus === 'WAITING APPROVAL') && canApprove && (
                            <button
                              onClick={() => {
                                setReviewingTicket(t);
                                setReviewNotes('');
                                setReviewDecision('Approve');
                                setReviewRating(5);
                                setActiveReviewTab('complaint');
                                setImageLoadError(false);
                              }}
                              className="p-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-md transition-all border border-amber-200 shadow-2xs hover:scale-105 active:scale-95 cursor-pointer"
                              title="Review & Approve VOC"
                            >
                              <Shield className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* View Detail */}
                          <button
                            onClick={() => onNavigate('detail', t.voc_number)}
                            className="p-1.5 bg-white hover:bg-slate-100 text-slate-600 rounded-md transition-all border border-slate-200 shadow-2xs hover:scale-105 active:scale-95 cursor-pointer"
                            title="Lihat Detail Lengkap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {/* Edit Wizard */}
                          <button
                            onClick={() => onNavigate('wizard', t.voc_number)}
                            className="p-1.5 bg-white hover:bg-emerald-50 text-emerald-600 rounded-md transition-all border border-slate-200 hover:border-emerald-200 shadow-2xs hover:scale-105 active:scale-95 cursor-pointer"
                            title="Buka di Form Wizard"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          {/* Delete Record (Administrator Only) */}
                          {canDelete && (
                            <button
                              onClick={() => handleDeleteTicket(t.voc_number)}
                              className="p-1.5 bg-white text-rose-500 hover:text-rose-700 hover:bg-rose-50 border border-rose-200 hover:border-rose-300 rounded-md transition-all shadow-2xs hover:scale-105 active:scale-95 cursor-pointer"
                              title="Hapus Permanen Tiket VOC (Administrator)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* 5. Sticky Bottom Pagination Bar */}
        <div className="bg-slate-50/80 backdrop-blur-xs border-t border-slate-200 px-5 py-2.5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 z-10 font-sans select-none">
          <div className="flex items-center gap-4">
            {/* Rows list choice */}
            <div className="flex items-center gap-1.5">
              <span>Rows per page:</span>
              <select
                value={rowsPerPage}
                onChange={e => {
                  setRowsPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="px-1.5 py-1 bg-white border border-slate-200 rounded-md text-xs text-slate-700 font-medium focus:outline-none focus:border-emerald-500 cursor-pointer"
              >
                {[5, 10, 20, 50, 100].map(val => (
                  <option key={val} value={val}>{val}</option>
                ))}
              </select>
            </div>

            {/* Total counter tracker */}
            <span>
              Showing <span className="font-semibold text-slate-800">{totalRecords > 0 ? (currentPage - 1) * rowsPerPage + 1 : 0}</span> to{' '}
              <span className="font-semibold text-slate-800">{Math.min(currentPage * rowsPerPage, totalRecords)}</span> of{' '}
              <span className="font-semibold text-slate-800">{totalRecords}</span> records
            </span>
          </div>

          <div className="flex items-center gap-6">
            {/* Prev/Next arrows with limit bindings */}
            <div className="flex items-center gap-1">
              <button
                onClick={() => setCurrentPage(1)}
                disabled={currentPage === 1}
                className="p-1 bg-white border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-30 disabled:hover:bg-white transition-colors cursor-pointer"
                title="First Page"
              >
                <ChevronsLeft className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                disabled={currentPage === 1}
                className="p-1 bg-white border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-30 disabled:hover:bg-white transition-colors cursor-pointer"
                title="Previous Page"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              
              <span className="mx-2 text-xs">
                Page <span className="font-bold text-slate-800">{currentPage}</span> of{' '}
                <span className="font-bold text-slate-800">{totalPages}</span>
              </span>

              <button
                onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                disabled={currentPage === totalPages}
                className="p-1 bg-white border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-30 disabled:hover:bg-white transition-colors cursor-pointer"
                title="Next Page"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setCurrentPage(totalPages)}
                disabled={currentPage === totalPages}
                className="p-1 bg-white border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-30 disabled:hover:bg-white transition-colors cursor-pointer"
                title="Last Page"
              >
                <ChevronsRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Quick jump input option */}
            <form onSubmit={handlePageJump} className="flex items-center gap-1.5">
              <span>Go to Page:</span>
              <input
                type="text"
                placeholder={currentPage.toString()}
                value={jumpPageInput}
                onChange={e => setJumpPageInput(e.target.value)}
                className="w-10 px-1 py-1 bg-white border border-slate-200 rounded text-xs text-slate-700 text-center font-bold focus:outline-none focus:border-emerald-500"
              />
            </form>
          </div>
        </div>
      </div>

      {/* 6. Executive 2-Panel Operational Review Modal Dialog */}
      {reviewingTicket && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center z-50 p-2 sm:p-4 overflow-y-auto">
          <form
            onSubmit={handleReviewSubmit}
            className="bg-white rounded-2xl md:rounded-3xl border border-slate-200 shadow-2xl max-w-5xl w-full max-h-[96vh] sm:max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in duration-150"
          >
            {/* Modal Header */}
            <div className="px-4 sm:px-6 py-3 sm:py-4 bg-slate-50/90 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center font-bold">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-800">Verifikasi & Review VOC {reviewingTicket.voc_number}</h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                      {reviewingTicket.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Verifikasi 3 dokumen pembuktian dan tetapkan evaluasi penanganan operasional.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReviewingTicket(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer"
                title="Tutup Modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body: 2 Panel Grid */}
            <div className="grid grid-cols-1 md:grid-cols-12 flex-1 overflow-y-auto divide-y md:divide-y-0 md:divide-x divide-slate-200">
              {/* Left Panel: 3 Dokumen Bukti Pratinjau (md:col-span-6) */}
              <div className="md:col-span-6 p-3 sm:p-5 bg-slate-50/40 flex flex-col space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-blue-600" />
                    Pratinjau Dokumen Bukti (3 Lampiran)
                  </span>
                  <span className="text-[10px] text-slate-400 font-semibold">
                    {[reviewingTicket.attachment_url, reviewingTicket.attendance_doc_url, reviewingTicket.minutes_doc_url].filter(Boolean).length}/3 Tersedia
                  </span>
                </div>

                {/* 3 Document Tabs */}
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-200/70 rounded-xl">
                  {/* Tab 1: Bukti Keluhan */}
                  <button
                    type="button"
                    onClick={() => { setActiveReviewTab('complaint'); setImageLoadError(false); }}
                    className={`py-2 px-2 rounded-lg text-left transition-all cursor-pointer flex flex-col ${
                      activeReviewTab === 'complaint'
                        ? 'bg-white text-blue-900 shadow-xs font-bold'
                        : 'text-slate-600 hover:bg-white/60 font-medium'
                    }`}
                  >
                    <span className="text-[10px] sm:text-[11px] font-bold truncate">1. <span className="hidden sm:inline">Bukti </span>Keluhan</span>
                    <span className="text-[9px] flex items-center gap-1 mt-0.5">
                      {reviewingTicket.attachment_url ? (
                        <span className="text-emerald-600 font-bold">● Ada</span>
                      ) : (
                        <span className="text-slate-400">○ Kosong</span>
                      )}
                    </span>
                  </button>

                  {/* Tab 2: Dokumen Absen */}
                  <button
                    type="button"
                    onClick={() => { setActiveReviewTab('attendance'); setImageLoadError(false); }}
                    className={`py-2 px-2 rounded-lg text-left transition-all cursor-pointer flex flex-col ${
                      activeReviewTab === 'attendance'
                        ? 'bg-white text-indigo-900 shadow-xs font-bold'
                        : 'text-slate-600 hover:bg-white/60 font-medium'
                    }`}
                  >
                    <span className="text-[10px] sm:text-[11px] font-bold truncate">2. <span className="hidden sm:inline">Dokumen </span>Absen</span>
                    <span className="text-[9px] flex items-center gap-1 mt-0.5">
                      {reviewingTicket.attendance_doc_url ? (
                        <span className="text-emerald-600 font-bold">● Ada</span>
                      ) : (
                        <span className="text-slate-400">○ Kosong</span>
                      )}
                    </span>
                  </button>

                  {/* Tab 3: Dokumen Notulensi */}
                  <button
                    type="button"
                    onClick={() => { setActiveReviewTab('minutes'); setImageLoadError(false); }}
                    className={`py-2 px-2 rounded-lg text-left transition-all cursor-pointer flex flex-col ${
                      activeReviewTab === 'minutes'
                        ? 'bg-white text-teal-900 shadow-xs font-bold'
                        : 'text-slate-600 hover:bg-white/60 font-medium'
                    }`}
                  >
                    <span className="text-[10px] sm:text-[11px] font-bold truncate">3. Notulensi</span>
                    <span className="text-[9px] flex items-center gap-1 mt-0.5">
                      {reviewingTicket.minutes_doc_url ? (
                        <span className="text-emerald-600 font-bold">● Ada</span>
                      ) : (
                        <span className="text-slate-400">○ Kosong</span>
                      )}
                    </span>
                  </button>
                </div>

                {/* Document Viewer Frame */}
                <div className="min-h-[280px] h-[340px] sm:h-[400px] md:h-full md:min-h-[440px] flex-1 bg-slate-100/60 rounded-2xl border border-slate-200/90 p-2.5 sm:p-3 flex flex-col relative overflow-hidden">
                  {(() => {
                    const currentDocUrl = activeReviewTab === 'complaint'
                      ? reviewingTicket.attachment_url
                      : activeReviewTab === 'attendance'
                      ? reviewingTicket.attendance_doc_url
                      : reviewingTicket.minutes_doc_url;

                    const docLabel = activeReviewTab === 'complaint'
                      ? 'Lampiran Bukti Keluhan'
                      : activeReviewTab === 'attendance'
                      ? 'Dokumen Absen Pembinaan Driver'
                      : 'Dokumen Notulensi Pembinaan Driver';

                    if (!currentDocUrl) {
                      return (
                        <div className="flex-1 flex flex-col items-center justify-center text-center p-6 space-y-2">
                          <div className="w-12 h-12 rounded-full bg-slate-200/80 flex items-center justify-center text-slate-400">
                            <FileText className="w-6 h-6" />
                          </div>
                          <h4 className="text-xs font-bold text-slate-700">Berkas Belum Diunggah</h4>
                          <p className="text-[11px] text-slate-400 max-w-xs leading-relaxed">
                            {activeReviewTab === 'complaint'
                              ? 'Tidak ada bukti keluhan awal yang dilampirkan pada Step 1.'
                              : activeReviewTab === 'attendance'
                              ? 'Operation Lead belum melampirkan dokumen absen pembinaan di Step 2.'
                              : 'Operation Lead belum melampirkan dokumen notulensi bimbingan di Step 2.'}
                          </p>
                        </div>
                      );
                    }

                    const isPdf = currentDocUrl.toLowerCase().endsWith('.pdf');
                    const isImg = currentDocUrl.toLowerCase().match(/\.(jpg|jpeg|png|webp|gif)/) || currentDocUrl.startsWith('data:image');

                    return (
                      <div className="w-full h-full flex flex-col min-h-0 gap-2">
                        {/* Top Viewer Bar */}
                        <div className="w-full flex items-center justify-between bg-white/90 backdrop-blur-xs px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-200/70 shadow-2xs shrink-0">
                          <div className="flex items-center gap-1.5 min-w-0 pr-2">
                            {isPdf ? (
                              <FileText className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            ) : isImg ? (
                              <Eye className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                            ) : (
                              <FileText className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            )}
                            <span
                              className="truncate max-w-[140px] sm:max-w-[240px] font-mono text-[10px] sm:text-[11px] text-slate-700 font-semibold"
                              title={currentDocUrl.split('/').pop() || currentDocUrl}
                            >
                              {decodeURIComponent(currentDocUrl.split('/').pop() || currentDocUrl)}
                            </span>
                          </div>
                          <a
                            href={formatAttachmentUrl(currentDocUrl)}
                            target="_blank"
                            rel="noreferrer"
                            className="text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 text-[11px] font-bold shrink-0 cursor-pointer"
                            title="Buka berkas di tab browser baru"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Tab Baru</span>
                          </a>
                        </div>

                        {/* Preview Area (Centered & scales cleanly to fill container) */}
                        <div className="flex-1 w-full min-h-0 rounded-xl overflow-hidden bg-white border border-slate-200/90 shadow-2xs flex items-center justify-center relative">
                          {isImg ? (
                            <img
                              src={formatAttachmentUrl(currentDocUrl)}
                              alt={docLabel}
                              onError={() => setImageLoadError(true)}
                              className="w-full h-full max-h-full max-w-full object-contain p-1.5"
                            />
                          ) : isPdf ? (
                            <iframe
                              src={formatAttachmentUrl(currentDocUrl)}
                              title={docLabel}
                              className="w-full h-full border-0 bg-white"
                            />
                          ) : (
                            <div className="text-center p-4">
                              <FileText className="w-10 h-10 text-slate-400 mx-auto mb-2" />
                              <span className="text-xs font-bold text-slate-700 block mb-2">{docLabel}</span>
                              <a
                                href={formatAttachmentUrl(currentDocUrl)}
                                target="_blank"
                                rel="noreferrer"
                                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-colors"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                Unduh / Buka Berkas
                              </a>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Right Panel: Keputusan & Evaluasi Reviewer (md:col-span-6) */}
              <div className="md:col-span-6 p-3.5 sm:p-5 bg-white flex flex-col justify-between space-y-4">
                <div className="space-y-3.5">
                  {/* Executive Briefing Card */}
                  <div className="bg-slate-50/90 rounded-2xl border border-slate-200/90 overflow-hidden shadow-2xs">
                    {/* Header Context: Customer, Driver, OL & Badges */}
                    <div className="p-3 bg-slate-100/80 border-b border-slate-200/80 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                          Ringkasan Penanganan & Resolusi OL
                        </span>
                        <div className="flex items-center gap-1.5">
                          {reviewingTicket.category && (
                            <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200/60">
                              {reviewingTicket.category}
                            </span>
                          )}
                          <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                            reviewingTicket.priority === 'HIGH'
                              ? 'bg-rose-100 text-rose-700 border border-rose-200'
                              : 'bg-slate-200 text-slate-700 border border-slate-300/60'
                          }`}>
                            {reviewingTicket.priority || 'NORMAL'}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-[11px] pt-0.5">
                        <div className="min-w-0">
                          <span className="text-[9px] text-slate-400 block font-medium">Customer</span>
                          <span className="font-bold text-slate-800 truncate block" title={reviewingTicket.customer}>
                            {reviewingTicket.customer}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="text-[9px] text-slate-400 block font-medium">Pengemudi</span>
                          <span className="font-bold text-slate-800 truncate block" title={reviewingTicket.driver_name || reviewingTicket.driver_id || '—'}>
                            {reviewingTicket.driver_name || reviewingTicket.driver_id || '—'}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="text-[9px] text-slate-400 block font-medium">Operation Lead</span>
                          <span className="font-bold text-slate-800 truncate block" title={reviewingTicket.operation_lead || '—'}>
                            {reviewingTicket.operation_lead || '—'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 4 Strategic Key Points (Scannable for Reviewer) */}
                    <div className="p-3 space-y-2.5 max-h-[220px] overflow-y-auto text-xs">
                      {/* Poin 1: Kronologi Keluhan */}
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold text-amber-800 uppercase tracking-wide">
                          <AlertCircle className="w-3 h-3 text-amber-600 shrink-0" />
                          <span>1. Kronologi Keluhan Customer</span>
                        </div>
                        <div className="text-[11px] font-medium text-slate-700 bg-white p-2.5 rounded-xl border border-amber-200/50 leading-relaxed shadow-2xs">
                          {reviewingTicket.complaint_detail || <span className="text-slate-400 italic">— Belum diisi oleh OL —</span>}
                        </div>
                      </div>

                      {/* Poin 2: Analisis Akar Masalah (Root Cause) */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] font-bold text-indigo-800 uppercase tracking-wide">
                          <span className="flex items-center gap-1.5">
                            <Search className="w-3 h-3 text-indigo-600 shrink-0" />
                            <span>2. Analisis Akar Masalah (Root Cause)</span>
                          </span>
                          {reviewingTicket.root_cause_category && (
                            <span className="text-[9px] font-semibold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/60 normal-case">
                              {reviewingTicket.root_cause_category}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-medium text-slate-700 bg-white p-2.5 rounded-xl border border-indigo-200/50 leading-relaxed shadow-2xs">
                          {reviewingTicket.investigation_notes || <span className="text-slate-400 italic">— Belum diisi oleh OL —</span>}
                        </div>
                      </div>

                      {/* Poin 3: Tindakan Korektif (CAPA) */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] font-bold text-blue-800 uppercase tracking-wide">
                          <span className="flex items-center gap-1.5">
                            <Wrench className="w-3 h-3 text-blue-600 shrink-0" />
                            <span>3. Tindakan Korektif (CAPA)</span>
                          </span>
                          <span className="text-[9px] text-emerald-600 font-semibold normal-case">
                            ✓ Cross-check Bukti di Panel Kiri
                          </span>
                        </div>
                        <div className="text-[11px] font-medium text-slate-700 bg-white p-2.5 rounded-xl border border-blue-200/50 leading-relaxed shadow-2xs">
                          {reviewingTicket.corrective_action || <span className="text-slate-400 italic">— Belum diisi oleh OL —</span>}
                        </div>
                      </div>

                      {/* Poin 4: Tindakan Preventif & Kesepakatan Customer */}
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-800 uppercase tracking-wide">
                          <ShieldCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                          <span>4. Tindakan Preventif & Kesepakatan Customer</span>
                        </div>
                        <div className="text-[11px] font-medium text-slate-700 bg-white p-2.5 rounded-xl border border-emerald-200/50 leading-relaxed shadow-2xs">
                          {reviewingTicket.preventive_action || reviewingTicket.solution || <span className="text-slate-400 italic">— Belum diisi oleh OL —</span>}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Decision Selector */}
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Keputusan Reviewer *
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setReviewDecision('Approve')}
                        className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          reviewDecision === 'Approve'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-400 ring-2 ring-emerald-100 shadow-xs'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        🟢 Setujui (Approve)
                      </button>
                      <button
                        type="button"
                        onClick={() => setReviewDecision('Return')}
                        className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          reviewDecision === 'Return'
                            ? 'bg-rose-50 text-rose-700 border-rose-400 ring-2 ring-rose-100 shadow-xs'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        🔴 Kembalikan (Return)
                      </button>
                    </div>
                  </div>

                  {/* Rating Performa OL (Hanya jika Approve) */}
                  {reviewDecision === 'Approve' && (
                    <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="block text-[11px] font-bold text-amber-900 uppercase tracking-wide">
                          Penilaian Evaluasi Performa OL *
                        </label>
                        <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                          {reviewRating === 1 && '⭐1 - Sangat Buruk'}
                          {reviewRating === 2 && '⭐2 - Buruk'}
                          {reviewRating === 3 && '⭐3 - Cukup'}
                          {reviewRating === 4 && '⭐4 - Baik'}
                          {reviewRating === 5 && '⭐5 - Sangat Baik'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 pt-0.5">
                        {[1, 2, 3, 4, 5].map(star => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setReviewRating(star)}
                            className={`p-1 rounded-md text-base transition-transform hover:scale-110 cursor-pointer ${
                              star <= reviewRating ? 'text-amber-500 font-bold' : 'text-slate-300'
                            }`}
                            title={`Rating ${star} Star`}
                          >
                            ★
                          </button>
                        ))}
                        <span className="text-xs font-black text-slate-700 ml-2">
                          {reviewRating} / 5
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Textarea for Notes / Rejection Reason */}
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      {reviewDecision === 'Approve' ? 'Catatan Review Penutupan (Opsional)' : 'Alasan Penolakan / Pengembalian ke OL *'}
                    </label>
                    <textarea
                      required={reviewDecision === 'Return'}
                      rows={3}
                      value={reviewNotes}
                      onChange={e => setReviewNotes(e.target.value)}
                      placeholder={
                        reviewDecision === 'Approve'
                          ? 'Tuliskan catatan verifikasi atau arahan penutupan (opsional)...'
                          : 'Tuliskan bagian mana yang perlu diperbaiki oleh OL (wajib)...'
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:border-blue-500 transition-colors resize-none placeholder:text-slate-400 font-medium text-slate-800"
                    />
                  </div>

                  {/* Reviewer Metadata */}
                  <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200/60 text-[11px] text-slate-600">
                    <div>
                      <span className="text-[9px] uppercase text-slate-400 block font-bold">Reviewer</span>
                      <span className="font-semibold text-slate-800">{user?.username}</span>
                    </div>
                    <div>
                      <span className="text-[9px] uppercase text-slate-400 block font-bold">Role</span>
                      <span className="font-semibold text-slate-800">{user?.role}</span>
                    </div>
                    <div className="mt-1">
                      <span className="text-[9px] uppercase text-slate-400 block font-bold">Tanggal Review</span>
                      <span className="font-semibold text-slate-800">{formatDateWIB(new Date())}</span>
                    </div>
                    <div className="mt-1">
                      <span className="text-[9px] uppercase text-slate-400 block font-bold">Waktu</span>
                      <span className="font-semibold text-slate-800">{formatDateTimeWIB(new Date()).split(' ')[1] || ''}</span>
                    </div>
                  </div>
                </div>

                {/* Footer Buttons */}
                <div className="flex justify-end items-center gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setReviewingTicket(null)}
                    className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold border border-slate-200 transition-colors cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className={`px-5 py-2 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-md ${
                      reviewDecision === 'Approve'
                        ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-200'
                        : 'bg-rose-600 hover:bg-rose-700 shadow-rose-200'
                    }`}
                  >
                    {reviewDecision === 'Approve' ? '✓ Konfirmasi Selesai & Tutup' : '✕ Konfirmasi Kembalikan ke OL'}
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* 6. Bulk Import Modal */}
      {isImportModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fade-in font-sans">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-100">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Bulk Import VOC Tickets</h3>
                  <p className="text-[11px] text-slate-500">Upload multiple VOC tickets instantly via an Excel template.</p>
                </div>
              </div>
              <button 
                onClick={() => {
                  setIsImportModalOpen(false);
                  setParsedRows([]);
                }}
                className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {/* Instructions and Download Template */}
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-150 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="space-y-1">
                  <h4 className="text-xs font-bold text-slate-800">1. Unduh Template Excel</h4>
                  <p className="text-[11px] text-slate-500 max-w-xl">
                    Gunakan template resmi kami yang telah berisi petunjuk pengisian, format tanggal, dan daftar nama cabang serta dropdown valid untuk menghindari kegagalan pengimporan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="shrink-0 px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 hover:text-emerald-800 rounded-lg text-xs font-semibold border border-emerald-200 transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Template</span>
                </button>
              </div>

              {/* File Selector */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-800">2. Pilih File Excel yang Telah Diisi</h4>
                <div className="border-2 border-dashed border-slate-200 hover:border-emerald-500 rounded-xl p-6 transition-all bg-slate-50/50 flex flex-col items-center justify-center gap-2.5 relative">
                  <Upload className="w-8 h-8 text-slate-400" />
                  <div className="text-center">
                    <span className="text-xs font-semibold text-slate-600">Drag & drop your file here, or </span>
                    <label className="text-xs font-bold text-emerald-600 hover:text-emerald-700 underline cursor-pointer">
                      browse
                      <input 
                        type="file" 
                        accept=".xlsx, .xls" 
                        onChange={handleFileChange}
                        className="hidden" 
                      />
                    </label>
                  </div>
                  <p className="text-[10px] text-slate-400">Supports standard excel worksheets (.xlsx, .xls) up to 10MB</p>
                </div>
              </div>

              {/* Preview Table Section */}
              {parsedRows.length > 0 && (
                <div className="space-y-3 pt-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <span>3. Preview Data Hasil Parsing</span>
                      <span className="text-[11px] font-normal text-slate-400">({parsedRows.length} baris terdeteksi)</span>
                    </h4>
                    
                    {/* Ringkasan */}
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 text-[10px] font-bold rounded-full border border-emerald-100 flex items-center gap-1">
                        <CheckCircle className="w-3 h-3" />
                        <span>{parsedRows.filter(r => r.isValid).length} Valid</span>
                      </span>
                      <span className="px-2 py-0.5 bg-rose-50 text-rose-700 text-[10px] font-bold rounded-full border border-rose-100 flex items-center gap-1">
                        <XCircle className="w-3 h-3" />
                        <span>{parsedRows.filter(r => !r.isValid).length} Error (Skip)</span>
                      </span>
                    </div>
                  </div>

                  {/* Table */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold tracking-wider text-[10px] uppercase select-none">
                          <th className="px-4 py-2 text-center w-[60px]">Status</th>
                          <th className="px-4 py-2 w-[110px]">Tipe / No</th>
                          <th className="px-4 py-2 w-[110px]">Cabang & Tgl</th>
                          <th className="px-4 py-2 min-w-[120px]">Nama Customer / PIC</th>
                          <th className="px-4 py-2 w-[100px]">Driver</th>
                          <th className="px-4 py-2 w-[80px] text-center">Priority</th>
                          <th className="px-4 py-2 min-w-[160px]">Masalah / Detail</th>
                          <th className="px-4 py-2 min-w-[150px]">Pesan Validasi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {parsedRows.map((row, index) => (
                          <tr 
                            key={index} 
                            className={`border-b border-slate-100 last:border-0 hover:bg-slate-50/50 ${
                              row.isValid ? 'bg-white' : 'bg-rose-50/20'
                            }`}
                          >
                            {/* Status Icon */}
                            <td className="px-4 py-2.5 text-center">
                              {row.isValid ? (
                                <CheckCircle className="w-4 h-4 text-emerald-600 mx-auto" />
                              ) : (
                                <XCircle className="w-4 h-4 text-rose-500 mx-auto" />
                              )}
                            </td>

                            {/* Type / No */}
                            <td className="px-4 py-2.5 space-y-0.5">
                              <div className="font-bold text-slate-700">{row.data.voc_type}</div>
                              <div className="text-[10px] text-slate-400 font-mono">
                                {row.data.voc_number || '(Auto Generated)'}
                              </div>
                            </td>

                            {/* Cabang & Tgl */}
                            <td className="px-4 py-2.5 space-y-0.5">
                              <div className="font-semibold text-slate-700">{row.data.branch}</div>
                              <div className="text-[10px] text-slate-500 font-mono">{row.data.received_date}</div>
                            </td>

                            {/* Customer / PIC */}
                            <td className="px-4 py-2.5 space-y-0.5">
                              <div className="font-bold text-slate-700">{row.data.customer}</div>
                              <div className="text-[10px] text-slate-500">PIC: {row.data.customer_pic}</div>
                            </td>

                            {/* Driver */}
                            <td className="px-4 py-2.5 space-y-0.5">
                              <div className="font-semibold text-slate-700">
                                {row.data.driver_name || 'No Name'}
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono">
                                {row.data.driver_id || 'No ID'}
                              </div>
                            </td>

                            {/* Priority */}
                            <td className="px-4 py-2.5 text-center">
                              <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md ${
                                row.data.priority?.toUpperCase() === 'HIGH' ? 'bg-red-50 text-red-700 border border-red-100' :
                                'bg-blue-50 text-blue-700 border border-blue-100'
                              }`}>
                                {row.data.priority?.toUpperCase() || 'LOW'}
                              </span>
                            </td>

                            {/* Detail */}
                            <td className="px-4 py-2.5 text-slate-600 max-w-xs truncate" title={row.data.complaint_detail}>
                              {row.data.complaint_detail}
                            </td>

                            {/* Validation Errors */}
                            <td className="px-4 py-2.5">
                              {row.isValid ? (
                                <span className="text-[10px] font-semibold text-emerald-700">Ready to import</span>
                              ) : (
                                <div className="space-y-0.5">
                                  {row.errors.map((err, errIdx) => (
                                    <div key={errIdx} className="text-[10px] font-bold text-rose-600 flex items-center gap-1">
                                      <AlertCircle className="w-3 h-3 shrink-0" />
                                      <span>{err}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
              <span className="text-[11px] text-slate-500">
                * Error rows will be skipped and will not affect valid rows.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsImportModalOpen(false);
                    setParsedRows([]);
                  }}
                  className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 rounded-lg text-xs font-semibold border border-slate-200 cursor-pointer"
                  disabled={isUploading}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleBulkImportSubmit}
                  disabled={isUploading || parsedRows.filter(r => r.isValid).length === 0}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-all cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                >
                  {isUploading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Importing...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>Import {parsedRows.filter(r => r.isValid).length} Baris Valid</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingVocNumber && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-rose-100 text-rose-600 rounded-xl shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-base">Hapus Permanen Tiket VOC</h3>
                <p className="text-xs text-slate-500 font-mono mt-0.5">{deletingVocNumber}</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-200/60">
              Apakah Anda yakin ingin <strong className="text-rose-600 font-semibold">MENGHAPUS PERMANEN</strong> tiket VOC <span className="font-bold text-slate-900">{deletingVocNumber}</span>? Data tiket dan seluruh riwayatnya akan dihapus selamanya dari database dan tidak dapat dikembalikan.
            </p>

            <div className="flex justify-end items-center gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeletingVocNumber(null)}
                disabled={isDeleting}
                className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold rounded-xl border border-slate-200 transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={executeDeleteTicket}
                disabled={isDeleting}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Menghapus...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    Ya, Hapus Permanen
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Master Data Summary Report Modal */}
      {importSummaryReport && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-emerald-100 text-emerald-700 rounded-xl shrink-0">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Laporan Ringkasan Bulk Import</h3>
                  <p className="text-xs text-slate-500 font-medium">
                    {importSummaryReport.importedCount} tiket berhasil diimpor ({importSummaryReport.skippedCount} baris di-skip)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setImportSummaryReport(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <p className="text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100">
                Sistem secara otomatis telah mendaftarkan entri baru ke <strong>Master Data</strong> untuk data historis yang belum terdaftar:
              </p>

              <div className="grid grid-cols-1 gap-2.5">
                {importSummaryReport.createdMaster?.drivers > 0 && (
                  <div className="p-3 bg-emerald-50/70 border border-emerald-100 rounded-xl">
                    <div className="font-bold text-emerald-900 flex items-center justify-between">
                      <span>🚚 Master Driver Baru</span>
                      <span className="px-2 py-0.5 bg-emerald-200/80 text-emerald-800 rounded-full text-[10px] font-mono">{importSummaryReport.createdMaster.drivers} entri</span>
                    </div>
                    <ul className="mt-1.5 list-disc list-inside text-slate-700 text-[11px] space-y-0.5">
                      {importSummaryReport.createdMaster.details?.drivers?.map((d: string, idx: number) => (
                        <li key={idx} className="font-mono">{d}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {importSummaryReport.createdMaster?.customers > 0 && (
                  <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-xl">
                    <div className="font-bold text-blue-900 flex items-center justify-between">
                      <span>🏢 Master Customer Baru</span>
                      <span className="px-2 py-0.5 bg-blue-200/80 text-blue-800 rounded-full text-[10px] font-mono">{importSummaryReport.createdMaster.customers} entri</span>
                    </div>
                    <ul className="mt-1.5 list-disc list-inside text-slate-700 text-[11px] space-y-0.5">
                      {importSummaryReport.createdMaster.details?.customers?.map((c: string, idx: number) => (
                        <li key={idx} className="font-mono">{c}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {importSummaryReport.createdMaster?.sources > 0 && (
                  <div className="p-3 bg-purple-50/70 border border-purple-100 rounded-xl">
                    <div className="font-bold text-purple-900 flex items-center justify-between">
                      <span>📥 Master VOC Source Baru</span>
                      <span className="px-2 py-0.5 bg-purple-200/80 text-purple-800 rounded-full text-[10px] font-mono">{importSummaryReport.createdMaster.sources} entri</span>
                    </div>
                    <ul className="mt-1.5 list-disc list-inside text-slate-700 text-[11px] space-y-0.5">
                      {importSummaryReport.createdMaster.details?.sources?.map((s: string, idx: number) => (
                        <li key={idx} className="font-mono">{s}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {importSummaryReport.createdMaster?.categories > 0 && (
                  <div className="p-3 bg-amber-50/70 border border-amber-100 rounded-xl">
                    <div className="font-bold text-amber-900 flex items-center justify-between">
                      <span>🏷️ Master Kategori Baru</span>
                      <span className="px-2 py-0.5 bg-amber-200/80 text-amber-800 rounded-full text-[10px] font-mono">{importSummaryReport.createdMaster.categories} entri</span>
                    </div>
                    <ul className="mt-1.5 list-disc list-inside text-slate-700 text-[11px] space-y-0.5">
                      {importSummaryReport.createdMaster.details?.categories?.map((cat: string, idx: number) => (
                        <li key={idx} className="font-mono">{cat}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {importSummaryReport.createdMaster?.branches > 0 && (
                  <div className="p-3 bg-teal-50/70 border border-teal-100 rounded-xl">
                    <div className="font-bold text-teal-900 flex items-center justify-between">
                      <span>📍 Master Cabang Baru</span>
                      <span className="px-2 py-0.5 bg-teal-200/80 text-teal-800 rounded-full text-[10px] font-mono">{importSummaryReport.createdMaster.branches} entri</span>
                    </div>
                    <ul className="mt-1.5 list-disc list-inside text-slate-700 text-[11px] space-y-0.5">
                      {importSummaryReport.createdMaster.details?.branches?.map((b: string, idx: number) => (
                        <li key={idx} className="font-mono">{b}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {(!importSummaryReport.createdMaster?.drivers &&
                  !importSummaryReport.createdMaster?.customers &&
                  !importSummaryReport.createdMaster?.sources &&
                  !importSummaryReport.createdMaster?.categories &&
                  !importSummaryReport.createdMaster?.branches) && (
                  <p className="text-slate-500 italic text-center py-2">Tidak ada Master Data baru yang ditambahkan (semua data sudah ada di Master Data).</p>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setImportSummaryReport(null)}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                Selesai & Mengerti
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
