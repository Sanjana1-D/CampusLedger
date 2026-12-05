import {
  AggregateMetricsSummary,
  CampusEvent,
  Club,
  ClubFeeBudgetReportRow,
  ClubMembership,
  DatabaseState,
  EquipmentCheckout,
  EquipmentItem,
  EquipmentOverdueReportRow,
  EventRegistration,
  SqlQueryResult,
  Student,
  StudentParticipationReportRow,
} from '../types/database.ts';

export class ApiError extends Error {
  constraint?: string;
  status: number;
  constructor(message: string, status: number, constraint?: string) {
    super(message);
    this.status = status;
    this.constraint = constraint;
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
    ...options,
  });
  if (res.status === 204) {
    return undefined as T;
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(body.error || `Request failed (${res.status})`, res.status, body.constraint);
  }
  return body as T;
}

export interface SnapshotResponse {
  data: DatabaseState;
  aggregates: AggregateMetricsSummary;
}

export interface SqlScriptFile {
  filename: string;
  title: string;
  summary: string;
  content: string;
}

export const api = {
  getSnapshot: () => request<SnapshotResponse>('/api/snapshot'),
  resetDemoData: () => request<SnapshotResponse>('/api/reset', { method: 'POST' }),

  createStudent: (payload: Partial<Student>) =>
    request<Student>('/api/students', { method: 'POST', body: JSON.stringify(payload) }),
  updateStudent: (id: number, payload: Partial<Student>) =>
    request<Student>(`/api/students/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteStudent: (id: number) =>
    request<void>(`/api/students/${id}`, { method: 'DELETE' }),

  createClub: (payload: Partial<Club>) =>
    request<Club>('/api/clubs', { method: 'POST', body: JSON.stringify(payload) }),
  updateClub: (id: number, payload: Partial<Club>) =>
    request<Club>(`/api/clubs/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteClub: (id: number) =>
    request<void>(`/api/clubs/${id}`, { method: 'DELETE' }),

  createMembership: (payload: Partial<ClubMembership>) =>
    request<ClubMembership>('/api/memberships', { method: 'POST', body: JSON.stringify(payload) }),
  updateMembership: (id: number, payload: Partial<ClubMembership>) =>
    request<ClubMembership>(`/api/memberships/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteMembership: (id: number) =>
    request<void>(`/api/memberships/${id}`, { method: 'DELETE' }),

  createEvent: (payload: Partial<CampusEvent>) =>
    request<CampusEvent>('/api/events', { method: 'POST', body: JSON.stringify(payload) }),
  updateEvent: (id: number, payload: Partial<CampusEvent>) =>
    request<CampusEvent>(`/api/events/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteEvent: (id: number) =>
    request<void>(`/api/events/${id}`, { method: 'DELETE' }),

  createRegistration: (payload: Partial<EventRegistration>) =>
    request<EventRegistration>('/api/registrations', { method: 'POST', body: JSON.stringify(payload) }),
  updateRegistration: (id: number, payload: Partial<EventRegistration>) =>
    request<EventRegistration>(`/api/registrations/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteRegistration: (id: number) =>
    request<void>(`/api/registrations/${id}`, { method: 'DELETE' }),

  createEquipment: (payload: Partial<EquipmentItem>) =>
    request<EquipmentItem>('/api/equipment', { method: 'POST', body: JSON.stringify(payload) }),
  updateEquipment: (id: number, payload: Partial<EquipmentItem>) =>
    request<EquipmentItem>(`/api/equipment/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteEquipment: (id: number) =>
    request<void>(`/api/equipment/${id}`, { method: 'DELETE' }),

  createCheckout: (payload: Partial<EquipmentCheckout>) =>
    request<EquipmentCheckout>('/api/checkouts', { method: 'POST', body: JSON.stringify(payload) }),
  updateCheckout: (id: number, payload: Partial<EquipmentCheckout>) =>
    request<EquipmentCheckout>(`/api/checkouts/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteCheckout: (id: number) =>
    request<void>(`/api/checkouts/${id}`, { method: 'DELETE' }),

  getClubFeeReport: () => request<ClubFeeBudgetReportRow[]>('/api/reports/club-fees'),
  getEquipmentOverdueReport: () => request<EquipmentOverdueReportRow[]>('/api/reports/equipment-overdue'),
  getStudentParticipationReport: () => request<StudentParticipationReportRow[]>('/api/reports/student-participation'),

  runSqlQuery: (sql: string) =>
    request<SqlQueryResult>('/api/sql/query', { method: 'POST', body: JSON.stringify({ sql }) }),
  getSqlScripts: () => request<SqlScriptFile[]>('/api/sql/scripts'),
};
