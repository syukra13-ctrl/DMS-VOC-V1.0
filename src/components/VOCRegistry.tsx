import React, { useState, useMemo, useEffect } from 'react';
import {
  Edit3, Trash2, Shield, Eye, RefreshCw, Plus, AlertTriangle, X, Download,
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Upload,
  FileSpreadsheet, CheckCircle, XCircle, AlertCircle, Circle, Loader2, CheckCircle2, BadgeCheck
} from 'lucide-react';
import ExcelJS from 'exceljs';
import { VOCTicket, User } from '../types.js';
import { hasPermission } from '../utils/rbac.js';
import GlobalFilterBar, { GlobalFilterState } from './GlobalFilterBar.js';
import { t, translateStatus, translatePriority, formatDate, formatDateWIB, formatDateTimeWIB } from '../locales/id.js';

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

  // Review Modal state
  const [reviewingTicket, setReviewingTicket] = useState<VOCTicket | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');
  const [reviewRating, setReviewRating] = useState<number>(5);

  // Delete Confirmation Modal state
  const [deletingVocNumber, setDeletingVocNumber] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // Import Summary Modal state
  const [importSummaryReport, setImportSummaryReport] = useState<any>(null);

  // Workflow Handlers
  const handleStartInvestigation = async (vocNumber: string) => {
    try {
      const res = await fetch(`/api/voc/${vocNumber}/start-investigation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      if (res.ok) {
        const json = await res.json();
        const updatedTicket = json.data;
        if (onUpdateTicket) onUpdateTicket(updatedTicket);
        await fetchTickets();
        onShowToast(`Investigation started for VOC ${vocNumber}. Status is now On Progress.`, 'success');
      } else {
        const err = await res.json().catch(() => ({}));
        onShowToast(err.message || 'Failed to start investigation', 'error');
      }
    } catch (err) {
      onShowToast('Connection error', 'error');
    }
  };

  const handleCompleteVoc = async (vocNumber: string) => {
    try {
      const res = await fetch(`/api/voc/${vocNumber}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      if (res.ok) {
        const json = await res.json();
        const updatedTicket = json.data;
        if (onUpdateTicket) onUpdateTicket(updatedTicket);
        await fetchTickets();
        onShowToast(`VOC ${vocNumber} completed successfully. Status is now Complete.`, 'success');
      } else {
        const err = await res.json().catch(() => ({}));
        onShowToast(err.message || 'Failed to complete VOC', 'error');
      }
    } catch (err) {
      onShowToast('Connection error', 'error');
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingTicket) return;

    try {
      const res = await fetch(`/api/voc/${reviewingTicket.voc_number}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ review_notes: reviewNotes, rating: reviewRating })
      });
      if (res.ok) {
        const json = await res.json();
        const updatedTicket = json.data;
        if (onUpdateTicket) onUpdateTicket(updatedTicket);
        await fetchTickets();
        onShowToast(`VOC ${reviewingTicket.voc_number} reviewed. Status is now Done.`, 'success');
        setReviewingTicket(null);
        setReviewNotes('');
        setReviewRating(5);
      } else {
        const err = await res.json().catch(() => ({}));
        onShowToast(err.message || 'Failed to submit review', 'error');
      }
    } catch (err) {
      onShowToast('Connection error', 'error');
    }
  };

  // Approval Modal state
  const [approvalTicket, setApprovalTicket] = useState<VOCTicket | null>(null);
  const [approvalDecision, setApprovalDecision] = useState<'Approve' | 'Return' | 'Reject'>('Approve');
  const [approvalComment, setApprovalComment] = useState('');
  const [approvalRating, setApprovalRating] = useState<number>(5);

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

  // Submit Approval decision inline
  const handleApprovalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approvalTicket) return;

    try {
      const res = await fetch(`/api/voc/${approvalTicket.voc_number}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision: approvalDecision,
          comment: approvalComment,
          rating: approvalRating
        })
      });

      if (res.ok) {
        const json = await res.json();
        const updatedTicket = json.success ? json.data : json;
        if (onUpdateTicket) {
          onUpdateTicket(updatedTicket);
        } else {
          await fetchTickets();
        }
        onShowToast(`Section Head ${approvalDecision === 'Approve' ? 'Approval' : approvalDecision === 'Return' ? 'Return' : 'Rejection'} successfully recorded!`, 'success');
        setApprovalTicket(null);
        setApprovalComment('');
        setApprovalRating(5);
      } else {
        const errJson = await res.json().catch(() => ({}));
        onShowToast(errJson.message || 'Failed to record approval decision', 'error');
      }
    } catch (err) {
      onShowToast('Connection error', 'error');
    }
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

  // Real Export to XLSX utility using exceljs
  const handleExportXLSX = async () => {
    if (filteredTickets.length === 0) {
      onShowToast('Tidak ada data untuk diekspor', 'error');
      return;
    }
    try {
      let userMap: Record<string, string> = {};
      try {
        const userRes = await fetch('/api/sheets/MASTER_USER');
        if (userRes.ok) {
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
      } catch (e) {
        console.error("Failed to load user map for Excel export", e);
      }

      const getFullName = (raw?: string | null) => {
        if (!raw) return '';
        const trimmed = String(raw).trim();
        if (!trimmed) return '';
        return userMap[trimmed.toLowerCase()] || trimmed;
      };

      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('VOC Registry Bulk');

      worksheet.views = [{ showGridLines: true }];

      // Define complete worksheet columns mapped to process steps
      worksheet.columns = [
        // Step 1 — Input & Informasi VOC
        { header: 'Nomor VOC', key: 'voc_number', width: 18 },
        { header: 'Jenis VOC', key: 'voc_type', width: 15 },
        { header: 'Tanggal Diterima', key: 'received_date', width: 18 },
        { header: 'Cabang / Branch', key: 'branch', width: 18 },
        { header: 'Sumber Pengaduan', key: 'source', width: 18 },
        { header: 'Nama Customer', key: 'customer', width: 25 },
        { header: 'Customer PIC', key: 'customer_pic', width: 22 },
        { header: 'Driver ID', key: 'driver_id', width: 15 },
        { header: 'Nama Driver', key: 'driver_name', width: 22 },
        { header: 'Prioritas', key: 'priority', width: 14 },
        { header: 'Kategori', key: 'category', width: 20 },
        { header: 'Detail Keluhan', key: 'complaint_detail', width: 45 },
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
          branch: t.branch || '',
          source: t.source || '',
          customer: t.customer || '',
          customer_pic: t.customer_pic || '',
          driver_id: t.driver_id || '',
          driver_name: t.driver_name || '',
          priority: t.priority || '',
          category: t.category || '',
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
        voc_number: '475569', voc_type: '475569', received_date: '475569', branch: '475569',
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

      // Stylize standard data cells for readability
      worksheet.eachRow((row, rowNumber) => {
        if (rowNumber > 1) {
          row.font = { name: 'Inter', size: 9 };
          row.alignment = { vertical: 'middle' };
          
          // Add light borders to data cells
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

      // Write to a buffer and trigger browser download
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `VOC_Bulk_Registry_Export_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      onShowToast('Berhasil mengekspor semua data tiket VOC ke XLSX!', 'success');
    } catch (error) {
      console.error('Error generating XLSX file:', error);
      onShowToast('Gagal mengekspor data ke XLSX', 'error');
    }
  };

  // Render Skeleton rows to ensure stable layout when loading
  const renderSkeletons = () => {
    return Array.from({ length: 6 }).map((_, idx) => (
      <tr key={`skeleton-${idx}`} className="animate-pulse border-b border-slate-100 h-16">
        <td className="px-5 py-2.5">
          <div className="h-4 bg-slate-200 rounded w-16 mb-1.5"></div>
          <div className="h-3 bg-slate-100 rounded w-24"></div>
        </td>
        <td className="px-5 py-2.5">
          <div className="h-4 bg-slate-200 rounded w-32 mb-1.5"></div>
          <div className="h-3 bg-slate-100 rounded w-52"></div>
        </td>
        <td className="px-5 py-2.5 text-center">
          <div className="h-5 bg-slate-150 rounded-full w-14 mx-auto"></div>
        </td>
        <td className="px-5 py-2.5 text-center">
          <div className="h-5 bg-slate-100 rounded-full w-12 mx-auto"></div>
        </td>
        <td className="px-5 py-2.5 text-center">
          <div className="h-4 bg-slate-150 rounded w-20 mx-auto"></div>
        </td>
        <td className="px-5 py-2.5 text-center">
          <div className="h-4 bg-slate-100 rounded w-16 mx-auto"></div>
        </td>
        <td className="px-5 py-2.5">
          <div className="h-4 bg-slate-200 rounded w-24"></div>
        </td>
        <td className="px-5 py-2.5 text-center">
          <div className="h-5 bg-slate-100 rounded-full w-16 mx-auto"></div>
        </td>
        <td className="px-5 py-2.5 text-right">
          <div className="h-8 bg-slate-200 rounded-lg w-20 ml-auto"></div>
        </td>
      </tr>
    ));
  };

  return (
    <div className="space-y-4 font-sans no-print">
      {/* 1. Breadcrumb Row */}
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400 select-none">
        <span className="hover:text-slate-600 cursor-pointer" onClick={() => onNavigate('dashboard')}>Workspace</span>
        <span>/</span>
        <span className="text-slate-600">VOC Registry</span>
      </div>

      {/* 2. Compact Page Header (Max Height 70px) */}
      <div className="flex items-center justify-between gap-4 h-[50px] border-b border-slate-100 pb-2.5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 leading-tight">VOC Registry</h1>
          <p className="text-xs text-slate-500 font-normal leading-none mt-1">
            Manage, monitor, and resolve customer complaints in real-time.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Export to XLSX */}
          {canExportReports && (
            <button
              onClick={handleExportXLSX}
              className="p-2 bg-white hover:bg-slate-50 text-slate-700 rounded-lg border border-slate-200 transition-all cursor-pointer flex items-center justify-center gap-1.5 text-xs font-semibold shadow-2xs"
              title="Export list to XLSX (Excel)"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">Export</span>
            </button>
          )}

          {/* Import from XLSX */}
          {canImportBulk && (
            <button
              onClick={() => {
                setParsedRows([]);
                setIsImportModalOpen(true);
              }}
              className="p-2 bg-white hover:bg-slate-50 text-slate-700 rounded-lg border border-slate-200 transition-all cursor-pointer flex items-center justify-center gap-1.5 text-xs font-semibold shadow-2xs"
              title="Import from XLSX (Excel)"
            >
              <Upload className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">Import</span>
            </button>
          )}

          {/* Sync / Refresh */}
          <button
            onClick={fetchTickets}
            className="p-2 bg-white hover:bg-slate-50 text-slate-700 rounded-lg border border-slate-200 transition-all cursor-pointer flex items-center justify-center gap-1.5 text-xs font-semibold shadow-2xs"
            title="Refresh Live Database"
            disabled={loading}
          >
            <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Reload</span>
          </button>

          {/* Register Complaint */}
          {canCreate && (
            <button
              onClick={() => onNavigate('wizard')}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm shadow-emerald-100/50"
            >
              <Plus className="w-4 h-4" />
              <span>Register New VOC</span>
            </button>
          )}
        </div>
      </div>

      {/* 3. Filter Toolbar container (Directly below header) */}
      <GlobalFilterBar
        filters={globalFilters}
        setFilters={setGlobalFilters}
        search={globalSearch}
        setSearch={setGlobalSearch}
        tickets={tickets}
      />

      {/* 4. VOC Registry Workspace Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden flex flex-col">
        <div className="overflow-x-auto relative flex-1">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold tracking-wider text-[11px] uppercase sticky top-0 bg-slate-50 z-10 select-none">
                <th className="px-5 py-3 w-[150px]">VOC Ticket</th>
                <th className="px-5 py-3 w-[260px] min-w-[220px]">Driver & Incident</th>
                <th className="px-4 py-3 text-center w-[120px]">SMART Value</th>
                <th className="px-4 py-3 text-center w-[100px]">Priority</th>
                <th className="px-4 py-3 text-center w-[110px]">SLA Status</th>
                <th className="px-5 py-3 text-center w-[110px]">Health Index</th>
                <th className="px-5 py-3 w-[150px]">Assigned PIC</th>
                <th className="px-4 py-3 text-center w-[120px]">Status</th>
                <th className="px-5 py-3 text-right w-[150px]">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {loading ? (
                renderSkeletons()
              ) : paginatedTickets.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-16 text-center text-slate-400">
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
                  // Elegant Priority styles
                  let priorityStyle = 'bg-blue-50 text-blue-700 border-blue-200/50';
                  if (t.priority === 'HIGH') priorityStyle = 'bg-rose-50 text-rose-700 border-rose-200/50';

                  // Health Score color states
                  const score = t.healthScore !== undefined ? t.healthScore : 100;
                  let healthBarColor = 'bg-emerald-500';
                  let healthTextColor = 'text-emerald-700';
                  if (score < 50) {
                    healthBarColor = 'bg-rose-500';
                    healthTextColor = 'text-rose-700';
                  } else if (score < 75) {
                    healthBarColor = 'bg-amber-500';
                    healthTextColor = 'text-amber-700';
                  } else if (score < 90) {
                    healthBarColor = 'bg-emerald-400';
                    healthTextColor = 'text-emerald-600';
                  }

                  // Minimal Status Pill styles & Icon selection (V3 Enterprise Workflow)
                  let statusStyle = 'bg-slate-100 text-slate-700 border-slate-200';
                  let StatusIcon = Circle;
                  const normalizedStatus = t.status ? t.status.toUpperCase() : 'OPEN';
                  
                  if (normalizedStatus === 'OPEN' || normalizedStatus === 'NEW') {
                    statusStyle = 'bg-slate-100 text-slate-600 border-slate-200';
                    StatusIcon = Circle;
                  } else if (normalizedStatus === 'ON PROGRESS' || normalizedStatus === 'ON_PROGRESS' || normalizedStatus === 'UNDER INVESTIGATION' || normalizedStatus === 'ACTION IN PROGRESS' || normalizedStatus === 'RETURNED') {
                    statusStyle = 'bg-blue-50 text-blue-600 border-blue-200';
                    StatusIcon = Loader2;
                  } else if (normalizedStatus === 'COMPLETE') {
                    statusStyle = 'bg-green-50 text-green-600 border-green-200';
                    StatusIcon = CheckCircle2;
                  } else if (normalizedStatus === 'REVIEW' || normalizedStatus === 'NEED REVIEW' || normalizedStatus === 'NEED_REVIEW' || normalizedStatus === 'PENDING REVIEW' || normalizedStatus === 'PENDING_REVIEW' || normalizedStatus === 'WAITING APPROVAL') {
                    statusStyle = 'bg-orange-50 text-orange-600 border-orange-200';
                    StatusIcon = Shield;
                  } else if (normalizedStatus === 'DONE' || normalizedStatus === 'CLOSED' || normalizedStatus === 'APPROVED') {
                    statusStyle = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                    StatusIcon = BadgeCheck;
                  }

                  // SLA Compact Indicator
                  const isOverSla = t.responseSLAStatus === 'OVER_SLA' || t.resolutionSLAStatus === 'OVER_SLA';
                  const getSlaIndicator = () => {
                    if (t.voc_type && t.voc_type !== 'Komplain') {
                      return (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-500 border border-slate-200/50 inline-flex items-center whitespace-nowrap">
                          Non-SLA
                        </span>
                      );
                    }
                    if (isOverSla) {
                      return (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200/40 inline-flex items-center gap-1 whitespace-nowrap">
                          ⚠ Over SLA
                        </span>
                      );
                    }
                    if (t.responseSLAStatus === 'MET' && t.resolutionSLAStatus === 'MET') {
                      return (
                        <div className="inline-flex flex-col gap-0.5 text-[10px] text-emerald-700 font-semibold items-start whitespace-nowrap">
                          <span className="flex items-center gap-0.5 text-[9px] uppercase tracking-wide">✓ Response</span>
                          <span className="flex items-center gap-0.5 text-[9px] uppercase tracking-wide">✓ Resolution</span>
                        </div>
                      );
                    }
                    return (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-blue-50 text-blue-700 border border-blue-200/30 inline-flex items-center whitespace-nowrap">
                        ⏳ Active
                      </span>
                    );
                  };

                  const getVocTypeBadge = () => {
                    const vType = t.voc_type || 'Komplain';
                    if (vType === 'Pujian') {
                      return (
                        <span className="px-1.5 py-0.5 rounded-md text-[9px] font-extrabold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200/50 whitespace-nowrap">
                          💖 Pujian
                        </span>
                      );
                    }
                    if (vType === 'Kritik') {
                      return (
                        <span className="px-1.5 py-0.5 rounded-md text-[9px] font-extrabold uppercase bg-amber-50 text-amber-700 border border-amber-200/50 whitespace-nowrap">
                          💬 Kritik
                        </span>
                      );
                    }
                    if (vType === 'Saran') {
                      return (
                        <span className="px-1.5 py-0.5 rounded-md text-[9px] font-extrabold uppercase bg-sky-50 text-sky-700 border border-sky-200/50 whitespace-nowrap">
                          💡 Saran
                        </span>
                      );
                    }
                    return (
                      <span className="px-1.5 py-0.5 rounded-md text-[9px] font-extrabold uppercase bg-rose-50 text-rose-700 border border-rose-200/50 whitespace-nowrap">
                        ⚠️ Komplain
                      </span>
                    );
                  };

                  return (
                    <tr key={t.voc_number} className="hover:bg-slate-50/40 transition-colors group h-[64px]">
                      {/* Column 1: VOC Number & Branch */}
                      <td className="px-5 py-2 font-medium whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <div className="flex items-center gap-1.5">
                            <span 
                              onClick={() => onNavigate('detail', t.voc_number)}
                              title="Klik untuk melihat detail VOC"
                              className="font-mono text-xs font-bold text-slate-900 hover:text-emerald-600 hover:underline cursor-pointer transition-colors whitespace-nowrap"
                            >
                              {t.voc_number}
                            </span>
                            {getVocTypeBadge()}
                          </div>
                          <span className="text-[10px] text-slate-400 font-normal whitespace-nowrap">
                            {formatDate(t.received_date, true)}
                          </span>
                          <span className="text-[10px] text-slate-500 font-medium flex items-center gap-0.5 whitespace-nowrap">
                            📍 {t.branch}
                          </span>
                        </div>
                      </td>

                      {/* Column 2: Driver & Incident (Primary width) */}
                      <td className="px-5 py-2 whitespace-nowrap">
                        <div className="flex flex-col">
                          <span className="text-[14px] font-semibold text-slate-950 leading-tight whitespace-nowrap">
                            {t.driver_name}
                          </span>
                          <span className="text-[12px] text-slate-500 font-normal mt-0.5 max-w-[180px] sm:max-w-[240px] md:max-w-[300px] lg:max-w-[360px] xl:max-w-[420px] truncate block" title={t.complaint_detail}>
                            {(!t.voc_type || t.voc_type === 'Komplain') && t.category && (
                              <span className="font-semibold text-slate-600 uppercase tracking-wide text-[9px] mr-1 inline-block whitespace-nowrap">
                                {t.category}:
                              </span>
                            )}
                            "{t.complaint_detail}"
                          </span>
                          <span className="text-[11px] text-slate-400 font-normal mt-0.5 whitespace-nowrap">
                            Customer: <span className="font-semibold text-slate-600 whitespace-nowrap">{t.customer}</span>
                          </span>
                        </div>
                      </td>

                      {/* Column 3: SMART Value Pill */}
                      <td className="px-4 py-2 text-center whitespace-nowrap">
                        {t.smart_value ? (
                           <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50/50 text-indigo-700 border border-indigo-100/50 inline-flex items-center gap-1 whitespace-nowrap">
                            {t.smart_value === 'Sehat' && '🟢'}
                            {t.smart_value === 'Melayani' && '🔵'}
                            {t.smart_value === 'Ahli' && '🟣'}
                            {t.smart_value === 'Rapi' && '🟠'}
                            {t.smart_value === 'Terpercaya' && '🟡'}
                            <span>{t.smart_value}</span>
                          </span>
                        ) : (
                          <span className="text-slate-300 font-normal italic text-[10px]">-</span>
                        )}
                      </td>

                      {/* Column 4: Priority pill */}
                      <td className="px-4 py-2 text-center whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${priorityStyle}`}>
                          {translatePriority(t.priority)}
                        </span>
                      </td>

                      {/* Column 5: SLA Indicators */}
                      <td className="px-4 py-2 text-center whitespace-nowrap">
                        {getSlaIndicator()}
                      </td>

                      {/* Column 6: Health score with progress bar */}
                      <td className="px-5 py-2 whitespace-nowrap">
                        <div className="flex flex-col gap-1 w-20 mx-auto whitespace-nowrap">
                          <span className={`text-[10px] font-mono font-bold text-center whitespace-nowrap ${healthTextColor}`}>{score}%</span>
                          <div className="w-full bg-slate-100 rounded-full h-1 whitespace-nowrap">
                            <div className={`h-1 rounded-full ${healthBarColor}`} style={{ width: `${score}%` }}></div>
                          </div>
                        </div>
                      </td>

                      {/* Column 7: Assigned PIC */}
                      <td className="px-5 py-2 whitespace-nowrap">
                        <div className="flex flex-col text-slate-600 whitespace-nowrap">
                          <span className="font-semibold text-slate-800 text-[11px] truncate max-w-[150px] whitespace-nowrap block" title={t.operation_lead || 'Unassigned'}>
                            {t.operation_lead || <span className="text-slate-400 italic font-normal">Unassigned</span>}
                          </span>
                        </div>
                      </td>

                      {/* Column 8: Status compact badge */}
                      <td className="px-4 py-2 text-center whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 border rounded-full font-bold text-[10px] tracking-wide uppercase whitespace-nowrap ${statusStyle}`}>
                          <StatusIcon className={`w-3 h-3 shrink-0 ${StatusIcon === Loader2 ? 'animate-spin' : ''}`} />
                          {translateStatus(t.status)}
                        </span>
                      </td>

                      {/* Column 9: Clear action buttons */}
                      <td className="px-5 py-2 text-right whitespace-nowrap">
                        <div className="flex justify-end items-center gap-1.5 whitespace-nowrap">
                          {normalizedStatus === 'OPEN' || normalizedStatus === 'NEW' ? (
                            <>
                              {canStartInvestigation && (
                                <button
                                  onClick={() => handleStartInvestigation(t.voc_number)}
                                  className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-lg transition-all border border-amber-200 text-xs font-bold flex items-center gap-1.5 hover:scale-105 active:scale-95 cursor-pointer"
                                  title="Start Investigation"
                                >
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                  Start Investigation
                                </button>
                              )}
                              <button
                                onClick={() => onNavigate('detail', t.voc_number)}
                                className="p-1.5 bg-white hover:bg-slate-100 text-slate-600 rounded-lg transition-all border border-slate-200 shadow-2xs hover:scale-105 active:scale-95 cursor-pointer"
                                title="View Full Details"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => onNavigate('wizard', t.voc_number)}
                                className="p-1.5 bg-white hover:bg-emerald-50 text-emerald-600 rounded-lg transition-all border border-slate-200 hover:border-emerald-200 shadow-2xs hover:scale-105 active:scale-95 cursor-pointer"
                                title="Open in Workflow Wizard"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : normalizedStatus === 'ON PROGRESS' || normalizedStatus === 'ON_PROGRESS' || normalizedStatus === 'UNDER INVESTIGATION' || normalizedStatus === 'ACTION IN PROGRESS' || normalizedStatus === 'RETURNED' ? (
                            <>
                              <button
                                onClick={() => handleCompleteVoc(t.voc_number)}
                                className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg transition-all border border-blue-200 text-xs font-bold flex items-center gap-1.5 hover:scale-105 active:scale-95 cursor-pointer"
                                title="Complete VOC"
                              >
                                <CheckCircle className="w-3.5 h-3.5" />
                                Complete VOC
                              </button>
                              <button
                                onClick={() => onNavigate('detail', t.voc_number)}
                                className="p-1.5 bg-white hover:bg-slate-100 text-slate-600 rounded-lg transition-all border border-slate-200 shadow-2xs hover:scale-105 active:scale-95 cursor-pointer"
                                title="View Full Details"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => onNavigate('wizard', t.voc_number)}
                                className="p-1.5 bg-white hover:bg-emerald-50 text-emerald-600 rounded-lg transition-all border border-slate-200 hover:border-emerald-200 shadow-2xs hover:scale-105 active:scale-95 cursor-pointer"
                                title="Open in Workflow Wizard"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : normalizedStatus === 'COMPLETE' || normalizedStatus === 'REVIEW' || normalizedStatus === 'NEED REVIEW' || normalizedStatus === 'NEED_REVIEW' || normalizedStatus === 'PENDING REVIEW' || normalizedStatus === 'PENDING_REVIEW' || normalizedStatus === 'WAITING APPROVAL' ? (
                            <>
                              {canApprove && (
                                <button
                                  onClick={() => {
                                    setReviewingTicket(t);
                                    setReviewNotes('');
                                  }}
                                  className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg transition-all border border-emerald-200 text-xs font-bold flex items-center gap-1.5 hover:scale-105 active:scale-95 cursor-pointer"
                                  title="Review VOC"
                                >
                                  <Shield className="w-3.5 h-3.5" />
                                  Review VOC
                                </button>
                              )}
                              <button
                                onClick={() => onNavigate('detail', t.voc_number)}
                                className="p-1.5 bg-white hover:bg-slate-100 text-slate-600 rounded-lg transition-all border border-slate-200 shadow-2xs hover:scale-105 active:scale-95 cursor-pointer"
                                title="View Full Details"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => onNavigate('wizard', t.voc_number)}
                                className="p-1.5 bg-white hover:bg-emerald-50 text-emerald-600 rounded-lg transition-all border border-slate-200 hover:border-emerald-200 shadow-2xs hover:scale-105 active:scale-95 cursor-pointer"
                                title="Open in Workflow Wizard"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                onClick={() => onNavigate('detail', t.voc_number)}
                                className="px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-lg transition-all border border-slate-200 text-xs font-bold flex items-center gap-1.5 hover:scale-105 active:scale-95 cursor-pointer"
                                title="View Full Details"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                View
                              </button>
                              {canApprove && (
                                <button
                                  onClick={() => onNavigate('wizard', t.voc_number)}
                                  className="p-1.5 bg-white hover:bg-emerald-50 text-emerald-600 rounded-lg transition-all border border-slate-200 hover:border-emerald-200 shadow-2xs hover:scale-105 active:scale-95 cursor-pointer"
                                  title="Open in Workflow Wizard"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </>
                          )}

                          {/* Delete Record Option (Administrator Only) */}
                          {canDelete && (
                            <button
                              onClick={() => handleDeleteTicket(t.voc_number)}
                              className="p-1.5 bg-white text-rose-500 hover:text-rose-700 hover:bg-rose-50 border border-rose-200 hover:border-rose-300 rounded-lg transition-all shadow-2xs hover:scale-105 active:scale-95 cursor-pointer"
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

      {/* 6. Inline Section Head Approval Modal Dialog Drawer */}
      {approvalTicket && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleApprovalSubmit}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in duration-150"
          >
            <div className="flex justify-between items-start border-b border-slate-100 pb-2.5">
              <div>
                <span className="text-[10px] font-bold text-slate-400 block uppercase">Function Head Workflow Review</span>
                <h3 className="text-base font-bold text-slate-800">Review VOC {approvalTicket.voc_number}</h3>
              </div>
              <button
                type="button"
                onClick={() => setApprovalTicket(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3.5">
              {/* Ticket mini summary */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/50 text-xs space-y-1.5 text-slate-600">
                <p><span className="font-bold text-slate-800">Customer:</span> {approvalTicket.customer}</p>
                <p><span className="font-bold text-slate-800">Driver:</span> {approvalTicket.driver_name}</p>
                <p><span className="font-bold text-slate-800">Corrective Action:</span> {approvalTicket.corrective_action || 'Pending'}</p>
              </div>

              <div className="space-y-1.5 flex items-center justify-between">
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Aksi Keputusan</label>
                <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                  approvalDecision === 'Approve' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}>
                  {approvalDecision === 'Approve' ? '🟢 Approve' : '🔴 Reject / Return'}
                </span>
              </div>

              {/* Star Rating Selection for Approval */}
              {approvalDecision === 'Approve' && (
                <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-[10px] font-bold text-amber-900 uppercase tracking-wider">
                      Penilaian Performa OL (1 - 5 Bintang) *
                    </label>
                    <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                      {approvalRating === 1 && '⭐1 - Sangat Buruk'}
                      {approvalRating === 2 && '⭐2 - Buruk'}
                      {approvalRating === 3 && '⭐3 - Cukup'}
                      {approvalRating === 4 && '⭐4 - Baik'}
                      {approvalRating === 5 && '⭐5 - Sangat Baik'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 pt-0.5">
                    {[1, 2, 3, 4, 5].map(star => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setApprovalRating(star)}
                        className={`p-1 rounded-md text-base transition-transform hover:scale-110 cursor-pointer ${
                          star <= approvalRating ? 'text-amber-500 font-bold' : 'text-slate-300'
                        }`}
                        title={`Rating ${star} Star`}
                      >
                        ★
                      </button>
                    ))}
                    <span className="text-xs font-black text-slate-700 ml-2">
                      {approvalRating} / 5
                    </span>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider font-semibold">Catatan / Alasan Penolakan</label>
                <textarea
                  required={approvalDecision === 'Reject'}
                  rows={3}
                  value={approvalComment}
                  onChange={e => setApprovalComment(e.target.value)}
                  placeholder={approvalDecision === 'Approve' ? 'Catatan penutupan (opsional)...' : 'Masukkan alasan penolakan/pengembalian (wajib)...'}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500 transition-colors resize-none placeholder:text-slate-400 font-semibold"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setApprovalTicket(null)}
                className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold border border-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className={`px-3.5 py-2 text-white rounded-lg text-xs font-semibold transition-all cursor-pointer shadow-xs ${
                  approvalDecision === 'Approve' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {approvalDecision === 'Approve' ? 'Confirm Approve & Close' : 'Confirm Reject & Return'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 6b. V3 Review VOC Modal Dialog */}
      {reviewingTicket && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleReviewSubmit}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in duration-150"
          >
            <div className="flex justify-between items-start border-b border-slate-100 pb-2.5">
              <div>
                <span className="text-[10px] font-bold text-slate-400 block uppercase">Operational Review Workflow</span>
                <h3 className="text-base font-bold text-slate-800">Review VOC {reviewingTicket.voc_number}</h3>
              </div>
              <button
                type="button"
                onClick={() => setReviewingTicket(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              {/* Auto fields shown to user */}
              <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200/50 text-slate-600">
                <div>
                  <span className="text-[9px] font-bold text-slate-400 block uppercase">Reviewer</span>
                  <span className="font-semibold text-slate-800">{user.username}</span>
                </div>
                <div>
                  <span className="text-[9px] font-bold text-slate-400 block uppercase">Role</span>
                  <span className="font-semibold text-slate-800">{user.role}</span>
                </div>
                <div className="mt-1.5">
                  <span className="text-[9px] font-bold text-slate-400 block uppercase">Review Date</span>
                  <span className="font-semibold text-slate-800">{formatDateWIB(new Date())}</span>
                </div>
                <div className="mt-1.5">
                  <span className="text-[9px] font-bold text-slate-400 block uppercase">Review Time</span>
                  <span className="font-semibold text-slate-800">{formatDateTimeWIB(new Date()).split(' ')[1] || ''}</span>
                </div>
              </div>

              {/* Ticket mini summary */}
              <div className="p-3 bg-blue-50/50 rounded-xl border border-blue-100 space-y-1 text-slate-600">
                <p><span className="font-bold text-slate-800">Customer:</span> {reviewingTicket.customer}</p>
                <p><span className="font-bold text-slate-800">Driver:</span> {reviewingTicket.driver_name}</p>
                <p><span className="font-bold text-slate-800">Corrective Action:</span> {reviewingTicket.corrective_action || 'N/A'}</p>
              </div>

              {/* Star Rating Selection for Review */}
              <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-[10px] font-bold text-amber-900 uppercase tracking-wider">
                    Penilaian Evaluasi Performa OL (1 - 5 Bintang) *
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

              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Review Notes</label>
                <textarea
                  required
                  rows={4}
                  value={reviewNotes}
                  onChange={e => setReviewNotes(e.target.value)}
                  placeholder="Enter detailed review notes and closing remarks here..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500 transition-colors resize-none placeholder:text-slate-400 font-medium"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setReviewingTicket(null)}
                className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold border border-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-all cursor-pointer shadow-xs"
              >
                Submit Review (Mark Done)
              </button>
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
