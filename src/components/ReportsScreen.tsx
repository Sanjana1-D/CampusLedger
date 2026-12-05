import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { api } from '../api/client.ts';
import {
  AggregateMetricsSummary,
  ClubFeeBudgetReportRow,
  EquipmentOverdueReportRow,
  StudentParticipationReportRow,
} from '../types/database.ts';

interface ReportsScreenProps {
  aggregates: AggregateMetricsSummary;
  refreshSignal: number;
  onRefreshAll: () => Promise<void>;
}

type ReportTab = 'club-fees' | 'equipment-overdue' | 'student-participation';

function exportCsv(filename: string, rows: Array<Record<string, unknown>>) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.join(','),
    ...rows.map((r) =>
      headers
        .map((h) => {
          const val = r[h] ?? '';
          const str = String(val).replace(/"/g, '""');
          return `"${str}"`;
        })
        .join(',')
    ),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ReportsScreen({ aggregates, refreshSignal, onRefreshAll }: ReportsScreenProps) {
  const [activeTab, setActiveTab] = useState<ReportTab>('club-fees');
  const [clubFees, setClubFees] = useState<ClubFeeBudgetReportRow[]>([]);
  const [equipOverdue, setEquipOverdue] = useState<EquipmentOverdueReportRow[]>([]);
  const [studentPart, setStudentPart] = useState<StudentParticipationReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [onlyPendingFees, setOnlyPendingFees] = useState(false);
  const [onlyUnreturned, setOnlyUnreturned] = useState(false);
  const [onlyRiskStudents, setOnlyRiskStudents] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      api.getClubFeeReport(),
      api.getEquipmentOverdueReport(),
      api.getStudentParticipationReport(),
    ])
      .then(([cf, eo, sp]) => {
        if (!active) return;
        setClubFees(cf);
        setEquipOverdue(eo);
        setStudentPart(sp);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshSignal]);

  const visibleClubFees = onlyPendingFees ? clubFees.filter((r) => r.pending_fee_balance > 0) : clubFees;
  const visibleEquip = onlyUnreturned ? equipOverdue.filter((r) => r.returned_date === null) : equipOverdue;
  const visibleStudents = onlyRiskStudents
    ? studentPart.filter((s) => s.unpaid_dues > 0 || s.overdue_items > 0)
    : studentPart;

  async function quickReturn(checkoutId: number) {
    await api.updateCheckout(checkoutId, {
      returned_date: '2026-12-05',
      return_condition: 'good',
      checkout_status: 'returned',
    });
    await onRefreshAll();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Executive Relational Reports</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Live SQL-backed reports combining multi-table JOINs, aggregate functions (<span className="font-mono">COUNT, SUM, AVG, MIN, MAX</span>), and nested subqueries.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (activeTab === 'club-fees') exportCsv('club_fee_budget_report.csv', visibleClubFees.map((r) => ({ ...r })));
            if (activeTab === 'equipment-overdue') exportCsv('equipment_overdue_report.csv', visibleEquip.map((r) => ({ ...r })));
            if (activeTab === 'student-participation') exportCsv('student_participation_report.csv', visibleStudents.map((r) => ({ ...r })));
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" /> Export CSV
        </button>
      </div>

      {/* Aggregate Metrics Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Club Fee Aggregates</div>
          <div className="mt-1.5 text-lg font-semibold font-mono tabular-nums text-slate-900">
            ${aggregates.fees.total_collected.toFixed(2)}{' '}
            <span className="text-xs font-normal text-slate-500">/ ${aggregates.fees.total_due.toFixed(2)} due</span>
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-red-700">
            Pending: ${aggregates.fees.total_pending.toFixed(2)} ({aggregates.fees.pending_memberships_count} memberships)
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Equipment Valuation Aggregates</div>
          <div className="mt-1.5 text-lg font-semibold font-mono tabular-nums text-slate-900">
            ${aggregates.equipment.total_inventory_value.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-slate-600">
            Avg ${aggregates.equipment.avg_unit_value.toFixed(2)} · Min ${aggregates.equipment.min_unit_value} · Max ${aggregates.equipment.max_unit_value}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Academic Standing Aggregates</div>
          <div className="mt-1.5 text-lg font-semibold font-mono tabular-nums text-slate-900">
            {aggregates.students.avg_gpa.toFixed(2)} Avg GPA
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-slate-600">
            Min {aggregates.students.min_gpa.toFixed(2)} · Max {aggregates.students.max_gpa.toFixed(2)} · {aggregates.students.total_students} students
          </div>
        </div>
      </div>

      {/* Report Selector Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
          <button
            type="button"
            onClick={() => setActiveTab('club-fees')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              activeTab === 'club-fees' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            1. Club Fee &amp; Budget Report
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('equipment-overdue')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              activeTab === 'equipment-overdue' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            2. Equipment Checkout / Overdue Report
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('student-participation')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              activeTab === 'student-participation' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            3. Student Participation Report
          </button>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={
              activeTab === 'club-fees'
                ? onlyPendingFees
                : activeTab === 'equipment-overdue'
                  ? onlyUnreturned
                  : onlyRiskStudents
            }
            onChange={(e) => {
              if (activeTab === 'club-fees') setOnlyPendingFees(e.target.checked);
              if (activeTab === 'equipment-overdue') setOnlyUnreturned(e.target.checked);
              if (activeTab === 'student-participation') setOnlyRiskStudents(e.target.checked);
            }}
            className="rounded border-slate-300 text-blue-700"
          />
          {activeTab === 'club-fees'
            ? 'Show only clubs with pending dues'
            : activeTab === 'equipment-overdue'
              ? 'Show only unreturned equipment'
              : 'Show only students with pending dues or overdue gear'}
        </label>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-xs text-slate-500">
          Computing relational report...
        </div>
      ) : activeTab === 'club-fees' ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-mono text-slate-500">Source: v_club_fee_budget_summary</span>
            <span className="text-xs text-slate-500">{visibleClubFees.length} clubs</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-4">Club</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Members</th>
                  <th className="py-2.5 px-4 text-right">Annual Budget</th>
                  <th className="py-2.5 px-4 text-right">Event Spend</th>
                  <th className="py-2.5 px-4 text-right">Remaining</th>
                  <th className="py-2.5 px-4 text-right">Fees Due</th>
                  <th className="py-2.5 px-4 text-right">Collected</th>
                  <th className="py-2.5 px-4 text-right">Pending</th>
                  <th className="py-2.5 px-4 text-right">Collection %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {visibleClubFees.map((r) => (
                  <tr key={r.club_id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{r.club_name}</div>
                      <div className="font-mono text-slate-400">{r.club_code}</div>
                    </td>
                    <td className="py-2.5 px-4 capitalize text-slate-700">{r.club_status}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right">{r.member_count}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right">${r.annual_budget.toFixed(2)}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-600">${r.committed_event_budget.toFixed(2)}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right font-medium text-slate-900">${r.remaining_budget.toFixed(2)}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right">${r.total_fees_due.toFixed(2)}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right text-emerald-700">${r.total_fees_collected.toFixed(2)}</td>
                    <td className={`py-2.5 px-4 font-mono tabular-nums text-right font-semibold ${r.pending_fee_balance > 0 ? 'text-red-700' : 'text-slate-400'}`}>
                      ${r.pending_fee_balance.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right">{r.collection_rate_pct.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'equipment-overdue' ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-mono text-slate-500">Source: v_equipment_overdue_ledger (4-table JOIN)</span>
            <span className="text-xs text-slate-500">{visibleEquip.length} checkouts</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-4">Asset</th>
                  <th className="py-2.5 px-4">Owning Club</th>
                  <th className="py-2.5 px-4">Borrower</th>
                  <th className="py-2.5 px-4">Event Context</th>
                  <th className="py-2.5 px-4 text-right">Qty</th>
                  <th className="py-2.5 px-4 text-right">Exposure</th>
                  <th className="py-2.5 px-4">Due Date</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {visibleEquip.map((r) => (
                  <tr key={r.checkout_id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{r.item_name}</div>
                      <div className="font-mono text-slate-400">{r.asset_tag}</div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">{r.owning_club}</td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{r.borrower_name}</div>
                      <div className="text-slate-500">{r.borrower_email}</div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{r.event_context}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right">{r.qty_checked_out}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right font-medium text-slate-900">
                      ${r.exposure_value.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">{r.due_date}</td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      {r.checkout_status === 'overdue' ? (
                        <span className="font-mono font-semibold text-red-700">OVERDUE · {r.days_overdue}d</span>
                      ) : r.checkout_status === 'returned' ? (
                        <span className="text-emerald-700 font-medium">Returned ({r.returned_date})</span>
                      ) : (
                        <span className="text-amber-700 font-medium">Checked Out</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      {r.returned_date === null ? (
                        <button
                          type="button"
                          onClick={() => quickReturn(r.checkout_id)}
                          className="text-xs font-medium text-emerald-700 hover:text-emerald-900"
                        >
                          Mark Returned
                        </button>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-mono text-slate-500">Source: v_student_participation_matrix + scalar GPA subquery</span>
            <span className="text-xs text-slate-500">{visibleStudents.length} students</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-4">Student</th>
                  <th className="py-2.5 px-4">Major &amp; Class</th>
                  <th className="py-2.5 px-4 text-right">GPA</th>
                  <th className="py-2.5 px-4 text-right">Clubs</th>
                  <th className="py-2.5 px-4 text-right">Officer Roles</th>
                  <th className="py-2.5 px-4 text-right">Events Reg / Att</th>
                  <th className="py-2.5 px-4 text-right">Unpaid Dues</th>
                  <th className="py-2.5 px-4 text-right">Unreturned Gear</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {visibleStudents.map((s) => (
                  <tr key={s.student_id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{s.full_name}</div>
                      <div className="font-mono text-slate-400">
                        {s.student_code} · {s.enrollment_status}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">
                      {s.major} · {s.grad_year}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right">
                      <span className="font-medium text-slate-900">{s.gpa.toFixed(2)}</span>
                      {s.above_avg_gpa && <span className="text-emerald-700 ml-1" title="Above campus average GPA">↑</span>}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right">{s.clubs_joined}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right">{s.leadership_roles}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right">
                      {s.events_registered} / <span className="font-medium text-slate-900">{s.events_attended}</span>
                    </td>
                    <td className={`py-2.5 px-4 font-mono tabular-nums text-right font-medium ${s.unpaid_dues > 0 ? 'text-red-700' : 'text-slate-400'}`}>
                      ${s.unpaid_dues.toFixed(2)}
                    </td>
                    <td className={`py-2.5 px-4 font-mono tabular-nums text-right font-medium ${s.overdue_items > 0 ? 'text-red-700' : s.active_unreturned_items > 0 ? 'text-amber-700' : 'text-slate-400'}`}>
                      {s.active_unreturned_items}
                      {s.overdue_items > 0 ? ` (${s.overdue_items} overdue)` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
