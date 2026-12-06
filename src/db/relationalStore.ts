import fs from 'fs';
import path from 'path';
import type {
  AggregateMetricsSummary,
  AttendanceStatus,
  CampusEvent,
  CheckoutStatus,
  Club,
  ClubCategory,
  ClubFeeBudgetReportRow,
  ClubMembership,
  ClubStatus,
  ConditionStatus,
  DatabaseState,
  EnrollmentStatus,
  EquipmentCategory,
  EquipmentCheckout,
  EquipmentItem,
  EquipmentOverdueReportRow,
  EventRegistration,
  EventStatus,
  EventType,
  MembershipRole,
  PaymentStatus,
  ReturnCondition,
  Student,
  StudentParticipationReportRow,
} from '../types/database.ts';
import { createInitialSeedState } from './seedData.ts';

export class ConstraintError extends Error {
  status: number;
  constraint: string;
  constructor(message: string, constraint: string, status = 400) {
    super(message);
    this.name = 'ConstraintError';
    this.constraint = constraint;
    this.status = status;
  }
}

const ENROLLMENT_STATUSES: EnrollmentStatus[] = ['active', 'on_leave', 'graduated'];
const CLUB_CATEGORIES: ClubCategory[] = ['engineering', 'arts_media', 'computing', 'outdoors', 'academic', 'athletics'];
const CLUB_STATUSES: ClubStatus[] = ['active', 'inactive', 'probation'];
const MEMBERSHIP_ROLES: MembershipRole[] = ['president', 'treasurer', 'officer', 'member'];
const PAYMENT_STATUSES: PaymentStatus[] = ['paid', 'partial', 'pending', 'waived'];
const EVENT_TYPES: EventType[] = ['workshop', 'competition', 'showcase', 'meeting', 'hackathon', 'seminar'];
const EVENT_STATUSES: EventStatus[] = ['scheduled', 'completed', 'cancelled'];
const ATTENDANCE_STATUSES: AttendanceStatus[] = ['registered', 'attended', 'no_show', 'cancelled'];
const EQUIP_CATEGORIES: EquipmentCategory[] = ['audio_visual', 'robotics', 'computing', 'sports', 'laboratory', 'optics'];
const CONDITION_STATUSES: ConditionStatus[] = ['excellent', 'good', 'fair', 'maintenance'];
const RETURN_CONDITIONS: ReturnCondition[] = ['excellent', 'good', 'fair', 'damaged'];
const CHECKOUT_STATUSES: CheckoutStatus[] = ['checked_out', 'returned', 'overdue', 'lost'];

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'campus_ledger.json');

function ensureRequiredString(val: unknown, field: string): string {
  if (typeof val !== 'string' || val.trim().length === 0) {
    throw new ConstraintError(`NOT NULL constraint violation on column "${field}"`, `nn_${field}`, 400);
  }
  return val.trim();
}

function ensureNumber(val: unknown, field: string): number {
  const num = Number(val);
  if (val === '' || val === null || val === undefined || Number.isNaN(num)) {
    throw new ConstraintError(`NOT NULL / numeric constraint violation on column "${field}"`, `num_${field}`, 400);
  }
  return num;
}

function ensureEnum<T extends string>(val: unknown, allowed: readonly T[], field: string, constraintName: string): T {
  if (typeof val !== 'string' || !allowed.includes(val as T)) {
    throw new ConstraintError(
      `CHECK constraint violation (${constraintName}): "${field}" must be one of [${allowed.join(', ')}]`,
      constraintName,
      400
    );
  }
  return val as T;
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function daysBetween(startDate: string, endDate: string): number {
  const s = new Date(`${startDate}T00:00:00Z`).getTime();
  const e = new Date(`${endDate}T00:00:00Z`).getTime();
  return Math.floor((e - s) / 86_400_000);
}

export class RelationalStore {
  private state: DatabaseState;

  constructor() {
    this.state = this.loadState();
  }

  private loadState(): DatabaseState {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as DatabaseState;
        if (parsed && Array.isArray(parsed.students) && Array.isArray(parsed.clubs)) {
          return parsed;
        }
      }
    } catch (err) {
      console.error('Failed to read existing store, initializing fresh seed:', err);
    }
    const seed = createInitialSeedState();
    this.persistState(seed);
    return seed;
  }

  private persistState(nextState: DatabaseState = this.state): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmp = `${DB_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(nextState, null, 2), 'utf-8');
      fs.renameSync(tmp, DB_FILE);
    } catch (err) {
      console.error('Failed to persist relational store:', err);
    }
  }

  public resetToSeed(): DatabaseState {
    this.state = createInitialSeedState();
    this.persistState();
    return this.getSnapshot();
  }

  public getSnapshot(): DatabaseState {
    // Dynamically mark checked_out rows whose due_date < today as overdue for live consistency
    const today = todayIsoDate();
    const checkouts = this.state.equipment_checkouts.map((c) => {
      if (c.returned_date === null && c.checkout_status === 'checked_out' && c.due_date < today) {
        return { ...c, checkout_status: 'overdue' as CheckoutStatus };
      }
      return c;
    });
    return {
      ...this.state,
      equipment_checkouts: checkouts,
    };
  }

  // ==================== STUDENTS CRUD ====================
  public listStudents(): Student[] {
    return [...this.state.students].sort((a, b) => a.student_id - b.student_id);
  }

  public createStudent(input: Partial<Student>): Student {
    const student_code = ensureRequiredString(input.student_code, 'student_code').toUpperCase();
    const full_name = ensureRequiredString(input.full_name, 'full_name');
    const email = ensureRequiredString(input.email, 'email').toLowerCase();
    const major = ensureRequiredString(input.major, 'major');
    const grad_year = Math.trunc(ensureNumber(input.grad_year, 'grad_year'));
    const gpa = Number(ensureNumber(input.gpa ?? 3.0, 'gpa').toFixed(2));
    const enrollment_status = ensureEnum(
      input.enrollment_status ?? 'active',
      ENROLLMENT_STATUSES,
      'enrollment_status',
      'chk_students_status'
    );

    if (grad_year < 2024 || grad_year > 2034) {
      throw new ConstraintError(
        'CHECK constraint violation (chk_students_grad_year): grad_year must be between 2024 and 2034',
        'chk_students_grad_year'
      );
    }
    if (gpa < 0 || gpa > 4.0) {
      throw new ConstraintError(
        'CHECK constraint violation (chk_students_gpa): gpa must be between 0.00 and 4.00',
        'chk_students_gpa'
      );
    }
    if (this.state.students.some((s) => s.student_code.toLowerCase() === student_code.toLowerCase())) {
      throw new ConstraintError(
        `UNIQUE constraint violation: student_code "${student_code}" already exists`,
        'uq_students_code',
        409
      );
    }
    if (this.state.students.some((s) => s.email.toLowerCase() === email)) {
      throw new ConstraintError(
        `UNIQUE constraint violation: email "${email}" already exists`,
        'uq_students_email',
        409
      );
    }

    const nextId = ++this.state.sequences.students;
    const record: Student = {
      student_id: nextId,
      student_code,
      full_name,
      email,
      major,
      grad_year,
      gpa,
      enrollment_status,
      created_at: new Date().toISOString(),
    };
    this.state.students.push(record);
    this.persistState();
    return record;
  }

  public updateStudent(id: number, input: Partial<Student>): Student {
    const idx = this.state.students.findIndex((s) => s.student_id === id);
    if (idx === -1) throw new ConstraintError(`Student #${id} not found`, 'pk_students', 404);
    const current = this.state.students[idx];

    const student_code =
      input.student_code !== undefined ? ensureRequiredString(input.student_code, 'student_code').toUpperCase() : current.student_code;
    const full_name = input.full_name !== undefined ? ensureRequiredString(input.full_name, 'full_name') : current.full_name;
    const email = input.email !== undefined ? ensureRequiredString(input.email, 'email').toLowerCase() : current.email;
    const major = input.major !== undefined ? ensureRequiredString(input.major, 'major') : current.major;
    const grad_year = input.grad_year !== undefined ? Math.trunc(ensureNumber(input.grad_year, 'grad_year')) : current.grad_year;
    const gpa = input.gpa !== undefined ? Number(ensureNumber(input.gpa, 'gpa').toFixed(2)) : current.gpa;
    const enrollment_status =
      input.enrollment_status !== undefined
        ? ensureEnum(input.enrollment_status, ENROLLMENT_STATUSES, 'enrollment_status', 'chk_students_status')
        : current.enrollment_status;

    if (grad_year < 2024 || grad_year > 2034) {
      throw new ConstraintError('CHECK constraint violation (chk_students_grad_year): grad_year must be between 2024 and 2034', 'chk_students_grad_year');
    }
    if (gpa < 0 || gpa > 4.0) {
      throw new ConstraintError('CHECK constraint violation (chk_students_gpa): gpa must be between 0.00 and 4.00', 'chk_students_gpa');
    }
    if (this.state.students.some((s) => s.student_id !== id && s.student_code.toLowerCase() === student_code.toLowerCase())) {
      throw new ConstraintError(`UNIQUE constraint violation: student_code "${student_code}" already exists`, 'uq_students_code', 409);
    }
    if (this.state.students.some((s) => s.student_id !== id && s.email.toLowerCase() === email)) {
      throw new ConstraintError(`UNIQUE constraint violation: email "${email}" already exists`, 'uq_students_email', 409);
    }

    const updated: Student = { ...current, student_code, full_name, email, major, grad_year, gpa, enrollment_status };
    this.state.students[idx] = updated;
    this.persistState();
    return updated;
  }

  public deleteStudent(id: number): void {
    const exists = this.state.students.some((s) => s.student_id === id);
    if (!exists) throw new ConstraintError(`Student #${id} not found`, 'pk_students', 404);

    // FK ON DELETE RESTRICT check on equipment_checkouts
    const hasCheckouts = this.state.equipment_checkouts.some((c) => c.student_id === id);
    if (hasCheckouts) {
      throw new ConstraintError(
        'FOREIGN KEY violation (equipment_checkouts_student_id_fkey): Cannot delete student with equipment checkout history',
        'fk_checkouts_student',
        409
      );
    }

    // FK ON DELETE CASCADE for memberships and registrations
    this.state.club_memberships = this.state.club_memberships.filter((m) => m.student_id !== id);
    this.state.event_registrations = this.state.event_registrations.filter((r) => r.student_id !== id);
    this.state.students = this.state.students.filter((s) => s.student_id !== id);
    this.persistState();
  }

  // ==================== CLUBS CRUD ====================
  public listClubs(): Club[] {
    return [...this.state.clubs].sort((a, b) => a.club_id - b.club_id);
  }

  public createClub(input: Partial<Club>): Club {
    const club_code = ensureRequiredString(input.club_code, 'club_code').toUpperCase();
    const club_name = ensureRequiredString(input.club_name, 'club_name');
    const category = ensureEnum(input.category, CLUB_CATEGORIES, 'category', 'chk_clubs_category');
    const annual_budget = Number(ensureNumber(input.annual_budget ?? 0, 'annual_budget').toFixed(2));
    const membership_fee = Number(ensureNumber(input.membership_fee ?? 0, 'membership_fee').toFixed(2));
    const advisor_name = ensureRequiredString(input.advisor_name, 'advisor_name');
    const founded_year = Math.trunc(ensureNumber(input.founded_year ?? 2020, 'founded_year'));
    const status = ensureEnum(input.status ?? 'active', CLUB_STATUSES, 'status', 'chk_clubs_status');

    if (annual_budget < 0) throw new ConstraintError('CHECK constraint violation (chk_clubs_budget): annual_budget >= 0', 'chk_clubs_budget');
    if (membership_fee < 0) throw new ConstraintError('CHECK constraint violation (chk_clubs_fee): membership_fee >= 0', 'chk_clubs_fee');
    if (founded_year < 1900 || founded_year > 2030) {
      throw new ConstraintError('CHECK constraint violation (chk_clubs_founded): founded_year must be 1900..2030', 'chk_clubs_founded');
    }
    if (this.state.clubs.some((c) => c.club_code.toLowerCase() === club_code.toLowerCase())) {
      throw new ConstraintError(`UNIQUE constraint violation: club_code "${club_code}" already exists`, 'uq_clubs_code', 409);
    }
    if (this.state.clubs.some((c) => c.club_name.toLowerCase() === club_name.toLowerCase())) {
      throw new ConstraintError(`UNIQUE constraint violation: club_name "${club_name}" already exists`, 'uq_clubs_name', 409);
    }

    const nextId = ++this.state.sequences.clubs;
    const record: Club = {
      club_id: nextId,
      club_code,
      club_name,
      category,
      annual_budget,
      membership_fee,
      advisor_name,
      founded_year,
      status,
    };
    this.state.clubs.push(record);
    this.persistState();
    return record;
  }

  public updateClub(id: number, input: Partial<Club>): Club {
    const idx = this.state.clubs.findIndex((c) => c.club_id === id);
    if (idx === -1) throw new ConstraintError(`Club #${id} not found`, 'pk_clubs', 404);
    const current = this.state.clubs[idx];

    const club_code = input.club_code !== undefined ? ensureRequiredString(input.club_code, 'club_code').toUpperCase() : current.club_code;
    const club_name = input.club_name !== undefined ? ensureRequiredString(input.club_name, 'club_name') : current.club_name;
    const category =
      input.category !== undefined ? ensureEnum(input.category, CLUB_CATEGORIES, 'category', 'chk_clubs_category') : current.category;
    const annual_budget =
      input.annual_budget !== undefined ? Number(ensureNumber(input.annual_budget, 'annual_budget').toFixed(2)) : current.annual_budget;
    const membership_fee =
      input.membership_fee !== undefined ? Number(ensureNumber(input.membership_fee, 'membership_fee').toFixed(2)) : current.membership_fee;
    const advisor_name = input.advisor_name !== undefined ? ensureRequiredString(input.advisor_name, 'advisor_name') : current.advisor_name;
    const founded_year =
      input.founded_year !== undefined ? Math.trunc(ensureNumber(input.founded_year, 'founded_year')) : current.founded_year;
    const status = input.status !== undefined ? ensureEnum(input.status, CLUB_STATUSES, 'status', 'chk_clubs_status') : current.status;

    if (annual_budget < 0) throw new ConstraintError('CHECK constraint violation (chk_clubs_budget): annual_budget >= 0', 'chk_clubs_budget');
    if (membership_fee < 0) throw new ConstraintError('CHECK constraint violation (chk_clubs_fee): membership_fee >= 0', 'chk_clubs_fee');
    if (founded_year < 1900 || founded_year > 2030) {
      throw new ConstraintError('CHECK constraint violation (chk_clubs_founded): founded_year must be 1900..2030', 'chk_clubs_founded');
    }
    if (this.state.clubs.some((c) => c.club_id !== id && c.club_code.toLowerCase() === club_code.toLowerCase())) {
      throw new ConstraintError(`UNIQUE constraint violation: club_code "${club_code}" already exists`, 'uq_clubs_code', 409);
    }
    if (this.state.clubs.some((c) => c.club_id !== id && c.club_name.toLowerCase() === club_name.toLowerCase())) {
      throw new ConstraintError(`UNIQUE constraint violation: club_name "${club_name}" already exists`, 'uq_clubs_name', 409);
    }

    const updated: Club = { ...current, club_code, club_name, category, annual_budget, membership_fee, advisor_name, founded_year, status };
    this.state.clubs[idx] = updated;
    this.persistState();
    return updated;
  }

  public deleteClub(id: number): void {
    const exists = this.state.clubs.some((c) => c.club_id === id);
    if (!exists) throw new ConstraintError(`Club #${id} not found`, 'pk_clubs', 404);

    // FK ON DELETE RESTRICT on equipment_inventory
    if (this.state.equipment_inventory.some((e) => e.club_id === id)) {
      throw new ConstraintError(
        'FOREIGN KEY violation (equipment_inventory_club_id_fkey): Cannot delete club while equipment assets remain assigned',
        'fk_equipment_club',
        409
      );
    }

    // Cascade memberships and events (and their registrations + set null on checkouts.event_id)
    const clubEventIds = new Set(this.state.events.filter((e) => e.club_id === id).map((e) => e.event_id));
    this.state.equipment_checkouts = this.state.equipment_checkouts.map((c) =>
      c.event_id && clubEventIds.has(c.event_id) ? { ...c, event_id: null } : c
    );
    this.state.event_registrations = this.state.event_registrations.filter((r) => !clubEventIds.has(r.event_id));
    this.state.events = this.state.events.filter((e) => e.club_id !== id);
    this.state.club_memberships = this.state.club_memberships.filter((m) => m.club_id !== id);
    this.state.clubs = this.state.clubs.filter((c) => c.club_id !== id);
    this.persistState();
  }

  // ==================== CLUB MEMBERSHIPS CRUD ====================
  public createMembership(input: Partial<ClubMembership>): ClubMembership {
    const student_id = Math.trunc(ensureNumber(input.student_id, 'student_id'));
    const club_id = Math.trunc(ensureNumber(input.club_id, 'club_id'));
    const club = this.state.clubs.find((c) => c.club_id === club_id);
    if (!club) throw new ConstraintError(`FOREIGN KEY violation: club_id ${club_id} does not exist`, 'fk_memberships_club');
    if (!this.state.students.some((s) => s.student_id === student_id)) {
      throw new ConstraintError(`FOREIGN KEY violation: student_id ${student_id} does not exist`, 'fk_memberships_student');
    }
    if (this.state.club_memberships.some((m) => m.student_id === student_id && m.club_id === club_id)) {
      throw new ConstraintError(
        `UNIQUE constraint violation (uq_student_club): Student #${student_id} is already a member of Club #${club_id}`,
        'uq_student_club',
        409
      );
    }

    const role = ensureEnum(input.role ?? 'member', MEMBERSHIP_ROLES, 'role', 'chk_memberships_role');
    const joined_date = input.joined_date ? ensureRequiredString(input.joined_date, 'joined_date') : todayIsoDate();
    const fee_due = Number(ensureNumber(input.fee_due ?? club.membership_fee, 'fee_due').toFixed(2));
    const fee_paid = Number(ensureNumber(input.fee_paid ?? 0, 'fee_paid').toFixed(2));

    if (fee_due < 0 || fee_paid < 0) {
      throw new ConstraintError('CHECK constraint violation: fee_due and fee_paid must be >= 0', 'chk_memberships_fee_paid');
    }
    if (fee_paid > fee_due) {
      throw new ConstraintError('CHECK constraint violation (chk_memberships_paid_lte_due): fee_paid cannot exceed fee_due', 'chk_memberships_paid_lte_due');
    }

    let payment_status: PaymentStatus;
    if (input.payment_status) {
      payment_status = ensureEnum(input.payment_status, PAYMENT_STATUSES, 'payment_status', 'chk_memberships_payment_status');
    } else {
      payment_status = fee_due === 0 || fee_paid >= fee_due ? 'paid' : fee_paid > 0 ? 'partial' : 'pending';
    }

    const nextId = ++this.state.sequences.club_memberships;
    const record: ClubMembership = {
      membership_id: nextId,
      student_id,
      club_id,
      role,
      joined_date,
      fee_due,
      fee_paid,
      payment_status,
    };
    this.state.club_memberships.push(record);
    this.persistState();
    return record;
  }

  public updateMembership(id: number, input: Partial<ClubMembership>): ClubMembership {
    const idx = this.state.club_memberships.findIndex((m) => m.membership_id === id);
    if (idx === -1) throw new ConstraintError(`Membership #${id} not found`, 'pk_club_memberships', 404);
    const current = this.state.club_memberships[idx];

    const role = input.role !== undefined ? ensureEnum(input.role, MEMBERSHIP_ROLES, 'role', 'chk_memberships_role') : current.role;
    const fee_due = input.fee_due !== undefined ? Number(ensureNumber(input.fee_due, 'fee_due').toFixed(2)) : current.fee_due;
    const fee_paid = input.fee_paid !== undefined ? Number(ensureNumber(input.fee_paid, 'fee_paid').toFixed(2)) : current.fee_paid;
    const joined_date = input.joined_date !== undefined ? ensureRequiredString(input.joined_date, 'joined_date') : current.joined_date;

    if (fee_due < 0 || fee_paid < 0) {
      throw new ConstraintError('CHECK constraint violation: fee_due and fee_paid must be >= 0', 'chk_memberships_fee_paid');
    }
    if (fee_paid > fee_due) {
      throw new ConstraintError('CHECK constraint violation (chk_memberships_paid_lte_due): fee_paid cannot exceed fee_due', 'chk_memberships_paid_lte_due');
    }

    let payment_status: PaymentStatus;
    if (input.payment_status !== undefined) {
      payment_status = ensureEnum(input.payment_status, PAYMENT_STATUSES, 'payment_status', 'chk_memberships_payment_status');
    } else {
      payment_status = current.payment_status === 'waived' ? 'waived' : fee_paid >= fee_due ? 'paid' : fee_paid > 0 ? 'partial' : 'pending';
    }

    const updated: ClubMembership = { ...current, role, joined_date, fee_due, fee_paid, payment_status };
    this.state.club_memberships[idx] = updated;
    this.persistState();
    return updated;
  }

  public deleteMembership(id: number): void {
    if (!this.state.club_memberships.some((m) => m.membership_id === id)) {
      throw new ConstraintError(`Membership #${id} not found`, 'pk_club_memberships', 404);
    }
    this.state.club_memberships = this.state.club_memberships.filter((m) => m.membership_id !== id);
    this.persistState();
  }

  // ==================== EVENTS CRUD ====================
  public createEvent(input: Partial<CampusEvent>): CampusEvent {
    const club_id = Math.trunc(ensureNumber(input.club_id, 'club_id'));
    if (!this.state.clubs.some((c) => c.club_id === club_id)) {
      throw new ConstraintError(`FOREIGN KEY violation: club_id ${club_id} does not exist`, 'fk_events_club');
    }
    const event_title = ensureRequiredString(input.event_title, 'event_title');
    const event_type = ensureEnum(input.event_type, EVENT_TYPES, 'event_type', 'chk_events_type');
    const event_date = ensureRequiredString(input.event_date, 'event_date');
    const venue = ensureRequiredString(input.venue, 'venue');
    const max_capacity = Math.trunc(ensureNumber(input.max_capacity, 'max_capacity'));
    const allocated_budget = Number(ensureNumber(input.allocated_budget ?? 0, 'allocated_budget').toFixed(2));
    const registration_fee = Number(ensureNumber(input.registration_fee ?? 0, 'registration_fee').toFixed(2));
    const status = ensureEnum(input.status ?? 'scheduled', EVENT_STATUSES, 'status', 'chk_events_status');

    if (max_capacity <= 0) throw new ConstraintError('CHECK constraint violation (chk_events_capacity): max_capacity > 0', 'chk_events_capacity');
    if (allocated_budget < 0) throw new ConstraintError('CHECK constraint violation (chk_events_budget): allocated_budget >= 0', 'chk_events_budget');
    if (registration_fee < 0) throw new ConstraintError('CHECK constraint violation (chk_events_reg_fee): registration_fee >= 0', 'chk_events_reg_fee');

    if (
      this.state.events.some(
        (e) => e.club_id === club_id && e.event_title.toLowerCase() === event_title.toLowerCase() && e.event_date === event_date
      )
    ) {
      throw new ConstraintError(
        `UNIQUE constraint violation (uq_club_event_date): "${event_title}" on ${event_date} already exists for this club`,
        'uq_club_event_date',
        409
      );
    }

    const nextId = ++this.state.sequences.events;
    const record: CampusEvent = {
      event_id: nextId,
      club_id,
      event_title,
      event_type,
      event_date,
      venue,
      max_capacity,
      allocated_budget,
      registration_fee,
      status,
    };
    this.state.events.push(record);
    this.persistState();
    return record;
  }

  public updateEvent(id: number, input: Partial<CampusEvent>): CampusEvent {
    const idx = this.state.events.findIndex((e) => e.event_id === id);
    if (idx === -1) throw new ConstraintError(`Event #${id} not found`, 'pk_events', 404);
    const current = this.state.events[idx];

    const club_id = input.club_id !== undefined ? Math.trunc(ensureNumber(input.club_id, 'club_id')) : current.club_id;
    if (!this.state.clubs.some((c) => c.club_id === club_id)) {
      throw new ConstraintError(`FOREIGN KEY violation: club_id ${club_id} does not exist`, 'fk_events_club');
    }
    const event_title = input.event_title !== undefined ? ensureRequiredString(input.event_title, 'event_title') : current.event_title;
    const event_type = input.event_type !== undefined ? ensureEnum(input.event_type, EVENT_TYPES, 'event_type', 'chk_events_type') : current.event_type;
    const event_date = input.event_date !== undefined ? ensureRequiredString(input.event_date, 'event_date') : current.event_date;
    const venue = input.venue !== undefined ? ensureRequiredString(input.venue, 'venue') : current.venue;
    const max_capacity = input.max_capacity !== undefined ? Math.trunc(ensureNumber(input.max_capacity, 'max_capacity')) : current.max_capacity;
    const allocated_budget =
      input.allocated_budget !== undefined ? Number(ensureNumber(input.allocated_budget, 'allocated_budget').toFixed(2)) : current.allocated_budget;
    const registration_fee =
      input.registration_fee !== undefined ? Number(ensureNumber(input.registration_fee, 'registration_fee').toFixed(2)) : current.registration_fee;
    const status = input.status !== undefined ? ensureEnum(input.status, EVENT_STATUSES, 'status', 'chk_events_status') : current.status;

    if (max_capacity <= 0) throw new ConstraintError('CHECK constraint violation (chk_events_capacity): max_capacity > 0', 'chk_events_capacity');
    if (allocated_budget < 0) throw new ConstraintError('CHECK constraint violation (chk_events_budget): allocated_budget >= 0', 'chk_events_budget');
    if (registration_fee < 0) throw new ConstraintError('CHECK constraint violation (chk_events_reg_fee): registration_fee >= 0', 'chk_events_reg_fee');
    if (
      this.state.events.some(
        (e) =>
          e.event_id !== id &&
          e.club_id === club_id &&
          e.event_title.toLowerCase() === event_title.toLowerCase() &&
          e.event_date === event_date
      )
    ) {
      throw new ConstraintError('UNIQUE constraint violation (uq_club_event_date)', 'uq_club_event_date', 409);
    }

    const updated: CampusEvent = {
      ...current,
      club_id,
      event_title,
      event_type,
      event_date,
      venue,
      max_capacity,
      allocated_budget,
      registration_fee,
      status,
    };
    this.state.events[idx] = updated;
    this.persistState();
    return updated;
  }

  public deleteEvent(id: number): void {
    if (!this.state.events.some((e) => e.event_id === id)) {
      throw new ConstraintError(`Event #${id} not found`, 'pk_events', 404);
    }
    this.state.equipment_checkouts = this.state.equipment_checkouts.map((c) => (c.event_id === id ? { ...c, event_id: null } : c));
    this.state.event_registrations = this.state.event_registrations.filter((r) => r.event_id !== id);
    this.state.events = this.state.events.filter((e) => e.event_id !== id);
    this.persistState();
  }

  // ==================== EVENT REGISTRATIONS CRUD ====================
  public createRegistration(input: Partial<EventRegistration>): EventRegistration {
    const event_id = Math.trunc(ensureNumber(input.event_id, 'event_id'));
    const student_id = Math.trunc(ensureNumber(input.student_id, 'student_id'));
    const evt = this.state.events.find((e) => e.event_id === event_id);
    if (!evt) throw new ConstraintError(`FOREIGN KEY violation: event_id ${event_id} does not exist`, 'fk_reg_event');
    if (!this.state.students.some((s) => s.student_id === student_id)) {
      throw new ConstraintError(`FOREIGN KEY violation: student_id ${student_id} does not exist`, 'fk_reg_student');
    }
    if (this.state.event_registrations.some((r) => r.event_id === event_id && r.student_id === student_id)) {
      throw new ConstraintError(
        `UNIQUE constraint violation (uq_event_student): Student #${student_id} is already registered for Event #${event_id}`,
        'uq_event_student',
        409
      );
    }

    const activeCount = this.state.event_registrations.filter((r) => r.event_id === event_id && r.attendance_status !== 'cancelled').length;
    if (activeCount >= evt.max_capacity) {
      throw new ConstraintError(`Event capacity reached (${evt.max_capacity} max)`, 'chk_event_capacity_limit', 409);
    }

    const attendance_status = ensureEnum(
      input.attendance_status ?? 'registered',
      ATTENDANCE_STATUSES,
      'attendance_status',
      'chk_reg_attendance'
    );
    const fee_paid = Number(ensureNumber(input.fee_paid ?? evt.registration_fee, 'fee_paid').toFixed(2));
    if (fee_paid < 0) throw new ConstraintError('CHECK constraint violation (chk_reg_fee_paid): fee_paid >= 0', 'chk_reg_fee_paid');

    const nextId = ++this.state.sequences.event_registrations;
    const record: EventRegistration = {
      registration_id: nextId,
      event_id,
      student_id,
      registered_at: new Date().toISOString(),
      attendance_status,
      fee_paid,
    };
    this.state.event_registrations.push(record);
    this.persistState();
    return record;
  }

  public updateRegistration(id: number, input: Partial<EventRegistration>): EventRegistration {
    const idx = this.state.event_registrations.findIndex((r) => r.registration_id === id);
    if (idx === -1) throw new ConstraintError(`Registration #${id} not found`, 'pk_event_registrations', 404);
    const current = this.state.event_registrations[idx];

    const attendance_status =
      input.attendance_status !== undefined
        ? ensureEnum(input.attendance_status, ATTENDANCE_STATUSES, 'attendance_status', 'chk_reg_attendance')
        : current.attendance_status;
    const fee_paid = input.fee_paid !== undefined ? Number(ensureNumber(input.fee_paid, 'fee_paid').toFixed(2)) : current.fee_paid;
    if (fee_paid < 0) throw new ConstraintError('CHECK constraint violation (chk_reg_fee_paid): fee_paid >= 0', 'chk_reg_fee_paid');

    const updated: EventRegistration = { ...current, attendance_status, fee_paid };
    this.state.event_registrations[idx] = updated;
    this.persistState();
    return updated;
  }

  public deleteRegistration(id: number): void {
    if (!this.state.event_registrations.some((r) => r.registration_id === id)) {
      throw new ConstraintError(`Registration #${id} not found`, 'pk_event_registrations', 404);
    }
    this.state.event_registrations = this.state.event_registrations.filter((r) => r.registration_id !== id);
    this.persistState();
  }

  // ==================== EQUIPMENT INVENTORY CRUD ====================
  public createEquipment(input: Partial<EquipmentItem>): EquipmentItem {
    const asset_tag = ensureRequiredString(input.asset_tag, 'asset_tag').toUpperCase();
    const club_id = Math.trunc(ensureNumber(input.club_id, 'club_id'));
    if (!this.state.clubs.some((c) => c.club_id === club_id)) {
      throw new ConstraintError(`FOREIGN KEY violation: club_id ${club_id} does not exist`, 'fk_equip_club');
    }
    if (this.state.equipment_inventory.some((e) => e.asset_tag.toLowerCase() === asset_tag.toLowerCase())) {
      throw new ConstraintError(`UNIQUE constraint violation: asset_tag "${asset_tag}" already exists`, 'uq_equip_asset_tag', 409);
    }

    const item_name = ensureRequiredString(input.item_name, 'item_name');
    const category = ensureEnum(input.category, EQUIP_CATEGORIES, 'category', 'chk_equip_category');
    const unit_value = Number(ensureNumber(input.unit_value, 'unit_value').toFixed(2));
    const total_qty = Math.trunc(ensureNumber(input.total_qty, 'total_qty'));
    const available_qty = Math.trunc(ensureNumber(input.available_qty ?? total_qty, 'available_qty'));
    const condition_status = ensureEnum(input.condition_status ?? 'good', CONDITION_STATUSES, 'condition_status', 'chk_equip_condition');

    if (unit_value < 0) throw new ConstraintError('CHECK constraint violation (chk_equip_value): unit_value >= 0', 'chk_equip_value');
    if (total_qty < 0) throw new ConstraintError('CHECK constraint violation (chk_equip_total_qty): total_qty >= 0', 'chk_equip_total_qty');
    if (available_qty < 0 || available_qty > total_qty) {
      throw new ConstraintError(
        'CHECK constraint violation (chk_equip_avail_qty): available_qty must be between 0 and total_qty',
        'chk_equip_avail_qty'
      );
    }

    const nextId = ++this.state.sequences.equipment_inventory;
    const record: EquipmentItem = {
      equipment_id: nextId,
      asset_tag,
      club_id,
      item_name,
      category,
      unit_value,
      total_qty,
      available_qty,
      condition_status,
    };
    this.state.equipment_inventory.push(record);
    this.persistState();
    return record;
  }

  public updateEquipment(id: number, input: Partial<EquipmentItem>): EquipmentItem {
    const idx = this.state.equipment_inventory.findIndex((e) => e.equipment_id === id);
    if (idx === -1) throw new ConstraintError(`Equipment #${id} not found`, 'pk_equipment_inventory', 404);
    const current = this.state.equipment_inventory[idx];

    const asset_tag = input.asset_tag !== undefined ? ensureRequiredString(input.asset_tag, 'asset_tag').toUpperCase() : current.asset_tag;
    const club_id = input.club_id !== undefined ? Math.trunc(ensureNumber(input.club_id, 'club_id')) : current.club_id;
    if (!this.state.clubs.some((c) => c.club_id === club_id)) {
      throw new ConstraintError(`FOREIGN KEY violation: club_id ${club_id} does not exist`, 'fk_equip_club');
    }
    if (this.state.equipment_inventory.some((e) => e.equipment_id !== id && e.asset_tag.toLowerCase() === asset_tag.toLowerCase())) {
      throw new ConstraintError(`UNIQUE constraint violation: asset_tag "${asset_tag}" already exists`, 'uq_equip_asset_tag', 409);
    }

    const item_name = input.item_name !== undefined ? ensureRequiredString(input.item_name, 'item_name') : current.item_name;
    const category =
      input.category !== undefined ? ensureEnum(input.category, EQUIP_CATEGORIES, 'category', 'chk_equip_category') : current.category;
    const unit_value =
      input.unit_value !== undefined ? Number(ensureNumber(input.unit_value, 'unit_value').toFixed(2)) : current.unit_value;
    const total_qty = input.total_qty !== undefined ? Math.trunc(ensureNumber(input.total_qty, 'total_qty')) : current.total_qty;
    const available_qty =
      input.available_qty !== undefined ? Math.trunc(ensureNumber(input.available_qty, 'available_qty')) : current.available_qty;
    const condition_status =
      input.condition_status !== undefined
        ? ensureEnum(input.condition_status, CONDITION_STATUSES, 'condition_status', 'chk_equip_condition')
        : current.condition_status;

    if (unit_value < 0) throw new ConstraintError('CHECK constraint violation (chk_equip_value): unit_value >= 0', 'chk_equip_value');
    if (total_qty < 0) throw new ConstraintError('CHECK constraint violation (chk_equip_total_qty): total_qty >= 0', 'chk_equip_total_qty');
    if (available_qty < 0 || available_qty > total_qty) {
      throw new ConstraintError(
        'CHECK constraint violation (chk_equip_avail_qty): available_qty must be between 0 and total_qty',
        'chk_equip_avail_qty'
      );
    }

    const updated: EquipmentItem = {
      ...current,
      asset_tag,
      club_id,
      item_name,
      category,
      unit_value,
      total_qty,
      available_qty,
      condition_status,
    };
    this.state.equipment_inventory[idx] = updated;
    this.persistState();
    return updated;
  }

  public deleteEquipment(id: number): void {
    if (!this.state.equipment_inventory.some((e) => e.equipment_id === id)) {
      throw new ConstraintError(`Equipment #${id} not found`, 'pk_equipment_inventory', 404);
    }
    if (this.state.equipment_checkouts.some((c) => c.equipment_id === id)) {
      throw new ConstraintError(
        'FOREIGN KEY violation (equipment_checkouts_equipment_id_fkey): Cannot delete equipment with checkout records',
        'fk_checkouts_equipment',
        409
      );
    }
    this.state.equipment_inventory = this.state.equipment_inventory.filter((e) => e.equipment_id !== id);
    this.persistState();
  }

  // ==================== EQUIPMENT CHECKOUTS CRUD ====================
  public createCheckout(input: Partial<EquipmentCheckout>): EquipmentCheckout {
    const equipment_id = Math.trunc(ensureNumber(input.equipment_id, 'equipment_id'));
    const student_id = Math.trunc(ensureNumber(input.student_id, 'student_id'));
    const event_id = input.event_id ? Math.trunc(ensureNumber(input.event_id, 'event_id')) : null;

    const eqIdx = this.state.equipment_inventory.findIndex((e) => e.equipment_id === equipment_id);
    if (eqIdx === -1) throw new ConstraintError(`FOREIGN KEY violation: equipment_id ${equipment_id} does not exist`, 'fk_checkouts_equipment');
    if (!this.state.students.some((s) => s.student_id === student_id)) {
      throw new ConstraintError(`FOREIGN KEY violation: student_id ${student_id} does not exist`, 'fk_checkouts_student');
    }
    if (event_id !== null && !this.state.events.some((ev) => ev.event_id === event_id)) {
      throw new ConstraintError(`FOREIGN KEY violation: event_id ${event_id} does not exist`, 'fk_checkouts_event');
    }

    const qty_checked_out = Math.trunc(ensureNumber(input.qty_checked_out ?? 1, 'qty_checked_out'));
    if (qty_checked_out <= 0) {
      throw new ConstraintError('CHECK constraint violation (chk_checkout_qty): qty_checked_out must be > 0', 'chk_checkout_qty');
    }

    const equip = this.state.equipment_inventory[eqIdx];
    if (equip.available_qty < qty_checked_out) {
      throw new ConstraintError(
        `CHECK constraint violation (chk_equip_avail_qty): Only ${equip.available_qty} unit(s) of "${equip.item_name}" available`,
        'chk_equip_avail_qty',
        409
      );
    }

    const checkout_date = input.checkout_date ? ensureRequiredString(input.checkout_date, 'checkout_date') : todayIsoDate();
    const due_date = ensureRequiredString(input.due_date, 'due_date');
    if (due_date < checkout_date) {
      throw new ConstraintError('CHECK constraint violation (chk_checkout_due_after_out): due_date must be >= checkout_date', 'chk_checkout_due_after_out');
    }

    const today = todayIsoDate();
    const checkout_status: CheckoutStatus = input.checkout_status
      ? ensureEnum(input.checkout_status, CHECKOUT_STATUSES, 'checkout_status', 'chk_checkout_status')
      : due_date < today
        ? 'overdue'
        : 'checked_out';

    // Atomically decrement available_qty when active
    if (checkout_status !== 'returned') {
      this.state.equipment_inventory[eqIdx] = {
        ...equip,
        available_qty: equip.available_qty - qty_checked_out,
      };
    }

    const nextId = ++this.state.sequences.equipment_checkouts;
    const record: EquipmentCheckout = {
      checkout_id: nextId,
      equipment_id,
      student_id,
      event_id,
      qty_checked_out,
      checkout_date,
      due_date,
      returned_date: null,
      return_condition: null,
      checkout_status,
    };
    this.state.equipment_checkouts.push(record);
    this.persistState();
    return record;
  }

  public updateCheckout(id: number, input: Partial<EquipmentCheckout>): EquipmentCheckout {
    const idx = this.state.equipment_checkouts.findIndex((c) => c.checkout_id === id);
    if (idx === -1) throw new ConstraintError(`Checkout #${id} not found`, 'pk_equipment_checkouts', 404);
    const current = this.state.equipment_checkouts[idx];
    const eqIdx = this.state.equipment_inventory.findIndex((e) => e.equipment_id === current.equipment_id);
    if (eqIdx === -1) throw new ConstraintError('Referenced equipment missing', 'fk_checkouts_equipment', 500);
    const equip = this.state.equipment_inventory[eqIdx];

    const checkout_date = input.checkout_date !== undefined ? ensureRequiredString(input.checkout_date, 'checkout_date') : current.checkout_date;
    const due_date = input.due_date !== undefined ? ensureRequiredString(input.due_date, 'due_date') : current.due_date;
    if (due_date < checkout_date) {
      throw new ConstraintError('CHECK constraint violation (chk_checkout_due_after_out): due_date must be >= checkout_date', 'chk_checkout_due_after_out');
    }

    const returned_date = input.returned_date !== undefined ? input.returned_date : current.returned_date;
    if (returned_date !== null && returned_date < checkout_date) {
      throw new ConstraintError(
        'CHECK constraint violation (chk_checkout_return_after_out): returned_date cannot precede checkout_date',
        'chk_checkout_return_after_out'
      );
    }

    const return_condition =
      input.return_condition !== undefined
        ? input.return_condition === null
          ? null
          : ensureEnum(input.return_condition, RETURN_CONDITIONS, 'return_condition', 'chk_checkout_return_cond')
        : current.return_condition;

    const checkout_status =
      input.checkout_status !== undefined
        ? ensureEnum(input.checkout_status, CHECKOUT_STATUSES, 'checkout_status', 'chk_checkout_status')
        : returned_date !== null
          ? 'returned'
          : current.checkout_status;

    // Handle inventory replenishment on transition from unreturned -> returned
    const wasUnreturned = current.checkout_status !== 'returned' && current.checkout_status !== 'lost';
    const isNowReturned = checkout_status === 'returned';

    if (wasUnreturned && isNowReturned) {
      const restoreQty = return_condition === 'damaged' ? 0 : current.qty_checked_out;
      const nextAvail = Math.min(equip.total_qty, equip.available_qty + restoreQty);
      this.state.equipment_inventory[eqIdx] = {
        ...equip,
        available_qty: nextAvail,
        condition_status: return_condition === 'damaged' ? 'maintenance' : equip.condition_status,
      };
    }

    const updated: EquipmentCheckout = {
      ...current,
      checkout_date,
      due_date,
      returned_date: isNowReturned ? returned_date ?? todayIsoDate() : returned_date,
      return_condition,
      checkout_status,
    };
    this.state.equipment_checkouts[idx] = updated;
    this.persistState();
    return updated;
  }

  public deleteCheckout(id: number): void {
    const idx = this.state.equipment_checkouts.findIndex((c) => c.checkout_id === id);
    if (idx === -1) throw new ConstraintError(`Checkout #${id} not found`, 'pk_equipment_checkouts', 404);
    const current = this.state.equipment_checkouts[idx];
    if (current.checkout_status !== 'returned' && current.checkout_status !== 'lost') {
      const eqIdx = this.state.equipment_inventory.findIndex((e) => e.equipment_id === current.equipment_id);
      if (eqIdx !== -1) {
        const equip = this.state.equipment_inventory[eqIdx];
        this.state.equipment_inventory[eqIdx] = {
          ...equip,
          available_qty: Math.min(equip.total_qty, equip.available_qty + current.qty_checked_out),
        };
      }
    }
    this.state.equipment_checkouts.splice(idx, 1);
    this.persistState();
  }

  // ==================== VIEWS & EXECUTIVE REPORTS ====================
  public getClubFeeBudgetReport(): ClubFeeBudgetReportRow[] {
    const snap = this.getSnapshot();
    return snap.clubs
      .map((club) => {
        const memberships = snap.club_memberships.filter((m) => m.club_id === club.club_id);
        const total_fees_due = Number(memberships.reduce((s, m) => s + m.fee_due, 0).toFixed(2));
        const total_fees_collected = Number(memberships.reduce((s, m) => s + m.fee_paid, 0).toFixed(2));
        const pending_fee_balance = Number(
          memberships
            .filter((m) => m.payment_status !== 'waived')
            .reduce((s, m) => s + Math.max(0, m.fee_due - m.fee_paid), 0)
            .toFixed(2)
        );
        const committed_event_budget = Number(
          snap.events
            .filter((e) => e.club_id === club.club_id && e.status !== 'cancelled')
            .reduce((s, e) => s + e.allocated_budget, 0)
            .toFixed(2)
        );
        const remaining_budget = Number((club.annual_budget - committed_event_budget).toFixed(2));
        const expectedCollectable = Number(
          memberships
            .filter((m) => m.payment_status !== 'waived')
            .reduce((s, m) => s + m.fee_due, 0)
            .toFixed(2)
        );
        const collection_rate_pct = expectedCollectable > 0 ? Number(((total_fees_collected / expectedCollectable) * 100).toFixed(1)) : 100.0;

        return {
          club_id: club.club_id,
          club_code: club.club_code,
          club_name: club.club_name,
          category: club.category,
          club_status: club.status,
          member_count: memberships.length,
          annual_budget: club.annual_budget,
          committed_event_budget,
          remaining_budget,
          total_fees_due,
          total_fees_collected,
          pending_fee_balance,
          collection_rate_pct,
        };
      })
      .sort((a, b) => b.pending_fee_balance - a.pending_fee_balance || a.club_name.localeCompare(b.club_name));
  }

  public getEquipmentOverdueReport(): EquipmentOverdueReportRow[] {
    const snap = this.getSnapshot();
    const today = todayIsoDate();
    const clubsById = new Map(snap.clubs.map((c) => [c.club_id, c]));
    const equipById = new Map(snap.equipment_inventory.map((e) => [e.equipment_id, e]));
    const studentsById = new Map(snap.students.map((s) => [s.student_id, s]));
    const eventsById = new Map(snap.events.map((e) => [e.event_id, e]));

    const priority: Record<CheckoutStatus, number> = {
      overdue: 1,
      checked_out: 2,
      lost: 3,
      returned: 4,
    };

    return snap.equipment_checkouts
      .map((ec) => {
        const eq = equipById.get(ec.equipment_id)!;
        const club = clubsById.get(eq.club_id)!;
        const student = studentsById.get(ec.student_id)!;
        const evt = ec.event_id ? eventsById.get(ec.event_id) : undefined;
        const days_overdue = ec.returned_date === null && today > ec.due_date ? daysBetween(ec.due_date, today) : 0;

        return {
          checkout_id: ec.checkout_id,
          equipment_id: eq.equipment_id,
          asset_tag: eq.asset_tag,
          item_name: eq.item_name,
          equipment_category: eq.category,
          owning_club: club.club_name,
          student_id: student.student_id,
          student_code: student.student_code,
          borrower_name: student.full_name,
          borrower_email: student.email,
          event_context: evt ? evt.event_title : 'Independent Checkout',
          qty_checked_out: ec.qty_checked_out,
          exposure_value: Number((ec.qty_checked_out * eq.unit_value).toFixed(2)),
          checkout_date: ec.checkout_date,
          due_date: ec.due_date,
          returned_date: ec.returned_date,
          return_condition: ec.return_condition,
          checkout_status: ec.checkout_status,
          days_overdue,
        };
      })
      .sort((a, b) => priority[a.checkout_status] - priority[b.checkout_status] || b.days_overdue - a.days_overdue);
  }

  public getStudentParticipationReport(): StudentParticipationReportRow[] {
    const snap = this.getSnapshot();
    const avgGpa = snap.students.length > 0 ? snap.students.reduce((s, st) => s + st.gpa, 0) / snap.students.length : 0;

    return snap.students
      .map((s) => {
        const memberships = snap.club_memberships.filter((m) => m.student_id === s.student_id);
        const regs = snap.event_registrations.filter((r) => r.student_id === s.student_id);
        const checkouts = snap.equipment_checkouts.filter((c) => c.student_id === s.student_id);

        const unpaid_dues = Number(
          memberships
            .filter((m) => m.payment_status !== 'waived')
            .reduce((sum, m) => sum + Math.max(0, m.fee_due - m.fee_paid), 0)
            .toFixed(2)
        );
        const active_unreturned_items = checkouts.filter((c) => c.returned_date === null).length;
        const overdue_items = checkouts.filter((c) => c.checkout_status === 'overdue').length;

        return {
          student_id: s.student_id,
          student_code: s.student_code,
          full_name: s.full_name,
          email: s.email,
          major: s.major,
          grad_year: s.grad_year,
          gpa: s.gpa,
          enrollment_status: s.enrollment_status,
          clubs_joined: memberships.length,
          leadership_roles: memberships.filter((m) => m.role !== 'member').length,
          events_registered: regs.filter((r) => r.attendance_status !== 'cancelled').length,
          events_attended: regs.filter((r) => r.attendance_status === 'attended').length,
          unpaid_dues,
          active_unreturned_items,
          overdue_items,
          above_avg_gpa: s.gpa > avgGpa,
        };
      })
      .sort((a, b) => b.events_attended - a.events_attended || b.clubs_joined - a.clubs_joined || a.full_name.localeCompare(b.full_name));
  }

  public getAggregateMetrics(): AggregateMetricsSummary {
    const snap = this.getSnapshot();
    const clubs = snap.clubs;
    const students = snap.students;
    const equip = snap.equipment_inventory;
    const memberships = snap.club_memberships;

    const clubBudgets = clubs.map((c) => c.annual_budget);
    const clubFees = clubs.map((c) => c.membership_fee);
    const gpas = students.map((s) => s.gpa);
    const unitValues = equip.map((e) => e.unit_value);

    const activeFees = memberships.filter((m) => m.payment_status !== 'waived');
    const total_due = Number(activeFees.reduce((s, m) => s + m.fee_due, 0).toFixed(2));
    const total_collected = Number(activeFees.reduce((s, m) => s + m.fee_paid, 0).toFixed(2));
    const total_pending = Number(activeFees.reduce((s, m) => s + Math.max(0, m.fee_due - m.fee_paid), 0).toFixed(2));

    return {
      clubs: {
        total_clubs: clubs.length,
        combined_annual_budget: Number(clubBudgets.reduce((a, b) => a + b, 0).toFixed(2)),
        avg_club_budget: clubs.length ? Number((clubBudgets.reduce((a, b) => a + b, 0) / clubs.length).toFixed(2)) : 0,
        min_membership_fee: clubFees.length ? Math.min(...clubFees) : 0,
        max_membership_fee: clubFees.length ? Math.max(...clubFees) : 0,
      },
      students: {
        total_students: students.length,
        avg_gpa: students.length ? Number((gpas.reduce((a, b) => a + b, 0) / students.length).toFixed(2)) : 0,
        min_gpa: gpas.length ? Math.min(...gpas) : 0,
        max_gpa: gpas.length ? Math.max(...gpas) : 0,
      },
      equipment: {
        asset_lines: equip.length,
        total_units: equip.reduce((s, e) => s + e.total_qty, 0),
        available_units: equip.reduce((s, e) => s + e.available_qty, 0),
        checked_out_units: equip.reduce((s, e) => s + (e.total_qty - e.available_qty), 0),
        total_inventory_value: Number(equip.reduce((s, e) => s + e.total_qty * e.unit_value, 0).toFixed(2)),
        avg_unit_value: equip.length ? Number((unitValues.reduce((a, b) => a + b, 0) / equip.length).toFixed(2)) : 0,
        min_unit_value: unitValues.length ? Math.min(...unitValues) : 0,
        max_unit_value: unitValues.length ? Math.max(...unitValues) : 0,
      },
      fees: {
        total_due,
        total_collected,
        total_pending,
        pending_memberships_count: activeFees.filter((m) => m.fee_paid < m.fee_due).length,
      },
    };
  }
}

export const relationalStore = new RelationalStore();
