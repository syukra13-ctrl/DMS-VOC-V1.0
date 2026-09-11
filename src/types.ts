export interface User {
  username: string;
  full_name?: string;
  employee_id: string;
  role: string;
  branch: string;
  area: string;
  department: string;
  permissions: string[];
}

export interface VOCTicket {
  voc_number: string;
  branch: string;
  received_date: string;
  source: string;
  customer: string;
  customer_pic: string;
  driver_id: string;
  driver_name: string;
  priority: 'HIGH' | 'LOW';
  category: string;
  complaint_detail: string;
  attachment_url: string;
  attendance_doc_url?: string;
  minutes_doc_url?: string;
  operation_lead: string;
  status: 'DRAFT' | 'OPEN' | 'ON PROGRESS' | 'COMPLETE' | 'REVIEW' | 'DONE';
  created_at: string;
  updated_at: string;
  estimated_due_date: string;
  voc_type?: string;
  non_complaint_status_action?: string;
  pic_followup_role?: string;
  pic_followup?: string;
  pic_followup_notes?: string;
  internal_notes?: string;
  created_by?: string | null;
  created_by_name?: string | null;
  updated_by?: string | null;
  updated_by_name?: string | null;
  reviewer_name?: string | null;
  escalated?: boolean;
  escalation_level?: string;
  sent_reminders?: string;
  deleted_at?: string | Date | null;
  
  // Step 2 Fields
  assigned_coordinator: string;
  problem_id: string;
  smart_value: string;
  root_cause_category: string;
  investigation_notes: string;
  validation_result: string;
  validation_status: string;

  // Step 3 Fields
  corrective_action: string;
  preventive_action: string;
  solution: string;
  progress_notes: string;
  progress_status: string;
  progress_percent?: number;

  // Step 4 Fields
  response_date: string | null;
  completion_date: string | null;
  submitted_for_approval_date?: string | null;
  agreement_date: string | null;
  execution_date: string | null;
  review_date: string | null;
  review_notes?: string;
  reviewer?: string;
  closing_notes: string;
  rating: number | null;
  reviewer_rating?: number | null;
  feedback_comment: string;

  // Computed fields (from server)
  slaStatus?: string;
  responseSLAStatus?: string;
  responseSLARemainingHrs?: number | null;
  resolutionSLAStatus?: string;
  resolutionSLARemainingHrs?: number | null;
  healthScore?: number;
  responseSLALimitHours?: number;
  resolutionSLALimitHours?: number;
  resolutionDueDate?: string | null;
  overSlaDurationMs?: number | null;
  approvalTurnaroundHrs?: number | null;

  // Preloaded Detail Fields
  timeline?: any[];
  approvals?: any[];
  feedback?: any | null;
  slaConfig?: any;
}

export interface TimelineEntry {
  id: string;
  voc_number: string;
  timestamp: string;
  user: string;
  activity: string;
  comment: string;
}

export interface ApprovalRecord {
  id: string;
  voc_number: string;
  request_date: string;
  requested_by: string;
  approval_date: string;
  approved_by: string;
  decision: 'Approve' | 'Reject' | 'Return';
  comment: string;
}

export interface FeedbackRecord {
  id: string;
  voc_number: string;
  customer_pic: string;
  rating: number;
  comment: string;
  submitted_at: string;
  status: 'SUBMITTED';
}

export interface AuditLog {
  id: string;
  timestamp: string;
  username: string;
  action: string;
  detail: string;
  status: string;
  ip_address: string;
  user_agent: string;
}

export interface LoginLog {
  id: string;
  timestamp: string;
  username: string;
  role: string;
  ip_address: string;
  user_agent: string;
  status: string;
}
