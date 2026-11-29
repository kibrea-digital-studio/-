import { useMemo, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  Pencil,
  Printer,
  Search,
} from 'lucide-react';
import { formatBDT } from '../lib/seedData';
import type { Member } from '../types/samity';

interface LedgerTableProps {
  members: Member[];
  isAdminView: boolean;
  isPublicOverview?: boolean;
  loading: boolean;
  isSheetConnected?: boolean;
  onEditMember?: (memberId: string) => void;
  onOpenBackupSync?: () => void;
}

type FilterMode = 'all' | 'has_due' | 'active_savings';

export function LedgerTable({
  members,
  isAdminView,
  isPublicOverview = false,
  loading,
  isSheetConnected = false,
  onEditMember,
  onOpenBackupSync,
}: LedgerTableProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');

  const showAllTools = isAdminView || isPublicOverview;

  const filteredMembers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return members.filter((m) => {
      const matchesSearch =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.englishName.toLowerCase().includes(q);
      if (!matchesSearch) return false;
      if (filterMode === 'has_due') return m.prevDue > 0;
      if (filterMode === 'active_savings') return m.months > 0;
      return true;
    });
  }, [members, searchTerm, filterMode]);

  const totals = useMemo(() => {
    return filteredMembers.reduce(
      (acc, m) => ({
        prevDue: acc.prevDue + m.prevDue,
        months: acc.months + m.months,
        currentSavings: acc.currentSavings + m.currentSavings,
        prevDeposit: acc.prevDeposit + m.prevDeposit,
        totalDeposit: acc.totalDeposit + m.totalDeposit,
      }),
      { prevDue: 0, months: 0, currentSavings: 0, prevDeposit: 0, totalDeposit: 0 },
    );
  }, [filteredMembers]);

  const handleExportCsv = () => {
    const headers = [
      'সিরিয়াল',
      'বন্ধুদের নাম',
      'English Name',
      'পূর্বের বকেয়া (BDT)',
      'সঞ্চয় মাস',
      'চলতি বছরের সঞ্চয় (BDT)',
      'পূর্বের জমা (BDT)',
      'সর্বমোট জমা (BDT)',
    ];
    const rows = filteredMembers.map((m) => [
      m.serial,
      m.name,
      m.englishName,
      m.prevDue,
      m.months,
      m.currentSavings,
      m.prevDeposit,
      m.totalDeposit,
    ]);
    const csvContent =
      '\uFEFF' +
      [headers, ...rows]
        .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `bandhu-samity-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
        <div className="h-5 w-40 bg-slate-100 rounded animate-pulse" />
        <div className="h-9 w-full bg-slate-100 rounded animate-pulse" />
        <div className="h-9 w-full bg-slate-100 rounded animate-pulse" />
      </div>
    );
  }

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/80 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2 print:hidden">
        <div className="flex items-center gap-2.5">
          <h2 className="text-sm font-bold text-slate-900">
            {showAllTools ? 'সদস্যদের সঞ্চয় ও বকেয়ার সংক্ষিপ্ত হিসাব' : 'আপনার সঞ্চয় ও বকেয়ার হিসাব'}
          </h2>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            · {filteredMembers.length} জন
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {showAllTools && (
            <>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="নাম খুঁজুন..."
                  aria-label="সদস্য খুঁজুন"
                  className="pl-7 pr-2.5 py-1 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600/20 focus:border-indigo-600 w-32"
                />
              </div>

              <div className="flex items-center gap-0.5 p-0.5 bg-slate-200/70 rounded-lg">
                <button
                  type="button"
                  onClick={() => setFilterMode('all')}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filterMode === 'all'
                      ? 'bg-white text-indigo-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  সকল ({members.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode('has_due')}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filterMode === 'has_due'
                      ? 'bg-white text-rose-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  বকেয়া
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode('active_savings')}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filterMode === 'active_savings'
                      ? 'bg-white text-emerald-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  সঞ্চয়ী
                </button>
              </div>
            </>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            প্রিন্ট
          </button>

          {showAllTools && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
          )}

          {onOpenBackupSync && (
            <button
              type="button"
              onClick={onOpenBackupSync}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isSheetConnected
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800'
                  : 'bg-gradient-to-r from-indigo-700 to-indigo-900 hover:from-indigo-800 hover:to-slate-900'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              {isSheetConnected ? 'Google Sheet সংযুক্ত' : 'Google Sheet সিঙ্ক'}
            </button>
          )}
        </div>
      </div>

      {filteredMembers.length === 0 ? (
        <div className="p-8 text-center">
          <p className="text-sm font-medium text-slate-700">কোনো সদস্যের তথ্য পাওয়া যায়নি</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-gradient-to-r from-indigo-950 via-slate-900 to-emerald-950 text-white text-xs">
                <th className="py-2.5 px-3.5 text-center font-semibold whitespace-nowrap">সিরিয়াল</th>
                <th className="py-2.5 px-3.5 text-left font-semibold whitespace-nowrap">সদস্যের নাম</th>
                <th className="py-2.5 px-3.5 text-right font-semibold whitespace-nowrap">পূর্বের বকেয়া (৳)</th>
                <th className="py-2.5 px-3.5 text-center font-semibold whitespace-nowrap">সঞ্চয় মাস</th>
                <th className="py-2.5 px-3.5 text-right font-semibold whitespace-nowrap">চলতি বছরের সঞ্চয় (৳)</th>
                <th className="py-2.5 px-3.5 text-right font-semibold whitespace-nowrap">পূর্বের জমা (৳)</th>
                <th className="py-2.5 px-3.5 text-right font-semibold whitespace-nowrap">সর্বমোট জমা (৳)</th>
                {isAdminView && onEditMember && (
                  <th className="py-2.5 px-3.5 text-center font-semibold whitespace-nowrap print:hidden">সম্পাদনা</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMembers.map((m, idx) => (
                <tr
                  key={m.id}
                  className="even:bg-slate-50/60 hover:bg-indigo-50/40 transition-colors"
                >
                  <td className="py-2 px-3.5 text-center font-mono tabular-nums text-xs font-semibold text-indigo-700">
                    {idx + 1}
                  </td>
                  <td className="py-2 px-3.5 text-left whitespace-nowrap">
                    <span className="font-semibold text-slate-900">{m.name}</span>
                    <span className="ml-1.5 text-xs text-slate-400">({m.englishName})</span>
                  </td>
                  <td
                    className={`py-2 px-3.5 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                      m.prevDue > 0 ? 'text-rose-600' : 'text-emerald-600'
                    }`}
                  >
                    {formatBDT(m.prevDue)} ৳
                  </td>
                  <td className="py-2 px-3.5 text-center font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {m.months} মাস
                  </td>
                  <td className="py-2 px-3.5 text-right font-mono tabular-nums font-semibold text-indigo-700 whitespace-nowrap">
                    {formatBDT(m.currentSavings)} ৳
                  </td>
                  <td className="py-2 px-3.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {formatBDT(m.prevDeposit)} ৳
                  </td>
                  <td className="py-2 px-3.5 text-right font-mono tabular-nums font-bold text-emerald-700 whitespace-nowrap">
                    {formatBDT(m.totalDeposit)} ৳
                  </td>
                  {isAdminView && onEditMember && (
                    <td className="py-2 px-3.5 text-center whitespace-nowrap print:hidden">
                      <button
                        type="button"
                        onClick={() => onEditMember(m.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-md transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        আপডেট
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
            {showAllTools && filteredMembers.length > 1 && (
              <tfoot>
                <tr className="bg-emerald-50/75 border-t border-emerald-200 font-bold text-slate-900">
                  <td className="py-2 px-3.5 text-center text-xs text-slate-500">—</td>
                  <td className="py-2 px-3.5 text-left text-xs text-slate-800">
                    সর্বমোট ({filteredMembers.length} জন)
                  </td>
                  <td className="py-2 px-3.5 text-right font-mono tabular-nums text-rose-700 whitespace-nowrap">
                    {formatBDT(totals.prevDue)} ৳
                  </td>
                  <td className="py-2 px-3.5 text-center font-mono tabular-nums text-slate-800 whitespace-nowrap">
                    {totals.months} মাস
                  </td>
                  <td className="py-2 px-3.5 text-right font-mono tabular-nums text-indigo-800 whitespace-nowrap">
                    {formatBDT(totals.currentSavings)} ৳
                  </td>
                  <td className="py-2 px-3.5 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                    {formatBDT(totals.prevDeposit)} ৳
                  </td>
                  <td className="py-2 px-3.5 text-right font-mono tabular-nums text-emerald-800 whitespace-nowrap">
                    {formatBDT(totals.totalDeposit)} ৳
                  </td>
                  {isAdminView && onEditMember && <td className="py-2 px-3.5 print:hidden" />}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
    </section>
  );
}
