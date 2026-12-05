import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api, ApiError } from '../api/client.ts';
import { EnrollmentStatus, Student } from '../types/database.ts';
import { ConstraintBanner, Modal } from './Modal.tsx';

interface StudentsScreenProps {
  students: Student[];
  onRefresh: () => Promise<void>;
}

const EMPTY_FORM = {
  student_code: '',
  full_name: '',
  email: '',
  major: '',
  grad_year: 2027,
  gpa: 3.5,
  enrollment_status: 'active' as EnrollmentStatus,
};

export function StudentsScreen({ students, onRefresh }: StudentsScreenProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | EnrollmentStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      const matchesStatus = statusFilter === 'all' || s.enrollment_status === statusFilter;
      const matchesQuery =
        !q ||
        s.full_name.toLowerCase().includes(q) ||
        s.student_code.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.major.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [students, search, statusFilter]);

  function openCreate() {
    setEditing(null);
    const nextNum = 1001 + students.length;
    setForm({ ...EMPTY_FORM, student_code: `STU-${nextNum}` });
    setErrorMsg(null);
    setModalOpen(true);
  }

  function openEdit(student: Student) {
    setEditing(student);
    setForm({
      student_code: student.student_code,
      full_name: student.full_name,
      email: student.email,
      major: student.major,
      grad_year: student.grad_year,
      gpa: student.gpa,
      enrollment_status: student.enrollment_status,
    });
    setErrorMsg(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      if (editing) {
        await api.updateStudent(editing.student_id, form);
      } else {
        await api.createStudent(form);
      }
      await onRefresh();
      setModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to save student record');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(student: Student) {
    setErrorMsg(null);
    try {
      await api.deleteStudent(student.student_id);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Delete failed');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Students Directory</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Table <span className="font-mono">students</span> · Enforces <span className="font-mono">UNIQUE(student_code, email)</span> and <span className="font-mono">CHECK(gpa BETWEEN 0 AND 4)</span>
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" /> Add Student
        </button>
      </div>

      {!modalOpen && <ConstraintBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, code, email, or major..."
            className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md self-start">
          {(['all', 'active', 'on_leave', 'graduated'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                statusFilter === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st === 'all' ? 'All' : st === 'on_leave' ? 'On Leave' : st.charAt(0).toUpperCase() + st.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4">ID</th>
                <th className="py-2.5 px-4">Student Code</th>
                <th className="py-2.5 px-4">Full Name</th>
                <th className="py-2.5 px-4">Email</th>
                <th className="py-2.5 px-4">Major</th>
                <th className="py-2.5 px-4 text-right">Grad Year</th>
                <th className="py-2.5 px-4 text-right">GPA</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 px-4 text-center text-slate-500">
                    No matching students found.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => (
                  <tr key={s.student_id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500">{s.student_id}</td>
                    <td className="py-2.5 px-4 font-mono font-medium text-slate-900 whitespace-nowrap">{s.student_code}</td>
                    <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">{s.full_name}</td>
                    <td className="py-2.5 px-4 text-slate-600">{s.email}</td>
                    <td className="py-2.5 px-4 text-slate-700">{s.major}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-700">{s.grad_year}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right font-medium text-slate-900">
                      {s.gpa.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          s.enrollment_status === 'active'
                            ? 'text-emerald-700'
                            : s.enrollment_status === 'on_leave'
                              ? 'text-amber-700'
                              : 'text-slate-500'
                        }`}
                      >
                        {s.enrollment_status === 'on_leave'
                          ? 'On Leave'
                          : s.enrollment_status.charAt(0).toUpperCase() + s.enrollment_status.slice(1)}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(s)}
                          title="Edit student"
                          className="p-1.5 text-slate-500 hover:text-blue-700 rounded hover:bg-slate-100"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(s)}
                          title="Delete student"
                          className="p-1.5 text-slate-500 hover:text-red-700 rounded hover:bg-slate-100"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        title={editing ? `Edit Student #${editing.student_id}` : 'Register New Student'}
        subtitle="Enforces NOT NULL, UNIQUE(student_code, email), CHECK(gpa 0.00–4.00)"
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <ConstraintBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Student Code *</label>
              <input
                type="text"
                required
                value={form.student_code}
                onChange={(e) => setForm({ ...form, student_code: e.target.value })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
                placeholder="STU-1013"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Enrollment Status</label>
              <select
                value={form.enrollment_status}
                onChange={(e) => setForm({ ...form, enrollment_status: e.target.value as EnrollmentStatus })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="active">Active</option>
                <option value="on_leave">On Leave</option>
                <option value="graduated">Graduated</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
            <input
              type="text"
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email Address *</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-3 sm:col-span-1">
              <label className="block text-xs font-medium text-slate-700 mb-1">Major *</label>
              <input
                type="text"
                required
                value={form.major}
                onChange={(e) => setForm({ ...form, major: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Grad Year</label>
              <input
                type="number"
                value={form.grad_year}
                onChange={(e) => setForm({ ...form, grad_year: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">GPA (0–4.0)</label>
              <input
                type="number"
                step="0.01"
                value={form.gpa}
                onChange={(e) => setForm({ ...form, gpa: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editing ? 'Update Student' : 'Create Student'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
