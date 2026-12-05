import { useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import { api, ApiError } from '../api/client.ts';
import { PRESET_SQL_QUERIES, PresetSqlQuery } from '../db/sqlScripts.ts';
import { SqlQueryResult } from '../types/database.ts';
import { ConstraintBanner } from './Modal.tsx';

export function SqlExplorerScreen() {
  const [selectedPreset, setSelectedPreset] = useState<PresetSqlQuery>(PRESET_SQL_QUERIES[0]);
  const [categoryFilter, setCategoryFilter] = useState<'all' | PresetSqlQuery['category']>('all');
  const [sqlText, setSqlText] = useState(PRESET_SQL_QUERIES[0].sql);
  const [result, setResult] = useState<SqlQueryResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  async function executeQuery(queryToRun: string) {
    setRunning(true);
    setErrorMsg(null);
    try {
      const res = await api.runSqlQuery(queryToRun);
      setResult(res);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Query failed');
      setResult(null);
    } finally {
      setRunning(false);
    }
  }

  useEffect(() => {
    executeQuery(PRESET_SQL_QUERIES[0].sql);
  }, []);

  const visiblePresets =
    categoryFilter === 'all'
      ? PRESET_SQL_QUERIES
      : PRESET_SQL_QUERIES.filter((q) => q.category === categoryFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">SQL Query &amp; Views Explorer</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Execute live read-only <span className="font-mono">SELECT</span> queries, multi-table JOINs, aggregates, nested subqueries, and SQL views against current database state.
          </p>
        </div>
        <button
          type="button"
          onClick={() => executeQuery(sqlText)}
          disabled={running}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Play className="w-3.5 h-3.5" /> {running ? 'Running...' : 'Run SQL Query'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Preset Library Sidebar */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="p-3 border-b border-slate-200 space-y-2">
            <div className="text-xs font-semibold text-slate-900">Curated Queries &amp; Views</div>
            <div className="flex flex-wrap gap-1">
              {(['all', 'join', 'aggregate', 'subquery', 'view'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2 py-1 text-[11px] font-medium rounded transition-colors ${
                    categoryFilter === cat ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cat === 'all' ? 'All' : cat === 'subquery' ? 'Subqueries' : cat.charAt(0).toUpperCase() + cat.slice(1) + 's'}
                </button>
              ))}
            </div>
          </div>
          <div className="divide-y divide-slate-200 max-h-[540px] overflow-y-auto">
            {visiblePresets.map((preset) => {
              const active = selectedPreset.id === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setSelectedPreset(preset);
                    setSqlText(preset.sql);
                    executeQuery(preset.sql);
                  }}
                  className={`w-full text-left px-4 py-3 transition-colors ${
                    active ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="text-[11px] font-mono uppercase tracking-wide text-blue-700">
                    {preset.category}
                  </div>
                  <div className="text-xs font-semibold text-slate-900 mt-0.5">{preset.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5 line-clamp-2">{preset.description}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Editor & Result Grid */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700">{selectedPreset.title}</span>
              <span className="font-mono text-slate-500">Tables &amp; 4 Views available</span>
            </div>
            <textarea
              value={sqlText}
              onChange={(e) => setSqlText(e.target.value)}
              rows={11}
              spellCheck={false}
              className="w-full p-4 font-mono text-xs text-slate-900 bg-white focus:outline-none resize-y leading-relaxed"
            />
          </div>

          <ConstraintBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />

          {result && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-600">
                <span className="font-medium text-slate-900">Query Output</span>
                <span className="font-mono tabular-nums">
                  {result.rowCount} row{result.rowCount === 1 ? '' : 's'} · {result.executionMs} ms
                </span>
              </div>
              <div className="overflow-x-auto max-h-[420px]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-mono font-medium text-slate-600">
                      {result.columns.map((col) => (
                        <th key={col} className="py-2 px-3 whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {result.rows.length === 0 ? (
                      <tr>
                        <td colSpan={Math.max(1, result.columns.length)} className="py-6 px-4 text-center text-slate-500">
                          Query returned 0 rows.
                        </td>
                      </tr>
                    ) : (
                      result.rows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/70">
                          {result.columns.map((col) => {
                            const val = row[col];
                            const isNum = typeof val === 'number';
                            return (
                              <td
                                key={col}
                                className={`py-2 px-3 whitespace-nowrap ${
                                  isNum ? 'font-mono tabular-nums text-slate-900' : 'text-slate-700'
                                }`}
                              >
                                {val === null || val === undefined ? (
                                  <span className="font-mono text-slate-400">NULL</span>
                                ) : (
                                  String(val)
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
