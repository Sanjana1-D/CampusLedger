import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Building2,
  CalendarDays,
  Database,
  FileCode2,
  LayoutDashboard,
  Menu,
  PackageCheck,
  RotateCcw,
  TerminalSquare,
  Users,
  X,
} from 'lucide-react';
import { api } from './api/client.ts';
import { ClubsScreen } from './components/ClubsScreen.tsx';
import { EquipmentScreen } from './components/EquipmentScreen.tsx';
import { EventsScreen } from './components/EventsScreen.tsx';
import { NavTab, OverviewScreen } from './components/OverviewScreen.tsx';
import { ReportsScreen } from './components/ReportsScreen.tsx';
import { SqlExplorerScreen } from './components/SqlExplorerScreen.tsx';
import { SqlScriptsScreen } from './components/SqlScriptsScreen.tsx';
import { StudentsScreen } from './components/StudentsScreen.tsx';
import { AggregateMetricsSummary, DatabaseState } from './types/database.ts';

const NAV_GROUPS: Array<{
  label: string;
  items: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }>;
}> = [
  {
    label: 'Architecture',
    items: [{ id: 'overview', label: 'Overview & Schema', icon: LayoutDashboard }],
  },
  {
    label: 'Registry (CRUD)',
    items: [
      { id: 'students', label: 'Students', icon: Users },
      { id: 'clubs', label: 'Clubs & Memberships', icon: Building2 },
      { id: 'events', label: 'Events & RSVPs', icon: CalendarDays },
      { id: 'equipment', label: 'Equipment & Loans', icon: PackageCheck },
    ],
  },
  {
    label: 'SQL & Reporting',
    items: [
      { id: 'reports', label: 'Executive Reports', icon: BarChart3 },
      { id: 'sql-explorer', label: 'SQL & Views Explorer', icon: TerminalSquare },
      { id: 'sql-scripts', label: 'PostgreSQL Scripts', icon: FileCode2 },
    ],
  },
];

const TAB_LABELS: Record<NavTab, string> = {
  overview: 'Overview & Schema',
  students: 'Students',
  clubs: 'Clubs & Memberships',
  events: 'Events & Registrations',
  equipment: 'Equipment & Checkouts',
  reports: 'Executive Reports',
  'sql-explorer': 'SQL & Views Explorer',
  'sql-scripts': 'PostgreSQL Scripts',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [data, setData] = useState<DatabaseState | null>(null);
  const [aggregates, setAggregates] = useState<AggregateMetricsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const loadSnapshot = useCallback(async () => {
    try {
      const res = await api.getSnapshot();
      setData(res.data);
      setAggregates(res.aggregates);
      setLoadError(null);
      setRefreshSignal((n) => n + 1);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load database state');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSnapshot();
  }, [loadSnapshot]);

  async function handleResetDemo() {
    setResetting(true);
    try {
      const res = await api.resetDemoData();
      setData(res.data);
      setAggregates(res.aggregates);
      setRefreshSignal((n) => n + 1);
    } finally {
      setResetting(false);
    }
  }

  function handleNavClick(tab: NavTab) {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        <div className="h-14 px-5 flex items-center gap-2.5 border-b border-slate-200">
          <Database className="w-4 h-4 text-blue-700 shrink-0" />
          <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            CampusLedger
          </span>
        </div>
        <nav className="flex-1 px-3 py-5 space-y-6 overflow-y-auto" aria-label="Primary navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="px-3 mb-2 text-xs font-medium text-slate-400">{group.label}</div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavClick(item.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-blue-50 text-blue-800'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        <div className="p-4 border-t border-slate-200">
          <button
            type="button"
            onClick={handleResetDemo}
            disabled={resetting}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {resetting ? 'Resetting...' : 'Reset Seed Data'}
          </button>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-[80vw] bg-white border-r border-slate-200 flex flex-col z-10">
            <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200">
              <span className="font-display text-base font-bold text-slate-900">CampusLedger</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900"
                aria-label="Close navigation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
              {NAV_GROUPS.map((group) => (
                <div key={group.label}>
                  <div className="px-3 mb-1.5 text-xs font-medium text-slate-400">{group.label}</div>
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNavClick(item.id)}
                          className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium rounded-md ${
                            active ? 'bg-blue-50 text-blue-800' : 'text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-8 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
              <span className="font-medium text-slate-700 whitespace-nowrap">CampusLedger</span>
              <span aria-hidden="true">/</span>
              <span className="font-medium text-slate-900 truncate">{TAB_LABELS[activeTab]}</span>
            </div>
          </div>

          <nav className="hidden xl:flex items-center gap-6 text-xs font-medium text-slate-600">
            <button
              type="button"
              onClick={() => handleNavClick('students')}
              className="hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              Students
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('clubs')}
              className="hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              Clubs
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('events')}
              className="hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              Events
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('equipment')}
              className="hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              Equipment
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => handleNavClick('reports')}
              className="px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              View Reports
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {loading ? (
            <div className="space-y-4">
              <div className="h-8 w-64 bg-slate-200 rounded animate-pulse" />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-28 bg-white border border-slate-200 rounded-lg animate-pulse" />
                ))}
              </div>
              <div className="h-72 bg-white border border-slate-200 rounded-lg animate-pulse" />
            </div>
          ) : loadError || !data || !aggregates ? (
            <div className="bg-white border border-red-200 rounded-lg p-6 text-sm text-red-800">
              <div className="font-semibold">Failed to load relational store</div>
              <p className="text-xs mt-1">{loadError}</p>
              <button
                type="button"
                onClick={loadSnapshot}
                className="mt-3 px-4 py-2 text-xs font-medium text-white bg-red-700 rounded-md hover:bg-red-800"
              >
                Retry
              </button>
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewScreen data={data} aggregates={aggregates} onNavigate={handleNavClick} />
              )}
              {activeTab === 'students' && (
                <StudentsScreen students={data.students} onRefresh={loadSnapshot} />
              )}
              {activeTab === 'clubs' && (
                <ClubsScreen
                  clubs={data.clubs}
                  memberships={data.club_memberships}
                  students={data.students}
                  onRefresh={loadSnapshot}
                />
              )}
              {activeTab === 'events' && (
                <EventsScreen
                  events={data.events}
                  registrations={data.event_registrations}
                  clubs={data.clubs}
                  students={data.students}
                  onRefresh={loadSnapshot}
                />
              )}
              {activeTab === 'equipment' && (
                <EquipmentScreen
                  equipment={data.equipment_inventory}
                  checkouts={data.equipment_checkouts}
                  clubs={data.clubs}
                  students={data.students}
                  events={data.events}
                  onRefresh={loadSnapshot}
                />
              )}
              {activeTab === 'reports' && (
                <ReportsScreen
                  aggregates={aggregates}
                  refreshSignal={refreshSignal}
                  onRefreshAll={loadSnapshot}
                />
              )}
              {activeTab === 'sql-explorer' && <SqlExplorerScreen />}
              {activeTab === 'sql-scripts' && <SqlScriptsScreen />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
