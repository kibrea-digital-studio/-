import { Trash2 } from 'lucide-react';
import { formatBDT } from '../lib/seedData';
import type { SavingsTransaction } from '../types/samity';

interface TransactionsViewProps {
  transactions: SavingsTransaction[];
  isAdminView: boolean;
  onDeleteTransaction?: (txId: string) => Promise<void>;
}

const TYPE_LABEL: Record<SavingsTransaction['type'], string> = {
  deposit: 'মাসিক সঞ্চয় জমা',
  due_payment: 'বকেয়া পরিশোধ',
  adjustment: 'হিসাব সমন্বয়',
};

export function TransactionsView({
  transactions,
  isAdminView,
  onDeleteTransaction,
}: TransactionsViewProps) {
  const formatDate = (tx: SavingsTransaction) => {
    if (!tx.createdAt) return 'এইমাত্র';
    try {
      return tx.createdAt.toDate().toLocaleDateString('bn-BD', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return 'সম্প্রতি';
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-slate-900">লেনদেন ও জমার ইতিহাস</h2>
          <p className="text-xs text-slate-500">সাম্প্রতিক সঞ্চয় জমা এবং বকেয়া পরিশোধের স্থায়ী রেকর্ড</p>
        </div>
        <span className="text-xs font-mono tabular-nums font-semibold text-indigo-700">
          মোট {transactions.length}টি রেকর্ড
        </span>
      </div>

      {transactions.length === 0 ? (
        <div className="p-8 text-center">
          <p className="text-sm font-medium text-slate-700">
            এখনো কোনো নতুন লেনদেন যুক্ত করা হয়নি
          </p>
          <p className="text-xs text-slate-500 mt-1">
            অ্যাডমিন প্যানেল থেকে সঞ্চয় বা বকেয়া আপডেট করলে এখানে স্বয়ংক্রিয়ভাবে রেকর্ড সংরক্ষিত হবে।
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto max-h-[420px]">
          <table className="w-full text-sm border-collapse">
            <thead className="sticky top-0">
              <tr className="bg-gradient-to-r from-indigo-950 via-slate-900 to-emerald-950 text-white text-xs">
                <th className="py-2.5 px-3.5 text-left font-semibold whitespace-nowrap">তারিখ</th>
                <th className="py-2.5 px-3.5 text-left font-semibold whitespace-nowrap">সদস্য</th>
                <th className="py-2.5 px-3.5 text-left font-semibold whitespace-nowrap">ধরন</th>
                <th className="py-2.5 px-3.5 text-right font-semibold whitespace-nowrap">পরিমাণ (৳)</th>
                <th className="py-2.5 px-3.5 text-center font-semibold whitespace-nowrap">মাস</th>
                <th className="py-2.5 px-3.5 text-left font-semibold">মন্তব্য</th>
                {isAdminView && onDeleteTransaction && (
                  <th className="py-2.5 px-3.5 text-center font-semibold whitespace-nowrap">মুছুন</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transactions.map((tx) => (
                <tr key={tx.id} className="even:bg-slate-50/60 hover:bg-indigo-50/40 transition-colors">
                  <td className="py-2 px-3.5 text-xs text-slate-600 whitespace-nowrap">
                    {formatDate(tx)}
                  </td>
                  <td className="py-2 px-3.5 font-semibold text-slate-900 whitespace-nowrap">
                    {tx.memberName}
                  </td>
                  <td className="py-2 px-3.5 text-xs font-medium text-indigo-700 whitespace-nowrap">
                    {TYPE_LABEL[tx.type]}
                  </td>
                  <td
                    className={`py-2 px-3.5 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                      tx.amount >= 0 ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {tx.amount >= 0 ? '+' : ''}
                    {formatBDT(tx.amount)} ৳
                  </td>
                  <td className="py-2 px-3.5 text-center font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    {tx.monthsAdded > 0 ? `+${tx.monthsAdded}` : tx.monthsAdded}
                  </td>
                  <td className="py-2 px-3.5 text-xs text-slate-600 max-w-xs truncate">
                    {tx.note || '—'}
                  </td>
                  {isAdminView && onDeleteTransaction && (
                    <td className="py-2 px-3.5 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void onDeleteTransaction(tx.id)}
                        aria-label={`${tx.memberName} লেনদেন মুছুন`}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
