import { useEffect, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { api, SqlScriptFile } from '../api/client.ts';

export function SqlScriptsScreen() {
  const [scripts, setScripts] = useState<SqlScriptFile[]>([]);
  const [activeFilename, setActiveFilename] = useState('01_schema.sql');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api.getSqlScripts().then((list) => {
      setScripts(list);
      if (list.length > 0) setActiveFilename(list[0].filename);
    });
  }, []);

  const current = scripts.find((s) => s.filename === activeFilename) ?? scripts[0];

  function copySql() {
    if (!current) return;
    navigator.clipboard.writeText(current.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function downloadSql() {
    if (!current) return;
    const blob = new Blob([current.content], { type: 'application/sql;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = current.filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">PostgreSQL Source Scripts</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Clean, portable PostgreSQL DDL, seed data, analytical views, and report queries ready to run in <span className="font-mono">psql</span>.
          </p>
        </div>
        {current && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={copySql}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy SQL'}
            </button>
            <button
              type="button"
              onClick={downloadSql}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" /> Download {current.filename}
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md w-fit">
        {scripts.map((s) => (
          <button
            key={s.filename}
            type="button"
            onClick={() => setActiveFilename(s.filename)}
            className={`px-3.5 py-1.5 text-xs font-mono font-medium rounded transition-colors whitespace-nowrap ${
              activeFilename === s.filename ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {s.filename}
          </button>
        ))}
      </div>

      {current && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
            <div className="text-sm font-semibold text-slate-900">{current.title}</div>
            <div className="text-xs text-slate-500 mt-0.5">{current.summary}</div>
          </div>
          <pre className="p-5 text-xs font-mono text-slate-800 overflow-x-auto leading-relaxed max-h-[620px] overflow-y-auto">
            <code>{current.content}</code>
          </pre>
        </div>
      )}
    </div>
  );
}
