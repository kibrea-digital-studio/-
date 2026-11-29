import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, LogOut, Megaphone, X } from 'lucide-react';
import { AdminPanel, type SheetSyncOutcome } from './components/AdminPanel';
import { AuthModal } from './components/AuthModal';
import { BackupSyncModal } from './components/BackupSyncModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LedgerTable } from './components/LedgerTable';
import { ProfileView } from './components/ProfileView';
import { SummaryCards } from './components/SummaryCards';
import { TransactionsView } from './components/TransactionsView';
import {
  useSamityData,
  type MemberUpdateInput,
  type MutationSyncPayload,
  type SettingsUpdateInput,
  type YearRolloverInput,
} from './hooks/useSamityData';
import { writeDataToSheets, type SpreadsheetInfo } from './lib/googleSheets';
import {
  computeSettingsAggregates,
  INITIAL_ACTIVE_YEAR,
  INITIAL_CASH_HOLDER,
  INITIAL_CASH_IN_HAND,
  INITIAL_MEMBERS,
  INITIAL_MONTHLY_RATE,
  INITIAL_NEXT_YEAR_RATE,
  INITIAL_NOTICE,
} from './lib/seedData';
import type {
  ActivePortalSession,
  DashboardTab,
  Member,
  SamitySettings,
} from './types/samity';

const LINKED_SHEET_KEY = 'bandhu_samity_linked_sheet_v1';
const AUTO_SYNC_KEY = 'bandhu_samity_auto_sync_v1';

function readStoredLinkedSheet(): SpreadsheetInfo | null {
  try {
    const raw = window.localStorage.getItem(LINKED_SHEET_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SpreadsheetInfo>;
    if (parsed.spreadsheetId && parsed.spreadsheetUrl && Array.isArray(parsed.sheetTitles)) {
      return {
        spreadsheetId: parsed.spreadsheetId,
        title: parsed.title || 'Google Sheet',
        spreadsheetUrl: parsed.spreadsheetUrl,
        sheetTitles: parsed.sheetTitles,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function readStoredAutoSync(): boolean {
  try {
    const raw = window.localStorage.getItem(AUTO_SYNC_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

function SamityPortalApp() {
  const {
    firebaseUser,
    isAdmin,
    isUnlinkedUser,
    loadingData,
    authError,
    sheetsAccessToken,
    members,
    settings,
    adminPin,
    transactions,
    signInWithGoogle,
    authorizeGoogleSheets,
    clearSheetsToken,
    signOutGoogle,
    updateMemberLedger,
    updateSamitySettings,
    performYearRollover,
    autoRolloverEvent,
    clearAutoRolloverEvent,
    updateOwnPin,
    deleteTransaction,
  } = useSamityData();

  const [session, setSession] = useState<ActivePortalSession | null>(null);
  const [activeTab, setActiveTab] = useState<DashboardTab>('ledger');
  const [selectedEditMemberId, setSelectedEditMemberId] = useState<string>('monir');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'user' | 'admin'>('user');
  const [backupModalOpen, setBackupModalOpen] = useState(false);

  const [linkedSheet, setLinkedSheet] = useState<SpreadsheetInfo | null>(() => readStoredLinkedSheet());
  const [autoSyncEnabled, setAutoSyncEnabled] = useState<boolean>(() => readStoredAutoSync());

  const handleSetLinkedSheet = useCallback((info: SpreadsheetInfo | null) => {
    setLinkedSheet(info);
    try {
      if (info) {
        window.localStorage.setItem(LINKED_SHEET_KEY, JSON.stringify(info));
      } else {
        window.localStorage.removeItem(LINKED_SHEET_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const handleSetAutoSyncEnabled = useCallback((enabled: boolean) => {
    setAutoSyncEnabled(enabled);
    try {
      window.localStorage.setItem(AUTO_SYNC_KEY, String(enabled));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const prevFirebaseUserRef = useRef(firebaseUser);
  useEffect(() => {
    if (prevFirebaseUserRef.current && !firebaseUser) {
      setSession(null);
      setActiveTab('ledger');
    }
    prevFirebaseUserRef.current = firebaseUser;
  }, [firebaseUser]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const notify = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
  }, []);

  const syncPayloadToSheet = useCallback(
    async (payload: MutationSyncPayload): Promise<SheetSyncOutcome> => {
      if (!linkedSheet || !autoSyncEnabled) {
        return 'not_linked';
      }
      if (!sheetsAccessToken) {
        return 'needs_auth';
      }
      try {
        await writeDataToSheets(
          sheetsAccessToken,
          linkedSheet.spreadsheetId,
          linkedSheet.sheetTitles[0] || 'সদস্য হিসাব',
          linkedSheet.sheetTitles[1],
          payload.members,
          payload.settings,
          payload.transactions,
        );
        return 'synced';
      } catch (err) {
        if (err instanceof Error && err.message === 'SHEETS_TOKEN_EXPIRED') {
          clearSheetsToken();
          return 'needs_auth';
        }
        return 'error';
      }
    },
    [linkedSheet, autoSyncEnabled, sheetsAccessToken, clearSheetsToken],
  );

  // Notify and auto-sync to Google Sheets whenever automatic year rollover completes
  useEffect(() => {
    if (!autoRolloverEvent) return;
    const { fromYear, toYear, ...payload } = autoRolloverEvent;
    void syncPayloadToSheet(payload).then((outcome) => {
      const sheetSuffix = outcome === 'synced' ? ' এবং Google Sheet আপডেট হয়েছে' : '';
      notify(
        'success',
        `${fromYear} সালের হিসাব সমাপনী হয়ে ${toYear} সালের নতুন সঞ্চয় বছর অটো চালু হয়েছে${sheetSuffix}!`,
      );
      clearAutoRolloverEvent();
    });
  }, [autoRolloverEvent, syncPayloadToSheet, notify, clearAutoRolloverEvent]);

  const handleSaveMemberWithAutoSync = useCallback(
    async (input: MemberUpdateInput): Promise<SheetSyncOutcome> => {
      const payload = await updateMemberLedger(input);
      return syncPayloadToSheet(payload);
    },
    [updateMemberLedger, syncPayloadToSheet],
  );

  const handleSaveSettingsWithAutoSync = useCallback(
    async (input: SettingsUpdateInput): Promise<SheetSyncOutcome> => {
      const payload = await updateSamitySettings(input);
      return syncPayloadToSheet(payload);
    },
    [updateSamitySettings, syncPayloadToSheet],
  );

  const handlePerformRolloverWithAutoSync = useCallback(
    async (input: YearRolloverInput): Promise<SheetSyncOutcome> => {
      const event = await performYearRollover(input);
      return syncPayloadToSheet({
        members: event.members,
        settings: event.settings,
        transactions: event.transactions,
      });
    },
    [performYearRollover, syncPayloadToSheet],
  );

  // Overview uses live members in local/admin mode, or non-sensitive seed snapshot for unlinked Google sessions
  const overviewMembers: Member[] = useMemo(() => {
    if (members.length > 0 && (!firebaseUser || isAdmin)) return members;
    return INITIAL_MEMBERS.map((m) => ({ ...m, pin: '', linkedEmail: '' }));
  }, [members, firebaseUser, isAdmin]);

  const resolvedSettings: SamitySettings = useMemo(() => {
    if (settings) return settings;
    return {
      noticeText: INITIAL_NOTICE,
      monthlyRate: INITIAL_MONTHLY_RATE,
      cashInHand: INITIAL_CASH_IN_HAND,
      cashHolderName: INITIAL_CASH_HOLDER,
      activeYear: INITIAL_ACTIVE_YEAR,
      autoRolloverEnabled: true,
      nextYearMonthlyRate: INITIAL_NEXT_YEAR_RATE,
      addUnpaidToDueOnRollover: false,
      ...computeSettingsAggregates(overviewMembers),
      updatedBy: firebaseUser?.uid || 'overview',
    };
  }, [settings, overviewMembers, firebaseUser]);

  const isAdminView = Boolean(session?.mode === 'admin' && (!firebaseUser || isAdmin));
  const isPublicOverview = !session;

  const visibleMembers = useMemo(() => {
    if (session?.mode === 'member') {
      const matched = members.filter((m) => m.id === session.memberId);
      return matched.length > 0
        ? matched
        : overviewMembers.filter((m) => m.id === session.memberId);
    }
    if (isAdminView) return members;
    return overviewMembers;
  }, [session, isAdminView, members, overviewMembers]);

  const visibleTransactions = useMemo(() => {
    if (session?.mode === 'member') {
      return transactions.filter((t) => t.memberId === session.memberId);
    }
    if (isAdminView) return transactions;
    return [];
  }, [session, isAdminView, transactions]);

  const linkedMemberForProfile =
    members.find((m) => m.linkedEmail === firebaseUser?.email) ??
    (session?.mode === 'member'
      ? members.find((m) => m.id === session.memberId)
      : undefined);

  const handleEditFromTable = (memberId: string) => {
    setSelectedEditMemberId(memberId);
    setActiveTab('admin');
  };

  const openLoginTab = (mode: 'user' | 'admin') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const navItems: Array<{ id: DashboardTab; label: string }> = [
    { id: 'ledger', label: 'হিসাব তালিকা' },
    { id: 'transactions', label: 'লেনদেনের ইতিহাস' },
    ...(isAdminView ? [{ id: 'admin' as const, label: 'অ্যাডমিন প্যানেল' }] : []),
    { id: 'profile', label: 'প্রোফাইল ও পিন' },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-50 via-slate-50 to-emerald-50 flex flex-col">
      {/* Minimal Header: Title + ONLY সদস্যগণ & অ্যাডমিন লগইন tabs when logged out */}
      <header className="bg-gradient-to-r from-indigo-950 via-slate-900 to-emerald-950 text-white sticky top-0 z-30 print:hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setActiveTab('ledger')}
            className="text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            বন্ধু সমবায় সমিতি
          </button>

          {session ? (
            <>
              <nav aria-label="মূল নেভিগেশন" className="hidden md:flex items-center gap-6">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`py-1.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === item.id
                        ? 'border-emerald-400 text-white'
                        : 'border-transparent text-slate-300 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </nav>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setSession(null);
                    setActiveTab('ledger');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-white/15 hover:bg-white/25 border border-white/20 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  লগআউট
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openLoginTab('user')}
                className="px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                সদস্যগণ
              </button>
              <button
                type="button"
                onClick={() => openLoginTab('admin')}
                className="px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                অ্যাডমিন লগইন
              </button>
            </div>
          )}
        </div>

        {session && (
          <div className="md:hidden border-t border-white/10 px-4 py-1.5 flex items-center gap-2 overflow-x-auto">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === item.id
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-white/10 text-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-4 space-y-3.5">
        {/* Compact Notice Banner */}
        <div className="border border-amber-300 bg-amber-50 rounded-xl px-4 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs sm:text-sm font-semibold text-amber-950">
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{resolvedSettings.noticeText}</span>
          </div>
          {session && (
            <span className="text-xs font-medium text-indigo-800 whitespace-nowrap">
              {session.mode === 'member'
                ? `${session.memberName}-এর ড্যাশবোর্ড`
                : 'অ্যাডমিন প্যানেল চালু'}
            </span>
          )}
        </div>

        {/* Non-blocking Toast Banner */}
        {toast && (
          <div
            role="status"
            className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-medium print:hidden ${
              toast.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {toast.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="বার্তা বন্ধ করুন"
              className="p-1 rounded hover:bg-black/5 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* 4 Colorful Summary KPI Cards */}
        <SummaryCards settings={resolvedSettings} />

        {/* Active View */}
        {activeTab === 'ledger' && (
          <LedgerTable
            members={visibleMembers}
            isAdminView={isAdminView}
            isPublicOverview={isPublicOverview}
            loading={loadingData && Boolean(session)}
            isSheetConnected={Boolean(linkedSheet && sheetsAccessToken)}
            onEditMember={isAdminView ? handleEditFromTable : undefined}
            onOpenBackupSync={() => setBackupModalOpen(true)}
          />
        )}

        {activeTab === 'transactions' && session && (
          <TransactionsView
            transactions={visibleTransactions}
            isAdminView={isAdminView}
            onDeleteTransaction={
              isAdminView
                ? async (txId) => {
                    await deleteTransaction(txId);
                    if (linkedSheet && autoSyncEnabled && sheetsAccessToken) {
                      const nextTx = transactions.filter((t) => t.id !== txId);
                      void syncPayloadToSheet({
                        members,
                        settings: resolvedSettings,
                        transactions: nextTx,
                      });
                    }
                    notify('success', 'লেনদেন রেকর্ড মুছে ফেলা হয়েছে।');
                  }
                : undefined
            }
          />
        )}

        {activeTab === 'admin' && isAdminView && (
          <AdminPanel
            members={members}
            settings={resolvedSettings}
            selectedMemberId={selectedEditMemberId}
            onSelectMemberId={setSelectedEditMemberId}
            onSaveMember={handleSaveMemberWithAutoSync}
            onSaveSettings={handleSaveSettingsWithAutoSync}
            onPerformRollover={handlePerformRolloverWithAutoSync}
            onNotify={notify}
            linkedSheetTitle={linkedSheet?.title}
            sheetsAuthorized={Boolean(sheetsAccessToken)}
            autoSyncEnabled={autoSyncEnabled}
            onOpenSheetsModal={() => setBackupModalOpen(true)}
            onAuthorizeSheets={authorizeGoogleSheets}
          />
        )}

        {activeTab === 'profile' && session && (
          <ProfileView
            userEmail={firebaseUser?.email || 'ডিভাইস লোকাল মোড'}
            isAdmin={isAdminView}
            linkedMember={linkedMemberForProfile}
            onUpdateOwnPin={updateOwnPin}
            onNotify={notify}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white/85 print:hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-2 text-xs text-slate-600">
          <span className="font-semibold text-slate-800">বন্ধু সমবায় সমিতি</span>
          <span className="text-slate-500">সদস্যদের সঞ্চয় ও হিসাব ব্যবস্থাপনা পোর্টাল</span>
        </div>
      </footer>

      <AuthModal
        isOpen={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        firebaseUser={firebaseUser}
        isAdmin={isAdmin}
        isUnlinkedUser={isUnlinkedUser}
        loadingData={loadingData}
        authError={authError}
        members={members.length > 0 ? members : overviewMembers}
        adminPin={adminPin}
        onSignInGoogle={signInWithGoogle}
        onSignOutGoogle={signOutGoogle}
        onEnterSession={(nextSession) => {
          setSession(nextSession);
          setActiveTab(nextSession.mode === 'admin' ? 'admin' : 'ledger');
        }}
      />

      <BackupSyncModal
        isOpen={backupModalOpen}
        onClose={() => setBackupModalOpen(false)}
        members={isAdminView && members.length > 0 ? members : overviewMembers}
        settings={resolvedSettings}
        transactions={transactions}
        sheetsAccessToken={sheetsAccessToken}
        linkedSheet={linkedSheet}
        autoSyncEnabled={autoSyncEnabled}
        onSetLinkedSheet={handleSetLinkedSheet}
        onSetAutoSyncEnabled={handleSetAutoSyncEnabled}
        onAuthorizeSheets={authorizeGoogleSheets}
        onClearSheetsToken={clearSheetsToken}
        onNotify={notify}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SamityPortalApp />
    </ErrorBoundary>
  );
}
