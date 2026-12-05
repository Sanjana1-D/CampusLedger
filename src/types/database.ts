export type EnrollmentStatus = 'active' | 'on_leave' | 'graduated';
export type ClubCategory = 'engineering' | 'arts_media' | 'computing' | 'outdoors' | 'academic' | 'athletics';
export type ClubStatus = 'active' | 'inactive' | 'probation';
export type MembershipRole = 'president' | 'treasurer' | 'officer' | 'member';
export type PaymentStatus = 'paid' | 'partial' | 'pending' | 'waived';
export type EventType = 'workshop' | 'competition' | 'showcase' | 'meeting' | 'hackathon' | 'seminar';
export type EventStatus = 'scheduled' | 'completed' | 'cancelled';
export type AttendanceStatus = 'registered' | 'attended' | 'no_show' | 'cancelled';
export type EquipmentCategory = 'audio_visual' | 'robotics' | 'computing' | 'sports' | 'laboratory' | 'optics';
export type ConditionStatus = 'excellent' | 'good' | 'fair' | 'maintenance';
export type ReturnCondition = 'excellent' | 'good' | 'fair' | 'damaged';
export type CheckoutStatus = 'checked_out' | 'returned' | 'overdue' | 'lost';

export interface Student {
  student_id: number;
  student_code: string;
  full_name: string;
  email: string;
  major: string;
  grad_year: number;
  gpa: number;
  enrollment_status: EnrollmentStatus;
  created_at: string;
}

export interface Club {
  club_id: number;
  club_code: string;
  club_name: string;
  category: ClubCategory;
  annual_budget: number;
  membership_fee: number;
  advisor_name: string;
  founded_year: number;
  status: ClubStatus;
}

export interface ClubMembership {
  membership_id: number;
  student_id: number;
  club_id: number;
  role: MembershipRole;
  joined_date: string;
  fee_due: number;
  fee_paid: number;
  payment_status: PaymentStatus;
}

export interface CampusEvent {
  event_id: number;
  club_id: number;
  event_title: string;
  event_type: EventType;
  event_date: string;
  venue: string;
  max_capacity: number;
  allocated_budget: number;
  registration_fee: number;
  status: EventStatus;
}

export interface EventRegistration {
  registration_id: number;
  event_id: number;
  student_id: number;
  registered_at: string;
  attendance_status: AttendanceStatus;
  fee_paid: number;
}

export interface EquipmentItem {
  equipment_id: number;
  asset_tag: string;
  club_id: number;
  item_name: string;
  category: EquipmentCategory;
  unit_value: number;
  total_qty: number;
  available_qty: number;
  condition_status: ConditionStatus;
}

export interface EquipmentCheckout {
  checkout_id: number;
  equipment_id: number;
  student_id: number;
  event_id: number | null;
  qty_checked_out: number;
  checkout_date: string;
  due_date: string;
  returned_date: string | null;
  return_condition: ReturnCondition | null;
  checkout_status: CheckoutStatus;
}

export interface DatabaseState {
  students: Student[];
  clubs: Club[];
  club_memberships: ClubMembership[];
  events: CampusEvent[];
  event_registrations: EventRegistration[];
  equipment_inventory: EquipmentItem[];
  equipment_checkouts: EquipmentCheckout[];
  sequences: {
    students: number;
    clubs: number;
    club_memberships: number;
    events: number;
    event_registrations: number;
    equipment_inventory: number;
    equipment_checkouts: number;
  };
}

export interface ClubFeeBudgetReportRow {
  club_id: number;
  club_code: string;
  club_name: string;
  category: ClubCategory;
  club_status: ClubStatus;
  member_count: number;
  annual_budget: number;
  committed_event_budget: number;
  remaining_budget: number;
  total_fees_due: number;
  total_fees_collected: number;
  pending_fee_balance: number;
  collection_rate_pct: number;
}

export interface EquipmentOverdueReportRow {
  checkout_id: number;
  equipment_id: number;
  asset_tag: string;
  item_name: string;
  equipment_category: EquipmentCategory;
  owning_club: string;
  student_id: number;
  student_code: string;
  borrower_name: string;
  borrower_email: string;
  event_context: string;
  qty_checked_out: number;
  exposure_value: number;
  checkout_date: string;
  due_date: string;
  returned_date: string | null;
  return_condition: ReturnCondition | null;
  checkout_status: CheckoutStatus;
  days_overdue: number;
}

export interface StudentParticipationReportRow {
  student_id: number;
  student_code: string;
  full_name: string;
  email: string;
  major: string;
  grad_year: number;
  gpa: number;
  enrollment_status: EnrollmentStatus;
  clubs_joined: number;
  leadership_roles: number;
  events_registered: number;
  events_attended: number;
  unpaid_dues: number;
  active_unreturned_items: number;
  overdue_items: number;
  above_avg_gpa: boolean;
}

export interface AggregateMetricsSummary {
  clubs: {
    total_clubs: number;
    combined_annual_budget: number;
    avg_club_budget: number;
    min_membership_fee: number;
    max_membership_fee: number;
  };
  students: {
    total_students: number;
    avg_gpa: number;
    min_gpa: number;
    max_gpa: number;
  };
  equipment: {
    asset_lines: number;
    total_units: number;
    available_units: number;
    checked_out_units: number;
    total_inventory_value: number;
    avg_unit_value: number;
    min_unit_value: number;
    max_unit_value: number;
  };
  fees: {
    total_due: number;
    total_collected: number;
    total_pending: number;
    pending_memberships_count: number;
  };
}

export interface SqlQueryResult {
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  executionMs: number;
}
