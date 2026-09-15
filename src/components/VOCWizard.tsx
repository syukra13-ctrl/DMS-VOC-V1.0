import React, { useState, useEffect } from 'react';
import {
  FileText, CheckCircle2, Shield, AlertTriangle, Clock, ArrowRight, ArrowLeft,
  Save, Calendar, MapPin, User as UserIcon, HelpCircle, Upload, Heart, ChevronRight,
  TrendingUp, Activity, UserCheck, Star, Trash2, File, X, AlertOctagon, Send
} from 'lucide-react';
import { VOCTicket, User, TimelineEntry } from '../types.js';
import { t, translateStatus, translatePriority, formatDate } from '../locales/id.js';
import { hasPermission } from '../utils/rbac.js';
import { toUpperCaseText } from '../utils/textFormat.js';
import { compressImageToFile, COMPRESSION_PROFILES } from '../utils/imageCompressor.js';

interface VOCWizardProps {
  user: User;
  onShowToast: (msg: string, type: 'success' | 'error') => void;
  onNavigate: (route: string) => void;
  editingTicketNumber?: string | null;
  tickets?: VOCTicket[];
  onUpdateTicket?: (ticket: VOCTicket) => void;
}

export default function VOCWizard({ user, onShowToast, onNavigate, editingTicketNumber, tickets = [], onUpdateTicket }: VOCWizardProps) {
  const [localEditingTicketNumber, setLocalEditingTicketNumber] = useState<string | null>(editingTicketNumber || null);
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [loading, setLoading] = useState(false);

  // Form Field State
  const [ticketData, setTicketData] = useState<Partial<VOCTicket>>({
    voc_number: '',
    branch: '',
    received_date: new Date().toISOString().slice(0, 16),
    source: '',
    customer: '',
    customer_pic: '',
    driver_id: '',
    priority: '' as any,
    category: '',
    complaint_detail: '',
    attachment_url: '',
    attendance_doc_url: '',
    minutes_doc_url: '',
    operation_lead: user.full_name || user.username,
    status: 'NEW',
    voc_type: '',
    pic_followup_role: '',
    pic_followup: '',

    // Step 2
    assigned_coordinator: user.full_name || user.username,
    problem_id: '',
    smart_value: '',
    root_cause_category: '',
    investigation_notes: '',
    validation_result: 'VALID',

    // Step 3
    corrective_action: '',
    preventive_action: '',
    solution: '',
    progress_notes: '',
    progress_status: 'In Progress',

    // Step 4
    response_date: null,
    completion_date: null,
    agreement_date: null,
    execution_date: null,
    review_date: null,
    closing_notes: '',
    rating: null,
    feedback_comment: ''
  });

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

  const [timeline, setTimeline] = useState<TimelineEntry[]>([]);
  const [approvals, setApprovals] = useState<any[]>([]);

  // Master Data dropdowns
  const [drivers, setDrivers] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [coordinators, setCoordinators] = useState<any[]>([]);
  const [operationLeads, setOperationLeads] = useState<any[]>([]);
  const [smartValues, setSmartValues] = useState<any[]>([]);
  const [smartSearch, setSmartSearch] = useState('');
  const [smartOpen, setSmartOpen] = useState(false);
  const [vocSources, setVocSources] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [rootCauses, setRootCauses] = useState<any[]>([]);

  // Combobox Search States
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const [driverSearch, setDriverSearch] = useState('');
  const [driverDropdownOpen, setDriverDropdownOpen] = useState(false);

  // Mini Form Driver States
  const [showNewDriverModal, setShowNewDriverModal] = useState(false);
  const [newDriverData, setNewDriverData] = useState({
    id: '',
    name: '',
    branch: '',
    phone_number: ''
  });

  // Mini Form Customer States
  const [showNewCustomerModal, setShowNewCustomerModal] = useState(false);
  const [newCustomerData, setNewCustomerData] = useState({
    id: '',
    name: '',
    industry: 'General',
    contact_person: 'PIC'
  });

  // Attachment upload and progress state variables
  const [uploadProgress, setUploadProgress] = useState<Record<string, number | null>>({});
  const [uploadingType, setUploadingType] = useState<string | null>(null);

  // Synchronize selection values into search inputs for EDIT mode compatibility
  useEffect(() => {
    if (ticketData.customer) {
      setCustomerSearch(ticketData.customer);
    } else {
      setCustomerSearch('');
    }
  }, [ticketData.customer]);

  useEffect(() => {
    if (ticketData.driver_id && drivers.length > 0) {
      const selectedDriver = drivers.find(d => d.id === ticketData.driver_id);
      if (selectedDriver) {
        setDriverSearch(selectedDriver.name);
      }
    } else {
      setDriverSearch('');
    }
  }, [ticketData.driver_id, drivers]);

  // Load master dropdown data on mount
  useEffect(() => {
    const loadMasterData = async () => {
      try {
        const [driversRes, branchesRes, custRes, catRes, usersRes, smartRes, sourcesRes, deptRes, rootCauseRes] = await Promise.all([
          fetch('/api/sheets/MASTER_DRIVER'),
          fetch('/api/sheets/MASTER_BRANCH'),
          fetch('/api/sheets/MASTER_CUSTOMER'),
          fetch('/api/sheets/MASTER_CATEGORY'),
          fetch('/api/sheets/MASTER_USER'),
          fetch('/api/sheets/MASTER_SMART'),
          fetch('/api/sheets/MASTER_VOC_SOURCE'),
          fetch('/api/sheets/MASTER_DEPARTMENT'),
          fetch('/api/sheets/MASTER_ROOT_CAUSE')
        ]);

        const safeParseJson = async (res: Response) => {
          if (!res || !res.ok) return null;
          const ct = res.headers.get('content-type');
          if (ct && ct.includes('application/json')) {
            return await res.json();
          }
          return null;
        };

        const driversJson = await safeParseJson(driversRes);
        if (driversJson) setDrivers(driversJson.success ? driversJson.data : driversJson);

        const branchesJson = await safeParseJson(branchesRes);
        if (branchesJson) setBranches(branchesJson.success ? branchesJson.data : branchesJson);

        const custJson = await safeParseJson(custRes);
        if (custJson) setCustomers(custJson.success ? custJson.data : custJson);

        const catJson = await safeParseJson(catRes);
        if (catJson) setCategories(catJson.success ? catJson.data : catJson);

        const usersJson = await safeParseJson(usersRes);
        if (usersJson) {
          const allUsers = usersJson.success ? usersJson.data : usersJson;
          if (Array.isArray(allUsers)) {
            const reviewerRoles = [
              'Koordinator Area', 'Driver Coordinator', 'Function Head',
              'Head Of Business Operation', 'Operation Support', 'System Support', 'Driver Section Head',
              'Administrator'
            ];
            setCoordinators(allUsers.filter((u: any) => reviewerRoles.includes(u.role)));
            setOperationLeads(allUsers.filter((u: any) => u.role === 'Operation Lead'));
          }
        }

        const smartJson = await safeParseJson(smartRes);
        if (smartJson) setSmartValues(smartJson.success ? smartJson.data : smartJson);

        const sourcesJson = await safeParseJson(sourcesRes);
        if (sourcesJson) setVocSources(sourcesJson.success ? sourcesJson.data : sourcesJson);

        const deptJson = await safeParseJson(deptRes);
        if (deptJson) setDepartments(deptJson.success ? deptJson.data : deptJson);

        const rootCauseJson = await safeParseJson(rootCauseRes);
        if (rootCauseJson) setRootCauses(rootCauseJson.success ? rootCauseJson.data : rootCauseJson);
      } catch (err) {
        console.error('Error loading Master sheet dropdowns:', err);
      }
    };

    loadMasterData();
  }, []);

  const getInitialStepFromStatus = (status?: string): number => {
    if (!status) return 1;
    const s = status.toUpperCase().trim();
    if (s === 'NEW' || s === 'OPEN') return 1;
    if (['ON PROGRESS', 'ON_PROGRESS', 'UNDER INVESTIGATION', 'ACTION IN PROGRESS', 'RETURNED'].includes(s)) return 2;
    if (['COMPLETE', 'REVIEW', 'NEED REVIEW', 'NEED_REVIEW', 'PENDING REVIEW', 'PENDING_REVIEW', 'RESOLVED', 'CLOSED', 'DONE'].includes(s)) return 3;
    return 1;
  };

  // Load ticket details ONCE when wizard opens for edit
  useEffect(() => {
    if (localEditingTicketNumber) {
      // 1. Try to load from preloaded memory snapshot first
      const preloadedTicket = tickets.find(t => t.voc_number === localEditingTicketNumber);
      if (preloadedTicket) {
        const ticket = { ...preloadedTicket };
        if (user && user.role === 'Operation Lead') {
          const userFullName = (user.full_name || user.username || '').trim().toLowerCase();
          const ticketOpLead = (ticket.operation_lead || '').trim().toLowerCase();
          if (ticketOpLead && ticketOpLead !== userFullName) {
            onShowToast('Tiket ini bukan milik Anda dan tidak dapat diakses.', 'error');
            if (onNavigate) {
              onNavigate('voc_registry');
            }
            return;
          }
        }
        if (ticket.received_date) {
          ticket.received_date = new Date(ticket.received_date).toISOString().slice(0, 16);
        }
        setTicketData(ticket);
        setTimeline(ticket.timeline || []);
        setApprovals(ticket.approvals || []);
        setCurrentStep(getInitialStepFromStatus(ticket.status));
        return;
      }

      // 2. Fallback to API if not in memory
      const fetchTicketDetails = async () => {
        setLoading(true);
        try {
          const res = await fetch(`/api/voc/${localEditingTicketNumber}`);
          if (res.status === 403) {
            onShowToast('Tiket ini bukan milik Anda dan tidak dapat diakses.', 'error');
            if (onNavigate) {
              onNavigate('voc_registry');
            }
            return;
          }
          if (res.ok) {
            const json = await res.json();
            const data = json.success ? json.data : json;
            // Format dates for html inputs
            const ticket = data.ticket;
            if (ticket.received_date) {
              ticket.received_date = new Date(ticket.received_date).toISOString().slice(0, 16);
            }
            setTicketData(ticket);
            setTimeline(data.timeline || []);
            setApprovals(data.approvals || []);
            setCurrentStep(getInitialStepFromStatus(ticket.status));
          } else {
            onShowToast('Failed to load VOC ticket details', 'error');
          }
        } catch (err) {
          onShowToast('Error connecting to VOC API', 'error');
        } finally {
          setLoading(false);
        }
      };

      fetchTicketDetails();
    }
  }, [localEditingTicketNumber]);

  // Permission & Demo Mode calculation
  const canCreateReal = hasPermission(user, 'create_voc');
  const canViewDemo = hasPermission(user, 'view_voc_wizard_demo');
  const isDemoMode = !canCreateReal && canViewDemo;

  // Save current Step to database
  const handleSaveStep = async (stepToSave: number, isDraft: boolean = false, dataOverride?: any): Promise<boolean> => {
    if (isDemoMode) {
      onShowToast('Mode Demo — tidak dapat menyimpan data sungguhan.', 'error');
      return false;
    }
    setLoading(true);
    try {
      const isCreate = !localEditingTicketNumber;
      const payload = { ...(dataOverride || ticketData) };
      payload.is_draft = isDraft;

      // Auto-format name fields to UPPERCASE before saving/submitting
      if (payload.customer) {
        payload.customer = toUpperCaseText(payload.customer.trim());
      }
      if (payload.customer_pic) {
        payload.customer_pic = toUpperCaseText(payload.customer_pic.trim());
      }
      if (payload.pic_followup) {
        payload.pic_followup = toUpperCaseText(payload.pic_followup.trim());
      }
      if (driverSearch) {
        const formattedDriver = toUpperCaseText(driverSearch.trim());
        setDriverSearch(formattedDriver);
      }
      if (payload.driver_name) {
        payload.driver_name = toUpperCaseText(payload.driver_name.trim());
      }

      // Ensure correct status is set based on draft vs submit on the payload
      if (stepToSave === 1) {
        if (!payload.operation_lead || !payload.operation_lead.trim()) {
          payload.operation_lead = user.full_name || user.username;
        }
        if (isDraft) {
          payload.status = 'DRAFT';
        } else {
          payload.status = 'OPEN';
        }
      } else if (stepToSave === 2) {
        // Step 2 can be draft or complete.
        // Auto-default validation_result to VALID if omitted
        if (!payload.validation_result) {
          payload.validation_result = ticketData.validation_result || 'VALID';
        }
      } else if (stepToSave === 3) {
        if (!isDraft) {
          payload.is_complete = true; // This triggers completion_date and NEED REVIEW status in backend
        }
      }

      // Step 1 Validation (if NOT a draft)
      if (stepToSave === 1 && !isDraft) {
        const errors: string[] = [];
        if (!payload.branch) errors.push('Cabang');
        if (!payload.source) errors.push('Sumber Keluhan');
        if (!payload.voc_type) errors.push('Jenis VOC');
        if (!payload.priority) errors.push('Prioritas');
        if (!payload.pic_followup_role) errors.push('Jabatan PIC Follow UP');
        if (!payload.pic_followup || !payload.pic_followup.trim()) errors.push('PIC Follow UP');
        if (!payload.customer) errors.push('Customer');
        if (!payload.driver_id) errors.push('Pengemudi (Driver)');
        if (!payload.complaint_detail || !payload.complaint_detail.trim()) errors.push('Detail VOC');
        if (payload.voc_type === 'Komplain' && !payload.category) {
          errors.push('Kategori VOC');
        }
        if ((hasPermission(user, 'assign_ticket_to_ol') || user.role === 'Administrator') && !payload.operation_lead) {
          errors.push('Operation Lead');
        }

        if (errors.length > 0) {
          onShowToast(`Semua field bertanda * wajib diisi secara valid!`, 'error');
          setLoading(false);
          return false;
        }
      }

      // Step 2 Validation (if NOT a draft and is a complaint)
      if (stepToSave === 2 && !isDraft && isComplaint) {
        const errors: string[] = [];
        if (!payload.validation_result) {
          payload.validation_result = 'VALID';
        }
        if (payload.validation_result === 'VALID') {
          if (!payload.smart_value) errors.push('Nilai SMART');
          if (!payload.root_cause_category) errors.push('Root Cause Category');
          if (!payload.problem_id) errors.push('Problem ID');
          if (!payload.corrective_action || !payload.corrective_action.trim()) errors.push('Corrective Action');
          if (!payload.preventive_action || !payload.preventive_action.trim()) errors.push('Preventive Action');
          if (!payload.solution || !payload.solution.trim()) errors.push('Solution');
        }
        if (errors.length > 0) {
          onShowToast(`Mohon isi field berikut sebelum menyelesaikan investigasi: ${errors.join(', ')}`, 'error');
          setLoading(false);
          return false;
        }
      }

      // Step 3 Validation (if NOT a draft)
      if (stepToSave === 3 && !isDraft) {
        const errors: string[] = [];
        if (!payload.closing_notes || !payload.closing_notes.trim()) {
          errors.push('Closing Notes');
        }
        if (errors.length > 0) {
          onShowToast(`Silakan masukkan Catatan Penutupan (Closing Notes)!`, 'error');
          setLoading(false);
          return false;
        }
      }

      if (isCreate && stepToSave === 1) {
        // Step 1: CREATE NEW TICKET
        const res = await fetch('/api/voc', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        if (res.ok) {
          const json = await res.json();
          const data = json.success ? json.data : json;
          const ticketVal = data.ticket || data;
          setTicketData(ticketVal);
          setLocalEditingTicketNumber(ticketVal.voc_number);
          if (onUpdateTicket) onUpdateTicket(ticketVal);
          
          if (isDraft) {
            onShowToast(`Draft keluhan VOC ${ticketVal.voc_number} berhasil disimpan!`, 'success');
          } else {
            onShowToast(`Keluhan VOC ${ticketVal.voc_number} berhasil didaftarkan!`, 'success');
            setCurrentStep(2);
          }
          return true;
        } else {
          const err = await res.json().catch(() => ({}));
          onShowToast(err.message || 'Gagal mendaftarkan VOC', 'error');
          return false;
        }
      } else {
        // STEP EDIT/UPDATE (Step 1, Step 2, or Step 3)
        const res = await fetch(`/api/voc/${localEditingTicketNumber}/step/${stepToSave}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        if (res.ok) {
          const json = await res.json();
          const data = json.success ? json.data : json;
          const ticketVal = data.ticket || data;
          setTicketData(ticketVal);
          if (onUpdateTicket) onUpdateTicket(ticketVal);

          if (stepToSave === 1) {
            if (isDraft) {
              onShowToast('Draft Langkah 1 berhasil disimpan!', 'success');
            } else {
              onShowToast('Langkah 1 berhasil disubmit!', 'success');
              setCurrentStep(2);
            }
          } else if (stepToSave === 2) {
            if (isDraft) {
              onShowToast('Draft Langkah 2 (Investigasi) berhasil disimpan!', 'success');
            } else {
              onShowToast('Investigasi Langkah 2 berhasil diselesaikan!', 'success');
              if (payload.validation_result === 'INVALID') {
                onNavigate('registry');
              } else {
                setCurrentStep(3);
              }
            }
          } else if (stepToSave === 3) {
            if (isDraft) {
              onShowToast('Draft Langkah 3 (Kesepakatan & Penutupan) berhasil disimpan!', 'success');
            } else {
              onShowToast('Tiket VOC berhasil diajukan ke Reviewer!', 'success');
              onNavigate('registry');
            }
          }
          return true;
        } else {
          const err = await res.json().catch(() => ({}));
          onShowToast(err.message || `Gagal menyimpan Langkah ${stepToSave}`, 'error');
          return false;
        }
      }
    } catch (err: any) {
      onShowToast(err.message || 'Kesalahan koneksi', 'error');
      return false;
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, docType: 'complaint' | 'attendance' | 'minutes' = 'complaint') => {
    const file = e.target.files?.[0];
    if (!file) return;

    // 1. Validasi tipe file
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      onShowToast('Tipe file tidak diizinkan! Hanya PDF, JPG, PNG, atau WEBP.', 'error');
      e.target.value = '';
      return;
    }

    // 2. Batas ukuran awal:
    // PDF dibatasi 5MB (karena tidak melalui kompresi gambar)
    if (file.type === 'application/pdf' && file.size > 5 * 1024 * 1024) {
      onShowToast('Ukuran file PDF melebihi batas maksimal 5MB!', 'error');
      e.target.value = '';
      return;
    }

    // Foto HP didukung hingga 25MB (karena otomatis dikompresi di browser menjadi ~300KB)
    if (file.type.startsWith('image/') && file.size > 25 * 1024 * 1024) {
      onShowToast('Ukuran foto terlalu besar (maksimal 25MB)!', 'error');
      e.target.value = '';
      return;
    }

    const vocNum = localEditingTicketNumber || ticketData.voc_number;
    if (!vocNum) {
      onShowToast('Silakan simpan draft tiket terlebih dahulu sebelum mengunggah dokumen.', 'error');
      return;
    }

    const docLabels: Record<string, string> = {
      complaint: 'Lampiran Bukti Keluhan',
      attendance: 'Dokumen Absen Pembinaan',
      minutes: 'Dokumen Notulensi Pembinaan'
    };
    const label = docLabels[docType] || 'Dokumen';

    setUploadingType(docType);
    setUploadProgress(prev => ({ ...prev, [docType]: 5 }));

    try {
      // 3. Client-Side Pre-Upload Compression:
      // - GAMBAR / FOTO: Otomatis dikompresi dengan profil HI_RES_DOC (1920px, Q 0.85) agar teks & tanda tangan tetap tajam.
      // - PDF: Langsung di-bypass tanpa kompresi canvas agar kualitas teks vektor 100% terjaga.
      let fileToUpload: File = file;
      if (file.type.startsWith('image/')) {
        try {
          const compressed = await compressImageToFile(file, undefined, COMPRESSION_PROFILES.HI_RES_DOC);
          if (compressed && compressed.size < file.size) {
            console.log(
              `[Client Compression] ${label}: ${(file.size / 1024).toFixed(1)} KB -> ${(compressed.size / 1024).toFixed(1)} KB (Hemat ${Math.round((1 - compressed.size / file.size) * 100)}%)`
            );
            fileToUpload = compressed;
          }
        } catch (compErr) {
          console.warn('[Client Compression] Gagal kompresi, fallback menggunakan file asli:', compErr);
          fileToUpload = file;
        }
      }

      // Validasi batas akhir file yang dikirim ke server (maks 5MB)
      if (fileToUpload.size > 5 * 1024 * 1024) {
        onShowToast('Ukuran file melebihi batas maksimal 5MB!', 'error');
        setUploadingType(null);
        setUploadProgress(prev => ({ ...prev, [docType]: null }));
        e.target.value = '';
        return;
      }

      setUploadProgress(prev => ({ ...prev, [docType]: 10 }));

      const formData = new FormData();
      formData.append('file', fileToUpload);

      const xhr = new XMLHttpRequest();

      const uploadPromise = new Promise<{ ok: boolean; status: number; response: any }>((resolve, reject) => {
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const pct = Math.round((event.loaded / event.total) * 90);
            setUploadProgress(prev => ({ ...prev, [docType]: Math.max(10, pct) }));
          }
        };

        xhr.onload = () => {
          let responseJson;
          try {
            responseJson = JSON.parse(xhr.responseText);
          } catch (err) {
            responseJson = { message: xhr.responseText || 'Gagal memproses respon server.' };
          }
          resolve({ ok: xhr.status >= 200 && xhr.status < 300, status: xhr.status, response: responseJson });
        };

        xhr.onerror = () => reject(new Error('Gagal mengunggah file. Koneksi jaringan terputus.'));
        xhr.ontimeout = () => reject(new Error('Waktu pengunggahan habis (Timeout 60 detik).'));
        xhr.onabort = () => reject(new Error('Pengunggahan file dibatalkan.'));

        xhr.open('POST', `/api/voc/${encodeURIComponent(vocNum)}/attachment/direct-upload?type=${docType}`);
        xhr.timeout = 60000;
        xhr.send(formData);
      });

      const res = await uploadPromise;

      if (res.ok && res.response.success) {
        const updatedTicket = res.response.data;
        setTicketData(updatedTicket);
        if (onUpdateTicket) onUpdateTicket(updatedTicket);
        setUploadProgress(prev => ({ ...prev, [docType]: 100 }));
        onShowToast(`${label} berhasil diunggah!`, 'success');
      } else {
        onShowToast(res.response?.message || `Gagal mengunggah ${label}.`, 'error');
      }
    } catch (err: any) {
      console.error('File upload error:', err);
      onShowToast(err.message || 'Kesalahan saat mengunggah file.', 'error');
    } finally {
      setUploadingType(null);
      setUploadProgress(prev => ({ ...prev, [docType]: null }));
      e.target.value = '';
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    handleFileUpload(e, 'complaint');
  };

  const handleDeleteAttachment = async (docType: 'complaint' | 'attendance' | 'minutes' = 'complaint') => {
    const docLabels: Record<string, string> = {
      complaint: 'lampiran bukti keluhan',
      attendance: 'dokumen absen pembinaan',
      minutes: 'dokumen notulensi pembinaan'
    };
    const label = docLabels[docType] || 'dokumen lampiran';

    if (!window.confirm(`Apakah Anda yakin ingin menghapus ${label} ini?`)) return;
    const vocNum = localEditingTicketNumber || ticketData.voc_number;
    if (!vocNum) return;

    setLoading(true);
    try {
      const res = await fetch(`/api/voc/${encodeURIComponent(vocNum)}/attachment?type=${docType}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        const json = await res.json();
        const updatedTicket = json.data;
        setTicketData(updatedTicket);
        if (onUpdateTicket) onUpdateTicket(updatedTicket);
        onShowToast(`${docLabels[docType] || 'Dokumen'} berhasil dihapus!`, 'success');
      } else {
        const errJson = await res.json().catch(() => ({}));
        onShowToast(errJson.message || `Gagal menghapus ${label}.`, 'error');
      }
    } catch (err) {
      onShowToast('Kesalahan koneksi saat menghapus dokumen.', 'error');
    } finally {
      setLoading(false);
    }
  };

  // SLA calculations for Health Panel display
  const getSLAConfig = () => {
    const p = ticketData.priority || 'LOW';
    if (p === 'HIGH') return { resp: 24, resol: 48 };
    return { resp: 24, resol: 24 };
  };

  const sla = getSLAConfig();

  // Dynamic calculation of health score based on inputs
  const computeClientHealthScore = () => {
    let score = 100;
    if (ticketData.priority === 'HIGH') score -= 10;
    if (ticketData.status === 'RETURNED') score -= 15;
    if (ticketData.progress_status === 'Delayed' || ticketData.progress_status === 'Tertunda') score -= 10;
    if (ticketData.rating) {
      if (ticketData.rating <= 2) score -= 20;
      else if (ticketData.rating === 5) score += 10;
    }
    return Math.max(0, Math.min(100, score));
  };

  const currentHealth = computeClientHealthScore();

  const isComplaint = (ticketData.voc_type || 'Komplain') === 'Komplain';
  const steps = [
    { step: 1, label: 'Input VOC', desc: 'Pencatatan & Bukti' },
    { step: 2, label: 'Investigasi & Resolusi', desc: 'Investigasi & Dokumen' },
    { step: 3, label: 'Kesepakatan & Penutupan', desc: 'Customer & Ajukan Review' }
  ];

  const statusUpper = (ticketData.status || '').toUpperCase();
  const isStep1Saved = !!localEditingTicketNumber && statusUpper !== 'DRAFT';
  const isStep2Disabled = !isDemoMode && (!isStep1Saved || ['DONE', 'CLOSED'].includes(statusUpper));
  const isStep3Disabled = !isDemoMode && (!localEditingTicketNumber || ['DONE', 'CLOSED'].includes(statusUpper));

  const isStepCompleted = (stepNum: number) => {
    if (stepNum === 1) return isStep1Saved;
    if (stepNum === 2) return ['COMPLETE', 'REVIEW', 'NEED REVIEW', 'NEED_REVIEW', 'PENDING REVIEW', 'DONE', 'CLOSED'].includes(statusUpper);
    if (stepNum === 3) return ['REVIEW', 'DONE', 'CLOSED'].includes(statusUpper);
    return false;
  };

  return (
    <div className="space-y-6">
      {/* Top Title Banner */}
      <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-bold text-slate-800">
              {localEditingTicketNumber ? `Manage Ticket ${localEditingTicketNumber}` : 'Create New VOC Ticket'}
            </h2>
            {isDemoMode && (
              <span className="bg-amber-100 text-amber-800 border border-amber-300 font-extrabold px-2.5 py-0.5 rounded-full text-[10px] tracking-wider uppercase flex items-center gap-1 shadow-2xs">
                <span>⚠️</span> MODE DEMO
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500 mt-1">
            {isDemoMode
              ? 'Mode Peninjauan — Anda dapat meninjau alur formulir untuk keperluan evaluasi tanpa menyimpan perubahan ke basis data.'
              : localEditingTicketNumber
              ? 'Pembaruan progres investigasi berjenjang dan penetapan tindakan korektif penanganan tiket.'
              : 'Pencatatan dan penerbitan tiket Voice of Customer baru secara terstruktur.'}
          </p>
        </div>
        <button
          onClick={() => onNavigate('registry')}
          className="px-4 py-2 bg-slate-50 hover:bg-slate-100 text-slate-600 rounded-xl text-sm font-semibold transition-colors"
        >
          Cancel & Go Back
        </button>
      </div>

      {ticketData.status === 'RETURNED' && (
        <div className="bg-amber-50 border-l-4 border-amber-500 p-4 rounded-xl shadow-xs flex items-start gap-3">
          <AlertOctagon className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="text-sm font-bold text-amber-800 uppercase tracking-wide">
              Tiket Dikembalikan (Returned) — Butuh Revisi
            </h4>
            <p className="text-xs text-amber-700 leading-normal font-semibold">
              Tiket ini dikembalikan oleh Function Head untuk diperbaiki. Silakan tinjau alasan pengembalian di bawah ini dan kirimkan kembali setelah direvisi:
            </p>
            {ticketData.closing_notes && (
              <div className="mt-2 bg-white/80 border border-amber-200 p-2.5 rounded-lg font-mono text-xs text-amber-900 font-bold whitespace-pre-wrap">
                💬 Alasan Penolakan: "{ticketData.closing_notes}"
              </div>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* LEFT THREE COLS: The Wizard Stepper & Forms */}
        <div className="lg:col-span-3 space-y-6">
          {/* Progress Stepper bar */}
          <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs">
            <div className="flex justify-between items-center relative">
              {/* Stepper connections lines */}
              <div className="absolute left-1/10 right-1/10 top-5 h-0.5 bg-slate-100 -z-10"></div>
              <div
                className="absolute left-1/10 top-5 h-0.5 bg-blue-500 -z-10 transition-all duration-300"
                style={{ width: `${steps.length > 1 ? ((currentStep - 1) / (steps.length - 1)) * 80 : 0}%` }}
              ></div>

              {steps.map(s => {
                const isCompleted = isStepCompleted(s.step);
                const isActive = s.step === currentStep;

                return (
                  <button
                    key={s.step}
                    type="button"
                    disabled={!localEditingTicketNumber && s.step > 1 && !isDemoMode} // Allow viewing all steps in demo mode
                    onClick={() => setCurrentStep(s.step)}
                    className="flex flex-col items-center flex-1 text-center group"
                  >
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm border-2 transition-all duration-300 ${
                        isActive
                          ? isCompleted
                            ? 'bg-blue-500 border-blue-500 text-white shadow-lg shadow-blue-100 ring-4 ring-blue-50'
                            : 'bg-white border-blue-500 text-blue-600 shadow-lg shadow-blue-100'
                          : isCompleted
                          ? 'bg-blue-500 border-blue-500 text-white shadow-md shadow-blue-100'
                          : 'bg-white border-slate-200 text-slate-400 group-hover:border-slate-300'
                      }`}
                    >
                      {isCompleted ? '✓' : s.step}
                    </div>
                    <span
                      className={`text-xs font-bold mt-2 ${
                        isActive ? 'text-blue-600' : isCompleted ? 'text-slate-700' : 'text-slate-400'
                      }`}
                    >
                      {s.label}
                    </span>
                    <span className="text-[10px] text-slate-400 hidden md:block">{s.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Form Content Card */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-6 space-y-6">
            {/* STEP 1: INPUT FORM */}
            {currentStep === 1 && (
              <div className="space-y-6">
                <div className="border-b border-slate-100 pb-4">
                  <h3 className="text-base font-bold text-slate-800">Step 1 — Complaint Input Details</h3>
                  <p className="text-xs text-slate-400 mt-1">Record core complaint fields. Branch, Driver, details, and Operation Lead are required.</p>
                </div>

                {/* 1. Informasi Utama */}
                <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 space-y-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-[10px]">1</span>
                    Informasi Utama & Operasional
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">{t.form.branch} *</label>
                      <select
                        value={ticketData.branch || ''}
                        disabled={isStep1Saved}
                        onChange={e => setTicketData({ ...ticketData, branch: e.target.value })}
                        className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors font-semibold text-slate-700"
                      >
                        <option value="" disabled>- Pilih Cabang -</option>
                        {branches.map(b => (
                          <option key={b.id} value={b.name}>{b.name}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">{t.form.received_date} *</label>
                      <input
                        type="datetime-local"
                        value={ticketData.received_date || ''}
                        disabled={isStep1Saved}
                        onChange={e => setTicketData({ ...ticketData, received_date: e.target.value })}
                        className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors font-medium text-slate-700"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">{t.form.source} *</label>
                      <select
                        value={ticketData.source || ''}
                        disabled={isStep1Saved}
                        onChange={e => setTicketData({ ...ticketData, source: e.target.value })}
                        className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors font-semibold text-slate-700"
                      >
                        <option value="" disabled>- Pilih Sumber -</option>
                        {vocSources && vocSources.length > 0 ? (
                          vocSources
                            .filter((src: any) => (src.status || 'ACTIVE').toUpperCase() === 'ACTIVE' || src.name === ticketData.source)
                            .map((src: any) => (
                              <option key={src.id || src.name} value={src.name}>
                                {src.name}
                              </option>
                            ))
                        ) : (
                          ['WhatsApp', 'Email', 'Phone', 'Direct', 'Solcen', 'Visit Customer'].map(s => (
                            <option key={s} value={s}>{s}</option>
                          ))
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        {(hasPermission(user, 'assign_ticket_to_ol') || user.role === 'Administrator') ? 'Assign ke Operation Lead *' : `${t.form.operation_lead} *`}
                      </label>
                      {(hasPermission(user, 'assign_ticket_to_ol') || user.role === 'Administrator') ? (
                        <select
                          required
                          value={
                            (() => {
                              if (!ticketData.operation_lead) return '';
                              const found = operationLeads.find(
                                l => l.full_name === ticketData.operation_lead || l.username === ticketData.operation_lead
                              );
                              return found ? (found.full_name || found.username) : ticketData.operation_lead;
                            })()
                          }
                          disabled={isStep1Saved}
                          onChange={e => {
                            const val = e.target.value;
                            setTicketData(prev => ({
                              ...prev,
                              operation_lead: val,
                              assigned_coordinator: val
                            }));
                          }}
                          className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors font-semibold text-slate-700 cursor-pointer"
                        >
                          <option value="" disabled>- Pilih Operation Lead -</option>
                          {operationLeads.map(lead => {
                            const nameToUse = lead.full_name || lead.username;
                            return (
                              <option key={lead.employee_id || lead.username} value={nameToUse}>
                                {nameToUse}
                              </option>
                            );
                          })}
                        </select>
                      ) : (
                        <input
                          type="text"
                          disabled
                          value={ticketData.operation_lead || user.full_name || user.username}
                          className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl text-sm text-slate-500 font-medium"
                        />
                      )}
                    </div>
                  </div>
                </div>

                {/* 2. Informasi Customer & Driver */}
                <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 space-y-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-[10px]">2</span>
                    Detail Customer & Driver
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="relative">
                      <label className="block text-xs font-bold text-slate-600 mb-1">{t.form.customer} *</label>
                      <div className="relative">
                        <input
                          type="text"
                          placeholder="- Pilih atau Cari Customer -"
                          value={customerSearch}
                          disabled={isStep1Saved}
                          onFocus={() => setCustomerDropdownOpen(true)}
                          onBlur={() => {
                            const formatted = toUpperCaseText(customerSearch);
                            if (formatted !== customerSearch) {
                              setCustomerSearch(formatted);
                              setTicketData(prev => ({ ...prev, customer: formatted }));
                            }
                            setTimeout(() => setCustomerDropdownOpen(false), 250);
                          }}
                          onChange={e => {
                            setCustomerSearch(e.target.value);
                            setCustomerDropdownOpen(true);
                            if (!e.target.value) {
                              setTicketData(prev => ({ ...prev, customer: '' }));
                            }
                          }}
                          className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all font-semibold text-slate-700 uppercase"
                        />
                        <span className="absolute right-3 top-3 text-slate-400 pointer-events-none text-xs">▼</span>
                      </div>

                      {customerDropdownOpen && !isStep1Saved && (
                        <div className="absolute left-0 right-0 z-50 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-60 overflow-y-auto p-1.5 space-y-1">
                          {customers
                            .filter(c => c.name.toLowerCase().includes(customerSearch.toLowerCase()))
                            .map(c => (
                              <button
                                key={c.id}
                                type="button"
                                onMouseDown={() => {
                                  setTicketData(prev => ({ ...prev, customer: c.name }));
                                  setCustomerSearch(c.name);
                                  setCustomerDropdownOpen(false);
                                }}
                                className="w-full text-left px-3 py-2 rounded-lg text-xs hover:bg-slate-50 text-slate-700 font-bold transition-colors flex items-center justify-between"
                              >
                                <span>{c.name}</span>
                                <span className="text-[10px] text-slate-400 font-normal">{c.industry}</span>
                              </button>
                            ))}
                          {customerSearch.trim() && !customers.some(c => c.name.toLowerCase() === customerSearch.trim().toLowerCase()) && (
                            <button
                              type="button"
                              onMouseDown={() => {
                                setNewCustomerData({
                                  id: '',
                                  name: customerSearch.trim(),
                                  industry: 'General',
                                  contact_person: 'PIC'
                                });
                                setShowNewCustomerModal(true);
                                setCustomerDropdownOpen(false);
                              }}
                              className="w-full text-left px-3 py-2 rounded-lg text-xs hover:bg-blue-50 text-blue-600 font-extrabold transition-colors border border-dashed border-blue-200 flex items-center gap-1.5"
                            >
                              <span>➕ Tambah Customer Baru: "{customerSearch}"</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">{t.form.customer_pic}</label>
                      <input
                        type="text"
                        placeholder="misal. SARI INDAH"
                        value={ticketData.customer_pic || ''}
                        disabled={isStep1Saved}
                        onChange={e => setTicketData({ ...ticketData, customer_pic: e.target.value })}
                        onBlur={() => {
                          if (ticketData.customer_pic) {
                            setTicketData(prev => ({ ...prev, customer_pic: toUpperCaseText(prev.customer_pic) }));
                          }
                        }}
                        className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors font-medium text-slate-700 uppercase"
                      />
                    </div>

                    <div className="md:col-span-2 relative">
                      <label className="block text-xs font-bold text-slate-600 mb-1">{t.form.driver_name} *</label>
                      <div className="relative">
                        <input
                          type="text"
                          placeholder="- Pilih atau Cari Pengemudi -"
                          value={driverSearch}
                          disabled={isStep1Saved}
                          onFocus={() => setDriverDropdownOpen(true)}
                          onBlur={() => {
                            const formatted = toUpperCaseText(driverSearch);
                            if (formatted !== driverSearch) {
                              setDriverSearch(formatted);
                            }
                            setTimeout(() => setDriverDropdownOpen(false), 250);
                          }}
                          onChange={e => {
                            setDriverSearch(e.target.value);
                            setDriverDropdownOpen(true);
                            if (!e.target.value) {
                              setTicketData(prev => ({ ...prev, driver_id: '' }));
                            }
                          }}
                          className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all font-semibold text-slate-700 uppercase"
                        />
                        <span className="absolute right-3 top-3 text-slate-400 pointer-events-none text-xs">▼</span>
                      </div>

                      {driverDropdownOpen && !isStep1Saved && (
                        <div className="absolute left-0 right-0 z-50 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-60 overflow-y-auto p-1.5 space-y-1">
                          {drivers
                            .filter(d => d.name.toLowerCase().includes(driverSearch.toLowerCase()))
                            .map(d => (
                              <button
                                key={d.id}
                                type="button"
                                onMouseDown={() => {
                                  setTicketData(prev => ({ ...prev, driver_id: d.id }));
                                  setDriverSearch(d.name);
                                  setDriverDropdownOpen(false);
                                }}
                                className="w-full text-left px-3 py-2 rounded-lg text-xs hover:bg-slate-50 text-slate-700 font-bold transition-colors flex items-center justify-between"
                              >
                                <span>{d.name}</span>
                                <span className="text-[10px] text-slate-400 font-normal">{d.phone_number || d.license_no || 'No Phone'} ({d.branch})</span>
                              </button>
                            ))}
                          <button
                            type="button"
                            onMouseDown={() => {
                              setShowNewDriverModal(true);
                              setDriverDropdownOpen(false);
                            }}
                            className="w-full text-left px-3 py-2 rounded-lg text-xs hover:bg-blue-50 text-blue-600 font-extrabold transition-colors border border-dashed border-blue-200 flex items-center gap-1.5"
                          >
                            <span>➕ Tambah Driver Baru</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* 3. Kategorisasi VOC */}
                <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 space-y-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-[10px]">3</span>
                    Kategori & Umpan Balik (VOC)
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Jenis VOC *</label>
                      <select
                        value={ticketData.voc_type || ''}
                        disabled={isStep1Saved}
                        onChange={e => {
                          const nextType = e.target.value;
                          setTicketData({
                            ...ticketData,
                            voc_type: nextType,
                            category: nextType === 'Komplain' ? (ticketData.category === 'N/A' ? 'Late Delivery' : (ticketData.category || 'Late Delivery')) : 'N/A'
                          });
                        }}
                        className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors font-bold text-slate-700"
                      >
                        <option value="" disabled>- Pilih Jenis VOC -</option>
                        <option value="Komplain">⚠️ Komplain (Complaint)</option>
                        <option value="Pujian">💖 Pujian (Compliment)</option>
                        <option value="Kritik">💬 Kritik (Critique)</option>
                        <option value="Saran">💡 Saran (Suggestion)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">{t.form.priority} *</label>
                      <select
                        value={ticketData.priority || ''}
                        disabled={isStep1Saved}
                        onChange={e => setTicketData({ ...ticketData, priority: e.target.value as any })}
                        className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors font-bold text-slate-700"
                      >
                        <option value="" disabled>- Pilih Prioritas -</option>
                        <option value="LOW">🔵 LOW (SLA 24h Response / 24h Resolution)</option>
                        <option value="HIGH">🔴 HIGH (SLA 24h Response / 48h Resolution)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Jabatan / Divisi PIC Follow UP *</label>
                      <select
                        value={ticketData.pic_followup_role || ''}
                        disabled={isStep1Saved}
                        onChange={e => setTicketData({ ...ticketData, pic_followup_role: e.target.value })}
                        className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors font-semibold text-slate-700"
                      >
                        <option value="" disabled>- Pilih Jabatan / Divisi -</option>
                        {departments.map((d: any) => (
                          <option key={d.id} value={d.name}>{d.name}</option>
                        ))}
                        {departments.length === 0 && (
                          <>
                            <option value="Operations">Operations</option>
                            <option value="Customer Care">Customer Care</option>
                            <option value="IT Operations">IT Operations</option>
                            <option value="Driver Management">Driver Management</option>
                          </>
                        )}
                        <option value="Lainnya">Lainnya / Divisi Lain</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Nama PIC Follow UP *</label>
                      <input
                        type="text"
                        placeholder="Ketik nama PIC Follow Up..."
                        value={ticketData.pic_followup || ''}
                        disabled={isStep1Saved}
                        onChange={e => setTicketData({ ...ticketData, pic_followup: e.target.value })}
                        onBlur={() => {
                          if (ticketData.pic_followup) {
                            setTicketData(prev => ({ ...prev, pic_followup: toUpperCaseText(prev.pic_followup) }));
                          }
                        }}
                        className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors text-slate-700 uppercase"
                      />
                    </div>

                    {(!ticketData.voc_type || ticketData.voc_type === 'Komplain') && (
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Kategori VOC *</label>
                        <select
                          value={ticketData.category || ''}
                          disabled={isStep1Saved}
                          onChange={e => setTicketData({ ...ticketData, category: e.target.value })}
                          className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors font-semibold text-slate-700"
                        >
                          <option value="" disabled>- Pilih Kategori -</option>
                          {categories.map(c => (
                            <option key={c.id} value={c.name}>{c.name}</option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="md:col-span-2">
                      <label className="block text-xs font-bold text-slate-600 mb-1">{t.form.complaint_detail} *</label>
                      <textarea
                        rows={4}
                        placeholder="Masukkan umpan balik customer dan detail VOC secara tepat..."
                        value={ticketData.complaint_detail || ''}
                        disabled={isStep1Saved}
                        onChange={e => setTicketData({ ...ticketData, complaint_detail: e.target.value })}
                        className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors resize-none"
                      ></textarea>
                    </div>
                  </div>
                </div>

                {/* 4. Lampiran Bukti */}
                <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 space-y-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-[10px]">4</span>
                    Lampiran Bukti (Attachment)
                  </h4>
                  <div className="space-y-4">
                    {!localEditingTicketNumber ? (
                      <div className="p-3 bg-amber-50 text-amber-800 rounded-xl text-xs font-medium border border-amber-100 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>Silakan simpan Step 1 terlebih dahulu untuk dapat mengaktifkan fitur upload lampiran bukti.</span>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {ticketData.attachment_url ? (
                          <div className="p-4 bg-white border border-slate-150 rounded-xl flex items-center justify-between gap-4 shadow-xs">
                            <div className="flex items-center gap-3 overflow-hidden">
                              {/* Preview thumbnail or icon */}
                              {!(ticketData.attachment_url || '').toLowerCase().endsWith('.pdf') ? (
                                <a href={formatAttachmentUrl(ticketData.attachment_url)} target="_blank" rel="noreferrer" className="shrink-0 group relative block">
                                  <img
                                    src={formatAttachmentUrl(ticketData.attachment_url)}
                                    alt="Preview"
                                    referrerPolicy="no-referrer"
                                    className="w-12 h-12 rounded-lg object-cover border border-slate-200 group-hover:opacity-85 transition-opacity"
                                  />
                                </a>
                              ) : (
                                <div className="w-12 h-12 rounded-lg bg-red-50 border border-red-100 flex items-center justify-center text-red-500 shrink-0">
                                  <FileText className="w-6 h-6" />
                                </div>
                              )}
                              <div className="text-left overflow-hidden">
                                <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider block">File Terlampir</span>
                                <a
                                  href={formatAttachmentUrl(ticketData.attachment_url)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-xs text-blue-600 font-bold hover:underline truncate block"
                                >
                                  {ticketData.attachment_url.split('/').pop() || 'Lihat Dokumen'}
                                </a>
                              </div>
                            </div>

                            <div className="flex gap-2">
                              {/* Standard File Replacement trigger */}
                              <label className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg border border-slate-200 transition-colors cursor-pointer flex items-center gap-1">
                                <Upload className="w-3.5 h-3.5" />
                                Ganti File
                                <input
                                  type="file"
                                  accept="application/pdf,image/jpeg,image/png,image/webp"
                                  onChange={e => handleFileUpload(e, 'complaint')}
                                  className="hidden"
                                />
                              </label>

                              <button
                                type="button"
                                onClick={() => handleDeleteAttachment('complaint')}
                                className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold rounded-lg border border-red-100 transition-colors flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Hapus
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <label className="block text-xs font-bold text-slate-600">Pilih File Lampiran (PDF, JPG, PNG, WEBP - Maks 5MB)</label>
                            <input
                              type="file"
                              accept="application/pdf,image/jpeg,image/png,image/webp"
                              onChange={e => handleFileUpload(e, 'complaint')}
                              className="w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 border border-dashed border-slate-200 rounded-xl p-3 bg-white cursor-pointer"
                            />
                          </div>
                        )}

                        {uploadingType === 'complaint' && (
                          <div className="space-y-1.5">
                            <div className="flex justify-between items-center text-[10px] font-bold text-slate-400">
                              <span>Mengunggah file lampiran keluhan...</span>
                              <span>{uploadProgress['complaint'] || 0}%</span>
                            </div>
                            <div className="w-full bg-slate-150 h-2 rounded-full overflow-hidden">
                              <div
                                className="bg-blue-600 h-full transition-all duration-300"
                                style={{ width: `${uploadProgress['complaint'] || 0}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                 <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
                  {isStep1Saved ? (
                    <>
                      <button
                        type="button"
                        disabled
                        className="px-4 py-2 bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold rounded-xl flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        VOC Submitted ✓
                      </button>
                      <button
                        type="button"
                        onClick={() => setCurrentStep(2)}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-colors flex items-center gap-1"
                      >
                        Proceed to Step 2
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSaveStep(1, true)}
                        disabled={loading || isDemoMode}
                        title={isDemoMode ? "Mode Demo — tidak dapat menyimpan data sungguhan." : undefined}
                        className="px-4 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700 text-xs font-semibold rounded-xl border border-slate-200 transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Save Draft
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveStep(1, false)}
                        disabled={loading || isDemoMode}
                        title={isDemoMode ? "Mode Demo — tidak dapat menyimpan data sungguhan." : undefined}
                        className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shadow-md shadow-blue-100 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {loading ? 'Submitting...' : 'Submit VOC'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* STEP 2: VALIDATION / REVIEW & CLOSE FORM */}
            {currentStep === 2 && (
              !isComplaint ? (
                <div className="space-y-6">
                  <div className="border-b border-slate-100 pb-4">
                    <h3 className="text-base font-bold text-slate-800">Step 2 — Tinjau & Selesaikan VOC ({ticketData.voc_type})</h3>
                    <p className="text-xs text-slate-400 mt-1">Lakukan peninjauan akhir untuk mengapresiasi atau memproses masukan customer.</p>
                  </div>

                  {/* 1. Informasi Peninjauan */}
                  <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 space-y-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-[10px]">1</span>
                      Informasi Peninjauan & Status
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Ditinjau Oleh</label>
                        <input
                          type="text"
                          disabled
                          value={user.full_name || user.username}
                          className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl text-sm text-slate-500 font-semibold"
                        />
                      </div>

                      {(ticketData.voc_type === 'Kritik' || ticketData.voc_type === 'Saran') && (
                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">Status Tindak Lanjut *</label>
                          <select
                            value={ticketData.non_complaint_status_action || 'Selesai Ditindaklanjuti'}
                            disabled={isStep2Disabled}
                            onChange={e => setTicketData({ ...ticketData, non_complaint_status_action: e.target.value })}
                            className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors font-semibold text-slate-700"
                          >
                            <option value="Selesai Ditindaklanjuti">Selesai Ditindaklanjuti (Tiket akan diselesaikan / Done)</option>
                            <option value="Menunggu Tindak Lanjut">Menunggu Tindak Lanjut (Status tiket UNDER REVIEW)</option>
                          </select>
                        </div>
                      )}

                      {/* Nilai SMART */}
                      <div className="relative">
                        <label className="block text-xs font-bold text-slate-600 mb-1">Nilai SMART *</label>
                        <div className="relative">
                          <button
                            type="button"
                            disabled={isStep2Disabled}
                            onClick={() => setSmartOpen(!smartOpen)}
                            className={`w-full px-3 py-2 border rounded-xl text-left text-sm flex items-center justify-between transition-all ${
                              isStep2Disabled
                                ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                                : 'bg-white border-slate-200 focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 text-slate-700 font-semibold'
                            }`}
                          >
                            <span className="font-semibold text-slate-700">
                              {ticketData.smart_value ? (
                                <span className="flex items-center gap-1.5">
                                  {ticketData.smart_value === 'Sehat' && '🟢 '}
                                  {ticketData.smart_value === 'Melayani' && '🔵 '}
                                  {ticketData.smart_value === 'Ahli' && '🟣 '}
                                  {ticketData.smart_value === 'Rapi' && '🟠 '}
                                  {ticketData.smart_value === 'Terpercaya' && '🟡 '}
                                  {ticketData.smart_value}
                                </span>
                              ) : (
                                <span className="text-slate-400">-- Pilih Nilai SMART --</span>
                              )}
                            </span>
                            <span className="text-slate-400 text-xs">▼</span>
                          </button>

                          {!isStep2Disabled && smartOpen && (
                            <div className="absolute left-0 right-0 z-50 mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lg p-2 max-h-60 overflow-y-auto">
                              <input
                                type="text"
                                placeholder="Cari Nilai SMART..."
                                value={smartSearch}
                                onChange={e => setSmartSearch(e.target.value)}
                                onClick={e => e.stopPropagation()}
                                className="w-full px-3 py-1.5 mb-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:border-blue-500"
                              />
                              <div className="space-y-1">
                                {(smartValues && smartValues.length > 0 ? smartValues : [
                                  { smart_code: "S", smart_value: "Sehat", description: "Kesadaran keselamatan, kesiapan fisik, kesehatan, dan kepatuhan terhadap standar kesehatan operasional." },
                                  { smart_code: "M", smart_value: "Melayani", description: "Layanan customer, komunikasi, kepedulian, respon cepat, dan kualitas layanan." },
                                  { smart_code: "A", smart_value: "Ahli", description: "Kompetensi operasional, keahlian teknis berkendara, dan profesionalisme kerja." },
                                  { smart_code: "R", smart_value: "Rapi", description: "Penampilan diri, kerapian dokumen, kebersihan armada, disiplin administrasi, dan pengaturan kerja." },
                                  { smart_code: "T", smart_value: "Terpercaya", description: "Integritas diri, tanggung jawab, kejujuran, komitmen, keandalan, dan kepercayaan customer." }
                                ])
                                  .filter(sv => {
                                    const term = smartSearch.toLowerCase();
                                    return (
                                      sv.smart_value?.toLowerCase().includes(term) ||
                                      sv.smart_code?.toLowerCase().includes(term) ||
                                      sv.description?.toLowerCase().includes(term)
                                    );
                                  })
                                  .map(sv => {
                                    const isSelected = ticketData.smart_value === sv.smart_value;
                                    return (
                                      <button
                                        key={sv.smart_code}
                                        type="button"
                                        onClick={() => {
                                          setTicketData({ ...ticketData, smart_value: sv.smart_value });
                                          setSmartOpen(false);
                                          setSmartSearch('');
                                        }}
                                        className={`w-full text-left px-3 py-2 rounded-lg text-xs flex flex-col transition-colors ${
                                          isSelected ? 'bg-slate-100 text-slate-900 font-medium' : 'hover:bg-slate-50 text-slate-600'
                                        }`}
                                      >
                                        <div className="flex items-center gap-1.5 font-bold text-slate-800">
                                          <span>
                                            {sv.smart_value === 'Sehat' && '🟢'}
                                            {sv.smart_value === 'Melayani' && '🔵'}
                                            {sv.smart_value === 'Ahli' && '🟣'}
                                            {sv.smart_value === 'Rapi' && '🟠'}
                                            {sv.smart_value === 'Terpercaya' && '🟡'}
                                          </span>
                                          <span>{sv.smart_code} — {sv.smart_value}</span>
                                        </div>
                                        <span className="text-[10px] text-slate-400 mt-0.5 leading-normal">{sv.description}</span>
                                      </button>
                                    );
                                  })}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      {ticketData.smart_value && (
                        <div className="md:col-span-2 p-2.5 bg-slate-50 border border-slate-100 rounded-xl">
                          <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block mb-0.5 font-sans">Deskripsi SMART Value</span>
                          <p className="text-xs text-slate-500 leading-relaxed font-medium">
                            {smartValues.find(sv => sv.smart_value === ticketData.smart_value)?.description || 
                             (ticketData.smart_value === 'Sehat' && "Kesadaran keselamatan, kesiapan fisik, kesehatan, dan kepatuhan terhadap standar kesehatan operasional.") ||
                             (ticketData.smart_value === 'Melayani' && "Layanan customer, komunikasi, kepedulian, respon cepat, dan kualitas layanan.") ||
                             (ticketData.smart_value === 'Ahli' && "Kompetensi operasional, keahlian teknis berkendara, dan profesionalisme kerja.") ||
                             (ticketData.smart_value === 'Rapi' && "Penampilan diri, kerapian dokumen, kebersihan armada, disiplin administrasi, dan pengaturan kerja.") ||
                             (ticketData.smart_value === 'Terpercaya' && "Integritas diri, tanggung jawab, kejujuran, komitmen, keandalan, dan kepercayaan customer.")
                            }
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 2. Catatan & Feedback Penutupan */}
                  <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 space-y-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-[10px]">2</span>
                      Catatan & Hasil Tindak Lanjut
                    </h4>
                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Catatan Tindak Lanjut (Opsional)</label>
                        <textarea
                          rows={3}
                          placeholder="Masukkan catatan investigasi atau instruksi tindak lanjut internal..."
                          value={ticketData.progress_notes || ''}
                          disabled={isStep2Disabled}
                          onChange={e => setTicketData({ ...ticketData, progress_notes: e.target.value })}
                          className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors resize-none text-slate-700"
                        ></textarea>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Catatan Penutupan *</label>
                        <textarea
                          rows={4}
                          placeholder="Masukkan resolusi penutupan atau ringkasan hasil tinjauan untuk customer..."
                          value={ticketData.closing_notes || ''}
                          disabled={isStep2Disabled}
                          onChange={e => setTicketData({ ...ticketData, closing_notes: e.target.value })}
                          className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors resize-none text-slate-700"
                        ></textarea>
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-between pt-4 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setCurrentStep(1)}
                      className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-semibold rounded-xl transition-colors flex items-center gap-1"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back to Step 1
                    </button>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleSaveStep(2, true)}
                        disabled={loading || isStep2Disabled || isDemoMode}
                        title={isDemoMode ? "Mode Demo — tidak dapat menyimpan data sungguhan." : undefined}
                        className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700 transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Save Draft
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSaveStep(2, false)}
                        disabled={loading || isStep2Disabled || isDemoMode}
                        title={isDemoMode ? "Mode Demo — tidak dapat menyimpan data sungguhan." : undefined}
                        className="px-6 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shadow-md shadow-blue-100 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {loading ? 'Processing...' : 'Complete Investigation'}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="border-b border-slate-100 pb-4">
                    <h3 className="text-base font-bold text-slate-800">Step 2 — Investigasi & Penyelesaian</h3>
                    <p className="text-xs text-slate-400 mt-1">Lakukan validasi keabsahan keluhan, tentukan klasifikasi masalah, dan susun rencana tindakan perbaikan.</p>
                  </div>

                  {/* 1. Hasil Validasi */}
                  <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 space-y-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-[10px]">1</span>
                      Hasil Validasi Keabsahan Keluhan
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Keputusan Hasil Validasi *</label>
                        <select
                          value={ticketData.validation_result || 'VALID'}
                          disabled={isStep2Disabled}
                          onChange={e => setTicketData({ ...ticketData, validation_result: e.target.value })}
                          className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors font-semibold text-slate-700"
                        >
                          <option value="VALID">✅ Valid</option>
                          <option value="INVALID">❌ Tidak Valid</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* 2. Detail Investigasi & Klasifikasi (Tampil HANYA jika VALID) */}
                  {ticketData.validation_result !== 'INVALID' && (
                    <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 space-y-4">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-[10px]">2</span>
                        Klasifikasi & Identifikasi Masalah
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="relative">
                          <label className="block text-xs font-bold text-slate-600 mb-1">Nilai SMART</label>
                          <div className="relative">
                            <button
                              type="button"
                              disabled={isStep2Disabled}
                              onClick={() => setSmartOpen(!smartOpen)}
                              className={`w-full px-3 py-2 border rounded-xl text-left text-sm flex items-center justify-between transition-all ${
                                isStep2Disabled
                                  ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                                  : 'bg-white border-slate-200 focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 text-slate-700 font-semibold'
                              }`}
                            >
                              <span className="font-semibold text-slate-700">
                                {ticketData.smart_value ? (
                                  <span className="flex items-center gap-1.5">
                                    {ticketData.smart_value === 'Sehat' && '🟢 '}
                                    {ticketData.smart_value === 'Melayani' && '🔵 '}
                                    {ticketData.smart_value === 'Ahli' && '🟣 '}
                                    {ticketData.smart_value === 'Rapi' && '🟠 '}
                                    {ticketData.smart_value === 'Terpercaya' && '🟡 '}
                                    {ticketData.smart_value}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">-- Pilih Nilai SMART --</span>
                                )}
                              </span>
                              <span className="text-slate-400 text-xs">▼</span>
                            </button>

                            {!isStep2Disabled && smartOpen && (
                              <div className="absolute left-0 right-0 z-50 mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lg p-2 max-h-60 overflow-y-auto">
                                <input
                                  type="text"
                                  placeholder="Cari Nilai SMART..."
                                  value={smartSearch}
                                  onChange={e => setSmartSearch(e.target.value)}
                                  onClick={e => e.stopPropagation()}
                                  className="w-full px-3 py-1.5 mb-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:border-blue-500"
                                />
                                <div className="space-y-1">
                                  {(smartValues && smartValues.length > 0 ? smartValues : [
                                    { smart_code: "S", smart_value: "Sehat", description: "Kesadaran keselamatan, kesiapan fisik, kesehatan, dan kepatuhan terhadap standar kesehatan operasional." },
                                    { smart_code: "M", smart_value: "Melayani", description: "Layanan customer, komunikasi, kepedulian, respon cepat, dan kualitas layanan." },
                                    { smart_code: "A", smart_value: "Ahli", description: "Kompetensi operasional, keahlian teknis berkendara, dan profesionalisme kerja." },
                                    { smart_code: "R", smart_value: "Rapi", description: "Penampilan diri, kerapian dokumen, kebersihan armada, disiplin administrasi, dan pengaturan kerja." },
                                    { smart_code: "T", smart_value: "Terpercaya", description: "Ingritet diri, tanggung jawab, kejujuran, komitmen, keandalan, dan kepercayaan customer." }
                                  ])
                                    .filter(sv => {
                                      const term = smartSearch.toLowerCase();
                                      return (
                                        sv.smart_value?.toLowerCase().includes(term) ||
                                        sv.smart_code?.toLowerCase().includes(term) ||
                                        sv.description?.toLowerCase().includes(term)
                                      );
                                    })
                                    .map(sv => {
                                      const isSelected = ticketData.smart_value === sv.smart_value;
                                      return (
                                        <button
                                          key={sv.smart_code}
                                          type="button"
                                          onClick={() => {
                                            setTicketData({ ...ticketData, smart_value: sv.smart_value });
                                            setSmartOpen(false);
                                            setSmartSearch('');
                                          }}
                                          className={`w-full text-left px-3 py-2 rounded-lg text-xs flex flex-col transition-colors ${
                                            isSelected ? 'bg-slate-100 text-slate-900 font-medium' : 'hover:bg-slate-50 text-slate-600'
                                          }`}
                                        >
                                          <div className="flex items-center gap-1.5 font-bold text-slate-800">
                                            <span>
                                              {sv.smart_value === 'Sehat' && '🟢'}
                                              {sv.smart_value === 'Melayani' && '🔵'}
                                              {sv.smart_value === 'Ahli' && '🟣'}
                                              {sv.smart_value === 'Rapi' && '🟠'}
                                              {sv.smart_value === 'Terpercaya' && '🟡'}
                                            </span>
                                            <span>{sv.smart_code} — {sv.smart_value}</span>
                                          </div>
                                          <span className="text-[10px] text-slate-400 mt-0.5 leading-normal">{sv.description}</span>
                                        </button>
                                      );
                                    })}
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Display Description Below Selected Value */}
                          {ticketData.smart_value && (
                            <div className="mt-2 p-2.5 bg-slate-50 border border-slate-100 rounded-xl">
                              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block mb-0.5">Deskripsi</span>
                              <p className="text-xs text-slate-500 leading-relaxed font-medium">
                                {smartValues.find(sv => sv.smart_value === ticketData.smart_value)?.description || 
                                 (ticketData.smart_value === 'Sehat' && "Kesadaran keselamatan, kesiapan fisik, kesehatan, dan kepatuhan terhadap standar kesehatan operasional.") ||
                                 (ticketData.smart_value === 'Melayani' && "Layanan customer, komunikasi, kepedulian, respon cepat, dan kualitas layanan.") ||
                                 (ticketData.smart_value === 'Ahli' && "Kompetensi operasional, keahlian teknis berkendara, dan profesionalisme kerja.") ||
                                 (ticketData.smart_value === 'Rapi' && "Penampilan diri, kerapian dokumen, kebersihan armada, disiplin administrasi, dan pengaturan kerja.") ||
                                 (ticketData.smart_value === 'Terpercaya' && "Integritas diri, tanggung jawab, kejujuran, komitmen, keandalan, dan kepercayaan customer.")
                                }
                              </p>
                            </div>
                          )}
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">{t.form.root_cause_category} *</label>
                          <select
                            value={ticketData.root_cause_category || ''}
                            disabled={isStep2Disabled}
                            onChange={e => setTicketData({ ...ticketData, root_cause_category: e.target.value })}
                            className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors font-semibold text-slate-700 cursor-pointer"
                          >
                            <option value="" disabled>- Pilih Kategori Akar Masalah -</option>
                            {rootCauses
                              .filter((rc: any) => !rc.status || rc.status.toUpperCase() === 'ACTIVE')
                              .map((rc: any) => (
                                <option key={rc.id || rc.name} value={rc.name}>
                                  {rc.name}{rc.description ? ` (${rc.description})` : ''}
                                </option>
                              ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1 font-semibold">Pernyataan Identifikasi Masalah</label>
                          <input
                            type="text"
                            placeholder="Sebutkan secara singkat masalah konkret yang diidentifikasi..."
                            value={ticketData.problem_id || ''}
                            disabled={isStep2Disabled}
                            onChange={e => setTicketData({ ...ticketData, problem_id: e.target.value })}
                            className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors font-semibold text-slate-700"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 3. Catatan Investigasi (Selalu Tampil) */}
                  <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 space-y-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-[10px]">
                        {ticketData.validation_result === 'INVALID' ? '2' : '3'}
                      </span>
                      Catatan Penyelidikan & Investigasi
                    </h4>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">{t.form.investigation_notes} *</label>
                      <textarea
                        rows={4}
                        placeholder="Catat hasil penyelidikan, wawancara telepon, pemeriksaan telemetri, atau alasan kenapa keluhan dinyatakan tidak valid..."
                        value={ticketData.investigation_notes || ''}
                        disabled={isStep2Disabled}
                        onChange={e => setTicketData({ ...ticketData, investigation_notes: e.target.value })}
                        className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors resize-none text-slate-700 mb-2"
                      ></textarea>

                      <div className="flex justify-between items-center bg-white p-2.5 rounded-xl border border-slate-100">
                        <span className="text-[10px] text-slate-400 font-semibold">Tulis catatan di atas lalu simpan draft untuk merekam progress penyelidikan.</span>
                        <button
                          type="button"
                          onClick={() => handleSaveStep(2, true)}
                          disabled={loading || isStep2Disabled || isDemoMode}
                          title={isDemoMode ? "Mode Demo — tidak dapat menyimpan data sungguhan." : undefined}
                          className="px-3 py-1.5 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700 text-xs font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer border border-slate-200"
                        >
                          <Save className="w-3.5 h-3.5 text-slate-500" />
                          Simpan Draft Penyelidikan (Langkah 2)
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* 4. Rencana Tindakan & Solusi (Tampil HANYA jika VALID) */}
                  {ticketData.validation_result !== 'INVALID' && (
                    <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 space-y-4">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-[10px]">4</span>
                        Rencana Tindakan Korektif, Preventif & Progress
                      </h4>
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 gap-4">
                          <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">Tahap Kemajuan Tindakan</label>
                            <select
                              value={ticketData.progress_status || 'In Progress'}
                              disabled={isStep2Disabled}
                              onChange={e => setTicketData({ ...ticketData, progress_status: e.target.value })}
                              className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 transition-colors font-semibold text-slate-700"
                            >
                              <option value="Draft">Merancang Tindakan</option>
                              <option value="In Progress">Tindakan Sedang Berjalan</option>
                              <option value="Delayed">Tertunda / Terhambat</option>
                              <option value="Completed">Tindakan Selesai</option>
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">{t.form.corrective_action} (CAP)</label>
                            <textarea
                              rows={3}
                              placeholder="misal. Skorsing pengemudi, penugasan kembali rute, perbaikan kerusakan..."
                              value={ticketData.corrective_action || ''}
                              disabled={isStep2Disabled}
                              onChange={e => setTicketData({ ...ticketData, corrective_action: e.target.value })}
                              className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 transition-colors text-slate-700"
                            ></textarea>
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">{t.form.preventive_action} (PAP)</label>
                            <textarea
                              rows={3}
                              placeholder="misal. Pelatihan keselamatan bulanan, pemeriksaan tali truk, pengingat alarm..."
                              value={ticketData.preventive_action || ''}
                              disabled={isStep2Disabled}
                              onChange={e => setTicketData({ ...ticketData, preventive_action: e.target.value })}
                              className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 transition-colors text-slate-700"
                            ></textarea>
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">{t.form.solution}</label>
                          <input
                            type="text"
                            placeholder="Solusi langsung apa yang disetujui/diberikan kepada customer?"
                            value={ticketData.solution || ''}
                            disabled={isStep2Disabled}
                            onChange={e => setTicketData({ ...ticketData, solution: e.target.value })}
                            className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 transition-colors font-semibold text-slate-700"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">{t.form.progress_notes}</label>
                          <textarea
                            rows={3}
                            placeholder="Catat kemajuan waktu nyata, penyesuaian pengiriman, atau catatan koordinasi..."
                            value={ticketData.progress_notes || ''}
                            disabled={isStep2Disabled}
                            onChange={e => setTicketData({ ...ticketData, progress_notes: e.target.value })}
                            className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 transition-colors text-slate-700"
                          ></textarea>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 4. Dokumen Bukti Pembinaan Driver (Absen & Notulensi) */}
                  {isComplaint && (
                    <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                            <span className="w-5 h-5 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-[10px]">4</span>
                            Dokumen Bukti Pembinaan Driver
                          </h4>
                          <p className="text-[11px] text-slate-500 mt-0.5 font-medium">
                            Unggah berkas daftar hadir dan notulensi sesi pembinaan/coaching pengemudi (Maks. 5MB per dokumen, format Foto/PDF).
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Dokumen 1: Absen */}
                        <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-3 shadow-2xs">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                                <FileText className="w-4 h-4" />
                              </div>
                              <div>
                                <h5 className="text-xs font-bold text-slate-800">Dokumen Absen Driver</h5>
                                <span className="text-[10px] text-slate-400">Daftar kehadiran sesi bimbingan</span>
                              </div>
                            </div>
                            {ticketData.attendance_doc_url ? (
                              <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                                ✓ Terunggah
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">
                                Belum ada
                              </span>
                            )}
                          </div>

                          {ticketData.attendance_doc_url ? (
                            <div className="p-3 bg-slate-50 rounded-xl border border-slate-150 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 overflow-hidden">
                                {!(ticketData.attendance_doc_url || '').toLowerCase().endsWith('.pdf') ? (
                                  <a href={formatAttachmentUrl(ticketData.attendance_doc_url)} target="_blank" rel="noreferrer" className="shrink-0 group">
                                    <img
                                      src={formatAttachmentUrl(ticketData.attendance_doc_url)}
                                      alt="Absen Preview"
                                      className="w-10 h-10 rounded-lg object-cover border border-slate-200"
                                    />
                                  </a>
                                ) : (
                                  <div className="w-10 h-10 rounded-lg bg-red-50 border border-red-100 flex items-center justify-center text-red-500 shrink-0">
                                    <FileText className="w-5 h-5" />
                                  </div>
                                )}
                                <div className="overflow-hidden text-left">
                                  <a
                                    href={formatAttachmentUrl(ticketData.attendance_doc_url)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-xs text-blue-600 font-bold hover:underline truncate block"
                                  >
                                    {ticketData.attendance_doc_url.split('/').pop() || 'Lihat Berkas'}
                                  </a>
                                  <span className="text-[10px] text-slate-400">Format: {(ticketData.attendance_doc_url || '').toLowerCase().endsWith('.pdf') ? 'PDF' : 'Gambar'}</span>
                                </div>
                              </div>

                              {!isStep2Disabled && (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <label className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold rounded-lg border border-slate-200 transition-colors cursor-pointer flex items-center gap-1">
                                    <Upload className="w-3 h-3" />
                                    Ganti
                                    <input
                                      type="file"
                                      accept="application/pdf,image/jpeg,image/png,image/webp"
                                      onChange={e => handleFileUpload(e, 'attendance')}
                                      className="hidden"
                                    />
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteAttachment('attendance')}
                                    className="p-1.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg transition-colors cursor-pointer"
                                    title="Hapus Dokumen"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {!isStep2Disabled ? (
                                <input
                                  type="file"
                                  accept="application/pdf,image/jpeg,image/png,image/webp"
                                  onChange={e => handleFileUpload(e, 'attendance')}
                                  className="w-full text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 border border-dashed border-slate-200 rounded-xl p-2.5 bg-slate-50/50 cursor-pointer"
                                />
                              ) : (
                                <p className="text-xs text-slate-400 italic">Dokumen absen belum diunggah.</p>
                              )}
                            </div>
                          )}

                          {uploadingType === 'attendance' && (
                            <div className="space-y-1">
                              <div className="flex justify-between items-center text-[10px] font-bold text-indigo-600">
                                <span>Mengunggah dokumen absen...</span>
                                <span>{uploadProgress['attendance'] || 0}%</span>
                              </div>
                              <div className="w-full bg-slate-150 h-1.5 rounded-full overflow-hidden">
                                <div
                                  className="bg-indigo-600 h-full transition-all duration-300"
                                  style={{ width: `${uploadProgress['attendance'] || 0}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Dokumen 2: Notulensi */}
                        <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-3 shadow-2xs">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center font-bold">
                                <FileText className="w-4 h-4" />
                              </div>
                              <div>
                                <h5 className="text-xs font-bold text-slate-800">Dokumen Notulensi Driver</h5>
                                <span className="text-[10px] text-slate-400">Catatan & kesepakatan sesi bimbingan</span>
                              </div>
                            </div>
                            {ticketData.minutes_doc_url ? (
                              <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                                ✓ Terunggah
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">
                                Belum ada
                              </span>
                            )}
                          </div>

                          {ticketData.minutes_doc_url ? (
                            <div className="p-3 bg-slate-50 rounded-xl border border-slate-150 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 overflow-hidden">
                                {!(ticketData.minutes_doc_url || '').toLowerCase().endsWith('.pdf') ? (
                                  <a href={formatAttachmentUrl(ticketData.minutes_doc_url)} target="_blank" rel="noreferrer" className="shrink-0 group">
                                    <img
                                      src={formatAttachmentUrl(ticketData.minutes_doc_url)}
                                      alt="Notulensi Preview"
                                      className="w-10 h-10 rounded-lg object-cover border border-slate-200"
                                    />
                                  </a>
                                ) : (
                                  <div className="w-10 h-10 rounded-lg bg-red-50 border border-red-100 flex items-center justify-center text-red-500 shrink-0">
                                    <FileText className="w-5 h-5" />
                                  </div>
                                )}
                                <div className="overflow-hidden text-left">
                                  <a
                                    href={formatAttachmentUrl(ticketData.minutes_doc_url)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-xs text-blue-600 font-bold hover:underline truncate block"
                                  >
                                    {ticketData.minutes_doc_url.split('/').pop() || 'Lihat Berkas'}
                                  </a>
                                  <span className="text-[10px] text-slate-400">Format: {(ticketData.minutes_doc_url || '').toLowerCase().endsWith('.pdf') ? 'PDF' : 'Gambar'}</span>
                                </div>
                              </div>

                              {!isStep2Disabled && (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <label className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold rounded-lg border border-slate-200 transition-colors cursor-pointer flex items-center gap-1">
                                    <Upload className="w-3 h-3" />
                                    Ganti
                                    <input
                                      type="file"
                                      accept="application/pdf,image/jpeg,image/png,image/webp"
                                      onChange={e => handleFileUpload(e, 'minutes')}
                                      className="hidden"
                                    />
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteAttachment('minutes')}
                                    className="p-1.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg transition-colors cursor-pointer"
                                    title="Hapus Dokumen"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {!isStep2Disabled ? (
                                <input
                                  type="file"
                                  accept="application/pdf,image/jpeg,image/png,image/webp"
                                  onChange={e => handleFileUpload(e, 'minutes')}
                                  className="w-full text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100 border border-dashed border-slate-200 rounded-xl p-2.5 bg-slate-50/50 cursor-pointer"
                                />
                              ) : (
                                <p className="text-xs text-slate-400 italic">Dokumen notulensi belum diunggah.</p>
                              )}
                            </div>
                          )}

                          {uploadingType === 'minutes' && (
                            <div className="space-y-1">
                              <div className="flex justify-between items-center text-[10px] font-bold text-teal-600">
                                <span>Mengunggah dokumen notulensi...</span>
                                <span>{uploadProgress['minutes'] || 0}%</span>
                              </div>
                              <div className="w-full bg-slate-150 h-1.5 rounded-full overflow-hidden">
                                <div
                                  className="bg-teal-600 h-full transition-all duration-300"
                                  style={{ width: `${uploadProgress['minutes'] || 0}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Buttons */}
                  <div className="flex justify-between pt-4 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setCurrentStep(1)}
                      className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-semibold rounded-xl transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Kembali ke Step 1
                    </button>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleSaveStep(2, true)}
                        disabled={loading || isStep2Disabled || isDemoMode}
                        title={isDemoMode ? "Mode Demo — tidak dapat menyimpan data sungguhan." : undefined}
                        className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700 transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Simpan Draft
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSaveStep(2, false)}
                        disabled={loading || isStep2Disabled || isDemoMode}
                        title={isDemoMode ? "Mode Demo — tidak dapat menyimpan data sungguhan." : undefined}
                        className="px-6 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shadow-md shadow-blue-100 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {loading
                          ? 'Memproses...'
                          : ticketData.validation_result === 'INVALID'
                          ? 'Selesaikan & Tutup Tiket'
                          : 'Selesaikan Investigasi & Lanjut'}
                      </button>
                    </div>
                  </div>
                </div>
              )
            )}

            {/* STEP 3: KESEPAKATAN CUSTOMER & PENUTUPAN OPERASIONAL */}
            {currentStep === 3 && (
              <div className="space-y-6">
                <div className="border-b border-slate-100 pb-4">
                  <h3 className="text-base font-bold text-slate-800">Step 3 — Kesepakatan Customer & Penutupan Operasional</h3>
                  <p className="text-xs text-slate-400 mt-1">Lengkapi konfirmasi coaching kepada customer, catatan penutupan operasional, lalu ajukan tiket untuk diverifikasi oleh Reviewer.</p>
                </div>

                {/* 1. Coaching & Agreement (Khusus Komplain) */}
                {isComplaint && (
                  <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 space-y-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-[10px]">1</span>
                      Kesepakatan Coaching & Komunikasi ke Customer
                    </h4>
                    <p className="text-[11px] text-slate-500 font-medium">
                      Informasikan penanganan dan tindakan pembinaan pengemudi kepada pihak customer, lalu catat tanggal kesepakatan dan eksekusi di bawah ini.
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Tanggal Kesepakatan Coaching dgn Customer</label>
                        <input
                          type="date"
                          value={ticketData.agreement_date ? ticketData.agreement_date.slice(0, 10) : ''}
                          disabled={isStep3Disabled}
                          onChange={e => setTicketData({ ...ticketData, agreement_date: e.target.value })}
                          className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 transition-colors font-semibold text-slate-700"
                        />
                        <span className="text-[10px] text-slate-400 mt-1 block">Tanggal konfirmasi kesepakatan penanganan bersama customer.</span>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Tanggal Pelaksanaan Coaching Driver</label>
                        <input
                          type="date"
                          value={ticketData.execution_date ? ticketData.execution_date.slice(0, 10) : ''}
                          disabled={isStep3Disabled}
                          onChange={e => setTicketData({ ...ticketData, execution_date: e.target.value })}
                          className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 transition-colors font-semibold text-slate-700"
                        />
                        <span className="text-[10px] text-slate-400 mt-1 block">Tanggal saat pembinaan pengemudi dilaksanakan secara nyata.</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* 2. Catatan Penutupan & Resolusi Operasional */}
                <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 space-y-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-[10px]">{isComplaint ? '2' : '1'}</span>
                    Catatan Penutupan Kasus (Closing & Resolution Notes)
                  </h4>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Catatan Penutupan Kasus *</label>
                      <textarea
                        rows={4}
                        required
                        placeholder="Masukkan detail ringkasan penutupan kasus, komitmen operasional, dan hasil akhir penanganan yang disepakati..."
                        value={ticketData.closing_notes || ''}
                        disabled={isStep3Disabled}
                        onChange={e => setTicketData({ ...ticketData, closing_notes: e.target.value })}
                        className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 transition-colors resize-none font-semibold text-slate-700"
                      />
                    </div>
                    {isComplaint && (
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Catatan Internal Khusus Operasional (Opsional)</label>
                        <textarea
                          rows={2}
                          placeholder="Catatan internal tim operasional yang tidak ditampilkan kepada pihak eksternal/customer..."
                          value={ticketData.internal_notes || ''}
                          disabled={isStep3Disabled}
                          onChange={e => setTicketData({ ...ticketData, internal_notes: e.target.value })}
                          className="w-full px-3 py-2 bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 transition-colors resize-none font-semibold text-slate-700"
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* 3. Informasi Alur Pengajuan Tiket ke Reviewer */}
                <div className="bg-gradient-to-br from-blue-50/70 to-indigo-50/70 p-4.5 rounded-2xl border border-blue-150 space-y-2.5">
                  <div className="flex items-center gap-2 text-blue-900 font-bold text-xs uppercase tracking-wide">
                    <Shield className="w-4 h-4 text-blue-600" />
                    Informasi Alur Pengajuan Tiket
                  </div>
                  <p className="text-xs text-blue-950 leading-relaxed">
                    Setelah Anda menekan tombol <strong className="font-bold text-blue-700">"Ajukan ke Reviewer"</strong> di bawah, tiket ini akan berpindah status ke <span className="bg-blue-100 text-blue-800 font-bold px-1.5 py-0.5 rounded text-[11px]">REVIEW</span>.
                  </p>
                  <p className="text-[11px] text-blue-800 leading-relaxed">
                    Koordinator Area atau Function Head akan memeriksa 3 berkas bukti (Lampiran Keluhan, Absen Pembinaan, Notulensi) dan menyetujui penutupan tiket atau mengembalikannya jika butuh perbaikan.
                  </p>
                  {ticketData.reviewer && ticketData.review_date && (
                    <div className="mt-2 pt-2 border-t border-blue-200/60 flex flex-wrap gap-4 text-[11px] text-blue-900">
                      <span>Reviewer Terakhir: <strong>{ticketData.reviewer}</strong></span>
                      <span>Tanggal Review: <strong>{formatDate(ticketData.review_date, true)}</strong></span>
                      {ticketData.review_notes && (
                        <div className="w-full bg-white/80 p-2 rounded-lg border border-blue-200/50 text-slate-700 italic">
                          Catatan: "{ticketData.review_notes}"
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 4. Customer Feedback Section (Visible only if status DONE / CLOSED) */}
                {['DONE', 'CLOSED'].includes((ticketData.status || '').toUpperCase()) && (
                  <div className="bg-blue-50/50 p-4 rounded-2xl border border-blue-100 space-y-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-blue-700 flex items-center gap-2">
                      <UserCheck className="w-4 h-4 text-blue-600" />
                      Customer Feedback Gateway
                    </h4>
                    <p className="text-xs text-slate-500 leading-relaxed font-semibold">
                      VOC ini telah ditutup secara resmi. Salin tautan berikut untuk membagikan form feedback kepada pelanggan:
                    </p>
                    <div className="p-3 bg-white border border-blue-150 rounded-xl flex items-center justify-between gap-4">
                      <code className="text-xs font-mono text-slate-600 break-all select-all font-bold">
                        {`${window.location.origin}/feedback/${ticketData.voc_number}`}
                      </code>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(`${window.location.origin}/feedback/${ticketData.voc_number}`);
                          onShowToast('Link feedback berhasil disalin!', 'success');
                        }}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer"
                      >
                        Salin Link
                      </button>
                    </div>
                  </div>
                )}

                {/* Step 3 Action Buttons */}
                <div className="flex justify-between items-center pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setCurrentStep(2)}
                    className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-semibold rounded-xl transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Kembali ke Step 2
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSaveStep(3, true)}
                      disabled={loading || isStep3Disabled || isDemoMode}
                      title={isDemoMode ? "Mode Demo — tidak dapat menyimpan data sungguhan." : undefined}
                      className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Simpan Draft
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSaveStep(3, false)}
                      disabled={loading || isStep3Disabled || isDemoMode}
                      title={isDemoMode ? "Mode Demo — tidak dapat menyimpan data sungguhan." : undefined}
                      className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl transition-all flex items-center gap-2 cursor-pointer shadow-md shadow-blue-200"
                    >
                      <Send className="w-4 h-4" />
                      {loading ? 'Memproses...' : 'Ajukan ke Reviewer'}
                    </button>
                  </div>
                </div>
              </div>
            )}

          </div>
        </div>

        {/* RIGHT ONE COL: DYNAMIC FIXED HEALTH PANEL */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-5 space-y-5 sticky top-6">
            <h3 className="font-bold text-slate-800 text-xs tracking-wider uppercase border-b border-slate-100 pb-3 flex items-center gap-2">
              <Activity className="w-4 h-4 text-rose-500 animate-pulse" />
              VOC Health Panel
            </h3>

            {/* Health Score gauge */}
            <div className="flex items-center gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
              <div className={`w-12 h-12 rounded-full flex items-center justify-center font-bold text-lg text-white font-mono ${
                currentHealth >= 80 ? 'bg-emerald-500' : currentHealth >= 50 ? 'bg-amber-500' : 'bg-red-500'
              }`}>
                {currentHealth}
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 block uppercase">Ticket Health Score</span>
                <span className="text-xs font-extrabold text-slate-700">
                  {currentHealth >= 80 ? '🌿 EXCELLENT HEALTH' : currentHealth >= 50 ? '⚡ MODERATE ALERT' : '🔥 CRITICAL ACTIONS NEEDED'}
                </span>
              </div>
            </div>

            {/* Status Info */}
            <div className="space-y-3 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-slate-400 font-medium">Status Badge</span>
                <span className="px-2 py-0.5 bg-blue-50 text-blue-600 border border-blue-100 rounded-md font-bold text-[10px]">
                  {ticketData.status || 'NEW'}
                </span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-slate-400 font-medium">Jenis VOC</span>
                <span className={ticketData.voc_type ? "font-bold text-slate-800" : "text-slate-400 italic font-normal text-[11px]"}>
                  {ticketData.voc_type || 'Belum diisi'}
                </span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-slate-400 font-medium">Prioritas</span>
                <span className={ticketData.priority ? "font-bold text-slate-800" : "text-slate-400 italic font-normal text-[11px]"}>
                  {ticketData.priority || 'Belum diisi'}
                </span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-slate-400 font-medium">Cabang</span>
                <span className="font-semibold text-slate-700 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  {ticketData.branch ? (
                    <span className="font-bold text-slate-800">{ticketData.branch}</span>
                  ) : (
                    <span className="text-slate-400 italic font-normal text-[11px]">Belum diisi</span>
                  )}
                </span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-slate-400 font-medium">Pelanggan</span>
                <span className={ticketData.customer ? "font-bold text-blue-600 truncate max-w-[140px]" : "text-slate-400 italic font-normal text-[11px]"}>
                  {ticketData.customer || 'Belum diisi'}
                </span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-slate-400 font-medium">Driver PIC</span>
                <span className={(driverSearch || ticketData.driver_name || ticketData.driver_id) ? "font-semibold text-slate-700 truncate max-w-[140px]" : "text-slate-400 italic font-normal text-[11px]"}>
                  {driverSearch || ticketData.driver_name || (ticketData.driver_id ? drivers.find(d => d.id === ticketData.driver_id)?.name : '') || 'Belum diisi'}
                </span>
              </div>

              {(!ticketData.voc_type || ticketData.voc_type === 'Komplain') ? (
                <>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400 font-medium">SLA Respon / Resolusi</span>
                    <span className="font-semibold text-slate-700">{sla.resp}h / {sla.resol}h</span>
                  </div>

                  <div className="flex justify-between items-center">
                    <span className="text-slate-400 font-medium">Status Progress</span>
                    <span className={ticketData.progress_status ? "font-bold text-blue-600" : "text-slate-400 italic font-normal text-[11px]"}>
                      {ticketData.progress_status || 'Belum diisi'}
                    </span>
                  </div>

                  <div className="flex justify-between items-center">
                    <span className="text-slate-400 font-medium">Status SLA (OL)</span>
                    {ticketData.slaStatus ? (
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        ticketData.slaStatus === 'Completed' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                        ticketData.slaStatus === 'Over SLA' ? 'bg-rose-50 text-rose-700 border border-rose-200' :
                        ticketData.slaStatus === 'Critical' ? 'bg-red-50 text-red-700 border border-red-200' :
                        ticketData.slaStatus === 'Warning' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                        ticketData.slaStatus === 'Non-SLA' ? 'bg-slate-100 text-slate-500 border border-slate-200' :
                        'bg-blue-50 text-blue-700 border border-blue-200'
                      }`}>
                        {ticketData.slaStatus}
                      </span>
                    ) : (
                      <span className="text-slate-400 italic font-normal text-[11px]">Belum diisi</span>
                    )}
                  </div>

                  <div className="flex justify-between items-center">
                    <span className="text-slate-400 font-medium">SLA Due Date</span>
                    <span className={ticketData.estimated_due_date ? "font-semibold text-slate-700 font-mono text-[10px]" : "text-slate-400 italic font-normal text-[11px]"}>
                      {ticketData.estimated_due_date ? formatDate(ticketData.estimated_due_date, true) : 'Belum diisi'}
                    </span>
                  </div>
                </>
              ) : (
                <div className="bg-emerald-50/50 border border-emerald-100 p-2.5 rounded-xl">
                  <span className="font-bold text-emerald-800 block text-[10px] uppercase tracking-wider mb-0.5">SLA Tracking</span>
                  <p className="text-[11px] text-emerald-700 italic">No SLA tracking required for non-komplain VOC.</p>
                </div>
              )}

              {/* Step 2 preview */}
              <div className="flex justify-between items-center pt-1 border-t border-slate-100/80">
                <span className="text-slate-400 font-medium">Akar Masalah (Step 2)</span>
                <span className={ticketData.root_cause_category ? "font-semibold text-slate-800 truncate max-w-[130px]" : "text-slate-400 italic font-normal text-[11px]"}>
                  {ticketData.root_cause_category || 'Belum diisi'}
                </span>
              </div>

              {/* Step 3 preview */}
              <div className="flex justify-between items-center">
                <span className="text-slate-400 font-medium">Tindakan Korektif (Step 2)</span>
                <span className={(ticketData.corrective_action || ticketData.solution) ? "font-semibold text-emerald-700 truncate max-w-[130px]" : "text-slate-400 italic font-normal text-[11px]"}>
                  {ticketData.corrective_action || ticketData.solution || 'Belum diisi'}
                </span>
              </div>

              {ticketData.submitted_for_approval_date && (
                <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] text-slate-400 uppercase font-bold">Approval Turnaround</span>
                    <span className="font-mono text-[11px] font-bold text-indigo-700">
                      {ticketData.approvalTurnaroundHrs !== undefined && ticketData.approvalTurnaroundHrs !== null ? `${ticketData.approvalTurnaroundHrs} jam` : 'Pending'}
                    </span>
                  </div>
                  <p className="text-[9px] text-slate-400 leading-tight font-medium">
                    * Mengukur kecepatan persetujuan oleh Approver.
                  </p>
                </div>
              )}
            </div>

            {/* Active Timeline List */}
            {timeline.length > 0 && (
              <div className="space-y-3.5 pt-4 border-t border-slate-100">
                <h4 className="font-bold text-slate-700 text-[10px] tracking-wider uppercase flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-slate-500" />
                  Live Timeline History
                </h4>
                <div className="space-y-3 border-l border-slate-200 pl-3 max-h-48 overflow-y-auto pr-1">
                  {[...timeline].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()).map((entry, idx) => (
                    <div key={idx} className="relative space-y-1">
                      {/* Circle dot */}
                      <div className="absolute -left-[16.5px] top-1 w-2.5 h-2.5 rounded-full bg-blue-500 border border-white"></div>
                      <div className="flex justify-between items-center text-[10px]">
                        <span className="font-bold text-slate-800">{entry.activity}</span>
                        <span className="text-slate-400 font-mono">{formatDate(entry.timestamp, true)}</span>
                      </div>
                      <p className="text-[10px] text-slate-500 leading-tight">"{entry.comment}"</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal Tambah Driver Baru */}
      {showNewDriverModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[100] p-4">
          <div className="bg-white rounded-3xl max-w-md w-full border border-slate-100 shadow-2xl p-6 space-y-4 animate-in fade-in duration-200">
            <div className="flex justify-between items-center pb-2 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-800 text-base">Tambah Driver Baru</h3>
              <button
                type="button"
                onClick={() => setShowNewDriverModal(false)}
                className="text-slate-400 hover:text-slate-600 font-extrabold text-sm p-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">ID/Kode Driver *</label>
                <input
                  type="text"
                  placeholder="Contoh: DRV-JKT-001"
                  value={newDriverData.id}
                  onChange={e => setNewDriverData({ ...newDriverData, id: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors font-medium text-slate-700"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nama Lengkap *</label>
                <input
                  type="text"
                  placeholder="misal. AHMAD SODIKIN"
                  value={newDriverData.name}
                  onChange={e => setNewDriverData({ ...newDriverData, name: e.target.value })}
                  onBlur={() => {
                    if (newDriverData.name) {
                      setNewDriverData(prev => ({ ...prev, name: toUpperCaseText(prev.name) }));
                    }
                  }}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors font-semibold text-slate-700 uppercase"
                />
                <span className="text-[10px] text-slate-400 block mt-1">Format UPPERCASE (kapital semua).</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nomor HP (WhatsApp) *</label>
                <input
                  type="text"
                  placeholder="misal. 081234567890 atau +6281234567890"
                  value={newDriverData.phone_number}
                  onChange={e => setNewDriverData({ ...newDriverData, phone_number: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors font-medium text-slate-700"
                />
                <span className="text-[10px] text-slate-400 block mt-1">Harus diawali 08 atau +62, minimal 10 digit.</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Cabang Penugasan *</label>
                <select
                  value={newDriverData.branch}
                  onChange={e => setNewDriverData({ ...newDriverData, branch: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors font-bold text-slate-700"
                >
                  <option value="" disabled>- Pilih Cabang -</option>
                  {branches.map(b => (
                    <option key={b.id} value={b.name}>{b.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex gap-3 pt-3 border-t border-slate-100 justify-end">
              <button
                type="button"
                onClick={() => setShowNewDriverModal(false)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={loading || isDemoMode}
                title={isDemoMode ? "Mode Demo — tidak dapat menyimpan data sungguhan." : undefined}
                onClick={async () => {
                  if (isDemoMode) {
                    onShowToast('Mode Demo — tidak dapat menyimpan data sungguhan.', 'error');
                    return;
                  }
                  const id = newDriverData.id.trim();
                  const name = toUpperCaseText(newDriverData.name.trim().replace(/\s+/g, ' '));
                  const phone = newDriverData.phone_number.trim();
                  const branch = newDriverData.branch.trim();

                  if (!id) {
                    onShowToast('ID/Kode Driver wajib diisi.', 'error');
                    return;
                  }
                  if (!name) {
                    onShowToast('Nama lengkap driver wajib diisi.', 'error');
                    return;
                  }
                  if (!phone) {
                    onShowToast('Nomor HP driver wajib diisi.', 'error');
                    return;
                  }
                  if (!phone.startsWith('08') && !phone.startsWith('+62')) {
                    onShowToast('Nomor HP harus diawali dengan 08 atau +62.', 'error');
                    return;
                  }
                  const digitsOnly = phone.replace(/[^0-9+]/g, '');
                  if (digitsOnly.length < 10) {
                    onShowToast('Nomor HP driver minimal harus terdiri dari 10 digit.', 'error');
                    return;
                  }
                  if (!branch) {
                    onShowToast('Silakan pilih cabang penugasan driver.', 'error');
                    return;
                  }

                  try {
                    setLoading(true);
                    const res = await fetch('/api/sheets/MASTER_DRIVER', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        id,
                        name,
                        phone_number: phone,
                        branch,
                        status: 'ACTIVE',
                        license_no: '' // Backwards compatibility fallback
                      })
                    });

                    const json = await res.json();
                    if (res.ok) {
                      const createdDriver = json.data || json;
                      setDrivers(prev => [createdDriver, ...prev]);
                      setTicketData(prev => ({ ...prev, driver_id: createdDriver.id }));
                      setDriverSearch(createdDriver.name);
                      setShowNewDriverModal(false);
                      setNewDriverData({ id: '', name: '', branch: '', phone_number: '' });
                      onShowToast(`Driver baru "${createdDriver.name}" berhasil dibuat dan otomatis terpilih!`, 'success');
                    } else {
                      onShowToast(json.message || 'Gagal membuat driver baru.', 'error');
                    }
                  } catch (err) {
                    onShowToast('Kesalahan koneksi saat membuat driver.', 'error');
                  } finally {
                    setLoading(false);
                  }
                }}
                className="px-5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-md transition-colors"
              >
                Simpan Driver
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah Customer Baru */}
      {showNewCustomerModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[100] p-4">
          <div className="bg-white rounded-3xl max-w-md w-full border border-slate-100 shadow-2xl p-6 space-y-4 animate-in fade-in duration-200">
            <div className="flex justify-between items-center pb-2 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-800 text-base">Tambah Customer Baru</h3>
              <button
                type="button"
                onClick={() => setShowNewCustomerModal(false)}
                className="text-slate-400 hover:text-slate-600 font-extrabold text-sm p-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">ID/Kode Customer *</label>
                <input
                  type="text"
                  placeholder="Contoh: CUST-PTSINARMAS"
                  value={newCustomerData.id}
                  onChange={e => setNewCustomerData({ ...newCustomerData, id: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors font-medium text-slate-700"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nama Customer *</label>
                <input
                  type="text"
                  placeholder="Nama Lengkap Perusahaan"
                  value={newCustomerData.name}
                  onChange={e => setNewCustomerData({ ...newCustomerData, name: e.target.value })}
                  onBlur={() => {
                    if (newCustomerData.name) {
                      setNewCustomerData(prev => ({ ...prev, name: toUpperCaseText(prev.name) }));
                    }
                  }}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors font-medium text-slate-700 uppercase"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Sektor Industri</label>
                <select
                  value={newCustomerData.industry || 'General / Lainnya'}
                  onChange={e => setNewCustomerData({ ...newCustomerData, industry: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors font-medium text-slate-700 cursor-pointer"
                >
                  <option value="Logistik & Transportasi">Logistik & Transportasi</option>
                  <option value="Manufaktur & Pabrikasi">Manufaktur & Pabrikasi</option>
                  <option value="Barang Konsumsi / FMCG">Barang Konsumsi / FMCG</option>
                  <option value="Ritel & Perdagangan">Ritel & Perdagangan</option>
                  <option value="E-Commerce">E-Commerce</option>
                  <option value="Otomotif & Komponen">Otomotif & Komponen</option>
                  <option value="Pertanian & Perkebunan">Pertanian & Perkebunan</option>
                  <option value="Pertambangan & Energi">Pertambangan & Energi</option>
                  <option value="Konstruksi & Infrastruktur">Konstruksi & Infrastruktur</option>
                  <option value="Kesehatan & Farmasi">Kesehatan & Farmasi</option>
                  <option value="Jasa & Keuangan">Jasa & Keuangan</option>
                  <option value="General / Lainnya">General / Lainnya</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Contact Person</label>
                <input
                  type="text"
                  placeholder="Contoh: Budi (PIC)"
                  value={newCustomerData.contact_person}
                  onChange={e => setNewCustomerData({ ...newCustomerData, contact_person: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-colors font-medium text-slate-700"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-3 border-t border-slate-100 justify-end">
              <button
                type="button"
                onClick={() => setShowNewCustomerModal(false)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={loading || isDemoMode}
                title={isDemoMode ? "Mode Demo — tidak dapat menyimpan data sungguhan." : undefined}
                onClick={async () => {
                  if (isDemoMode) {
                    onShowToast('Mode Demo — tidak dapat menyimpan data sungguhan.', 'error');
                    return;
                  }
                  const id = newCustomerData.id.trim();
                  const name = toUpperCaseText(newCustomerData.name.trim());
                  const industry = newCustomerData.industry.trim();
                  const contact = newCustomerData.contact_person.trim();

                  if (!id) {
                    onShowToast('ID/Kode Customer wajib diisi.', 'error');
                    return;
                  }
                  if (!name) {
                    onShowToast('Nama Customer wajib diisi.', 'error');
                    return;
                  }

                  try {
                    setLoading(true);
                    const res = await fetch('/api/sheets/MASTER_CUSTOMER', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        id,
                        name,
                        industry: industry || 'General',
                        contact_person: contact || 'PIC',
                        status: 'ACTIVE'
                      })
                    });

                    const json = await res.json();
                    if (res.ok) {
                      const createdCustomer = json.data || json;
                      setCustomers(prev => [createdCustomer, ...prev]);
                      setTicketData(prev => ({ ...prev, customer: createdCustomer.name }));
                      setCustomerSearch(createdCustomer.name);
                      setShowNewCustomerModal(false);
                      onShowToast(`Customer baru "${createdCustomer.name}" berhasil dibuat dan otomatis terpilih!`, 'success');
                    } else {
                      onShowToast(json.message || 'Gagal membuat customer baru.', 'error');
                    }
                  } catch (err) {
                    onShowToast('Kesalahan koneksi saat membuat customer.', 'error');
                  } finally {
                    setLoading(false);
                  }
                }}
                className="px-5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-md transition-colors"
              >
                Simpan Customer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
