import { AggregateMetricsSummary, DatabaseState } from '../types/database.ts';
import { ArrowRight } from 'lucide-react';

export type NavTab =
  | 'overview'
  | 'students'
  | 'clubs'
  | 'events'
  | 'equipment'
  | 'reports'
  | 'sql-explorer'
  | 'sql-scripts';

interface OverviewScreenProps {
  data: DatabaseState;
  aggregates: AggregateMetricsSummary;
  onNavigate: (tab: NavTab) => void;
}

const SCHEMA_TABLES = [
  {
    name: 'students',
    pk: 'student_id (SERIAL)',
    fks: [],
    constraints: ['UNIQUE(student_code, email)', 'CHECK(gpa 0..4)', 'CHECK(grad_year 2024..2034)', 'DEFAULT enrollment_status'],
    description: 'Master student directory with academic standing.',
  },
  {
    name: 'clubs',
    pk: 'club_id (SERIAL)',
    fks: [],
    constraints: ['UNIQUE(club_code, club_name)', 'CHECK(annual_budget >= 0)', 'CHECK(membership_fee >= 0)', 'DEFAULT status'],
    description: 'Chartered campus clubs, advisors, and annual budgets.',
  },
  {
    name: 'club_memberships',
    pk: 'membership_id (SERIAL)',
    fks: ['student_id -> students (CASCADE)', 'club_id -> clubs (CASCADE)'],
    constraints: ['UNIQUE(student_id, club_id)', 'CHECK(fee_paid <= fee_due)', 'CHECK(role, payment_status)'],
    description: '3NF junction resolving M:N student-club ties and dues.',
  },
  {
    name: 'events',
    pk: 'event_id (SERIAL)',
    fks: ['club_id -> clubs (CASCADE)'],
    constraints: ['UNIQUE(club_id, event_title, event_date)', 'CHECK(max_capacity > 0)', 'CHECK(allocated_budget >= 0)'],
    description: 'Club workshops, showcases, competitions, and capacity.',
  },
  {
    name: 'event_registrations',
    pk: 'registration_id (SERIAL)',
    fks: ['event_id -> events (CASCADE)', 'student_id -> students (CASCADE)'],
    constraints: ['UNIQUE(event_id, student_id)', 'CHECK(attendance_status)', 'CHECK(fee_paid >= 0)'],
    description: '3NF junction tracking event RSVPs and attendance.',
  },
  {
    name: 'equipment_inventory',
    pk: 'equipment_id (SERIAL)',
    fks: ['club_id -> clubs (RESTRICT)'],
    constraints: ['UNIQUE(asset_tag)', 'CHECK(available_qty <= total_qty)', 'CHECK(unit_value >= 0)'],
    description: 'Serialized asset lines, valuation, and stock counts.',
  },
  {
    name: 'equipment_checkouts',
    pk: 'checkout_id (SERIAL)',
    fks: ['equipment_id -> equipment (RESTRICT)', 'student_id -> students (RESTRICT)', 'event_id -> events (SET NULL)'],
    constraints: ['CHECK(qty_checked_out > 0)', 'CHECK(due_date >= checkout_date)', 'CHECK(returned_date >= checkout_date)'],
    description: 'Equipment loans, due dates, return condition, and overdue state.',
  },
];

export function OverviewScreen({ data, aggregates, onNavigate }: OverviewScreenProps) {
  const pendingMemberships = data.club_memberships.filter(
    (m) => m.payment_status === 'pending' || m.payment_status === 'partial'
  );
  const overdueCheckouts = data.equipment_checkouts.filter((c) => c.checkout_status === 'overdue');
  const studentsMap = new Map(data.students.map((s) => [s.student_id, s]));
  const clubsMap = new Map(data.clubs.map((c) => [c.club_id, c]));
  const equipMap = new Map(data.equipment_inventory.map((e) => [e.equipment_id, e]));

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Campus Operations &amp; 3NF Relational Registry
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Centralized PostgreSQL-modeled ledger governing student rosters, chartered clubs, dues collection, campus events, and shared equipment custody.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            Open Executive Reports
          </button>
          <button
            type="button"
            onClick={() => onNavigate('sql-explorer')}
            className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap"
          >
            Run SQL Queries
          </button>
        </div>
      </div>

      {/* Aggregate KPI Strip */}
      <section aria-label="Aggregate summary metrics">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="text-xs font-medium text-slate-500">Chartered Clubs &amp; Budgets</div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
                ${aggregates.clubs.combined_annual_budget.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </span>
              <span className="text-xs font-mono tabular-nums text-slate-600">
                {aggregates.clubs.total_clubs} clubs
              </span>
            </div>
            <div className="mt-2 text-xs text-slate-500 font-mono tabular-nums">
              Avg ${aggregates.clubs.avg_club_budget.toLocaleString('en-US', { minimumFractionDigits: 2 })} · Fee ${aggregates.clubs.min_membership_fee}–${aggregates.clubs.max_membership_fee}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="text-xs font-medium text-slate-500">Pending Membership Dues</div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-semibold font-mono tabular-nums text-red-700">
                ${aggregates.fees.total_pending.toFixed(2)}
              </span>
              <span className="text-xs font-mono tabular-nums text-slate-600">
                {aggregates.fees.pending_memberships_count} accounts
              </span>
            </div>
            <div className="mt-2 text-xs text-slate-500 font-mono tabular-nums">
              Collected ${aggregates.fees.total_collected.toFixed(2)} of ${aggregates.fees.total_due.toFixed(2)} due
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="text-xs font-medium text-slate-500">Equipment Valuation &amp; Stock</div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
                ${aggregates.equipment.total_inventory_value.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </span>
              <span className="text-xs font-mono tabular-nums text-slate-600">
                {aggregates.equipment.available_units}/{aggregates.equipment.total_units} avail
              </span>
            </div>
            <div className="mt-2 text-xs text-slate-500 font-mono tabular-nums">
              {aggregates.equipment.asset_lines} asset lines · {overdueCheckouts.length} overdue loans
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="text-xs font-medium text-slate-500">Student Roster &amp; Academic Avg</div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {aggregates.students.total_students} Students
              </span>
              <span className="text-xs font-mono tabular-nums text-slate-600">
                Avg {aggregates.students.avg_gpa.toFixed(2)} GPA
              </span>
            </div>
            <div className="mt-2 text-xs text-slate-500 font-mono tabular-nums">
              Range {aggregates.students.min_gpa.toFixed(2)}–{aggregates.students.max_gpa.toFixed(2)} · {data.events.length} events
            </div>
          </div>
        </div>
      </section>

      {/* Edge Cases Requiring Attention */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Overdue &amp; Unreturned Equipment</h2>
              <p className="text-xs text-slate-500">Active loans past return deadline</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('equipment')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900"
            >
              Manage Checkouts <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-200">
            {overdueCheckouts.length === 0 ? (
              <div className="px-5 py-6 text-xs text-slate-500">All checked-out equipment is within its due date.</div>
            ) : (
              overdueCheckouts.map((c) => {
                const eq = equipMap.get(c.equipment_id);
                const st = studentsMap.get(c.student_id);
                return (
                  <div key={c.checkout_id} className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {eq?.item_name} <span className="text-xs font-mono text-slate-500">({eq?.asset_tag})</span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {st?.full_name} · {st?.email} · Qty <span className="font-mono tabular-nums">{c.qty_checked_out}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-mono font-semibold text-red-700">OVERDUE</div>
                      <div className="text-xs font-mono tabular-nums text-slate-500">Due {c.due_date}</div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Pending &amp; Partial Club Fees</h2>
              <p className="text-xs text-slate-500">Outstanding member balances across clubs</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('clubs')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900"
            >
              Manage Dues <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-200">
            {pendingMemberships.length === 0 ? (
              <div className="px-5 py-6 text-xs text-slate-500">No pending or partial membership fees.</div>
            ) : (
              pendingMemberships.map((m) => {
                const st = studentsMap.get(m.student_id);
                const cl = clubsMap.get(m.club_id);
                const owed = (m.fee_due - m.fee_paid).toFixed(2);
                return (
                  <div key={m.membership_id} className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {st?.full_name}{' '}
                        <span className="text-xs font-normal text-slate-500">in {cl?.club_name}</span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Role: {m.role} · Paid <span className="font-mono tabular-nums">${m.fee_paid.toFixed(2)}</span> / $
                        <span className="font-mono tabular-nums">{m.fee_due.toFixed(2)}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`text-xs font-mono font-semibold ${
                          m.payment_status === 'pending' ? 'text-red-700' : 'text-amber-700'
                        }`}
                      >
                        {m.payment_status.toUpperCase()}
                      </div>
                      <div className="text-xs font-mono tabular-nums text-slate-600">-${owed} owed</div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* 3NF Schema Architecture Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Normalized 3NF Relational Schema Map</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Seven tables enforcing entity integrity, referential integrity, domain checks, and zero transitive dependencies.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('sql-scripts')}
            className="text-xs font-medium text-blue-700 hover:text-blue-900 whitespace-nowrap"
          >
            Inspect DDL Scripts
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4">Table</th>
                <th className="py-2.5 px-4">Primary Key</th>
                <th className="py-2.5 px-4">Foreign Keys</th>
                <th className="py-2.5 px-4">Integrity Constraints</th>
                <th className="py-2.5 px-4 text-right">Rows</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {SCHEMA_TABLES.map((tbl) => {
                const count = (data[tbl.name as keyof DatabaseState] as unknown[]).length;
                return (
                  <tr key={tbl.name} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900 align-top">
                      <div>{tbl.name}</div>
                      <div className="font-sans font-normal text-slate-500 mt-0.5 max-w-[220px]">{tbl.description}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700 align-top whitespace-nowrap">{tbl.pk}</td>
                    <td className="py-3 px-4 font-mono text-slate-600 align-top">
                      {tbl.fks.length === 0 ? (
                        <span className="text-slate-400">Independent entity</span>
                      ) : (
                        <ul className="space-y-0.5">
                          {tbl.fks.map((fk) => (
                            <li key={fk}>{fk}</li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 align-top">
                      {tbl.constraints.join(' · ')}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums font-semibold text-slate-900 text-right align-top">
                      {count}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
