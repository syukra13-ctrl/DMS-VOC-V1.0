import React, { useState } from 'react';
import {
  Printer, FileText, FileSpreadsheet, ArrowLeft, Clock, ShieldCheck,
  CheckCircle2, AlertOctagon, HelpCircle, User, Award, RefreshCw, UserCheck,
  Circle, Loader2, BadgeCheck, Shield, ChevronDown, ChevronUp, Star, Activity, FileSpreadsheet as ExcelIcon,
  Eye, ExternalLink, X, AlertCircle
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import ExcelJS from 'exceljs';

import { VOCTicket } from '../types.js';
import { formatDate, formatTimeWIB } from '../locales/id.js';

interface VOCDetailViewProps {
  ticket: VOCTicket | null | undefined;
  onNavigate: (route: string, ticketNum?: string | null) => void;
  onShowToast: (msg: string, type: 'success' | 'error') => void;
  user?: any;
  onUpdateTicket?: (ticket: VOCTicket) => void;
}

export default function VOCDetailView({ ticket: ticketProp, onNavigate, onShowToast, user, onUpdateTicket }: VOCDetailViewProps) {
  const [approvalDecision, setApprovalDecision] = useState<'Approve' | 'Return' | 'Reject' | null>(null);
  const [approvalComment, setApprovalComment] = useState('');
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [submitting, setSubmitting] = useState(false);
  const [isTimelineExpanded, setIsTimelineExpanded] = useState(true);
  const [masterUsersList, setMasterUsersList] = useState<any[]>([]);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [imageLoadError, setImageLoadError] = useState(false);

  const formatAttachmentUrl = (rawUrl?: string): string => {
    if (!rawUrl) return '';
    const trimmed = rawUrl.trim();
    if (!trimmed) return '';
    // Private Vercel Blob URLs cannot be fetched directly by the browser (auth required).
    // Route them through our authenticated proxy instead.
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

  React.useEffect(() => {
    fetch('/api/sheets/MASTER_USER')
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) {
          setMasterUsersList(data);
        }
      })
      .catch(() => {});
  }, []);

  const userMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    (masterUsersList || []).forEach((u: any) => {
      if (u.username) {
        map[String(u.username).trim().toLowerCase()] = u.full_name || u.username;
        map[String(u.username).trim()] = u.full_name || u.username;
      }
      if (u.employee_id) {
        map[String(u.employee_id).trim().toLowerCase()] = u.full_name || u.username;
        map[String(u.employee_id).trim()] = u.full_name || u.username;
      }
      if (u.email) {
        map[String(u.email).trim().toLowerCase()] = u.full_name || u.username;
      }
      if (u.full_name) {
        map[String(u.full_name).trim().toLowerCase()] = u.full_name;
        map[String(u.full_name).trim()] = u.full_name;
      }
    });
    return map;
  }, [masterUsersList]);

  const resolveUserFullName = React.useCallback((rawUser: string | null | undefined) => {
    if (!rawUser) return 'System';
    const trimmed = String(rawUser).trim();
    if (!trimmed) return 'System';
    if (trimmed === 'SYSTEM_SLA' || trimmed === 'System') return 'System SLA';
    return userMap[trimmed.toLowerCase()] || userMap[trimmed] || trimmed;
  }, [userMap]);

  const data = ticketProp ? {
    ticket: ticketProp,
    timeline: ticketProp.timeline || [],
    approvals: ticketProp.approvals || [],
    feedback: ticketProp.feedback || null,
    slaConfig: ticketProp.slaConfig || { response_hours: 24, resolution_hours: 72 }
  } : null;

  // Helpers to check status step index
  const getStatusStepIndex = (statusStr: string) => {
    const s = (statusStr || '').toUpperCase();
    if (['DONE', 'CLOSED', 'APPROVED'].includes(s)) return 4;
    if (['REVIEW', 'NEED REVIEW', 'NEED_REVIEW', 'PENDING REVIEW', 'PENDING_REVIEW', 'WAITING APPROVAL', 'WAITING_APPROVAL'].includes(s)) return 3;
    if (s === 'COMPLETE') return 2;
    if (['ON PROGRESS', 'ON_PROGRESS', 'UNDER INVESTIGATION', 'ACTION IN PROGRESS', 'RETURNED'].includes(s)) return 1;
    return 0; // Default to Open
  };

  const getDisplayStatus = (statusStr: string) => {
    const s = (statusStr || '').toUpperCase();
    if (['DONE', 'CLOSED', 'APPROVED'].includes(s)) return 'Done';
    if (['REVIEW', 'NEED REVIEW', 'NEED_REVIEW', 'PENDING REVIEW', 'PENDING_REVIEW', 'WAITING APPROVAL', 'WAITING_APPROVAL'].includes(s)) return 'Need Review';
    if (s === 'COMPLETE') return 'Complete';
    if (['ON PROGRESS', 'ON_PROGRESS', 'UNDER INVESTIGATION', 'ACTION IN PROGRESS', 'RETURNED'].includes(s)) return 'On Progress';
    if (['OPEN', 'NEW', 'DRAFT'].includes(s)) return 'Open';
    return statusStr || 'Open';
  };

  const getReviewerRole = (reviewerName: string) => {
    if (!reviewerName) return '—';
    const nameLower = (reviewerName || '').toLowerCase();
    if (nameLower.includes('head') || nameLower.includes('mgr') || nameLower.includes('manager')) {
      return 'Function Head';
    }
    return 'Koordinator Area';
  };

  // Submit Review / Approval decision
  const handleApprovalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketProp || !approvalDecision) return;

    if ((approvalDecision === 'Reject' || approvalDecision === 'Return') && !approvalComment.trim()) {
      onShowToast('Alasan penolakan / pengembalian wajib diisi', 'error');
      return;
    }

    setSubmitting(true);

    try {
      const res = await fetch(`/api/voc/${ticketProp.voc_number}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision: approvalDecision === 'Approve' ? 'Approve' : 'Return',
          comment: approvalComment,
          rating: approvalDecision === 'Approve' ? reviewRating : undefined
        })
      });

      if (res.ok) {
        const json = await res.json();
        const updatedTicket = json.data || (json.success ? json.data : json);
        if (onUpdateTicket) {
          onUpdateTicket(updatedTicket);
        }
        if (approvalDecision === 'Approve') {
          onShowToast(`Review approved & VOC marked as Done!`, 'success');
        } else {
          onShowToast(`VOC rejected & returned to On Progress.`, 'success');
        }
        setApprovalDecision(null);
        setApprovalComment('');
        setReviewRating(5);
      } else {
        const errJson = await res.json().catch(() => ({}));
        onShowToast(errJson.message || 'Failed to record review decision', 'error');
      }
    } catch (err) {
      onShowToast('Connection error', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // V3 Workflow Transitions
  const handleStartInvestigation = async () => {
    if (!ticketProp) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/voc/${ticketProp.voc_number}/start-investigation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      if (res.ok) {
        const json = await res.json();
        if (onUpdateTicket) onUpdateTicket(json.data);
        onShowToast('Investigation successfully started. Status changed to On Progress.', 'success');
      } else {
        const err = await res.json().catch(() => ({}));
        onShowToast(err.message || 'Failed to start investigation', 'error');
      }
    } catch (err) {
      onShowToast('Connection error', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteVoc = async () => {
    if (!ticketProp) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/voc/${ticketProp.voc_number}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      if (res.ok) {
        const json = await res.json();
        if (onUpdateTicket) onUpdateTicket(json.data);
        onShowToast('VOC successfully completed. Status changed to Complete.', 'success');
      } else {
        const err = await res.json().catch(() => ({}));
        onShowToast(err.message || 'Failed to complete VOC', 'error');
      }
    } catch (err) {
      onShowToast('Connection error', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrint = () => {
    console.log("handlePrint triggered. Invoking window.print().");
    try {
      window.focus();
      window.print();
    } catch (e: any) {
      console.error("Print failed:", e);
      onShowToast(`Print failed: ${e.message}`, 'error');
    }
  };

  const handleExportPDF = () => {
    if (!data) return;
    const { ticket, timeline, approvals, feedback } = data;
    console.log("handleExportPDF triggered for ticket:", ticket.voc_number);

    try {
      const doc = new jsPDF();
      
      // Add Title
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(30, 41, 59); // slate-800
      doc.text('DUTA MITRA SOLUSINDO', 14, 20);
      
      doc.setFontSize(11);
      doc.setFont('Helvetica', 'normal');
      doc.setTextColor(100, 116, 139); // slate-500
      doc.text(`LAPORAN VOICE OF CUSTOMER (VOC) - TIKET #${ticket.voc_number} [${ticket.voc_type || 'Komplain'}]`, 14, 28);
      
      // Draw line
      doc.setDrawColor(226, 232, 240); // slate-200
      doc.line(14, 32, 196, 32);

      // Section 1: STEP 1 — INFORMASI VOC
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(30, 41, 59);
      doc.text('1. STEP 1 — INFORMASI VOC', 14, 40);

      const customerDetails = [
        ['Nomor VOC', ticket.voc_number || 'N/A'],
        ['Jenis VOC', ticket.voc_type || 'Komplain'],
        ['Customer Account', ticket.customer || 'N/A'],
        ['Customer PIC', ticket.customer_pic || 'N/A'],
        ['Cabang / Branch', ticket.branch || 'N/A'],
        ['Tanggal Diterima', ticket.received_date ? formatDate(ticket.received_date, true) : 'N/A'],
        ['Jam Kejadian', ticket.received_date ? formatTimeWIB(ticket.received_date) : 'N/A'],
        ['Sumber Pengaduan', ticket.source || 'N/A'],
        ['Prioritas', ticket.priority || 'N/A'],
        ['Kategori', ticket.category || 'N/A'],
        ['Operation Lead', ticket.operation_lead || 'N/A'],
        ['Jabatan PIC Follow UP', ticket.pic_followup_role || 'N/A'],
        ['Nama PIC Follow UP', ticket.pic_followup || 'N/A'],
        ['Pengemudi / Driver', `${ticket.driver_name || 'N/A'} (ID: ${ticket.driver_id || 'N/A'})`],
        ['Status VOC', getDisplayStatus(ticket.status) || 'N/A'],
        ['Detail VOC Pelanggan', ticket.complaint_detail || 'N/A']
      ];

      autoTable(doc, {
        startY: 44,
        head: [['Field', 'Value']],
        body: customerDetails,
        theme: 'striped',
        headStyles: { fillColor: [59, 130, 246], textColor: [255, 255, 255] }, // blue-500
        styles: { fontSize: 8.5, cellPadding: 2 },
        columnStyles: { 0: { cellWidth: 55, fontStyle: 'bold' } },
        margin: { left: 14, right: 14 }
      });

      // Section 2: STEP 2 — INVESTIGASI & RESOLUSI
      let lastY = (doc as any).lastAutoTable?.finalY || 44;
      if (lastY > 230) { doc.addPage(); lastY = 15; }

      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(30, 41, 59);
      doc.text('2. STEP 2 — INVESTIGASI & RESOLUSI', 14, lastY + 10);

      const validationDetails = [
        ['Status Validasi', ticket.validation_status || 'N/A'],
        ['Hasil Validasi', ticket.validation_result || 'N/A'],
        ['SMART Value Compliance', ticket.smart_value || 'N/A'],
        ['Kategori Akar Masalah', ticket.root_cause_category || 'N/A'],
        ['Problem ID / Issue', ticket.problem_id || 'N/A'],
        ['Catatan Investigasi', ticket.investigation_notes || 'N/A'],
        ['Tindakan Korektif (CAPA)', ticket.corrective_action || 'N/A'],
        ['Tindakan Preventif', ticket.preventive_action || 'N/A'],
        ['Solusi Akhir', ticket.solution || 'N/A'],
        ['Progress Status', ticket.progress_status || 'N/A'],
        ['Catatan Progress', ticket.progress_notes || 'N/A'],
        ['Tanggal Respon (Response Date)', ticket.response_date ? formatDate(ticket.response_date, true) : 'N/A']
      ];

      autoTable(doc, {
        startY: lastY + 14,
        head: [['Field', 'Value']],
        body: validationDetails,
        theme: 'striped',
        headStyles: { fillColor: [79, 70, 229], textColor: [255, 255, 255] }, // indigo-600
        styles: { fontSize: 8.5, cellPadding: 2 },
        columnStyles: { 0: { cellWidth: 55, fontStyle: 'bold' } },
        margin: { left: 14, right: 14 }
      });

      // Section 3: STEP 3 — PENUTUPAN & BIMBINGAN
      lastY = (doc as any).lastAutoTable?.finalY || (lastY + 14);
      if (lastY > 230) { doc.addPage(); lastY = 15; }

      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(30, 41, 59);
      doc.text('3. STEP 3 — PENUTUPAN & BIMBINGAN', 14, lastY + 10);

      const closingDetails = [
        ['Tanggal Kesepakatan Bimbingan (Agreement Date)', ticket.agreement_date ? formatDate(ticket.agreement_date) : 'N/A'],
        ['Tanggal Pelaksanaan Bimbingan (Execution Date)', ticket.execution_date ? formatDate(ticket.execution_date) : 'N/A'],
        ['Catatan Penutupan Kasus (Closing Notes)', ticket.closing_notes || 'N/A'],
        ['Catatan Internal (Internal Notes)', ticket.internal_notes || 'N/A'],
        ['Tanggal Selesai (Completion Date)', ticket.completion_date ? formatDate(ticket.completion_date, true) : 'N/A']
      ];

      autoTable(doc, {
        startY: lastY + 14,
        head: [['Field', 'Value']],
        body: closingDetails,
        theme: 'striped',
        headStyles: { fillColor: [16, 185, 129], textColor: [255, 255, 255] }, // emerald-500
        styles: { fontSize: 8.5, cellPadding: 2 },
        columnStyles: { 0: { cellWidth: 55, fontStyle: 'bold' } },
        margin: { left: 14, right: 14 }
      });

      // Section 4: REVIEW OPERASIONAL
      lastY = (doc as any).lastAutoTable?.finalY || (lastY + 14);
      if (lastY > 230) { doc.addPage(); lastY = 15; }

      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(30, 41, 59);
      doc.text('4. REVIEW OPERASIONAL', 14, lastY + 10);

      const reviewDetails = [
        ['Direview Oleh (Reviewer)', ticket.reviewer || 'N/A'],
        ['Jabatan Reviewer', ticket.reviewer ? getReviewerRole(ticket.reviewer) : 'N/A'],
        ['Tanggal Review', ticket.review_date ? formatDate(ticket.review_date, true) : 'N/A'],
        ['Catatan Tinjauan Operasional (Review Notes)', ticket.review_notes || 'N/A']
      ];

      autoTable(doc, {
        startY: lastY + 14,
        head: [['Field', 'Value']],
        body: reviewDetails,
        theme: 'striped',
        headStyles: { fillColor: [234, 88, 12], textColor: [255, 255, 255] }, // orange-600
        styles: { fontSize: 8.5, cellPadding: 2 },
        columnStyles: { 0: { cellWidth: 55, fontStyle: 'bold' } },
        margin: { left: 14, right: 14 }
      });

      // Section 5: CUSTOMER FEEDBACK
      lastY = (doc as any).lastAutoTable?.finalY || (lastY + 14);
      if (lastY > 230) { doc.addPage(); lastY = 15; }

      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(30, 41, 59);
      doc.text('5. CUSTOMER FEEDBACK VERIFICATION', 14, lastY + 10);

      const ratingVal = ticket.rating || feedback?.rating;
      const feedbackDetails = [
        ['Rating Kepuasan Pelanggan', ratingVal ? `${ratingVal} / 5 Bintang` : 'N/A'],
        ['PIC Customer Feedback', feedback?.customer_pic || ticket.customer_pic || 'N/A'],
        ['Komentar / Masukan Pelanggan', ticket.feedback_comment || feedback?.comment || 'N/A'],
        ['Tanggal Umpan Balik', feedback?.rating_date ? formatDate(feedback.rating_date, true) : (ticket.updated_at ? formatDate(ticket.updated_at, true) : 'N/A')]
      ];

      autoTable(doc, {
        startY: lastY + 14,
        head: [['Field', 'Value']],
        body: feedbackDetails,
        theme: 'striped',
        headStyles: { fillColor: [202, 138, 4], textColor: [255, 255, 255] }, // yellow-600
        styles: { fontSize: 8.5, cellPadding: 2 },
        columnStyles: { 0: { cellWidth: 55, fontStyle: 'bold' } },
        margin: { left: 14, right: 14 }
      });

      // Section 6: WORKFLOW TIMELINE LOGS
      lastY = (doc as any).lastAutoTable?.finalY || (lastY + 14);
      if (lastY > 220) { doc.addPage(); lastY = 15; }

      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(30, 41, 59);
      doc.text('6. WORKFLOW TIMELINE LOGS', 14, lastY + 10);

      const timelineRows = (effectiveTimeline || []).map((item: any) => [
        item.timestamp ? formatDate(item.timestamp, true) : '',
        item.user || '',
        item.activity || item.action || '',
        item.comment || item.notes || ''
      ]);

      if (timelineRows.length > 0) {
        autoTable(doc, {
          startY: lastY + 14,
          head: [['Waktu', 'Pengguna', 'Aksi', 'Catatan']],
          body: timelineRows,
          theme: 'striped',
          headStyles: { fillColor: [100, 116, 139], textColor: [255, 255, 255] }, // slate-500
          styles: { fontSize: 8, cellPadding: 2 },
          margin: { left: 14, right: 14 }
        });
      } else {
        doc.setFont('Helvetica', 'italic');
        doc.setFontSize(9);
        doc.text('Tidak ada catatan linimasa.', 14, lastY + 14);
      }

      // Save PDF
      doc.save(`Laporan_VOC_${ticket.voc_number}.pdf`);
      onShowToast(`PDF report generated successfully for ${ticket.voc_number}`, 'success');
    } catch (error: any) {
      console.error('PDF generation error:', error);
      onShowToast(`Failed to generate PDF: ${error.message}`, 'error');
    }
  };

  const handleExportExcel = async () => {
    if (!data) return;
    const { ticket, timeline, approvals, feedback } = data;
    console.log("handleExportExcel triggered for ticket:", ticket.voc_number);

    try {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('VOC Ticket Detail');

      // Add Title Styling & Grid lines
      worksheet.views = [{ showGridLines: true }];

      // Set column widths
      worksheet.columns = [
        { key: 'colA', width: 28 },
        { key: 'colB', width: 45 },
        { key: 'colC', width: 28 },
        { key: 'colD', width: 45 }
      ];

      // Title rows
      const titleRow1 = worksheet.addRow(['DUTA MITRA SOLUSINDO']);
      titleRow1.getCell(1).font = { name: 'Inter', size: 14, bold: true, color: { argb: '1E293B' } };
      
      const titleRow2 = worksheet.addRow([`LAPORAN DETAIL VOICE OF CUSTOMER (VOC) - #${ticket.voc_number}`]);
      titleRow2.getCell(1).font = { name: 'Inter', size: 11, italic: true, color: { argb: '64748B' } };
      
      worksheet.addRow([]); // Blank row

      // Style helper for Section Headers
      const addSectionHeader = (title: string, colorHex = '3B82F6') => {
        const row = worksheet.addRow([title]);
        row.getCell(1).font = { name: 'Inter', size: 11, bold: true, color: { argb: 'FFFFFF' } };
        row.getCell(1).fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: colorHex }
        };
        worksheet.mergeCells(row.number, 1, row.number, 4);
      };

      // Helper for Label-Value rows (2 columns or 4 columns)
      const addDetailRow = (label1: string, val1: any, label2?: string, val2?: any) => {
        const row = worksheet.addRow(label2 ? [label1, val1, label2, val2] : [label1, val1]);
        row.getCell(1).font = { name: 'Inter', size: 9, bold: true, color: { argb: '475569' } };
        row.getCell(2).font = { name: 'Inter', size: 9 };
        if (label2) {
          row.getCell(3).font = { name: 'Inter', size: 9, bold: true, color: { argb: '475569' } };
          row.getCell(4).font = { name: 'Inter', size: 9 };
        }
      };

      // 1. INFORMASI VOC (STEP 1) - Open status badge color (Slate)
      addSectionHeader('1. STEP 1 — INFORMASI VOC', '475569');
      addDetailRow('Nomor VOC', ticket.voc_number, 'Status VOC', getDisplayStatus(ticket.status));
      addDetailRow('Jenis VOC', ticket.voc_type || 'Komplain', 'Cabang / Branch', ticket.branch);
      addDetailRow('Tanggal Diterima', ticket.received_date ? formatDate(ticket.received_date, true) : '-', 'Jam Kejadian', ticket.received_date ? formatTimeWIB(ticket.received_date) : '-');
      addDetailRow('Sumber Pengaduan', ticket.source, 'Prioritas', ticket.priority);
      addDetailRow('Nama Customer', ticket.customer, 'Customer PIC', ticket.customer_pic);
      addDetailRow('Nama Pengemudi', ticket.driver_name, 'Driver ID', ticket.driver_id);
      addDetailRow('Lead Operasional', ticket.operation_lead, 'Jabatan PIC Follow UP', ticket.pic_followup_role || '-');
      addDetailRow('Nama PIC Follow UP', ticket.pic_followup || '-', 'Dibuat Oleh', ticket.created_by_name || ticket.created_by || '-');
      addDetailRow('Detail VOC', ticket.complaint_detail);
      worksheet.addRow([]);

      // 2. INVESTIGASI & RESOLUSI (STEP 2) - On Progress status badge color (Blue)
      addSectionHeader('2. STEP 2 — INVESTIGASI & RESOLUSI', '2563EB');
      addDetailRow('Validation Result', ticket.validation_result || '-');
      addDetailRow('SMART Compliance', ticket.smart_value || '-', 'Root Cause Category', ticket.root_cause_category || '-');
      addDetailRow('Problem ID / Issue', ticket.problem_id || '-', 'Tanggal Respon', ticket.response_date ? formatDate(ticket.response_date, true) : '-');
      addDetailRow('Investigation Notes', ticket.investigation_notes || '-');
      addDetailRow('Corrective Action', ticket.corrective_action || '-', 'Preventive Action', ticket.preventive_action || '-');
      addDetailRow('Solusi Akhir', ticket.solution || '-', 'Progress Status', ticket.progress_status || '-');
      addDetailRow('Progress Notes', ticket.progress_notes || '-');
      worksheet.addRow([]);

      // 3. PENUTUPAN & BIMBINGAN (STEP 3 / CLOSING) - Complete status badge color (Green)
      addSectionHeader('3. STEP 3 — PENUTUPAN & BIMBINGAN', '16A34A');
      addDetailRow('Tanggal Kesepakatan Bimbingan', ticket.agreement_date ? formatDate(ticket.agreement_date) : '-', 'Tanggal Pelaksanaan Bimbingan', ticket.execution_date ? formatDate(ticket.execution_date) : '-');
      addDetailRow('Catatan Penutupan Kasus', ticket.closing_notes || '-', 'Internal Notes', ticket.internal_notes || '-');
      addDetailRow('Tanggal Selesai (Completion)', ticket.completion_date ? formatDate(ticket.completion_date, true) : '-');
      worksheet.addRow([]);

      // 4. REVIEW OPERASIONAL - Review status badge color (Orange)
      addSectionHeader('4. REVIEW OPERASIONAL (INTERNAL)', 'EA580C');
      addDetailRow('Direview Oleh (Reviewer)', ticket.reviewer_name || ticket.reviewer || '-', 'Jabatan Reviewer', ticket.reviewer ? getReviewerRole(ticket.reviewer) : '-');
      addDetailRow('Tanggal Review', ticket.review_date ? formatDate(ticket.review_date, true) : '-', 'Rating Evaluasi Reviewer', ticket.reviewer_rating ? `${ticket.reviewer_rating}/5 Bintang` : '-');
      addDetailRow('Catatan Review', ticket.review_notes || '-');
      worksheet.addRow([]);

      // 5. CUSTOMER FEEDBACK VERIFICATION - Done status badge color (Emerald)
      addSectionHeader('5. CUSTOMER FEEDBACK VERIFICATION (CSAT)', '047857');
      if (feedback || ticket.rating) {
        addDetailRow('Rating Kepuasan Pelanggan', `${ticket.rating || feedback?.rating || 'N/A'}/5 Bintang`, 'PIC Customer', feedback?.customer_pic || ticket.customer_pic || 'N/A');
        addDetailRow('Tanggal Feedback', feedback?.submitted_at ? formatDate(feedback.submitted_at, true) : (ticket.updated_at ? formatDate(ticket.updated_at, true) : 'N/A'), 'Komentar Pelanggan', ticket.feedback_comment || feedback?.comment || 'N/A');
      } else {
        worksheet.addRow(['Umpan balik sedang menunggu tindakan pelanggan atau belum tersedia.']);
      }
      worksheet.addRow([]);

      // 6. WORKFLOW TIMELINE LOGS
      const timelineHeader = worksheet.addRow(['6. WORKFLOW TIMELINE LOGS']);
      timelineHeader.getCell(1).font = { name: 'Inter', size: 11, bold: true, color: { argb: 'FFFFFF' } };
      timelineHeader.getCell(1).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: '0F766E' } // Deep Teal
      };
      worksheet.mergeCells(timelineHeader.number, 1, timelineHeader.number, 4);

      const subHeader = worksheet.addRow(['Timestamp', 'User', 'Action', 'Notes']);
      subHeader.eachCell(cell => {
        cell.font = { name: 'Inter', size: 9, bold: true, color: { argb: '1E293B' } };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'E2E8F0' }
        };
      });

      if (effectiveTimeline && effectiveTimeline.length > 0) {
        effectiveTimeline.forEach((item: any) => {
          worksheet.addRow([
            item.timestamp ? formatDate(item.timestamp, true) : '',
            item.user || '',
            item.activity || item.action || '',
            item.comment || item.notes || ''
          ]);
        });
      } else {
        worksheet.addRow(['Tidak ada entri log linimasa yang terdaftar.']);
      }
      worksheet.addRow([]);

      // Add borders and alignments to cells
      worksheet.eachRow(row => {
        row.eachCell(cell => {
          if (!cell.font) cell.font = { name: 'Inter', size: 9 };
          cell.border = {
            top: { style: 'thin', color: { argb: 'F1F5F9' } },
            left: { style: 'thin', color: { argb: 'F1F5F9' } },
            bottom: { style: 'thin', color: { argb: 'F1F5F9' } },
            right: { style: 'thin', color: { argb: 'F1F5F9' } }
          };
        });
      });

      // Write to a buffer and trigger browser download
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Laporan_Detail_VOC_${ticket.voc_number}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      onShowToast(`Detail Laporan Excel VOC berhasil dibuat untuk ${ticket.voc_number}`, 'success');
    } catch (err: any) {
      console.error('Error exporting Excel:', err);
      onShowToast(`Gagal mengekspor Excel: ${err.message}`, 'error');
    }
  };

  if (!data) {
    return (
      <div className="py-24 text-center text-slate-400 bg-white rounded-3xl border border-slate-100">
        <AlertOctagon className="w-8 h-8 mx-auto text-amber-500 mb-2" />
        <span className="text-xs font-semibold block">The requested VOC ticket record could not be found.</span>
        <button
          onClick={() => onNavigate('registry')}
          className="mt-4 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold border border-slate-200"
        >
          Back to VOC Registry
        </button>
      </div>
    );
  }

  const { ticket, timeline, approvals, feedback, slaConfig } = data;

  // Effective timeline items with fallbacks & normalized keys
  const effectiveTimeline = React.useMemo(() => {
    const items: Array<{
      id?: string;
      timestamp: string;
      user: string;
      activity: string;
      comment: string;
      rating?: number | null;
    }> = [];

    if (timeline && timeline.length > 0) {
      timeline.forEach((t: any, idx: number) => {
        let ratingVal = t.rating || null;
        if (!ratingVal && t.comment) {
          const match = t.comment.match(/Rating\s*(\d)\/5/i);
          if (match) ratingVal = parseInt(match[1], 10);
        }
        const rawUser = t.user || t.user_name || t.created_by || 'System';
        items.push({
          id: t.id || `tl-${idx}`,
          timestamp: t.timestamp || t.created_at || new Date().toISOString(),
          user: resolveUserFullName(rawUser),
          activity: t.activity || t.action || 'Workflow Log',
          comment: t.comment || t.notes || '',
          rating: ratingVal
        });
      });
    } else if (ticket) {
      // Fallback: construct milestone history if timeline array is empty
      if (ticket.created_at || ticket.received_date) {
        items.push({
          id: 'ms-created',
          timestamp: ticket.created_at || ticket.received_date,
          user: resolveUserFullName(ticket.created_by_name || ticket.created_by || 'System'),
          activity: 'VOC Registered / Created',
          comment: `Complaint registered under branch ${ticket.branch || '-'}. Source: ${ticket.source || '-'}.`
        });
      }
      if (ticket.response_date) {
        items.push({
          id: 'ms-response',
          timestamp: ticket.response_date,
          user: resolveUserFullName(ticket.assigned_coordinator || ticket.operation_lead || 'System'),
          activity: 'Investigation & Action Plan',
          comment: `Assigned coordinator: ${resolveUserFullName(ticket.assigned_coordinator) || '-'}. Issue: ${ticket.problem_id || '-'}. Root cause: ${ticket.root_cause_category || '-'}.`
        });
      }
      if (ticket.completion_date) {
        items.push({
          id: 'ms-completion',
          timestamp: ticket.completion_date,
          user: resolveUserFullName(ticket.operation_lead || 'System'),
          activity: 'VOC Action Completed',
          comment: `Corrective action executed: "${ticket.corrective_action || '-'}"`
        });
      }
      if (ticket.review_date) {
        items.push({
          id: 'ms-review',
          timestamp: ticket.review_date,
          user: resolveUserFullName(ticket.reviewer_name || ticket.reviewer || 'Reviewer'),
          activity: 'Review Completed',
          comment: `Reviewed ${ticket.reviewer_rating ? `with Rating ${ticket.reviewer_rating}/5` : 'and Approved'}. Review notes: "${ticket.review_notes || 'Approved'}"`,
          rating: ticket.reviewer_rating
        });
      }
      if (ticket.feedback && ticket.feedback.submitted_at) {
        items.push({
          id: 'ms-feedback',
          timestamp: ticket.feedback.submitted_at,
          user: resolveUserFullName(ticket.feedback.customer_pic || ticket.customer_pic || 'Customer'),
          activity: 'Customer Feedback Submitted',
          comment: `Customer rating: ${ticket.feedback.rating}/5. Comment: "${ticket.feedback.comment || ticket.feedback_comment || '-'}"`,
          rating: ticket.feedback.rating
        });
      } else if (ticket.rating && !ticket.feedback) {
        items.push({
          id: 'ms-feedback-direct',
          timestamp: ticket.updated_at || ticket.completion_date || new Date().toISOString(),
          user: resolveUserFullName(ticket.customer_pic || 'Customer'),
          activity: 'Customer Feedback Submitted',
          comment: `Customer rating: ${ticket.rating}/5. Comment: "${ticket.feedback_comment || '-'}"`,
          rating: ticket.rating
        });
      }
    }

    return items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [timeline, ticket, resolveUserFullName]);

  // Active status step calculation for visual stepper
  const activeIndex = getStatusStepIndex(ticket.status);

  // Stepper steps
  const stepsList = [
    { label: 'Open', key: 'OPEN' },
    { label: 'On Progress', key: 'ON PROGRESS' },
    { label: 'Complete', key: 'COMPLETE' },
    { label: 'Need Review', key: 'REVIEW' },
    { label: 'Done', key: 'DONE' }
  ];

  // Render priority badges helper
  let priorityBadge = 'bg-blue-50 text-blue-600 border-blue-100';
  if (ticket.priority === 'HIGH') priorityBadge = 'bg-rose-50 text-rose-600 border-rose-100 font-bold';

  let priorityText = 'Low';
  if (ticket.priority === 'HIGH') priorityText = 'High';

  // Render VOC Type badge helper
  const vocTypeVal = ticket.voc_type || 'Komplain';
  let vocTypeBadgeStyle = 'bg-purple-50 text-purple-700 border-purple-200';
  const normVocType = (ticket.voc_type || '').toUpperCase();
  if (normVocType === 'PRAISE' || normVocType === 'PUJIAN') {
    vocTypeBadgeStyle = 'bg-emerald-50 text-emerald-700 border-emerald-200';
  } else if (normVocType === 'SUGGESTION' || normVocType === 'SARAN') {
    vocTypeBadgeStyle = 'bg-blue-50 text-blue-700 border-blue-200';
  } else if (normVocType === 'CRITIQUE' || normVocType === 'KRITIK') {
    vocTypeBadgeStyle = 'bg-amber-50 text-amber-700 border-amber-200';
  }

  // Get mapped status style & icon
  const normalizedStatus = ticket.status ? ticket.status.toUpperCase() : 'OPEN';
  let statusBadgeStyle = 'bg-slate-100 text-slate-600 border-slate-200';
  if (normalizedStatus === 'OPEN' || normalizedStatus === 'NEW' || normalizedStatus === 'DRAFT') {
    statusBadgeStyle = 'bg-slate-100 text-slate-600 border-slate-200';
  } else if (['ON PROGRESS', 'ON_PROGRESS', 'UNDER INVESTIGATION', 'ACTION IN PROGRESS', 'RETURNED'].includes(normalizedStatus)) {
    statusBadgeStyle = 'bg-blue-50 text-blue-600 border-blue-200';
  } else if (normalizedStatus === 'COMPLETE') {
    statusBadgeStyle = 'bg-green-50 text-green-600 border-green-200';
  } else if (['REVIEW', 'NEED REVIEW', 'NEED_REVIEW', 'PENDING REVIEW', 'PENDING_REVIEW', 'WAITING APPROVAL'].includes(normalizedStatus)) {
    statusBadgeStyle = 'bg-orange-50 text-orange-600 border-orange-200';
  } else if (['DONE', 'CLOSED', 'APPROVED'].includes(normalizedStatus)) {
    statusBadgeStyle = 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }

  // Modern Enterprise UI Reusable Field Renderers
  const InfoField = ({ label, value, fullWidth = false }: { label: string; value: React.ReactNode; fullWidth?: boolean }) => (
    <div className={`space-y-1 ${fullWidth ? 'col-span-1 md:col-span-2' : ''}`}>
      <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
        {label}
      </span>
      <div className="text-slate-800 text-xs font-semibold leading-relaxed">
        {value !== undefined && value !== null && value !== '' ? value : <span className="text-slate-300">—</span>}
      </div>
    </div>
  );

  const TextBoxField = ({ label, value }: { label: string; value: string | null | undefined }) => (
    <div className="col-span-1 md:col-span-2 space-y-1.5">
      <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
        {label}
      </span>
      <div className="p-3.5 bg-slate-50/50 border border-slate-100 rounded-xl text-xs text-slate-700 leading-relaxed whitespace-pre-wrap font-normal">
        {value && value.trim() ? value : <span className="text-slate-300 italic">—</span>}
      </div>
    </div>
  );

  return (
    <div className="space-y-6 font-sans print:bg-white print:p-0 print:space-y-4">
      {/* Printable page styling injection */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #print-area, #print-area * {
            visibility: visible;
          }
          #print-area {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            background: white;
            color: black;
            box-shadow: none !important;
            border: none !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      {/* Control Actions Header (Hidden during Print) */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-5 rounded-2xl border border-slate-100 shadow-xs no-print">
        <button
          onClick={() => onNavigate('registry')}
          className="px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-600 rounded-xl border border-slate-200 transition-colors flex items-center gap-2 text-xs font-bold"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to VOC Registry
        </button>

        <div className="flex gap-2 w-full sm:w-auto">
          {/* Active Workflow Action Button */}
          {(() => {
            const norm = ticket.status ? ticket.status.toUpperCase() : 'OPEN';
            if (norm === 'COMPLETE' || norm === 'REVIEW' || norm === 'NEED REVIEW' || norm === 'NEED_REVIEW' || norm === 'PENDING REVIEW' || norm === 'PENDING_REVIEW' || norm === 'WAITING APPROVAL') {
              return (
                <button
                  onClick={() => {
                    setApprovalDecision('Approve');
                    setApprovalComment('');
                  }}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-emerald-100 flex items-center gap-1.5 cursor-pointer"
                >
                  <Shield className="w-3.5 h-3.5" />
                  Review VOC
                </button>
              );
            }
            return null;
          })()}

          <button
            onClick={handlePrint}
            className="flex-1 sm:flex-initial px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-100 flex items-center justify-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            Print Case
          </button>

          <button
            onClick={handleExportPDF}
            className="flex-1 sm:flex-initial px-4 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl border border-slate-200 text-xs font-bold transition-all flex items-center justify-center gap-1.5"
          >
            <FileText className="w-4 h-4 text-rose-500" />
            Export PDF
          </button>

          <button
            onClick={handleExportExcel}
            className="flex-1 sm:flex-initial px-4 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl border border-slate-200 text-xs font-bold transition-all flex items-center justify-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            Export Excel
          </button>
        </div>
      </div>

      {/* Redesigned Vertical Single-Flow Layout Area */}
      <div id="print-area" className="bg-white p-6 md:p-10 rounded-3xl border border-slate-100 shadow-sm space-y-8">
        
        {/* 1. HEADER SECTION */}
        <div className="space-y-6 pb-6 border-b border-slate-100">
          <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
            <div className="space-y-1.5">
              <span className="px-2.5 py-1 bg-blue-50 text-blue-700 rounded-lg text-[10px] font-black uppercase border border-blue-100 tracking-wider">
                DUTA MITRA SOLUSINDO VOC COOP
              </span>
              <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight mt-1">
                {ticket.voc_number}
              </h1>
            </div>
            
            <div className="flex items-center gap-2 font-bold no-print text-[11px] text-slate-400">
              <span>Health Score:</span>
              <span className={`text-base font-black ${ticket.healthScore && ticket.healthScore < 60 ? 'text-rose-500' : 'text-emerald-500'}`}>
                {ticket.healthScore || 100}%
              </span>
            </div>
          </div>

          {/* Stepper Horizontal (5 Statuses) */}
          <div className="py-4 border-t border-b border-slate-50/80 no-print">
            <div className="flex items-center justify-between relative max-w-2xl mx-auto px-4">
              {/* Stepper Progress bar background */}
              <div className="absolute top-1/2 left-4 right-4 h-0.5 bg-slate-100 -translate-y-1/2 z-0" />
              <div 
                className="absolute top-1/2 left-4 h-0.5 bg-blue-500 -translate-y-1/2 transition-all duration-500 z-0" 
                style={{ width: `${(activeIndex / 4) * 88}%` }}
              />

              {stepsList.map((step, idx) => {
                const isCompleted = idx < activeIndex;
                const isActive = idx === activeIndex;

                return (
                  <div key={step.key} className="flex flex-col items-center relative z-10">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center border-2 text-xs font-bold transition-all duration-300 ${
                      isCompleted ? 'bg-emerald-500 border-emerald-500 text-white' :
                      isActive ? 'bg-blue-600 border-blue-600 text-white ring-4 ring-blue-50' :
                      'bg-white border-slate-200 text-slate-400'
                    }`}>
                      {isCompleted ? (
                        <CheckCircle2 className="w-4 h-4 text-white" />
                      ) : (
                        <span>{idx + 1}</span>
                      )}
                    </div>
                    <span className={`text-[11px] mt-1.5 font-bold tracking-tight transition-all duration-300 ${
                      isActive ? 'text-blue-600 font-extrabold' :
                      isCompleted ? 'text-slate-700 font-bold' :
                      'text-slate-400 font-medium'
                    }`}>
                      {step.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Stepper bottom metadata: Badges and Brief Info row */}
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 font-semibold bg-slate-50/50 p-3.5 rounded-2xl border border-slate-100">
            <span className={`px-2.5 py-0.5 border rounded-full text-[10px] font-bold uppercase tracking-wider ${priorityBadge}`}>
              Priority: {priorityText}
            </span>
            
            <span className={`px-2.5 py-0.5 border rounded-full text-[10px] font-bold uppercase tracking-wider ${statusBadgeStyle}`}>
              Status: {getDisplayStatus(ticket.status)}
            </span>

            <span className={`px-2.5 py-0.5 border rounded-full text-[10px] font-bold uppercase tracking-wider ${vocTypeBadgeStyle}`}>
              Jenis VOC: {vocTypeVal}
            </span>

            <span className="text-slate-300 hidden md:inline">•</span>

            <div className="flex flex-wrap items-center gap-y-1 gap-x-4">
              <span>Customer: <strong className="text-slate-700">{ticket.customer || '—'}</strong></span>
              <span className="text-slate-200">•</span>
              <span>Cabang: <strong className="text-slate-700">{ticket.branch || '—'}</strong></span>
              <span className="text-slate-200">•</span>
              <span>Sumber: <strong className="text-slate-700">{ticket.source || '—'}</strong></span>
            </div>
          </div>
        </div>

        {/* 2. SECTION: STEP 1 — INFORMASI VOC */}
        <div className="space-y-5 pb-8 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-slate-500 shrink-0" />
            <h2 className="text-base font-bold text-slate-800 tracking-tight">
              STEP 1 — INFORMASI VOC
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-y-4 gap-x-8">
            <InfoField label="Jenis VOC" value={ticket.voc_type || 'Komplain'} />
            <InfoField label="Cabang / Branch" value={ticket.branch} />
            <InfoField label="Tanggal Diterima" value={ticket.received_date ? formatDate(ticket.received_date, true) : '—'} />
            <InfoField label="Jam Kejadian" value={ticket.received_date ? formatTimeWIB(ticket.received_date) : '—'} />
            <InfoField label="Sumber Pengaduan" value={ticket.source} />
            <InfoField label="Customer Account" value={ticket.customer} />
            <InfoField label="Customer PIC" value={ticket.customer_pic} />
            <InfoField label="Driver / Pengemudi" value={ticket.driver_name ? `${ticket.driver_name} (ID: ${ticket.driver_id || '—'})` : '—'} />
            <InfoField label="Operation Lead" value={ticket.operation_lead} />
            <InfoField label="Kategori" value={ticket.category} />
            <InfoField label="Prioritas" value={ticket.priority} />
            <InfoField label="PIC Follow Up" value={ticket.pic_followup ? `${ticket.pic_followup} (${ticket.pic_followup_role || '—'})` : '—'} />
            
            <TextBoxField label="Detail VOC Pelanggan" value={ticket.complaint_detail} />

            {/* Lampiran Bukti */}
            <div className="col-span-1 md:col-span-2 space-y-1.5">
              <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
                Lampiran Bukti
              </span>
              {ticket.attachment_url ? (
                <div className="p-3 bg-white rounded-xl border border-slate-200/60 flex items-center justify-between gap-3 shadow-2xs max-w-md">
                  <div className="flex items-center gap-3 overflow-hidden">
                    {ticket.attachment_url.toLowerCase().match(/\.(jpg|jpeg|png|webp|gif)/) || ticket.attachment_url.startsWith('data:image') ? (
                      <button
                        type="button"
                        onClick={() => { setImageLoadError(false); setIsPreviewOpen(true); }}
                        className="shrink-0 group relative block cursor-pointer"
                        title="Klik untuk memperbesar gambar"
                      >
                        <img
                          src={formatAttachmentUrl(ticket.attachment_url)}
                          alt="Lampiran"
                          referrerPolicy="no-referrer"
                          onError={() => setImageLoadError(true)}
                          className="w-10 h-10 rounded-lg object-cover border border-slate-200 group-hover:opacity-85 transition-opacity"
                        />
                      </button>
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-500 shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                    )}
                    <div className="text-left overflow-hidden">
                      <button
                        type="button"
                        onClick={() => { setImageLoadError(false); setIsPreviewOpen(true); }}
                        className="text-xs text-blue-600 font-bold hover:underline truncate block text-left cursor-pointer"
                      >
                        {ticket.attachment_url.split('/').pop() || 'Lihat Lampiran'}
                      </button>
                      <span className="text-[10px] text-slate-400 block mt-0.5">Format: Dokumen / Gambar</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => { setImageLoadError(false); setIsPreviewOpen(true); }}
                      className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold rounded-lg border border-blue-100 transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Preview
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-400 font-semibold italic">—</div>
              )}
            </div>
          </div>
        </div>

        {/* 3. SECTION: STEP 2 — INVESTIGASI & RESOLUSI */}
        <div className="space-y-5 pb-8 border-b border-slate-100">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-slate-500 shrink-0" />
              <h2 className="text-base font-bold text-slate-800 tracking-tight">
                STEP 2 — INVESTIGASI & RESOLUSI
              </h2>
            </div>
            {ticket.response_date && (
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
                <Clock className="w-3.5 h-3.5" />
                <span>Response Date: <strong className="text-slate-600 font-bold">{formatDate(ticket.response_date, true)}</strong></span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-y-4 gap-x-8">
            <InfoField label="Hasil Validasi" value={
              ticket.validation_result ? (
                <span className={`px-2.5 py-0.5 rounded text-[10px] font-bold border uppercase tracking-wider ${
                  ticket.validation_result === 'VALID' ? 'bg-emerald-50 text-emerald-700 border border-emerald-150' : 'bg-rose-50 text-rose-700 border border-rose-150'
                }`}>
                  {ticket.validation_result}
                </span>
              ) : '—'
            } />
            <InfoField label="Kategori Akar Masalah" value={ticket.root_cause_category} />
            <InfoField label="SMART Value Compliance" value={
              ticket.smart_value ? (
                <span className="font-extrabold text-slate-700 flex items-center gap-1">
                  {ticket.smart_value === 'Sehat' && '🟢'}
                  {ticket.smart_value === 'Melayani' && '🔵'}
                  {ticket.smart_value === 'Ahli' && '🟣'}
                  {ticket.smart_value === 'Rapi' && '🟠'}
                  {ticket.smart_value === 'Terpercaya' && '🟡'}
                  {ticket.smart_value}
                </span>
              ) : '—'
            } />
            <InfoField label="Progress Status" value={ticket.progress_status || '—'} />

            <TextBoxField label="Catatan Investigasi & Temuan Lapangan" value={ticket.investigation_notes} />
            <TextBoxField label="Tindakan Korektif (Corrective Action)" value={ticket.corrective_action} />
            <TextBoxField label="Tindakan Preventif (Preventive Action)" value={ticket.preventive_action} />
            <TextBoxField label="Solusi Akhir Pelanggan" value={ticket.solution} />
            <TextBoxField label="Catatan Perkembangan (Progress Notes)" value={ticket.progress_notes} />
          </div>
        </div>

        {/* 4. SECTION: STEP 3 — PENUTUPAN */}
        {(() => {
          const isStep3Dimmed = activeIndex < 2; // Stepper index < 2 means Open or On Progress
          return (
            <div className={`space-y-5 pb-8 border-b border-slate-100 transition-opacity duration-300 ${isStep3Dimmed ? 'opacity-60' : ''}`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-slate-500 shrink-0" />
                  <h2 className="text-base font-bold text-slate-800 tracking-tight flex items-center gap-2">
                    STEP 3 — PENUTUPAN
                    {isStep3Dimmed && <span className="text-[10px] text-slate-400 font-normal normal-case">(Pending)</span>}
                  </h2>
                </div>
                {!isStep3Dimmed && ticket.completion_date && (
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Completion Date: <strong className="text-slate-600 font-bold">{formatDate(ticket.completion_date, true)}</strong></span>
                  </div>
                )}
              </div>

              {isStep3Dimmed ? (
                <div className="p-4 bg-slate-50/50 border border-slate-100 rounded-xl text-xs text-slate-400 font-semibold flex items-center gap-2">
                  <span>🔒 Belum mencapai tahap ini. Selesaikan investigasi dan tindakan korektif terlebih dahulu.</span>
                </div>
              ) : null}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-y-4 gap-x-8">
                <InfoField 
                  label="Tanggal Kesepakatan Bimbingan Customer (Coaching Agreement Date)" 
                  value={(!isStep3Dimmed && ticket.agreement_date) ? formatDate(ticket.agreement_date) : '—'} 
                />
                <InfoField 
                  label="Tanggal Pelaksanaan Bimbingan (Coaching Execution Date)" 
                  value={(!isStep3Dimmed && ticket.execution_date) ? formatDate(ticket.execution_date) : '—'} 
                />
                
                <TextBoxField 
                  label="Catatan Penutupan Kasus" 
                  value={isStep3Dimmed ? '—' : ticket.closing_notes} 
                />
              </div>

              {/* Catatan Internal (HANYA terlihat untuk role Administrator atau Operation Lead) */}
              {(user?.role === 'Administrator' || user?.role === 'Operation Lead') && (
                <div className="mt-4 p-4 bg-amber-50/70 rounded-2xl border border-amber-200/80 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-900 uppercase tracking-wider">
                    <Shield className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>Catatan Internal (Khusus Administrator & Operation Lead)</span>
                  </div>
                  <div className="p-3 bg-white rounded-xl border border-amber-200/80 text-xs font-medium text-slate-800 whitespace-pre-wrap shadow-2xs">
                    {ticket.internal_notes || <span className="text-slate-400 italic">Tidak ada catatan internal.</span>}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* 5. SECTION: REVIEW */}
        {(() => {
          const isReviewDimmed = activeIndex < 3; // Stepper index < 3 means Open, On Progress, or Complete
          return (
            <div className={`space-y-5 pb-8 border-b border-slate-100 transition-opacity duration-300 ${isReviewDimmed ? 'opacity-60' : ''}`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Shield className="w-5 h-5 text-slate-500 shrink-0" />
                  <h2 className="text-base font-bold text-slate-800 tracking-tight flex items-center gap-2">
                    REVIEW OPERASIONAL
                    {isReviewDimmed && <span className="text-[10px] text-slate-400 font-normal normal-case">(Pending)</span>}
                  </h2>
                </div>
                {!isReviewDimmed && ticket.review_date && (
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Review Date: <strong className="text-slate-600 font-bold">{formatDate(ticket.review_date, true)}</strong></span>
                  </div>
                )}
              </div>

              {isReviewDimmed ? (
                <div className="p-4 bg-slate-50/50 border border-slate-100 rounded-xl text-xs text-slate-400 font-semibold flex items-center gap-2">
                  <span>🔒 Menunggu review. Detail peninjauan operasional akan tersedia setelah diajukan oleh Operation Lead.</span>
                </div>
              ) : null}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-y-4 gap-x-8">
                <InfoField 
                  label="Direview Oleh" 
                  value={isReviewDimmed ? '—' : (ticket.reviewer_name || ticket.reviewer || '—')} 
                />
                <InfoField 
                  label="Jabatan / Role Reviewer" 
                  value={isReviewDimmed ? '—' : (ticket.reviewer ? getReviewerRole(ticket.reviewer) : '—')} 
                />
                <InfoField 
                  label="Tanggal Review" 
                  value={(!isReviewDimmed && ticket.review_date) ? formatDate(ticket.review_date) : '—'} 
                />
                
                <TextBoxField 
                  label="Catatan Tinjauan Operasional" 
                  value={isReviewDimmed ? '—' : ticket.review_notes} 
                />
              </div>
            </div>
          );
        })()}

        {/* 6. SECTION: EVALUATION & CUSTOMER FEEDBACK */}
        {(() => {
          const isFeedbackDimmed = activeIndex < 4; // Stepper index < 4 means Status is not Done
          const reviewerRatingScore = ticket.reviewer_rating || (ticket.review_date ? 5 : 0);
          const customerRatingScore = ticket.rating || feedback?.rating || 0;

          return (
            <div className={`space-y-5 pb-8 border-b border-slate-100 transition-opacity duration-300 ${isFeedbackDimmed ? 'opacity-60' : ''}`}>
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Star className="w-5 h-5 text-amber-500 shrink-0" />
                  <h2 className="text-base font-bold text-slate-800 tracking-tight flex items-center gap-2">
                    PENILAIAN EVALUASI OPERASIONAL & FEEDBACK PELANGGAN
                    {isFeedbackDimmed && <span className="text-[10px] text-slate-400 font-normal normal-case">(Menunggu Tahap Review / Closing)</span>}
                  </h2>
                </div>
              </div>

              {isFeedbackDimmed ? (
                <div className="p-4 bg-slate-50/50 border border-slate-100 rounded-xl text-xs text-slate-400 font-semibold flex items-center gap-2">
                  <span>🔒 Penilaian evaluasi oleh Reviewer & link feedback pelanggan akan aktif saat tahap Review / DONE.</span>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* DUAL RATING CARDS GRID */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    
                    {/* CARD 1: EVALUASI REVIEWER (INTERNAL) */}
                    <div className="bg-amber-50/40 p-4 rounded-2xl border border-amber-200/80 flex flex-col justify-between space-y-3 text-xs">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between pb-2 border-b border-amber-200/60">
                          <span className="text-[11px] uppercase text-amber-900 font-extrabold tracking-wide flex items-center gap-1.5">
                            <Shield className="w-3.5 h-3.5 text-amber-600" />
                            Evaluasi Reviewer (Internal)
                          </span>
                          {ticket.reviewer_rating ? (
                            <span className="font-extrabold text-amber-900 bg-amber-100/90 px-2 py-0.5 rounded-full text-[10px] border border-amber-200">
                              {ticket.reviewer_rating}/5 Stars
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-500 font-semibold">
                              {ticket.review_date ? 'Approved ✓' : 'Belum Direview'}
                            </span>
                          )}
                        </div>

                        {ticket.reviewer_rating ? (
                          <div className="flex items-center gap-2 py-1">
                            <div className="flex text-amber-500 text-base">
                              {Array.from({ length: 5 }).map((_, i) => (
                                <span key={i}>{i < (ticket.reviewer_rating || 0) ? '★' : '☆'}</span>
                              ))}
                            </div>
                            <span className="text-xs font-bold text-slate-700">
                              ({ticket.reviewer_rating} dari 5 Bintang)
                            </span>
                          </div>
                        ) : null}

                        {ticket.review_notes ? (
                          <div className="p-2.5 bg-white/90 rounded-xl border border-amber-100 space-y-0.5">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">Catatan Reviewer:</span>
                            <p className="text-slate-800 font-medium italic">"{ticket.review_notes}"</p>
                          </div>
                        ) : (
                          <p className="text-slate-400 italic text-[11px]">Belum ada catatan evaluasi tertulis.</p>
                        )}
                      </div>

                      <div className="text-[10px] text-slate-500 font-medium space-y-1 bg-white/80 p-2.5 rounded-xl border border-amber-200/60 pt-2">
                        <div className="flex justify-between">
                          <span className="text-slate-400 font-bold">Reviewer:</span>
                          <span className="text-slate-800 font-bold">{ticket.reviewer_name || ticket.reviewer ? `@${ticket.reviewer_name || ticket.reviewer}` : '—'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400 font-bold">Tanggal Review:</span>
                          <span className="text-slate-800 font-mono">{ticket.review_date ? formatDate(ticket.review_date, true) : '—'}</span>
                        </div>
                      </div>
                    </div>

                    {/* CARD 2: CUSTOMER FEEDBACK (CSAT) */}
                    <div className="bg-emerald-50/40 p-4 rounded-2xl border border-emerald-200/80 flex flex-col justify-between space-y-3 text-xs">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between pb-2 border-b border-emerald-200/60">
                          <span className="text-[11px] uppercase text-emerald-900 font-extrabold tracking-wide flex items-center gap-1.5">
                            <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                            Umpan Balik Pelanggan (CSAT)
                          </span>
                          {customerRatingScore ? (
                            <span className="font-extrabold text-emerald-900 bg-emerald-100 px-2 py-0.5 rounded-full text-[10px] border border-emerald-200">
                              {customerRatingScore}/5 Stars
                            </span>
                          ) : (
                            <span className="text-[10px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full font-bold border border-amber-200">
                              Menunggu Pelanggan
                            </span>
                          )}
                        </div>

                        {customerRatingScore ? (
                          <div className="flex items-center gap-2 py-1">
                            <div className="flex text-emerald-500 text-base">
                              {Array.from({ length: 5 }).map((_, i) => (
                                <span key={i}>{i < customerRatingScore ? '★' : '☆'}</span>
                              ))}
                            </div>
                            <span className="text-xs font-bold text-slate-700">
                              ({customerRatingScore} dari 5 Bintang)
                            </span>
                          </div>
                        ) : null}

                        {(ticket.feedback_comment || feedback?.comment) ? (
                          <div className="p-2.5 bg-white/90 rounded-xl border border-emerald-100 space-y-0.5">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">Komentar Pelanggan:</span>
                            <p className="text-slate-800 font-medium italic">"{ticket.feedback_comment || feedback?.comment}"</p>
                          </div>
                        ) : (
                          <p className="text-slate-400 italic text-[11px]">
                            {customerRatingScore ? 'Tidak ada komentar tertulis.' : 'Pelanggan belum mengisi formulir umpan balik kepuasan.'}
                          </p>
                        )}
                      </div>

                      <div className="text-[10px] text-slate-500 font-medium space-y-1 bg-white/80 p-2.5 rounded-xl border border-emerald-200/60 pt-2">
                        <div className="flex justify-between">
                          <span className="text-slate-400 font-bold">PIC Pelanggan:</span>
                          <span className="text-slate-800 font-bold">{feedback?.customer_pic || ticket.customer_pic || '—'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400 font-bold">Tanggal Submit:</span>
                          <span className="text-slate-800 font-mono">
                            {feedback?.submitted_at ? formatDate(feedback.submitted_at, true) : (ticket.rating ? formatDate(ticket.updated_at, true) : '—')}
                          </span>
                        </div>
                      </div>
                    </div>

                  </div>

                  {/* Shareable public link for customer feedback */}
                  <div className="p-3.5 bg-blue-50/60 border border-blue-100 rounded-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-3 no-print text-xs">
                    <div className="space-y-0.5">
                      <span className="text-xs font-black text-blue-900 uppercase flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5 text-blue-600" />
                        Portal Survey Kepuasan Pelanggan (Public Feedback Link)
                      </span>
                      <p className="text-[11px] text-slate-500 font-medium">
                        Bagikan tautan ini ke PIC Pelanggan ({ticket.customer_pic}) untuk pengisian rating kepuasan CSAT:
                      </p>
                    </div>
                    <div className="flex items-center gap-2 w-full md:w-auto">
                      <input
                        type="text"
                        readOnly
                        value={`${window.location.origin}/?feedback=${ticket.voc_number}`}
                        className="bg-white border border-slate-200 px-2.5 py-1.5 rounded-xl text-xs font-mono select-all focus:outline-hidden w-full md:w-60 text-slate-700 font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(`${window.location.origin}/?feedback=${ticket.voc_number}`);
                          onShowToast('Tautan feedback berhasil disalin!', 'success');
                        }}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-colors shrink-0 cursor-pointer shadow-xs"
                      >
                        Salin Tautan
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* 7. SECTION: LIVE TIMELINE HISTORY (Collapsible) */}
        <div className="space-y-4 pt-4">
          <button
            type="button"
            onClick={() => setIsTimelineExpanded(!isTimelineExpanded)}
            className="w-full flex items-center justify-between p-4 bg-slate-50/50 hover:bg-slate-50 rounded-2xl border border-slate-100/80 transition-colors text-left cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-slate-500" />
              <span className="text-sm font-bold text-slate-800 uppercase tracking-tight">
                Live Timeline History
              </span>
              <span className="text-xs text-slate-400 font-medium">
                ({effectiveTimeline.length} entries)
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-blue-600 font-bold">
              <span>{isTimelineExpanded ? 'Sembunyikan Riwayat' : 'Lihat Riwayat Lengkap'}</span>
              {isTimelineExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </div>
          </button>

          {isTimelineExpanded && (
            <div className="p-5 bg-white border border-slate-100 rounded-2xl space-y-4 relative pl-6 border-l-2 border-l-blue-500 animate-slide-up">
              {effectiveTimeline.length > 0 ? (
                effectiveTimeline.map((time: any, idx: number) => {
                  const actLower = (time.activity || '').toLowerCase();
                  const isReview = actLower.includes('review') || actLower.includes('completed') || actLower.includes('approval') || time.rating;
                  const isCreated = actLower.includes('created') || actLower.includes('registered') || actLower.includes('step 1');

                  return (
                    <div key={time.id || idx} className="relative space-y-1.5 text-xs pb-3 border-b border-slate-100/80 last:border-b-0 last:pb-0">
                      {/* Visual circular marker */}
                      <div className={`absolute -left-[27px] top-1.5 w-2.5 h-2.5 rounded-full border-2 border-white ring-4 ${
                        isReview ? 'bg-amber-500 ring-amber-50' :
                        isCreated ? 'bg-emerald-500 ring-emerald-50' : 'bg-blue-500 ring-blue-50'
                      }`} />

                      <div className="flex flex-wrap justify-between items-center gap-2 text-[10px] font-black">
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-md font-extrabold uppercase tracking-wider ${
                            isReview ? 'bg-amber-50 text-amber-700 border border-amber-200/60' :
                            isCreated ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/60' :
                            'bg-blue-50 text-blue-700 border border-blue-200/60'
                          }`}>
                            {time.activity}
                          </span>

                          {time.rating && (
                            <span className="bg-amber-100 text-amber-800 text-[10px] font-black px-2 py-0.5 rounded-full flex items-center gap-1 border border-amber-200">
                              ★ Rating {time.rating}/5
                            </span>
                          )}
                        </div>

                        <span className="font-mono text-slate-400 font-bold">{formatDate(time.timestamp, true)}</span>
                      </div>

                      <p className="text-slate-700 leading-relaxed font-medium pt-0.5">
                        <span className="font-bold text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded text-[11px] mr-1.5">
                          {time.user}
                        </span>
                        "{time.comment}"
                      </p>
                    </div>
                  );
                })
              ) : (
                <div className="text-xs text-slate-400 italic text-center py-2">
                  Tidak ada entri riwayat.
                </div>
              )}
            </div>
          )}
        </div>

        {/* 8. FINAL HEALTH INDEX SUMMARY CARD (KHUSUS TIKET DONE) */}
        {((ticket.status || '').toUpperCase() === 'DONE' || (ticket.status || '').toUpperCase() === 'CLOSED' || activeIndex === 4) && (
          <div className="mt-6 p-5 bg-gradient-to-br from-slate-50 via-white to-emerald-50/30 rounded-2xl text-slate-800 shadow-xs space-y-3.5 border border-slate-200/80">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/60 pb-3">
              <div className="flex items-center gap-2.5">
                <div className={`p-2.5 rounded-xl ${
                  (ticket.healthScore || 100) >= 80 ? 'bg-emerald-100 text-emerald-700 border border-emerald-200' :
                  (ticket.healthScore || 100) >= 60 ? 'bg-amber-100 text-amber-700 border border-amber-200' :
                  'bg-rose-100 text-rose-700 border border-rose-200'
                }`}>
                  <Activity className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Rangkuman Akhir Kasus</span>
                  <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                    Skor Health Index Final VOC #{ticket.voc_number}
                  </h3>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wide">Kategori Health</span>
                  <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full inline-block ${
                    (ticket.healthScore || 100) >= 90 ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' :
                    (ticket.healthScore || 100) >= 75 ? 'bg-blue-100 text-blue-800 border border-blue-200' :
                    (ticket.healthScore || 100) >= 60 ? 'bg-amber-100 text-amber-800 border border-amber-200' :
                    'bg-rose-100 text-rose-800 border border-rose-200'
                  }`}>
                    {(ticket.healthScore || 100) >= 90 ? 'Excellent' :
                     (ticket.healthScore || 100) >= 75 ? 'Good Standing' :
                     (ticket.healthScore || 100) >= 60 ? 'Warning' : 'Critical'}
                  </span>
                </div>
                <div className="px-4 py-2 bg-white rounded-xl border border-slate-200/80 shadow-2xs text-center min-w-[90px]">
                  <span className="text-[9px] text-slate-400 uppercase font-bold block tracking-wider">Final Score</span>
                  <span className={`text-xl font-black ${
                    (ticket.healthScore || 100) >= 80 ? 'text-emerald-600' :
                    (ticket.healthScore || 100) >= 60 ? 'text-amber-600' : 'text-rose-600'
                  }`}>
                    {ticket.healthScore !== undefined ? ticket.healthScore : 100}%
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-0.5 text-slate-600 font-medium">
              <div className="bg-white/90 p-2.5 rounded-xl border border-slate-200/70 shadow-2xs">
                <span className="text-[9px] text-slate-400 font-bold block uppercase tracking-wider">SLA Respon</span>
                <span className={`font-extrabold ${ticket.responseSLAStatus === 'MET_SLA' ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {ticket.responseSLAStatus === 'MET_SLA' ? '✓ Met SLA' : '✗ Over SLA (-20%)'}
                </span>
              </div>
              <div className="bg-white/90 p-2.5 rounded-xl border border-slate-200/70 shadow-2xs">
                <span className="text-[9px] text-slate-400 font-bold block uppercase tracking-wider">SLA Resolusi</span>
                <span className={`font-extrabold ${ticket.resolutionSLAStatus === 'MET_SLA' ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {ticket.resolutionSLAStatus === 'MET_SLA' ? '✓ Met SLA' : '✗ Over SLA (-30%)'}
                </span>
              </div>
              <div className="bg-white/90 p-2.5 rounded-xl border border-slate-200/70 shadow-2xs">
                <span className="text-[9px] text-slate-400 font-bold block uppercase tracking-wider">Evaluasi Reviewer</span>
                <span className="font-extrabold text-amber-600">
                  {ticket.reviewer_rating ? `${ticket.reviewer_rating}/5 Stars ⭐` : ticket.review_date ? 'Approved ✓' : 'Belum Ada'}
                </span>
              </div>
              <div className="bg-white/90 p-2.5 rounded-xl border border-slate-200/70 shadow-2xs">
                <span className="text-[9px] text-slate-400 font-bold block uppercase tracking-wider">Kepuasan Pelanggan (CSAT)</span>
                <span className="font-extrabold text-emerald-600">
                  {ticket.rating || feedback?.rating ? `${ticket.rating || feedback?.rating}/5 Stars ⭐` : 'Menunggu Survey'}
                </span>
              </div>
            </div>
          </div>
        )}

      </div>

      {/* Detail View Approval Modal Overlay */}
      {approvalDecision && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fade-in no-print">
          <form
            onSubmit={handleApprovalSubmit}
            className="bg-white rounded-3xl shadow-xl border border-slate-150 max-w-md w-full overflow-hidden p-6 space-y-4 animate-slide-up"
          >
            <div className="flex justify-between items-start">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Operational Review Workflow</span>
                <h3 className="text-sm font-bold text-slate-800">Review VOC #{ticket.voc_number}</h3>
              </div>
              <button
                type="button"
                onClick={() => setApprovalDecision(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              {/* Decision Toggle */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Aksi Keputusan *</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setApprovalDecision('Approve')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      approvalDecision === 'Approve'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-300 ring-2 ring-emerald-100'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    🟢 Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => setApprovalDecision('Return')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      approvalDecision === 'Return' || approvalDecision === 'Reject'
                        ? 'bg-rose-50 text-rose-700 border-rose-300 ring-2 ring-rose-100'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    🔴 Reject / Return
                  </button>
                </div>
              </div>

              {/* Show automatic metadata */}
              <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-100 text-[11px] text-slate-600 font-medium">
                <div>
                  <span className="text-[9px] uppercase text-slate-400 block font-bold">Reviewer</span>
                  <span>{user?.username || 'You'}</span>
                </div>
                <div>
                  <span className="text-[9px] uppercase text-slate-400 block font-bold">Role</span>
                  <span>{user?.role ? getReviewerRole(user?.role) : 'Koordinator Area / Function Head'}</span>
                </div>
              </div>

              {/* Penilaian Evaluasi Operasional OL - Only when Approve */}
              {approvalDecision === 'Approve' && (
                <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-[11px] font-bold text-amber-900 uppercase tracking-wide">
                      Penilaian Evaluasi OL (1 - 5 Bintang) *
                    </label>
                    <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                      {reviewRating === 1 && '⭐1 - Sangat Buruk'}
                      {reviewRating === 2 && '⭐2 - Buruk'}
                      {reviewRating === 3 && '⭐3 - Cukup'}
                      {reviewRating === 4 && '⭐4 - Baik'}
                      {reviewRating === 5 && '⭐5 - Sangat Baik'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 pt-1">
                    {[1, 2, 3, 4, 5].map(star => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setReviewRating(star)}
                        className={`p-1.5 rounded-lg text-lg transition-transform hover:scale-110 cursor-pointer ${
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

              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider font-semibold">
                  {approvalDecision === 'Approve' ? 'Review Notes (Opsional)' : 'Alasan Penolakan / Pengembalian *'}
                </label>
                <textarea
                  required={approvalDecision === 'Return' || approvalDecision === 'Reject'}
                  rows={3}
                  value={approvalComment}
                  onChange={e => setApprovalComment(e.target.value)}
                  placeholder={
                    approvalDecision === 'Approve'
                      ? 'Catatan penutupan (opsional)...'
                      : 'Masukkan alasan penolakan/pengembalian (wajib)...'
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500 transition-colors resize-none placeholder:text-slate-400 font-semibold text-slate-800"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setApprovalDecision(null)}
                className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold border border-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={`px-4 py-2 text-white rounded-lg text-xs font-semibold transition-all cursor-pointer shadow-xs ${
                  approvalDecision === 'Approve'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {submitting
                  ? 'Processing...'
                  : approvalDecision === 'Approve'
                  ? 'Confirm Approve & Close'
                  : 'Confirm Reject & Return'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Lightbox Preview Lampiran Bukti */}
      {isPreviewOpen && ticket && ticket.attachment_url && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="overflow-hidden">
                  <h3 className="text-sm font-bold text-slate-800">Preview Lampiran Bukti VOC</h3>
                  <p className="text-xs text-slate-500 font-mono truncate max-w-xs sm:max-w-md">
                    {ticket.attachment_url.split('/').pop() || ticket.attachment_url}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPreviewOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors cursor-pointer shrink-0"
                title="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto flex-1 flex flex-col items-center justify-center bg-slate-950/5 min-h-[260px]">
              {imageLoadError ? (
                <div className="text-center p-6 bg-amber-50 border border-amber-200 rounded-xl max-w-md my-4 shadow-sm">
                  <AlertCircle className="w-10 h-10 text-amber-500 mx-auto mb-3" />
                  <h4 className="text-sm font-bold text-amber-900 mb-1">File Fisik Belum Tersedia di Storage Server</h4>
                  <p className="text-xs text-amber-800 leading-relaxed mb-3">
                    Nama file terdaftar sebagai <code className="bg-amber-100/80 px-1.5 py-0.5 rounded font-mono font-bold text-amber-950">{ticket.attachment_url}</code>, namun file fisik belum tersimpan di folder penyimpanan server. Hal ini normal untuk data simulasi/populasi awal.
                  </p>
                  <p className="text-[11px] text-amber-700 italic bg-white/60 p-2 rounded-lg border border-amber-200/60">
                    Tips: Anda dapat mengunggah file gambar/dokumen nyata melalui menu Edit / Revisi Tiket.
                  </p>
                </div>
              ) : (ticket.attachment_url.toLowerCase().match(/\.(jpg|jpeg|png|webp|gif)/) || ticket.attachment_url.startsWith('data:image')) ? (
                <div className="relative group max-w-full flex items-center justify-center">
                  <img
                    src={formatAttachmentUrl(ticket.attachment_url)}
                    alt="Lampiran Bukti Full"
                    onError={() => setImageLoadError(true)}
                    className="max-h-[60vh] max-w-full rounded-xl object-contain shadow-lg border border-slate-200 bg-white"
                  />
                </div>
              ) : (
                <div className="w-full h-[55vh] flex flex-col items-center justify-center">
                  <iframe
                    src={formatAttachmentUrl(ticket.attachment_url)}
                    title="Dokumen Preview"
                    className="w-full h-full rounded-xl border border-slate-200 bg-white shadow-sm"
                  />
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-500 font-medium">
                Sistem Peninjau Lampiran Internal
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={formatAttachmentUrl(ticket.attachment_url)}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold rounded-lg border border-slate-200 flex items-center gap-1.5 transition-colors shadow-2xs"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Buka Tab Baru
                </a>
                <button
                  type="button"
                  onClick={() => setIsPreviewOpen(false)}
                  className="px-4 py-1.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer shadow-xs"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
