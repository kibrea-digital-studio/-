import { useEffect, useState, type FormEvent } from 'react';
import {
  CalendarCheck2,
  CheckCircle2,
  FileSpreadsheet,
  Megaphone,
  Minus,
  Plus,
  RefreshCw,
  Save,
  Settings,
  TrendingUp,
} from 'lucide-react';
import type {
  MemberUpdateInput,
  SettingsUpdateInput,
  YearRolloverInput,
} from '../hooks/useSamityData';
import { formatBDT, INITIAL_ACTIVE_YEAR } from '../lib/seedData';
import { LIMITS, type Member, type SamitySettings } from '../types/samity';

export type SheetSyncOutcome = 'synced' | 'not_linked' | 'needs_auth' | 'error';

interface AdminPanelProps {
  members: Member[];
  settings: SamitySettings;
  selectedMemberId: string;
  onSelectMemberId: (id: string) => void;
  onSaveMember: (input: MemberUpdateInput) => Promise<SheetSyncOutcome>;
  onSaveSettings: (input: SettingsUpdateInput) => Promise<SheetSyncOutcome>;
  onPerformRollover: (input: YearRolloverInput) => Promise<SheetSyncOutcome>;
  onNotify: (type: 'success' | 'error', message: string) => void;
  linkedSheetTitle?: string;
  sheetsAuthorized: boolean;
  autoSyncEnabled: boolean;
  onOpenSheetsModal: () => void;
  onAuthorizeSheets: () => Promise<unknown>;
}

export function AdminPanel({
  members,
  settings,
  selectedMemberId,
  onSelectMemberId,
  onSaveMember,
  onSaveSettings,
  onPerformRollover,
  onNotify,
  linkedSheetTitle,
  sheetsAuthorized,
  autoSyncEnabled,
  onOpenSheetsModal,
  onAuthorizeSheets,
}: AdminPanelProps) {
  const activeMember = members.find((m) => m.id === selectedMemberId) ?? members[0];
  const currentRate = Math.max(0, settings.monthlyRate);
  const activeYear = settings.activeYear ?? INITIAL_ACTIVE_YEAR;

  const [prevDue, setPrevDue] = useState<string>('0');
  const [months, setMonths] = useState<string>('0');
  const [currentSavings, setCurrentSavings] = useState<string>('0');
  const [prevDeposit, setPrevDeposit] = useState<string>('0');
  const [pin, setPin] = useState<string>('');
  const [linkedEmail, setLinkedEmail] = useState<string>('');
  const [note, setNote] = useState<string>('');

  const [customDepositMonths, setCustomDepositMonths] = useState<string>('1');
  const [customDepositAmount, setCustomDepositAmount] = useState<string>(String(currentRate));
  const [duePayAmount, setDuePayAmount] = useState<string>('');
  const [recordLog, setRecordLog] = useState<boolean>(true);
  const [addToCashOnQuick, setAddToCashOnQuick] = useState<boolean>(true);
  const [savingMember, setSavingMember] = useState(false);

  const [noticeText, setNoticeText] = useState(settings.noticeText);
  const [monthlyRate, setMonthlyRate] = useState(String(settings.monthlyRate));
  const [nextYearMonthlyRate, setNextYearMonthlyRate] = useState(
    String(settings.nextYearMonthlyRate ?? settings.monthlyRate),
  );
  const [cashInHand, setCashInHand] = useState(String(settings.cashInHand));
  const [cashHolderName, setCashHolderName] = useState(settings.cashHolderName);
  const [autoRolloverEnabled, setAutoRolloverEnabled] = useState(
    settings.autoRolloverEnabled ?? true,
  );
  const [addUnpaidToDueOnRollover, setAddUnpaidToDueOnRollover] = useState(
    settings.addUnpaidToDueOnRollover ?? false,
  );
  const [newAdminPin, setNewAdminPin] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  // Year-end rollover preview state
  const [showRolloverPreview, setShowRolloverPreview] = useState(false);
  const [rolloverAddUnpaid, setRolloverAddUnpaid] = useState(
    settings.addUnpaidToDueOnRollover ?? false,
  );
  const [rolloverNextRate, setRolloverNextRate] = useState(
    String(settings.nextYearMonthlyRate ?? settings.monthlyRate),
  );
  const [rollingOver, setRollingOver] = useState(false);

  useEffect(() => {
    if (!activeMember) return;
    setPrevDue(String(activeMember.prevDue));
    setMonths(String(activeMember.months));
    setCurrentSavings(String(activeMember.currentSavings));
    setPrevDeposit(String(activeMember.prevDeposit));
    setPin(activeMember.pin);
    setLinkedEmail(activeMember.linkedEmail || '');
    setNote('');
    setDuePayAmount('');
  }, [activeMember]);

  useEffect(() => {
    setNoticeText(settings.noticeText);
    setMonthlyRate(String(settings.monthlyRate));
    setNextYearMonthlyRate(String(settings.nextYearMonthlyRate ?? settings.monthlyRate));
    setCashInHand(String(settings.cashInHand));
    setCashHolderName(settings.cashHolderName);
    setAutoRolloverEnabled(settings.autoRolloverEnabled ?? true);
    setAddUnpaidToDueOnRollover(settings.addUnpaidToDueOnRollover ?? false);
    setRolloverAddUnpaid(settings.addUnpaidToDueOnRollover ?? false);
    setRolloverNextRate(String(settings.nextYearMonthlyRate ?? settings.monthlyRate));
    setCustomDepositMonths('1');
    setCustomDepositAmount(String(settings.monthlyRate));
  }, [
    settings.noticeText,
    settings.monthlyRate,
    settings.nextYearMonthlyRate,
    settings.cashInHand,
    settings.cashHolderName,
    settings.autoRolloverEnabled,
    settings.addUnpaidToDueOnRollover,
  ]);

  const formatSyncSuffix = (outcome: SheetSyncOutcome): string => {
    if (outcome === 'synced') return ' (Google Sheet-এও সরাসরি জমা হয়েছে)';
    if (outcome === 'needs_auth') return ' (Google Sheet আপডেট করতে অনুমোদন দিন)';
    if (outcome === 'error') return ' (তবে Google Sheet সিঙ্ক করা যায়নি)';
    return '';
  };

  // Sync months -> amount using current monthlyRate
  const handleCustomMonthsChange = (val: string) => {
    setCustomDepositMonths(val);
    const m = Math.max(0, Math.round(Number(val) || 0));
    if (currentRate > 0) {
      setCustomDepositAmount(String(m * currentRate));
    }
  };

  // Sync amount -> months using current monthlyRate
  const handleCustomAmountChange = (val: string) => {
    setCustomDepositAmount(val);
    const amt = Math.max(0, Math.round(Number(val) || 0));
    if (currentRate > 0) {
      setCustomDepositMonths(String(Math.floor(amt / currentRate)));
    }
  };

  const handleDepositAmount = async (amount: number, monthsToAdd: number) => {
    if (!activeMember) return;
    if (!Number.isFinite(amount) || amount <= 0) {
      onNotify('error', 'সঠিক টাকার পরিমাণ লিখুন।');
      return;
    }
    const cleanMonths = Math.max(0, Math.min(LIMITS.MAX_MONTHS, Math.round(monthsToAdd || 0)));
    setSavingMember(true);
    try {
      const outcome = await onSaveMember({
        memberId: activeMember.id,
        prevDue: activeMember.prevDue,
        months: activeMember.months + cleanMonths,
        currentSavings: activeMember.currentSavings + Math.round(amount),
        prevDeposit: activeMember.prevDeposit,
        pin: activeMember.pin,
        linkedEmail: activeMember.linkedEmail,
        note: `${formatBDT(amount)} ৳ (${cleanMonths} মাসের সঞ্চয়)`,
        txType: 'deposit',
        txAmount: Math.round(amount),
        monthsAdded: cleanMonths,
        cashDelta: addToCashOnQuick ? Math.round(amount) : 0,
        recordLog: true,
      });
      setCustomDepositMonths('1');
      setCustomDepositAmount(String(currentRate));
      onNotify(
        'success',
        `${activeMember.name}-এর হিসাবে +${formatBDT(amount)} ৳ ও +${cleanMonths} মাস সঞ্চয় যোগ হয়েছে${formatSyncSuffix(outcome)}।`,
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'সঞ্চয় যোগ করা যায়নি।');
    } finally {
      setSavingMember(false);
    }
  };

  const handleCustomDeposit = async () => {
    const amt = Math.round(Number(customDepositAmount));
    const mths = Math.round(Number(customDepositMonths || 0));
    if (!amt || amt <= 0) {
      onNotify('error', 'সঞ্চয়ের সঠিক টাকার পরিমাণ লিখুন।');
      return;
    }
    await handleDepositAmount(amt, Number.isNaN(mths) ? 0 : mths);
  };

  const handleQuickDuePayment = async () => {
    if (!activeMember) return;
    const payAmt = Math.round(Number(duePayAmount));
    if (!payAmt || payAmt <= 0) {
      onNotify('error', 'বকেয়া পরিশোধের সঠিক পরিমাণ লিখুন।');
      return;
    }
    if (payAmt > activeMember.prevDue) {
      onNotify('error', 'পরিশোধের পরিমাণ পূর্বের বকেয়ার চেয়ে বেশি হতে পারে না।');
      return;
    }
    setSavingMember(true);
    try {
      const outcome = await onSaveMember({
        memberId: activeMember.id,
        prevDue: activeMember.prevDue - payAmt,
        months: activeMember.months,
        currentSavings: activeMember.currentSavings,
        prevDeposit: activeMember.prevDeposit + payAmt,
        pin: activeMember.pin,
        linkedEmail: activeMember.linkedEmail,
        note: `${formatBDT(payAmt)} ৳ বকেয়া পরিশোধ`,
        txType: 'due_payment',
        txAmount: payAmt,
        monthsAdded: 0,
        cashDelta: addToCashOnQuick ? payAmt : 0,
        recordLog: true,
      });
      setDuePayAmount('');
      onNotify(
        'success',
        `${activeMember.name}-এর ${formatBDT(payAmt)} ৳ বকেয়া পরিশোধ সেভ হয়েছে${formatSyncSuffix(outcome)}।`,
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'বকেয়া পরিশোধ সংরক্ষণ করা যায়নি।');
    } finally {
      setSavingMember(false);
    }
  };

  const handleMemberSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeMember) return;

    const nextDue = Number(prevDue);
    const nextMonths = Number(months);
    const nextSavings = Number(currentSavings);
    const nextPrevDeposit = Number(prevDeposit);

    if (
      Number.isNaN(nextDue) ||
      Number.isNaN(nextMonths) ||
      Number.isNaN(nextSavings) ||
      Number.isNaN(nextPrevDeposit)
    ) {
      onNotify('error', 'অনুগ্রহ করে সঠিক সংখ্যা লিখুন।');
      return;
    }

    const savingsDelta = nextSavings - activeMember.currentSavings;
    const prevDepDelta = nextPrevDeposit - activeMember.prevDeposit;
    const dueDelta = activeMember.prevDue - nextDue;
    const monthsDelta = nextMonths - activeMember.months;

    let txType: 'deposit' | 'due_payment' | 'adjustment' = 'adjustment';
    let txAmount = savingsDelta;
    if (dueDelta > 0 && savingsDelta === 0) {
      txType = 'due_payment';
      txAmount = dueDelta;
    } else if (savingsDelta > 0) {
      txType = 'deposit';
      txAmount = savingsDelta;
    } else if (prevDepDelta !== 0 && savingsDelta === 0) {
      txAmount = prevDepDelta;
    }

    const cashAdjustment = addToCashOnQuick ? Math.max(0, savingsDelta + prevDepDelta) : 0;

    setSavingMember(true);
    try {
      const outcome = await onSaveMember({
        memberId: activeMember.id,
        prevDue: nextDue,
        months: nextMonths,
        currentSavings: nextSavings,
        prevDeposit: nextPrevDeposit,
        pin,
        linkedEmail,
        note: note || 'অ্যাডমিন প্যানেল থেকে তথ্য আপডেট',
        txType,
        txAmount,
        monthsAdded: monthsDelta,
        cashDelta: cashAdjustment,
        recordLog,
      });
      onNotify(
        'success',
        `${activeMember.name}-এর হিসাব সংরক্ষণ হয়েছে${formatSyncSuffix(outcome)}!`,
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'তথ্য আপডেট করতে সমস্যা হয়েছে।');
    } finally {
      setSavingMember(false);
    }
  };

  const handleIncreaseCurrentRate = (delta: number) => {
    const base = Math.max(0, Number(monthlyRate) || 0);
    setMonthlyRate(String(Math.min(1_000_000, base + delta)));
  };

  const handleIncreaseNextYearRate = (delta: number) => {
    const base = Math.max(0, Number(nextYearMonthlyRate) || 0);
    setNextYearMonthlyRate(String(Math.min(1_000_000, base + delta)));
  };

  const handleSettingsSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const rateNum = Number(monthlyRate);
    const nextRateNum = Number(nextYearMonthlyRate);
    const cashNum = Number(cashInHand);
    if (Number.isNaN(rateNum) || Number.isNaN(nextRateNum) || Number.isNaN(cashNum)) {
      onNotify('error', 'সঠিক সংখ্যা প্রদান করুন।');
      return;
    }
    setSavingSettings(true);
    try {
      const outcome = await onSaveSettings({
        noticeText,
        monthlyRate: rateNum,
        nextYearMonthlyRate: nextRateNum,
        cashInHand: cashNum,
        cashHolderName,
        activeYear,
        autoRolloverEnabled,
        addUnpaidToDueOnRollover,
        newAdminPin: newAdminPin.trim() || undefined,
      });
      setNewAdminPin('');
      onNotify(
        'success',
        `সঞ্চয়ের হার, নোটিশ ও সেটিংস আপডেট হয়েছে${formatSyncSuffix(outcome)}!`,
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'সেটিংস সংরক্ষণ করা যায়নি।');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleConfirmYearRollover = async () => {
    const nextRateNum = Math.max(0, Math.round(Number(rolloverNextRate) || currentRate));
    setRollingOver(true);
    try {
      const targetYear = activeYear + 1;
      const outcome = await onPerformRollover({
        targetYear,
        addUnpaidToDue: rolloverAddUnpaid,
        nextMonthlyRate: nextRateNum,
      });
      setShowRolloverPreview(false);
      onNotify(
        'success',
        `${activeYear} সালের হিসাব সমাপনী সম্পন্ন হয়ে ${targetYear} সালের নতুন সঞ্চয় বছর চালু হয়েছে (মাসিক হার: ${formatBDT(nextRateNum)} ৳)${formatSyncSuffix(outcome)}!`,
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'বার্ষিক সমাপনী সম্পন্ন করা যায়নি।');
    } finally {
      setRollingOver(false);
    }
  };

  if (!activeMember) return null;

  const computedTotal =
    (Number(prevDeposit) || 0) + (Number(currentSavings) || 0);
  const totalUnpaidPreview = members.reduce(
    (sum, m) => sum + Math.max(0, 12 - m.months) * currentRate,
    0,
  );

  return (
    <div className="space-y-3">
      {/* Google Sheets Auto-Sync Status Strip */}
      <div className="bg-white border border-emerald-200 rounded-xl px-4 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
          {linkedSheetTitle && sheetsAuthorized && autoSyncEnabled ? (
            <span className="font-semibold text-emerald-900">
              গুগল এক্সেল অটো-সিঙ্ক চালু: <span className="underline">{linkedSheetTitle}</span> (প্রতিটি এডিট সরাসরি জমা হবে)
            </span>
          ) : linkedSheetTitle && !sheetsAuthorized ? (
            <span className="font-semibold text-amber-900">
              সংযুক্ত ফাইল: {linkedSheetTitle} — অটো-সিঙ্ক চালু করতে Google অনুমোদন দিন
            </span>
          ) : (
            <span className="font-semibold text-slate-700">
              এডিট করা হিসাব ও নোটিশ সরাসরি গুগল এক্সেল (Google Sheet)-এ জমা রাখতে ফাইল সংযুক্ত করুন
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {linkedSheetTitle && !sheetsAuthorized && (
            <button
              type="button"
              onClick={() => void onAuthorizeSheets()}
              className="px-3 py-1 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
            >
              Sheets অনুমোদন দিন
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSheetsModal}
            className="px-3 py-1 text-xs font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg cursor-pointer"
          >
            {linkedSheetTitle ? 'Google Sheet সেটিংস' : 'Google Sheet সংযুক্ত করুন'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Member Savings Add & Ledger Editor */}
        <section className="lg:col-span-7 bg-white border border-indigo-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-2.5 bg-gradient-to-r from-indigo-900 to-slate-900 text-white flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold">সদস্যের সঞ্চয় যোগ ও হিসাব সম্পাদনা ({activeYear})</h2>
            <span className="text-xs font-mono tabular-nums font-bold text-emerald-300">
              নতুন সর্বমোট: {formatBDT(computedTotal)} ৳
            </span>
          </div>

          <div className="p-4 space-y-3 flex-1">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-5">
                <label htmlFor="admin-member-select" className="block text-xs font-semibold text-slate-700 mb-1">
                  সদস্য নির্বাচন করুন
                </label>
                <select
                  id="admin-member-select"
                  value={activeMember.id}
                  onChange={(e) => onSelectMemberId(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600/20 focus:border-indigo-600"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.serial}. {m.name} ({m.englishName})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-7 flex flex-wrap items-center justify-between gap-2 bg-emerald-50/70 border border-emerald-200 rounded-lg px-3 py-1.5">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={addToCashOnQuick}
                    onChange={(e) => setAddToCashOnQuick(e.target.checked)}
                    className="rounded border-emerald-300 text-emerald-600"
                  />
                  ক্যাশ-এ যোগ
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={savingMember}
                    onClick={() => void handleDepositAmount(currentRate, 1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    ১ মাস ({formatBDT(currentRate)} ৳)
                  </button>
                  <button
                    type="button"
                    disabled={savingMember}
                    onClick={() => void handleDepositAmount(currentRate * 2, 2)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 hover:bg-emerald-100 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    ২ মাস ({formatBDT(currentRate * 2)} ৳)
                  </button>
                  <button
                    type="button"
                    disabled={savingMember}
                    onClick={() => void handleDepositAmount(currentRate * 3, 3)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 hover:bg-emerald-100 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    ৩ মাস ({formatBDT(currentRate * 3)} ৳)
                  </button>
                </div>
              </div>
            </div>

            {/* Synchronized Months <-> Money Add Savings Strip */}
            <div className="bg-indigo-50/60 border border-indigo-200 rounded-lg px-3 py-2 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-indigo-950">
                  সঞ্চয় যোগ (মাস ও টাকা সমন্বিত):
                </span>
                <span className="text-[11px] font-mono text-indigo-800">
                  বর্তমান হার: ১ মাস = {formatBDT(currentRate)} ৳
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={LIMITS.MAX_MONTHS}
                    value={customDepositMonths}
                    onChange={(e) => handleCustomMonthsChange(e.target.value)}
                    aria-label="যোগ করার সঞ্চয় মাস"
                    className="w-16 px-2 py-1 text-xs font-mono border border-indigo-200 rounded-md bg-white"
                  />
                  <span className="text-xs font-semibold text-slate-700">মাস =</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={LIMITS.MAX_AMOUNT}
                    value={customDepositAmount}
                    onChange={(e) => handleCustomAmountChange(e.target.value)}
                    placeholder="টাকা"
                    aria-label="যোগ করার সঞ্চয়ের টাকা"
                    className="w-28 px-2.5 py-1 text-xs font-mono border border-indigo-200 rounded-md bg-white"
                  />
                  <span className="text-xs font-semibold text-slate-700">৳</span>
                </div>

                <button
                  type="button"
                  disabled={savingMember}
                  onClick={() => void handleCustomDeposit()}
                  className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-white bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 rounded-md cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  সঞ্চয় যোগ করুন
                </button>
              </div>
            </div>

            {/* Quick Due Payment Strip */}
            <div className="flex flex-wrap items-center gap-2 bg-rose-50/70 border border-rose-200 rounded-lg px-3 py-2">
              <span className="text-xs font-semibold text-rose-900 whitespace-nowrap">
                বকেয়া পরিশোধ ({formatBDT(activeMember.prevDue)} ৳ বাকি):
              </span>
              <input
                type="number"
                min={1}
                max={activeMember.prevDue || 1}
                value={duePayAmount}
                onChange={(e) => setDuePayAmount(e.target.value)}
                placeholder="টাকার পরিমাণ"
                aria-label="বকেয়া পরিশোধের পরিমাণ"
                className="w-28 px-2.5 py-1 text-xs font-mono border border-rose-200 rounded-md bg-white"
              />
              <button
                type="button"
                disabled={savingMember || activeMember.prevDue <= 0}
                onClick={() => void handleQuickDuePayment()}
                className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 rounded-md cursor-pointer"
              >
                <Minus className="w-3 h-3" />
                বকেয়া জমা নিন
              </button>
            </div>

            <form onSubmit={(e) => void handleMemberSubmit(e)} className="space-y-2.5">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div>
                  <label htmlFor="edit-due" className="block text-xs font-semibold text-slate-700 mb-1">
                    পূর্বের বকেয়া (৳)
                  </label>
                  <input
                    id="edit-due"
                    type="number"
                    min={0}
                    max={LIMITS.MAX_AMOUNT}
                    value={prevDue}
                    onChange={(e) => setPrevDue(e.target.value)}
                    required
                    className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label htmlFor="edit-months" className="block text-xs font-semibold text-slate-700 mb-1">
                    সঞ্চয় মাস
                  </label>
                  <input
                    id="edit-months"
                    type="number"
                    min={0}
                    max={LIMITS.MAX_MONTHS}
                    value={months}
                    onChange={(e) => setMonths(e.target.value)}
                    required
                    className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="edit-savings" className="block text-xs font-semibold text-slate-700">
                      চলতি বছরের সঞ্চয় (৳)
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentSavings(String((Number(months) || 0) * currentRate))
                      }
                      className="text-[10px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                    >
                      মাস×{currentRate}
                    </button>
                  </div>
                  <input
                    id="edit-savings"
                    type="number"
                    min={0}
                    max={LIMITS.MAX_AMOUNT}
                    value={currentSavings}
                    onChange={(e) => setCurrentSavings(e.target.value)}
                    required
                    className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label htmlFor="edit-prev-deposit" className="block text-xs font-semibold text-slate-700 mb-1">
                    পূর্বের জমা (৳)
                  </label>
                  <input
                    id="edit-prev-deposit"
                    type="number"
                    min={0}
                    max={LIMITS.MAX_AMOUNT}
                    value={prevDeposit}
                    onChange={(e) => setPrevDeposit(e.target.value)}
                    required
                    className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label htmlFor="edit-pin" className="block text-xs font-semibold text-slate-700 mb-1">
                    সদস্য পিন (৪-১২ ডিজিট)
                  </label>
                  <input
                    id="edit-pin"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{4,12}"
                    maxLength={LIMITS.PIN_MAX}
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    required
                    className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label htmlFor="edit-email" className="block text-xs font-semibold text-slate-700 mb-1">
                    Google ইমেইল লিংক
                  </label>
                  <input
                    id="edit-email"
                    type="email"
                    maxLength={LIMITS.EMAIL_MAX}
                    value={linkedEmail}
                    onChange={(e) => setLinkedEmail(e.target.value)}
                    placeholder="friend@gmail.com"
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end gap-2.5">
                <div className="flex-1">
                  <label htmlFor="edit-note" className="block text-xs font-semibold text-slate-700 mb-1">
                    মন্তব্য / নোট
                  </label>
                  <input
                    id="edit-note"
                    type="text"
                    maxLength={LIMITS.NOTE_MAX}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="যেমন: নভেম্বর মাসের সঞ্চয়"
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
                  />
                </div>

                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 pb-2 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={recordLog}
                    onChange={(e) => setRecordLog(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  ইতিহাসে রেকর্ড
                </label>

                <button
                  type="submit"
                  disabled={savingMember}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-indigo-700 to-indigo-900 hover:from-indigo-800 hover:to-slate-900 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingMember ? 'সংরক্ষণ...' : 'সংরক্ষণ করুন'}
                </button>
              </div>
            </form>
          </div>
        </section>

        {/* Samity Notice Edit, Rate Increase & Global Settings */}
        <section className="lg:col-span-5 bg-white border border-emerald-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-2.5 bg-gradient-to-r from-emerald-800 to-teal-900 text-white flex items-center gap-2">
            <Settings className="w-4 h-4 text-emerald-200 shrink-0" />
            <h2 className="text-sm font-bold">নোটিশ, সঞ্চয়ের পরিমাণ ও সেটিংস</h2>
          </div>

          <form onSubmit={(e) => void handleSettingsSubmit(e)} className="p-4 space-y-3 flex-1">
            <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-2.5 space-y-1">
              <label htmlFor="settings-notice" className="flex items-center gap-1.5 text-xs font-bold text-amber-950">
                <Megaphone className="w-3.5 h-3.5 text-amber-700" />
                অফিশিয়াল নোটিশ এডিট করুন
              </label>
              <textarea
                id="settings-notice"
                rows={2}
                maxLength={LIMITS.NOTICE_MAX}
                value={noticeText}
                onChange={(e) => setNoticeText(e.target.value)}
                required
                className="w-full px-3 py-1.5 text-sm border border-amber-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
              />
            </div>

            {/* Increase Monthly Savings Rate Control */}
            <div className="bg-indigo-50/70 border border-indigo-200 rounded-lg p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="settings-rate" className="flex items-center gap-1.5 text-xs font-bold text-indigo-950">
                  <TrendingUp className="w-3.5 h-3.5 text-indigo-700" />
                  মাসিক সঞ্চয়ের পরিমাণ ({activeYear}) — বাড়ানো যাবে
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  id="settings-rate"
                  type="number"
                  min={0}
                  max={1_000_000}
                  value={monthlyRate}
                  onChange={(e) => setMonthlyRate(e.target.value)}
                  required
                  className="w-24 px-2.5 py-1 text-sm font-mono tabular-nums border border-indigo-300 rounded-md bg-white"
                />
                <button
                  type="button"
                  onClick={() => handleIncreaseCurrentRate(100)}
                  className="px-2 py-1 text-[11px] font-semibold text-indigo-800 bg-white border border-indigo-200 hover:bg-indigo-100 rounded-md cursor-pointer"
                >
                  +১০০ ৳
                </button>
                <button
                  type="button"
                  onClick={() => handleIncreaseCurrentRate(200)}
                  className="px-2 py-1 text-[11px] font-semibold text-indigo-800 bg-white border border-indigo-200 hover:bg-indigo-100 rounded-md cursor-pointer"
                >
                  +২০০ ৳
                </button>
                <button
                  type="button"
                  onClick={() => handleIncreaseCurrentRate(500)}
                  className="px-2 py-1 text-[11px] font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-md cursor-pointer"
                >
                  +৫০০ ৳
                </button>
              </div>

              <div className="pt-1.5 border-t border-indigo-200/70">
                <label htmlFor="settings-next-rate" className="block text-[11px] font-semibold text-slate-700 mb-1">
                  পরবর্তী বছর ({activeYear + 1}) থেকে মাসিক সঞ্চয়ের হার (৳)
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    id="settings-next-rate"
                    type="number"
                    min={0}
                    max={1_000_000}
                    value={nextYearMonthlyRate}
                    onChange={(e) => setNextYearMonthlyRate(e.target.value)}
                    required
                    className="w-24 px-2.5 py-1 text-xs font-mono tabular-nums border border-indigo-200 rounded-md bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => handleIncreaseNextYearRate(100)}
                    className="px-2 py-1 text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md cursor-pointer"
                  >
                    +১০০ ৳
                  </button>
                  <button
                    type="button"
                    onClick={() => handleIncreaseNextYearRate(500)}
                    className="px-2 py-1 text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md cursor-pointer"
                  >
                    +৫০০ ৳
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="settings-cash" className="block text-xs font-semibold text-slate-700 mb-1">
                  বর্তমান ক্যাশ (৳)
                </label>
                <input
                  id="settings-cash"
                  type="number"
                  min={0}
                  max={LIMITS.MAX_AMOUNT}
                  value={cashInHand}
                  onChange={(e) => setCashInHand(e.target.value)}
                  required
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="settings-holder" className="block text-xs font-semibold text-slate-700 mb-1">
                  ক্যাশ দায়িত্বপ্রাপ্ত
                </label>
                <input
                  id="settings-holder"
                  type="text"
                  maxLength={LIMITS.NAME_MAX}
                  value={cashHolderName}
                  onChange={(e) => setCashHolderName(e.target.value)}
                  required
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="space-y-1.5 text-xs text-slate-700">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoRolloverEnabled}
                  onChange={(e) => setAutoRolloverEnabled(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-700"
                />
                <span>বছর শেষ হলে অটো নতুন বছর ({activeYear + 1}) চালু হবে</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={addUnpaidToDueOnRollover}
                  onChange={(e) => setAddUnpaidToDueOnRollover(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-700"
                />
                <span>১২ মাসের কম থাকলে বাকি মাসের টাকা বকেয়ায় যোগ হবে</span>
              </label>
            </div>

            <div>
              <label htmlFor="settings-admin-pin" className="block text-xs font-semibold text-slate-700 mb-1">
                নতুন অ্যাডমিন পাসওয়ার্ড (ঐচ্ছিক)
              </label>
              <input
                id="settings-admin-pin"
                type="password"
                maxLength={LIMITS.ADMIN_PIN_MAX}
                value={newAdminPin}
                onChange={(e) => setNewAdminPin(e.target.value)}
                placeholder="পরিবর্তন করতে না চাইলে খালি রাখুন"
                className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {savingSettings ? 'সংরক্ষণ হচ্ছে...' : 'নোটিশ, সঞ্চয়ের হার ও সেটিংস সংরক্ষণ'}
            </button>
          </form>
        </section>
      </div>

      {/* Annual Year-End Closing & Auto-Rollover Section */}
      <section className="bg-white border border-teal-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 bg-gradient-to-r from-teal-900 via-slate-900 to-indigo-950 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarCheck2 className="w-4 h-4 text-teal-300 shrink-0" />
            <div>
              <h2 className="text-sm font-bold">
                বার্ষিক হিসাব সমাপনী ও নতুন বছর ({activeYear} → {activeYear + 1})
              </h2>
              <p className="text-[11px] text-slate-300">
                বছর শেষ হলে চলতি সঞ্চয় পূর্বের জমায় যুক্ত হয়ে {activeYear + 1} সালের জন্য শূন্য (০) থেকে নতুন সঞ্চয় শুরু হবে
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowRolloverPreview((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-slate-950 bg-teal-300 hover:bg-teal-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {showRolloverPreview ? 'প্রিভিউ বন্ধ করুন' : `${activeYear} সমাপনী ও ${activeYear + 1} শুরু করুন`}
          </button>
        </div>

        <div className="px-4 py-2.5 bg-teal-50/50 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
          <span>
            চলতি বছর: <strong className="font-mono text-teal-900">{activeYear}</strong> · অটো-সিস্টেম:{' '}
            <strong className={autoRolloverEnabled ? 'text-emerald-700' : 'text-slate-600'}>
              {autoRolloverEnabled ? `চালু (১ জানুয়ারি ${activeYear + 1}-এ অটো সমাপনী)` : 'বন্ধ (ম্যানুয়াল)'}
            </strong>
          </span>
          <span className="font-mono tabular-nums text-indigo-800 font-semibold">
            {activeYear}-এর মোট সঞ্চয় জমা হয়েছে: {formatBDT(settings.totalCurrentSavings)} ৳
          </span>
        </div>

        {showRolloverPreview && (
          <div className="p-4 border-t border-teal-200 space-y-3 bg-white">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="border border-slate-200 rounded-lg p-3 bg-slate-50">
                <p className="text-slate-500">স্থায়ী জমায় স্থানান্তর হবে</p>
                <p className="text-base font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
                  +{formatBDT(settings.totalCurrentSavings)} ৳
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  সকল সদস্যের চলতি সঞ্চয় → পূর্বের জমায় যুক্ত হবে
                </p>
              </div>

              <div className="border border-slate-200 rounded-lg p-3 bg-slate-50">
                <p className="text-slate-500">{activeYear + 1} সালের মাসিক সঞ্চয়ের হার (৳)</p>
                <input
                  type="number"
                  min={0}
                  max={1_000_000}
                  value={rolloverNextRate}
                  onChange={(e) => setRolloverNextRate(e.target.value)}
                  className="mt-1 w-full px-2.5 py-1 text-sm font-mono font-bold border border-indigo-200 rounded-md bg-white"
                />
              </div>

              <div className="border border-slate-200 rounded-lg p-3 bg-slate-50 flex flex-col justify-center">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rolloverAddUnpaid}
                    onChange={(e) => setRolloverAddUnpaid(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-rose-600"
                  />
                  <span className="text-xs font-semibold text-slate-800">
                    ১২ মাসের কম সঞ্চয় থাকলে বাকি মাসের টাকা ({formatBDT(totalUnpaidPreview)} ৳) বকেয়ায় যোগ করুন
                  </span>
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRolloverPreview(false)}
                className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={rollingOver}
                onClick={() => void handleConfirmYearRollover()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-teal-700 to-emerald-700 hover:from-teal-800 hover:to-emerald-800 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                <CalendarCheck2 className="w-3.5 h-3.5" />
                {rollingOver
                  ? 'হিসাব সমাপনী চলছে...'
                  : `${activeYear} সমাপনী নিশ্চিত করুন ও ${activeYear + 1} শুরু করুন`}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
