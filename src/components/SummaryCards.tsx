import { AlertCircle, Banknote, PiggyBank, Wallet } from 'lucide-react';
import { formatBDT } from '../lib/seedData';
import type { SamitySettings } from '../types/samity';

interface SummaryCardsProps {
  settings: SamitySettings;
}

export function SummaryCards({ settings }: SummaryCardsProps) {
  return (
    <section
      aria-label="সমিতির সারসংক্ষেপ"
      className="grid grid-cols-2 lg:grid-cols-4 gap-3"
    >
      <div className="bg-rose-50/85 border border-rose-200 rounded-xl px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-rose-800">সর্বমোট বাকি</p>
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
        </div>
        <p className="mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-rose-700">
          {formatBDT(settings.totalPrevDue)} ৳
        </p>
        <p className="mt-0.5 text-[11px] text-rose-700/80">সকল সদস্যের পূর্বের বকেয়া</p>
      </div>

      <div className="bg-emerald-50/85 border border-emerald-200 rounded-xl px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-emerald-800">
            বর্তমান ক্যাশ ({settings.cashHolderName})
          </p>
          <Banknote className="w-4 h-4 text-emerald-600 shrink-0" />
        </div>
        <p className="mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-emerald-700">
          {formatBDT(settings.cashInHand)} ৳
        </p>
        <p className="mt-0.5 text-[11px] text-emerald-700/80">হাতে থাকা নগদ তহবিল</p>
      </div>

      <div className="bg-indigo-50/85 border border-indigo-200 rounded-xl px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-indigo-800">
            চলতি বছরের মোট সঞ্চয় ({settings.activeYear ?? 2026})
          </p>
          <PiggyBank className="w-4 h-4 text-indigo-600 shrink-0" />
        </div>
        <p className="mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-indigo-700">
          {formatBDT(settings.totalCurrentSavings)} ৳
        </p>
        <p className="mt-0.5 text-[11px] text-indigo-700/80 tabular-nums">
          ১ মাসের সঞ্চয় = {formatBDT(settings.monthlyRate)} ৳
        </p>
      </div>

      <div className="bg-teal-50/85 border border-teal-200 rounded-xl px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-teal-800">সর্বমোট মূলধন (সবার মিলে)</p>
          <Wallet className="w-4 h-4 text-teal-700 shrink-0" />
        </div>
        <p className="mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-teal-800">
          {formatBDT(settings.totalCapital)} ৳
        </p>
        <p className="mt-0.5 text-[11px] text-teal-800/80 tabular-nums">
          পূর্বের জমা {formatBDT(settings.totalPrevDeposit)} ৳ + চলতি
        </p>
      </div>
    </section>
  );
}
