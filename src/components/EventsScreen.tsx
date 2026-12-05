import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2, UserCheck } from 'lucide-react';
import { api, ApiError } from '../api/client.ts';
import {
  AttendanceStatus,
  CampusEvent,
  Club,
  EventRegistration,
  EventStatus,
  EventType,
  Student,
} from '../types/database.ts';
import { ConstraintBanner, Modal } from './Modal.tsx';

interface EventsScreenProps {
  events: CampusEvent[];
  registrations: EventRegistration[];
  clubs: Club[];
  students: Student[];
  onRefresh: () => Promise<void>;
}

const EMPTY_EVENT = {
  club_id: 1,
  event_title: '',
  event_type: 'workshop' as EventType,
  event_date: '2026-12-15',
  venue: '',
  max_capacity: 40,
  allocated_budget: 350,
  registration_fee: 0,
  status: 'scheduled' as EventStatus,
};

const EMPTY_REG = {
  event_id: 1,
  student_id: 1,
  attendance_status: 'registered' as AttendanceStatus,
  fee_paid: 0,
};

export function EventsScreen({ events, registrations, clubs, students, onRefresh }: EventsScreenProps) {
  const [selectedEventId, setSelectedEventId] = useState<number | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | EventStatus>('all');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CampusEvent | null>(null);
  const [eventForm, setEventForm] = useState(EMPTY_EVENT);

  const [regModalOpen, setRegModalOpen] = useState(false);
  const [regForm, setRegForm] = useState(EMPTY_REG);
  const [submitting, setSubmitting] = useState(false);

  const clubsMap = useMemo(() => new Map(clubs.map((c) => [c.club_id, c])), [clubs]);
  const studentsMap = useMemo(() => new Map(students.map((s) => [s.student_id, s])), [students]);
  const eventsMap = useMemo(() => new Map(events.map((e) => [e.event_id, e])), [events]);

  const filteredEvents = useMemo(
    () => events.filter((e) => statusFilter === 'all' || e.status === statusFilter),
    [events, statusFilter]
  );

  const filteredRegs = useMemo(
    () => registrations.filter((r) => selectedEventId === 'all' || r.event_id === selectedEventId),
    [registrations, selectedEventId]
  );

  function openCreateEvent() {
    setEditingEvent(null);
    setEventForm({ ...EMPTY_EVENT, club_id: clubs[0]?.club_id ?? 1 });
    setErrorMsg(null);
    setEventModalOpen(true);
  }

  function openEditEvent(ev: CampusEvent) {
    setEditingEvent(ev);
    setEventForm({
      club_id: ev.club_id,
      event_title: ev.event_title,
      event_type: ev.event_type,
      event_date: ev.event_date,
      venue: ev.venue,
      max_capacity: ev.max_capacity,
      allocated_budget: ev.allocated_budget,
      registration_fee: ev.registration_fee,
      status: ev.status,
    });
    setErrorMsg(null);
    setEventModalOpen(true);
  }

  async function saveEvent(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      if (editingEvent) {
        await api.updateEvent(editingEvent.event_id, eventForm);
      } else {
        await api.createEvent(eventForm);
      }
      await onRefresh();
      setEventModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to save event');
    } finally {
      setSubmitting(false);
    }
  }

  async function deleteEvent(ev: CampusEvent) {
    setErrorMsg(null);
    try {
      await api.deleteEvent(ev.event_id);
      if (selectedEventId === ev.event_id) setSelectedEventId('all');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to delete event');
    }
  }

  function openCreateReg() {
    const defaultEv = selectedEventId !== 'all' ? eventsMap.get(selectedEventId) : events[0];
    setRegForm({
      event_id: defaultEv?.event_id ?? 1,
      student_id: students[0]?.student_id ?? 1,
      attendance_status: 'registered',
      fee_paid: defaultEv?.registration_fee ?? 0,
    });
    setErrorMsg(null);
    setRegModalOpen(true);
  }

  async function saveReg(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await api.createRegistration(regForm);
      await onRefresh();
      setRegModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to register student');
    } finally {
      setSubmitting(false);
    }
  }

  async function updateAttendance(reg: EventRegistration, nextStatus: AttendanceStatus) {
    setErrorMsg(null);
    try {
      await api.updateRegistration(reg.registration_id, { attendance_status: nextStatus });
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to update attendance');
    }
  }

  async function deleteReg(reg: EventRegistration) {
    setErrorMsg(null);
    try {
      await api.deleteRegistration(reg.registration_id);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to delete registration');
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Events &amp; Registrations</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Tables <span className="font-mono">events</span> &amp; <span className="font-mono">event_registrations</span> · Enforces <span className="font-mono">UNIQUE(event_id, student_id)</span> &amp; <span className="font-mono">CHECK(max_capacity &gt; 0)</span>
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openCreateReg}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
          >
            <UserCheck className="w-3.5 h-3.5" /> Register Student
          </button>
          <button
            type="button"
            onClick={openCreateEvent}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> New Event
          </button>
        </div>
      </div>

      {!eventModalOpen && !regModalOpen && (
        <ConstraintBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />
      )}

      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
          {(['all', 'scheduled', 'completed', 'cancelled'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                statusFilter === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st === 'all' ? 'All Events' : st.charAt(0).toUpperCase() + st.slice(1)}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500">Click an event row to filter registrations</span>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4">ID</th>
                <th className="py-2.5 px-4">Event Title</th>
                <th className="py-2.5 px-4">Host Club</th>
                <th className="py-2.5 px-4">Type &amp; Venue</th>
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4 text-right">Reg / Cap</th>
                <th className="py-2.5 px-4 text-right">Budget</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {filteredEvents.map((ev) => {
                const club = clubsMap.get(ev.club_id);
                const regCount = registrations.filter(
                  (r) => r.event_id === ev.event_id && r.attendance_status !== 'cancelled'
                ).length;
                const isSelected = selectedEventId === ev.event_id;
                return (
                  <tr
                    key={ev.event_id}
                    onClick={() => setSelectedEventId(isSelected ? 'all' : ev.event_id)}
                    className={`cursor-pointer transition-colors ${isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50/70'}`}
                  >
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500">{ev.event_id}</td>
                    <td className="py-2.5 px-4 font-medium text-slate-900">{ev.event_title}</td>
                    <td className="py-2.5 px-4 text-slate-700">{club?.club_name}</td>
                    <td className="py-2.5 px-4 text-slate-600">
                      <span className="capitalize">{ev.event_type}</span> · {ev.venue}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">{ev.event_date}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-900">
                      {regCount} / {ev.max_capacity}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-900">
                      ${ev.allocated_budget.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          ev.status === 'completed'
                            ? 'text-emerald-700'
                            : ev.status === 'scheduled'
                              ? 'text-blue-700'
                              : 'text-slate-500'
                        }`}
                      >
                        {ev.status.charAt(0).toUpperCase() + ev.status.slice(1)}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditEvent(ev)}
                          title="Edit event"
                          className="p-1.5 text-slate-500 hover:text-blue-700 rounded hover:bg-slate-100"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteEvent(ev)}
                          title="Delete event"
                          className="p-1.5 text-slate-500 hover:text-red-700 rounded hover:bg-slate-100"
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
      </div>

      {/* Registrations Table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Event Registrations ({filteredRegs.length})
          </h2>
          {selectedEventId !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedEventId('all')}
              className="text-xs font-medium text-blue-700 hover:text-blue-900"
            >
              Show all event registrations
            </button>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-4">ID</th>
                  <th className="py-2.5 px-4">Event</th>
                  <th className="py-2.5 px-4">Student</th>
                  <th className="py-2.5 px-4 text-right">Fee Paid</th>
                  <th className="py-2.5 px-4">Attendance Status</th>
                  <th className="py-2.5 px-4 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredRegs.map((r) => {
                  const ev = eventsMap.get(r.event_id);
                  const st = studentsMap.get(r.student_id);
                  return (
                    <tr key={r.registration_id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500">{r.registration_id}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{ev?.event_title}</td>
                      <td className="py-2.5 px-4 text-slate-700">
                        {st?.full_name} <span className="font-mono text-slate-400">({st?.student_code})</span>
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-900">
                        ${r.fee_paid.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-4">
                        <select
                          value={r.attendance_status}
                          onChange={(e) => updateAttendance(r, e.target.value as AttendanceStatus)}
                          className="px-2 py-1 text-xs border border-slate-200 rounded bg-white"
                        >
                          <option value="registered">Registered</option>
                          <option value="attended">Attended</option>
                          <option value="no_show">No Show</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => deleteReg(r)}
                          title="Delete registration"
                          className="p-1.5 text-slate-500 hover:text-red-700 rounded hover:bg-slate-100"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Event Modal */}
      <Modal
        open={eventModalOpen}
        title={editingEvent ? `Edit Event #${editingEvent.event_id}` : 'Schedule New Event'}
        subtitle="Enforces FK(club_id -> clubs), CHECK(max_capacity > 0), UNIQUE(club_id, event_title, event_date)"
        onClose={() => setEventModalOpen(false)}
      >
        <form onSubmit={saveEvent} className="space-y-4">
          <ConstraintBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Host Club</label>
            <select
              value={eventForm.club_id}
              onChange={(e) => setEventForm({ ...eventForm, club_id: Number(e.target.value) })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
            >
              {clubs.map((c) => (
                <option key={c.club_id} value={c.club_id}>
                  {c.club_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Event Title *</label>
            <input
              type="text"
              required
              value={eventForm.event_title}
              onChange={(e) => setEventForm({ ...eventForm, event_title: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
              <select
                value={eventForm.event_type}
                onChange={(e) => setEventForm({ ...eventForm, event_type: e.target.value as EventType })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="workshop">Workshop</option>
                <option value="competition">Competition</option>
                <option value="showcase">Showcase</option>
                <option value="hackathon">Hackathon</option>
                <option value="seminar">Seminar</option>
                <option value="meeting">Meeting</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
                value={eventForm.status}
                onChange={(e) => setEventForm({ ...eventForm, status: e.target.value as EventStatus })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="scheduled">Scheduled</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Event Date</label>
              <input
                type="date"
                required
                value={eventForm.event_date}
                onChange={(e) => setEventForm({ ...eventForm, event_date: e.target.value })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Venue *</label>
              <input
                type="text"
                required
                value={eventForm.venue}
                onChange={(e) => setEventForm({ ...eventForm, venue: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Capacity (&gt;0)</label>
              <input
                type="number"
                value={eventForm.max_capacity}
                onChange={(e) => setEventForm({ ...eventForm, max_capacity: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Budget ($)</label>
              <input
                type="number"
                step="0.01"
                value={eventForm.allocated_budget}
                onChange={(e) => setEventForm({ ...eventForm, allocated_budget: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reg Fee ($)</label>
              <input
                type="number"
                step="0.01"
                value={eventForm.registration_fee}
                onChange={(e) => setEventForm({ ...eventForm, registration_fee: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setEventModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editingEvent ? 'Update Event' : 'Create Event'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Registration Modal */}
      <Modal
        open={regModalOpen}
        title="Register Student for Event"
        subtitle="Enforces UNIQUE(event_id, student_id) and event max_capacity"
        onClose={() => setRegModalOpen(false)}
      >
        <form onSubmit={saveReg} className="space-y-4">
          <ConstraintBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Event</label>
            <select
              value={regForm.event_id}
              onChange={(e) => {
                const eid = Number(e.target.value);
                const ev = eventsMap.get(eid);
                setRegForm({ ...regForm, event_id: eid, fee_paid: ev?.registration_fee ?? 0 });
              }}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
            >
              {events.map((ev) => (
                <option key={ev.event_id} value={ev.event_id}>
                  {ev.event_title} ({ev.event_date})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Student</label>
            <select
              value={regForm.student_id}
              onChange={(e) => setRegForm({ ...regForm, student_id: Number(e.target.value) })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
            >
              {students.map((s) => (
                <option key={s.student_id} value={s.student_id}>
                  {s.full_name} ({s.student_code})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
                value={regForm.attendance_status}
                onChange={(e) => setRegForm({ ...regForm, attendance_status: e.target.value as AttendanceStatus })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="registered">Registered</option>
                <option value="attended">Attended</option>
                <option value="no_show">No Show</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Fee Paid ($)</label>
              <input
                type="number"
                step="0.01"
                value={regForm.fee_paid}
                onChange={(e) => setRegForm({ ...regForm, fee_paid: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setRegModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Confirm Registration'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
