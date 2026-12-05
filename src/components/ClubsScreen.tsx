import React, { useMemo, useState } from 'react';
import { CheckCircle2, Pencil, Plus, Trash2, UserPlus } from 'lucide-react';
import { api, ApiError } from '../api/client.ts';
import {
  Club,
  ClubCategory,
  ClubMembership,
  ClubStatus,
  MembershipRole,
  PaymentStatus,
  Student,
} from '../types/database.ts';
import { ConstraintBanner, Modal } from './Modal.tsx';

interface ClubsScreenProps {
  clubs: Club[];
  memberships: ClubMembership[];
  students: Student[];
  onRefresh: () => Promise<void>;
}

const EMPTY_CLUB = {
  club_code: '',
  club_name: '',
  category: 'engineering' as ClubCategory,
  annual_budget: 3000,
  membership_fee: 30,
  advisor_name: '',
  founded_year: 2020,
  status: 'active' as ClubStatus,
};

const EMPTY_MEMBERSHIP = {
  student_id: 1,
  club_id: 1,
  role: 'member' as MembershipRole,
  joined_date: '2026-12-05',
  fee_due: 30,
  fee_paid: 0,
  payment_status: 'pending' as PaymentStatus,
};

export function ClubsScreen({ clubs, memberships, students, onRefresh }: ClubsScreenProps) {
  const [selectedClubId, setSelectedClubId] = useState<number | 'all'>('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentStatus>('all');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [clubModalOpen, setClubModalOpen] = useState(false);
  const [editingClub, setEditingClub] = useState<Club | null>(null);
  const [clubForm, setClubForm] = useState(EMPTY_CLUB);

  const [memModalOpen, setMemModalOpen] = useState(false);
  const [editingMem, setEditingMem] = useState<ClubMembership | null>(null);
  const [memForm, setMemForm] = useState(EMPTY_MEMBERSHIP);
  const [submitting, setSubmitting] = useState(false);

  const studentsMap = useMemo(() => new Map(students.map((s) => [s.student_id, s])), [students]);
  const clubsMap = useMemo(() => new Map(clubs.map((c) => [c.club_id, c])), [clubs]);

  const filteredMemberships = useMemo(() => {
    return memberships.filter((m) => {
      const clubMatch = selectedClubId === 'all' || m.club_id === selectedClubId;
      const payMatch = paymentFilter === 'all' || m.payment_status === paymentFilter;
      return clubMatch && payMatch;
    });
  }, [memberships, selectedClubId, paymentFilter]);

  function openNewClub() {
    setEditingClub(null);
    setClubForm({ ...EMPTY_CLUB, club_code: `CLB-${clubs.length + 101}` });
    setErrorMsg(null);
    setClubModalOpen(true);
  }

  function openEditClub(c: Club) {
    setEditingClub(c);
    setClubForm({
      club_code: c.club_code,
      club_name: c.club_name,
      category: c.category,
      annual_budget: c.annual_budget,
      membership_fee: c.membership_fee,
      advisor_name: c.advisor_name,
      founded_year: c.founded_year,
      status: c.status,
    });
    setErrorMsg(null);
    setClubModalOpen(true);
  }

  async function saveClub(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      if (editingClub) {
        await api.updateClub(editingClub.club_id, clubForm);
      } else {
        await api.createClub(clubForm);
      }
      await onRefresh();
      setClubModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to save club');
    } finally {
      setSubmitting(false);
    }
  }

  async function deleteClub(c: Club) {
    setErrorMsg(null);
    try {
      await api.deleteClub(c.club_id);
      if (selectedClubId === c.club_id) setSelectedClubId('all');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to delete club');
    }
  }

  function openNewMembership() {
    const defaultClub = selectedClubId !== 'all' ? clubsMap.get(selectedClubId) : clubs[0];
    const defaultStudent = students[0];
    setEditingMem(null);
    setMemForm({
      ...EMPTY_MEMBERSHIP,
      student_id: defaultStudent?.student_id ?? 1,
      club_id: defaultClub?.club_id ?? 1,
      fee_due: defaultClub?.membership_fee ?? 0,
      fee_paid: 0,
      payment_status: 'pending',
    });
    setErrorMsg(null);
    setMemModalOpen(true);
  }

  function openEditMembership(m: ClubMembership) {
    setEditingMem(m);
    setMemForm({
      student_id: m.student_id,
      club_id: m.club_id,
      role: m.role,
      joined_date: m.joined_date,
      fee_due: m.fee_due,
      fee_paid: m.fee_paid,
      payment_status: m.payment_status,
    });
    setErrorMsg(null);
    setMemModalOpen(true);
  }

  async function saveMembership(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      if (editingMem) {
        await api.updateMembership(editingMem.membership_id, memForm);
      } else {
        await api.createMembership(memForm);
      }
      await onRefresh();
      setMemModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to save membership');
    } finally {
      setSubmitting(false);
    }
  }

  async function settleMembershipFee(m: ClubMembership) {
    setErrorMsg(null);
    try {
      await api.updateMembership(m.membership_id, {
        fee_paid: m.fee_due,
        payment_status: 'paid',
      });
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to settle fee');
    }
  }

  async function deleteMembership(m: ClubMembership) {
    setErrorMsg(null);
    try {
      await api.deleteMembership(m.membership_id);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to delete membership');
    }
  }

  return (
    <div className="space-y-8">
      {/* Clubs Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Clubs &amp; Memberships</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Tables <span className="font-mono">clubs</span> &amp; <span className="font-mono">club_memberships</span> · Enforces <span className="font-mono">UNIQUE(student_id, club_id)</span> &amp; <span className="font-mono">CHECK(fee_paid &lt;= fee_due)</span>
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openNewMembership}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" /> Enroll Member
          </button>
          <button
            type="button"
            onClick={openNewClub}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> New Club
          </button>
        </div>
      </div>

      {!clubModalOpen && !memModalOpen && (
        <ConstraintBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />
      )}

      {/* Clubs Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Chartered Clubs ({clubs.length})</h2>
          <span className="text-xs text-slate-500">Select a club row to filter memberships below</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4">Code</th>
                <th className="py-2.5 px-4">Club Name</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4">Advisor</th>
                <th className="py-2.5 px-4 text-right">Founded</th>
                <th className="py-2.5 px-4 text-right">Annual Budget</th>
                <th className="py-2.5 px-4 text-right">Dues</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {clubs.map((c) => {
                const isSelected = selectedClubId === c.club_id;
                return (
                  <tr
                    key={c.club_id}
                    onClick={() => setSelectedClubId(isSelected ? 'all' : c.club_id)}
                    className={`cursor-pointer transition-colors ${isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50/70'}`}
                  >
                    <td className="py-2.5 px-4 font-mono font-medium text-slate-900 whitespace-nowrap">{c.club_code}</td>
                    <td className="py-2.5 px-4 font-medium text-slate-900">{c.club_name}</td>
                    <td className="py-2.5 px-4 text-slate-600">{c.category.replace('_', ' ')}</td>
                    <td className="py-2.5 px-4 text-slate-700">{c.advisor_name}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-600">{c.founded_year}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right font-medium text-slate-900">
                      ${c.annual_budget.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-700">
                      ${c.membership_fee.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          c.status === 'active'
                            ? 'text-emerald-700'
                            : c.status === 'probation'
                              ? 'text-amber-700'
                              : 'text-slate-500'
                        }`}
                      >
                        {c.status.charAt(0).toUpperCase() + c.status.slice(1)}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditClub(c)}
                          title="Edit club"
                          className="p-1.5 text-slate-500 hover:text-blue-700 rounded hover:bg-slate-100"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteClub(c)}
                          title="Delete club"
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

      {/* Memberships & Dues Ledger */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Club Memberships &amp; Fee Ledger ({filteredMemberships.length})
            </h2>
            {selectedClubId !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedClubId('all')}
                className="text-xs font-medium text-blue-700 hover:text-blue-900"
              >
                Show all clubs
              </button>
            )}
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md self-start">
            {(['all', 'paid', 'partial', 'pending', 'waived'] as const).map((pf) => (
              <button
                key={pf}
                type="button"
                onClick={() => setPaymentFilter(pf)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  paymentFilter === pf ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {pf === 'all' ? 'All Dues' : pf.charAt(0).toUpperCase() + pf.slice(1)}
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
                  <th className="py-2.5 px-4">Student</th>
                  <th className="py-2.5 px-4">Club</th>
                  <th className="py-2.5 px-4">Role</th>
                  <th className="py-2.5 px-4">Joined</th>
                  <th className="py-2.5 px-4 text-right">Fee Due</th>
                  <th className="py-2.5 px-4 text-right">Fee Paid</th>
                  <th className="py-2.5 px-4">Payment Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredMemberships.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 px-4 text-center text-slate-500">
                      No memberships match the current filter.
                    </td>
                  </tr>
                ) : (
                  filteredMemberships.map((m) => {
                    const st = studentsMap.get(m.student_id);
                    const cl = clubsMap.get(m.club_id);
                    return (
                      <tr key={m.membership_id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500">{m.membership_id}</td>
                        <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                          {st?.full_name}{' '}
                          <span className="font-mono text-slate-400 font-normal">({st?.student_code})</span>
                        </td>
                        <td className="py-2.5 px-4 text-slate-700">{cl?.club_name}</td>
                        <td className="py-2.5 px-4 text-slate-700 capitalize">{m.role}</td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600">{m.joined_date}</td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-700">
                          ${m.fee_due.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-right font-medium text-slate-900">
                          ${m.fee_paid.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span
                            className={`font-medium ${
                              m.payment_status === 'paid'
                                ? 'text-emerald-700'
                                : m.payment_status === 'partial'
                                  ? 'text-amber-700'
                                  : m.payment_status === 'pending'
                                    ? 'text-red-700'
                                    : 'text-slate-500'
                            }`}
                          >
                            {m.payment_status.charAt(0).toUpperCase() + m.payment_status.slice(1)}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {(m.payment_status === 'pending' || m.payment_status === 'partial') && (
                              <button
                                type="button"
                                onClick={() => settleMembershipFee(m)}
                                title="Mark fee paid in full"
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 rounded"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" /> Settle
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditMembership(m)}
                              title="Edit membership"
                              className="p-1.5 text-slate-500 hover:text-blue-700 rounded hover:bg-slate-100"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteMembership(m)}
                              title="Remove membership"
                              className="p-1.5 text-slate-500 hover:text-red-700 rounded hover:bg-slate-100"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Club Modal */}
      <Modal
        open={clubModalOpen}
        title={editingClub ? `Edit Club #${editingClub.club_id}` : 'Charter New Club'}
        subtitle="Enforces UNIQUE(club_code, club_name) and CHECK(annual_budget >= 0)"
        onClose={() => setClubModalOpen(false)}
      >
        <form onSubmit={saveClub} className="space-y-4">
          <ConstraintBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Club Code *</label>
              <input
                type="text"
                required
                value={clubForm.club_code}
                onChange={(e) => setClubForm({ ...clubForm, club_code: e.target.value })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
                value={clubForm.status}
                onChange={(e) => setClubForm({ ...clubForm, status: e.target.value as ClubStatus })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="active">Active</option>
                <option value="probation">Probation</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Club Name *</label>
            <input
              type="text"
              required
              value={clubForm.club_name}
              onChange={(e) => setClubForm({ ...clubForm, club_name: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={clubForm.category}
                onChange={(e) => setClubForm({ ...clubForm, category: e.target.value as ClubCategory })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="engineering">Engineering</option>
                <option value="arts_media">Arts &amp; Media</option>
                <option value="computing">Computing</option>
                <option value="outdoors">Outdoors</option>
                <option value="academic">Academic</option>
                <option value="athletics">Athletics</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Founded Year</label>
              <input
                type="number"
                value={clubForm.founded_year}
                onChange={(e) => setClubForm({ ...clubForm, founded_year: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Faculty Advisor *</label>
            <input
              type="text"
              required
              value={clubForm.advisor_name}
              onChange={(e) => setClubForm({ ...clubForm, advisor_name: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Annual Budget ($)</label>
              <input
                type="number"
                step="0.01"
                value={clubForm.annual_budget}
                onChange={(e) => setClubForm({ ...clubForm, annual_budget: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Membership Fee ($)</label>
              <input
                type="number"
                step="0.01"
                value={clubForm.membership_fee}
                onChange={(e) => setClubForm({ ...clubForm, membership_fee: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setClubModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editingClub ? 'Update Club' : 'Create Club'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Membership Modal */}
      <Modal
        open={memModalOpen}
        title={editingMem ? `Edit Membership #${editingMem.membership_id}` : 'Enroll Student in Club'}
        subtitle="Enforces UNIQUE(student_id, club_id) and CHECK(fee_paid <= fee_due)"
        onClose={() => setMemModalOpen(false)}
      >
        <form onSubmit={saveMembership} className="space-y-4">
          <ConstraintBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Student</label>
              <select
                disabled={Boolean(editingMem)}
                value={memForm.student_id}
                onChange={(e) => setMemForm({ ...memForm, student_id: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white disabled:bg-slate-50"
              >
                {students.map((s) => (
                  <option key={s.student_id} value={s.student_id}>
                    {s.full_name} ({s.student_code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Club</label>
              <select
                disabled={Boolean(editingMem)}
                value={memForm.club_id}
                onChange={(e) => {
                  const cid = Number(e.target.value);
                  const club = clubsMap.get(cid);
                  setMemForm({ ...memForm, club_id: cid, fee_due: club?.membership_fee ?? memForm.fee_due });
                }}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white disabled:bg-slate-50"
              >
                {clubs.map((c) => (
                  <option key={c.club_id} value={c.club_id}>
                    {c.club_name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
              <select
                value={memForm.role}
                onChange={(e) => setMemForm({ ...memForm, role: e.target.value as MembershipRole })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="member">Member</option>
                <option value="officer">Officer</option>
                <option value="treasurer">Treasurer</option>
                <option value="president">President</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Joined Date</label>
              <input
                type="date"
                value={memForm.joined_date}
                onChange={(e) => setMemForm({ ...memForm, joined_date: e.target.value })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Fee Due ($)</label>
              <input
                type="number"
                step="0.01"
                value={memForm.fee_due}
                onChange={(e) => setMemForm({ ...memForm, fee_due: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Fee Paid ($)</label>
              <input
                type="number"
                step="0.01"
                value={memForm.fee_paid}
                onChange={(e) => setMemForm({ ...memForm, fee_paid: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
                value={memForm.payment_status}
                onChange={(e) => setMemForm({ ...memForm, payment_status: e.target.value as PaymentStatus })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="paid">Paid</option>
                <option value="partial">Partial</option>
                <option value="pending">Pending</option>
                <option value="waived">Waived</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setMemModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editingMem ? 'Update Membership' : 'Enroll Student'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
