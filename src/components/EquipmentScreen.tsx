import React, { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { api, ApiError } from '../api/client.ts';
import {
  CampusEvent,
  CheckoutStatus,
  Club,
  ConditionStatus,
  EquipmentCategory,
  EquipmentCheckout,
  EquipmentItem,
  ReturnCondition,
  Student,
} from '../types/database.ts';
import { ConstraintBanner, Modal } from './Modal.tsx';

interface EquipmentScreenProps {
  equipment: EquipmentItem[];
  checkouts: EquipmentCheckout[];
  clubs: Club[];
  students: Student[];
  events: CampusEvent[];
  onRefresh: () => Promise<void>;
}

const EMPTY_EQUIP = {
  asset_tag: '',
  club_id: 1,
  item_name: '',
  category: 'robotics' as EquipmentCategory,
  unit_value: 250,
  total_qty: 2,
  available_qty: 2,
  condition_status: 'good' as ConditionStatus,
};

const EMPTY_CHECKOUT = {
  equipment_id: 1,
  student_id: 1,
  event_id: null as number | null,
  qty_checked_out: 1,
  checkout_date: '2026-12-05',
  due_date: '2026-12-12',
};

export function EquipmentScreen({
  equipment,
  checkouts,
  clubs,
  students,
  events,
  onRefresh,
}: EquipmentScreenProps) {
  const [checkoutFilter, setCheckoutFilter] = useState<'all' | 'unreturned' | CheckoutStatus>('all');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [equipModalOpen, setEquipModalOpen] = useState(false);
  const [editingEquip, setEditingEquip] = useState<EquipmentItem | null>(null);
  const [equipForm, setEquipForm] = useState(EMPTY_EQUIP);

  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);
  const [checkoutForm, setCheckoutForm] = useState(EMPTY_CHECKOUT);

  const [returnModalCheckout, setReturnModalCheckout] = useState<EquipmentCheckout | null>(null);
  const [returnDate, setReturnDate] = useState('2026-12-05');
  const [returnCondition, setReturnCondition] = useState<ReturnCondition>('good');
  const [submitting, setSubmitting] = useState(false);

  const clubsMap = useMemo(() => new Map(clubs.map((c) => [c.club_id, c])), [clubs]);
  const equipMap = useMemo(() => new Map(equipment.map((e) => [e.equipment_id, e])), [equipment]);
  const studentsMap = useMemo(() => new Map(students.map((s) => [s.student_id, s])), [students]);
  const eventsMap = useMemo(() => new Map(events.map((e) => [e.event_id, e])), [events]);

  const filteredCheckouts = useMemo(() => {
    return checkouts.filter((c) => {
      if (checkoutFilter === 'all') return true;
      if (checkoutFilter === 'unreturned') return c.returned_date === null;
      return c.checkout_status === checkoutFilter;
    });
  }, [checkouts, checkoutFilter]);

  function openNewEquip() {
    setEditingEquip(null);
    setEquipForm({
      ...EMPTY_EQUIP,
      asset_tag: `AST-NEW-${equipment.length + 1}`,
      club_id: clubs[0]?.club_id ?? 1,
    });
    setErrorMsg(null);
    setEquipModalOpen(true);
  }

  function openEditEquip(eq: EquipmentItem) {
    setEditingEquip(eq);
    setEquipForm({
      asset_tag: eq.asset_tag,
      club_id: eq.club_id,
      item_name: eq.item_name,
      category: eq.category,
      unit_value: eq.unit_value,
      total_qty: eq.total_qty,
      available_qty: eq.available_qty,
      condition_status: eq.condition_status,
    });
    setErrorMsg(null);
    setEquipModalOpen(true);
  }

  async function saveEquip(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      if (editingEquip) {
        await api.updateEquipment(editingEquip.equipment_id, equipForm);
      } else {
        await api.createEquipment(equipForm);
      }
      await onRefresh();
      setEquipModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to save equipment');
    } finally {
      setSubmitting(false);
    }
  }

  async function deleteEquip(eq: EquipmentItem) {
    setErrorMsg(null);
    try {
      await api.deleteEquipment(eq.equipment_id);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to delete equipment');
    }
  }

  function openCheckoutModal(preselectedEquipId?: number) {
    const firstAvail = equipment.find((e) => e.available_qty > 0) ?? equipment[0];
    setCheckoutForm({
      ...EMPTY_CHECKOUT,
      equipment_id: preselectedEquipId ?? firstAvail?.equipment_id ?? 1,
      student_id: students[0]?.student_id ?? 1,
      event_id: null,
    });
    setErrorMsg(null);
    setCheckoutModalOpen(true);
  }

  async function saveCheckout(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await api.createCheckout(checkoutForm);
      await onRefresh();
      setCheckoutModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to create checkout');
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmReturn(e: React.FormEvent) {
    e.preventDefault();
    if (!returnModalCheckout) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await api.updateCheckout(returnModalCheckout.checkout_id, {
        returned_date: returnDate,
        return_condition: returnCondition,
        checkout_status: 'returned',
      });
      await onRefresh();
      setReturnModalCheckout(null);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to process return');
    } finally {
      setSubmitting(false);
    }
  }

  async function deleteCheckout(c: EquipmentCheckout) {
    setErrorMsg(null);
    try {
      await api.deleteCheckout(c.checkout_id);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to delete checkout');
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Equipment Inventory &amp; Checkouts</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Tables <span className="font-mono">equipment_inventory</span> &amp; <span className="font-mono">equipment_checkouts</span> · Enforces <span className="font-mono">CHECK(available_qty &lt;= total_qty)</span> &amp; <span className="font-mono">ON DELETE RESTRICT</span>
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openCheckoutModal()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
          >
            <ArrowUpRight className="w-3.5 h-3.5" /> Issue Checkout
          </button>
          <button
            type="button"
            onClick={openNewEquip}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> Add Equipment
          </button>
        </div>
      </div>

      {!equipModalOpen && !checkoutModalOpen && !returnModalCheckout && (
        <ConstraintBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />
      )}

      {/* Inventory Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Asset Inventory ({equipment.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4">Asset Tag</th>
                <th className="py-2.5 px-4">Item Name</th>
                <th className="py-2.5 px-4">Owning Club</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4 text-right">Unit Value</th>
                <th className="py-2.5 px-4 text-right">Avail / Total</th>
                <th className="py-2.5 px-4">Condition</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {equipment.map((eq) => {
                const club = clubsMap.get(eq.club_id);
                return (
                  <tr key={eq.equipment_id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono font-medium text-slate-900 whitespace-nowrap">{eq.asset_tag}</td>
                    <td className="py-2.5 px-4 font-medium text-slate-900">{eq.item_name}</td>
                    <td className="py-2.5 px-4 text-slate-700">{club?.club_name}</td>
                    <td className="py-2.5 px-4 text-slate-600">{eq.category.replace('_', ' ')}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-900">
                      ${eq.unit_value.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right font-medium text-slate-900">
                      <span className={eq.available_qty === 0 ? 'text-red-700' : 'text-slate-900'}>
                        {eq.available_qty}
                      </span>{' '}
                      / {eq.total_qty}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          eq.condition_status === 'maintenance'
                            ? 'text-red-700'
                            : eq.condition_status === 'fair'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {eq.condition_status.charAt(0).toUpperCase() + eq.condition_status.slice(1)}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openCheckoutModal(eq.equipment_id)}
                          className="px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded"
                        >
                          Loan
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditEquip(eq)}
                          title="Edit equipment"
                          className="p-1.5 text-slate-500 hover:text-blue-700 rounded hover:bg-slate-100"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteEquip(eq)}
                          title="Delete equipment"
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

      {/* Checkouts Ledger */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Equipment Checkouts ({filteredCheckouts.length})
          </h2>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md self-start">
            {(['all', 'unreturned', 'overdue', 'checked_out', 'returned'] as const).map((cf) => (
              <button
                key={cf}
                type="button"
                onClick={() => setCheckoutFilter(cf)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  checkoutFilter === cf ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cf === 'all'
                  ? 'All'
                  : cf === 'unreturned'
                    ? 'Unreturned'
                    : cf === 'checked_out'
                      ? 'Checked Out'
                      : cf.charAt(0).toUpperCase() + cf.slice(1)}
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
                  <th className="py-2.5 px-4">Equipment</th>
                  <th className="py-2.5 px-4">Borrower</th>
                  <th className="py-2.5 px-4">Linked Event</th>
                  <th className="py-2.5 px-4 text-right">Qty</th>
                  <th className="py-2.5 px-4">Checkout / Due</th>
                  <th className="py-2.5 px-4">Returned</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredCheckouts.map((c) => {
                  const eq = equipMap.get(c.equipment_id);
                  const st = studentsMap.get(c.student_id);
                  const ev = c.event_id ? eventsMap.get(c.event_id) : null;
                  return (
                    <tr key={c.checkout_id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500">{c.checkout_id}</td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">{eq?.item_name}</div>
                        <div className="font-mono text-slate-400">{eq?.asset_tag}</div>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">{st?.full_name}</div>
                        <div className="text-slate-500">{st?.student_code}</div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{ev ? ev.event_title : 'General Use'}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-900">{c.qty_checked_out}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        <div>Out: {c.checkout_date}</div>
                        <div>Due: {c.due_date}</div>
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {c.returned_date ? (
                          <div>
                            <div>{c.returned_date}</div>
                            <div className="font-sans text-slate-500 capitalize">{c.return_condition}</div>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span
                          className={`font-medium ${
                            c.checkout_status === 'returned'
                              ? 'text-emerald-700'
                              : c.checkout_status === 'overdue'
                                ? 'text-red-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {c.checkout_status === 'checked_out'
                            ? 'Checked Out'
                            : c.checkout_status.charAt(0).toUpperCase() + c.checkout_status.slice(1)}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {c.returned_date === null && (
                            <button
                              type="button"
                              onClick={() => {
                                setReturnModalCheckout(c);
                                setReturnDate('2026-12-05');
                                setReturnCondition('good');
                                setErrorMsg(null);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 rounded"
                            >
                              <ArrowDownLeft className="w-3.5 h-3.5" /> Return
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => deleteCheckout(c)}
                            title="Delete checkout"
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
      </div>

      {/* Equipment Modal */}
      <Modal
        open={equipModalOpen}
        title={editingEquip ? `Edit Asset #${editingEquip.equipment_id}` : 'Register New Equipment Asset'}
        subtitle="Enforces UNIQUE(asset_tag) and CHECK(available_qty >= 0 AND available_qty <= total_qty)"
        onClose={() => setEquipModalOpen(false)}
      >
        <form onSubmit={saveEquip} className="space-y-4">
          <ConstraintBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Asset Tag *</label>
              <input
                type="text"
                required
                value={equipForm.asset_tag}
                onChange={(e) => setEquipForm({ ...equipForm, asset_tag: e.target.value })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Owning Club</label>
              <select
                value={equipForm.club_id}
                onChange={(e) => setEquipForm({ ...equipForm, club_id: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                {clubs.map((c) => (
                  <option key={c.club_id} value={c.club_id}>
                    {c.club_name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Item Name *</label>
            <input
              type="text"
              required
              value={equipForm.item_name}
              onChange={(e) => setEquipForm({ ...equipForm, item_name: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={equipForm.category}
                onChange={(e) => setEquipForm({ ...equipForm, category: e.target.value as EquipmentCategory })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="robotics">Robotics</option>
                <option value="audio_visual">Audio / Visual</option>
                <option value="computing">Computing</option>
                <option value="optics">Optics</option>
                <option value="laboratory">Laboratory</option>
                <option value="sports">Sports</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Condition</label>
              <select
                value={equipForm.condition_status}
                onChange={(e) => setEquipForm({ ...equipForm, condition_status: e.target.value as ConditionStatus })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="excellent">Excellent</option>
                <option value="good">Good</option>
                <option value="fair">Fair</option>
                <option value="maintenance">Maintenance</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Unit Value ($)</label>
              <input
                type="number"
                step="0.01"
                value={equipForm.unit_value}
                onChange={(e) => setEquipForm({ ...equipForm, unit_value: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Total Qty</label>
              <input
                type="number"
                value={equipForm.total_qty}
                onChange={(e) => setEquipForm({ ...equipForm, total_qty: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Available Qty</label>
              <input
                type="number"
                value={equipForm.available_qty}
                onChange={(e) => setEquipForm({ ...equipForm, available_qty: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setEquipModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editingEquip ? 'Update Asset' : 'Create Asset'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Issue Checkout Modal */}
      <Modal
        open={checkoutModalOpen}
        title="Issue Equipment Checkout"
        subtitle="Atomically decrements available_qty and validates due_date >= checkout_date"
        onClose={() => setCheckoutModalOpen(false)}
      >
        <form onSubmit={saveCheckout} className="space-y-4">
          <ConstraintBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Equipment Asset</label>
            <select
              value={checkoutForm.equipment_id}
              onChange={(e) => setCheckoutForm({ ...checkoutForm, equipment_id: Number(e.target.value) })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
            >
              {equipment.map((eq) => (
                <option key={eq.equipment_id} value={eq.equipment_id}>
                  {eq.asset_tag} — {eq.item_name} ({eq.available_qty} avail)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Borrower (Student)</label>
            <select
              value={checkoutForm.student_id}
              onChange={(e) => setCheckoutForm({ ...checkoutForm, student_id: Number(e.target.value) })}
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Linked Event (Optional)</label>
              <select
                value={checkoutForm.event_id ?? ''}
                onChange={(e) =>
                  setCheckoutForm({ ...checkoutForm, event_id: e.target.value ? Number(e.target.value) : null })
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="">General Use (No Event)</option>
                {events.map((ev) => (
                  <option key={ev.event_id} value={ev.event_id}>
                    {ev.event_title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Quantity (&gt;0)</label>
              <input
                type="number"
                value={checkoutForm.qty_checked_out}
                onChange={(e) => setCheckoutForm({ ...checkoutForm, qty_checked_out: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Checkout Date</label>
              <input
                type="date"
                required
                value={checkoutForm.checkout_date}
                onChange={(e) => setCheckoutForm({ ...checkoutForm, checkout_date: e.target.value })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Due Date</label>
              <input
                type="date"
                required
                value={checkoutForm.due_date}
                onChange={(e) => setCheckoutForm({ ...checkoutForm, due_date: e.target.value })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setCheckoutModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50"
            >
              {submitting ? 'Issuing...' : 'Issue Checkout'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Return Equipment Modal */}
      <Modal
        open={Boolean(returnModalCheckout)}
        title={`Return Equipment — Checkout #${returnModalCheckout?.checkout_id ?? ''}`}
        subtitle="Restores available_qty (or flags maintenance if returned damaged)"
        onClose={() => setReturnModalCheckout(null)}
      >
        <form onSubmit={confirmReturn} className="space-y-4">
          <ConstraintBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Return Date</label>
              <input
                type="date"
                required
                value={returnDate}
                onChange={(e) => setReturnDate(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Return Condition</label>
              <select
                value={returnCondition}
                onChange={(e) => setReturnCondition(e.target.value as ReturnCondition)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="excellent">Excellent</option>
                <option value="good">Good</option>
                <option value="fair">Fair</option>
                <option value="damaged">Damaged (Hold for Repair)</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setReturnModalCheckout(null)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-50"
            >
              {submitting ? 'Processing...' : 'Confirm Return'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
