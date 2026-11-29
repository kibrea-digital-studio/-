import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  getCachedAccessToken,
  googleProvider,
  googleSheetsProvider,
  setCachedAccessToken,
} from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import {
  computeSettingsAggregates,
  INITIAL_ACTIVE_YEAR,
  INITIAL_ADMIN_PIN,
  INITIAL_CASH_HOLDER,
  INITIAL_CASH_IN_HAND,
  INITIAL_MEMBERS,
  INITIAL_MONTHLY_RATE,
  INITIAL_NEXT_YEAR_RATE,
  INITIAL_NOTICE,
} from '../lib/seedData';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  LIMITS,
  type Member,
  type SamitySettings,
  type SavingsTransaction,
} from '../types/samity';

export interface MemberUpdateInput {
  memberId: string;
  prevDue: number;
  months: number;
  currentSavings: number;
  prevDeposit: number;
  pin: string;
  linkedEmail: string;
  note: string;
  txType: 'deposit' | 'due_payment' | 'adjustment';
  txAmount: number;
  monthsAdded: number;
  cashDelta?: number;
  recordLog: boolean;
}

export interface SettingsUpdateInput {
  noticeText: string;
  monthlyRate: number;
  cashInHand: number;
  cashHolderName: string;
  activeYear?: number;
  autoRolloverEnabled?: boolean;
  nextYearMonthlyRate?: number;
  addUnpaidToDueOnRollover?: boolean;
  newAdminPin?: string;
}

export interface YearRolloverInput {
  targetYear: number;
  addUnpaidToDue: boolean;
  nextMonthlyRate: number;
  newNoticeText?: string;
}

export interface MutationSyncPayload {
  members: Member[];
  settings: SamitySettings;
  transactions: SavingsTransaction[];
}

export interface AutoRolloverEvent extends MutationSyncPayload {
  fromYear: number;
  toYear: number;
}

function normalizeSettings(raw: SamitySettings): SamitySettings {
  return {
    ...raw,
    activeYear: raw.activeYear ?? INITIAL_ACTIVE_YEAR,
    autoRolloverEnabled: raw.autoRolloverEnabled ?? true,
    nextYearMonthlyRate: raw.nextYearMonthlyRate ?? raw.monthlyRate ?? INITIAL_NEXT_YEAR_RATE,
    addUnpaidToDueOnRollover: raw.addUnpaidToDueOnRollover ?? false,
  };
}

const LOCAL_LEDGER_KEY = 'bandhu_samity_local_ledger_v1';

interface LocalLedgerState {
  members: Member[];
  settings: SamitySettings;
  transactions: SavingsTransaction[];
  adminPin: string;
}

function createDefaultLocalState(): LocalLedgerState {
  const defaultMembers: Member[] = INITIAL_MEMBERS.map((m) => ({ ...m }));
  const aggregates = computeSettingsAggregates(defaultMembers);
  return {
    members: defaultMembers,
    settings: {
      noticeText: INITIAL_NOTICE,
      monthlyRate: INITIAL_MONTHLY_RATE,
      cashInHand: INITIAL_CASH_IN_HAND,
      cashHolderName: INITIAL_CASH_HOLDER,
      activeYear: INITIAL_ACTIVE_YEAR,
      autoRolloverEnabled: true,
      nextYearMonthlyRate: INITIAL_NEXT_YEAR_RATE,
      addUnpaidToDueOnRollover: false,
      ...aggregates,
      updatedBy: 'local_admin',
    },
    transactions: [],
    adminPin: INITIAL_ADMIN_PIN,
  };
}

function readLocalState(): LocalLedgerState {
  try {
    const raw = window.localStorage.getItem(LOCAL_LEDGER_KEY);
    if (!raw) return createDefaultLocalState();
    const parsed = JSON.parse(raw) as Partial<LocalLedgerState>;
    if (!Array.isArray(parsed.members) || !parsed.settings) {
      return createDefaultLocalState();
    }
    return {
      members: parsed.members,
      settings: normalizeSettings(parsed.settings),
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      adminPin:
        typeof parsed.adminPin === 'string' && parsed.adminPin.length >= 4
          ? parsed.adminPin
          : INITIAL_ADMIN_PIN,
    };
  } catch {
    return createDefaultLocalState();
  }
}

function writeLocalState(next: LocalLedgerState) {
  try {
    window.localStorage.setItem(LOCAL_LEDGER_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function useSamityData() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isUnlinkedUser, setIsUnlinkedUser] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [firestoreError, setFirestoreError] = useState<Error | null>(null);
  const [sheetsAccessToken, setSheetsAccessToken] = useState<string | null>(() =>
    getCachedAccessToken(),
  );

  const [members, setMembers] = useState<Member[]>([]);
  const [settings, setSettings] = useState<SamitySettings | null>(null);
  const [adminPin, setAdminPin] = useState<string>(INITIAL_ADMIN_PIN);
  const [transactions, setTransactions] = useState<SavingsTransaction[]>([]);
  const [localState, setLocalState] = useState<LocalLedgerState>(() => readLocalState());
  const [autoRolloverEvent, setAutoRolloverEvent] = useState<AutoRolloverEvent | null>(null);
  const autoRolloverAttemptedYearRef = useRef<number | null>(null);

  if (firestoreError) {
    throw firestoreError;
  }

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError(null);
      setIsUnlinkedUser(false);

      if (!user) {
        setCachedAccessToken(null);
        setSheetsAccessToken(null);
        setIsAdmin(false);
        setMembers([]);
        setSettings(null);
        setTransactions([]);
        setAuthReady(true);
        return;
      }

      if (!user.emailVerified) {
        setAuthError('আপনার Google অ্যাকাউন্টের ইমেইল যাচাই করা (Verified) নয়।');
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }

      const email = (user.email || '').toLowerCase();
      let adminStatus = email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

      if (!adminStatus) {
        try {
          const adminDoc = await getDoc(doc(db, 'admins', user.uid));
          if (adminDoc.exists()) {
            adminStatus = true;
          }
        } catch {
          adminStatus = false;
        }
      }

      setIsAdmin(adminStatus);
      setAuthReady(true);
    });

    return () => unsubscribe();
  }, []);

  const ensureInitialSeed = useCallback(async (user: User) => {
    const membersSnap = await getDocs(collection(db, 'members'));
    const settingsSnap = await getDoc(doc(db, 'samity_settings', 'main'));
    const secretSnap = await getDoc(doc(db, 'samity_secrets', 'admin_pin'));

    if (!membersSnap.empty && settingsSnap.exists() && secretSnap.exists()) {
      return;
    }

    const batch = writeBatch(db);
    const aggregates = computeSettingsAggregates(INITIAL_MEMBERS);

    if (membersSnap.empty) {
      for (const m of INITIAL_MEMBERS) {
        const ref = doc(db, 'members', m.id);
        batch.set(ref, {
          serial: m.serial,
          name: m.name,
          englishName: m.englishName,
          pin: m.pin,
          prevDue: m.prevDue,
          months: m.months,
          currentSavings: m.currentSavings,
          prevDeposit: m.prevDeposit,
          totalDeposit: m.totalDeposit,
          linkedEmail: m.linkedEmail,
          updatedAt: serverTimestamp(),
        });

        if (m.linkedEmail) {
          batch.set(doc(db, 'member_emails', m.linkedEmail), {
            memberId: m.id,
            email: m.linkedEmail,
            createdAt: serverTimestamp(),
          });
        }
      }
    }

    if (!settingsSnap.exists()) {
      batch.set(doc(db, 'samity_settings', 'main'), {
        noticeText: INITIAL_NOTICE,
        monthlyRate: INITIAL_MONTHLY_RATE,
        cashInHand: INITIAL_CASH_IN_HAND,
        cashHolderName: INITIAL_CASH_HOLDER,
        activeYear: INITIAL_ACTIVE_YEAR,
        autoRolloverEnabled: true,
        nextYearMonthlyRate: INITIAL_NEXT_YEAR_RATE,
        addUnpaidToDueOnRollover: false,
        ...aggregates,
        updatedAt: serverTimestamp(),
        updatedBy: user.uid,
      });
    }

    if (!secretSnap.exists()) {
      batch.set(doc(db, 'samity_secrets', 'admin_pin'), {
        adminPin: INITIAL_ADMIN_PIN,
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'members/seed');
    }
  }, []);

  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified) {
      return;
    }

    let isCancelled = false;
    const unsubscribers: Array<() => void> = [];

    async function subscribe() {
      setLoadingData(true);
      const email = firebaseUser!.email || '';

      try {
        if (isAdmin) {
          await ensureInitialSeed(firebaseUser!);
          if (isCancelled) return;

          unsubscribers.push(
            onSnapshot(
              query(collection(db, 'members'), orderBy('serial', 'asc')),
              (snap) => {
                const list = snap.docs.map((d) => ({
                  id: d.id,
                  ...(d.data() as Omit<Member, 'id'>),
                }));
                setMembers(list);
                setLoadingData(false);
              },
              (err) => {
                try {
                  handleFirestoreError(err, OperationType.LIST, 'members');
                } catch (wrapped) {
                  setFirestoreError(wrapped as Error);
                }
              },
            ),
          );

          unsubscribers.push(
            onSnapshot(
              doc(db, 'samity_settings', 'main'),
              (snap) => {
                if (snap.exists()) {
                  setSettings(normalizeSettings(snap.data() as SamitySettings));
                }
              },
              (err) => {
                try {
                  handleFirestoreError(err, OperationType.GET, 'samity_settings/main');
                } catch (wrapped) {
                  setFirestoreError(wrapped as Error);
                }
              },
            ),
          );

          unsubscribers.push(
            onSnapshot(
              doc(db, 'samity_secrets', 'admin_pin'),
              (snap) => {
                if (snap.exists()) {
                  const data = snap.data() as { adminPin?: string };
                  if (data.adminPin) setAdminPin(data.adminPin);
                }
              },
              (err) => {
                try {
                  handleFirestoreError(err, OperationType.GET, 'samity_secrets/admin_pin');
                } catch (wrapped) {
                  setFirestoreError(wrapped as Error);
                }
              },
            ),
          );

          unsubscribers.push(
            onSnapshot(
              query(collection(db, 'transactions'), orderBy('createdAt', 'desc'), limit(50)),
              (snap) => {
                const list = snap.docs.map((d) => ({
                  id: d.id,
                  ...(d.data() as Omit<SavingsTransaction, 'id'>),
                }));
                setTransactions(list);
              },
              (err) => {
                try {
                  handleFirestoreError(err, OperationType.LIST, 'transactions');
                } catch (wrapped) {
                  setFirestoreError(wrapped as Error);
                }
              },
            ),
          );
        } else {
          const linkSnap = await getDoc(doc(db, 'member_emails', email));
          if (isCancelled) return;

          if (!linkSnap.exists()) {
            setIsUnlinkedUser(true);
            setLoadingData(false);
            return;
          }

          unsubscribers.push(
            onSnapshot(
              query(collection(db, 'members'), where('linkedEmail', '==', email)),
              (snap) => {
                const list = snap.docs.map((d) => ({
                  id: d.id,
                  ...(d.data() as Omit<Member, 'id'>),
                }));
                setMembers(list);
                setLoadingData(false);
              },
              (err) => {
                try {
                  handleFirestoreError(err, OperationType.LIST, 'members');
                } catch (wrapped) {
                  setFirestoreError(wrapped as Error);
                }
              },
            ),
          );

          unsubscribers.push(
            onSnapshot(
              doc(db, 'samity_settings', 'main'),
              (snap) => {
                if (snap.exists()) {
                  setSettings(normalizeSettings(snap.data() as SamitySettings));
                }
              },
              (err) => {
                try {
                  handleFirestoreError(err, OperationType.GET, 'samity_settings/main');
                } catch (wrapped) {
                  setFirestoreError(wrapped as Error);
                }
              },
            ),
          );

          unsubscribers.push(
            onSnapshot(
              query(collection(db, 'transactions'), where('linkedEmail', '==', email), limit(50)),
              (snap) => {
                const list = snap.docs
                  .map((d) => ({
                    id: d.id,
                    ...(d.data() as Omit<SavingsTransaction, 'id'>),
                  }))
                  .sort((a, b) => {
                    const ta = a.createdAt?.toMillis() ?? 0;
                    const tb = b.createdAt?.toMillis() ?? 0;
                    return tb - ta;
                  });
                setTransactions(list);
              },
              (err) => {
                try {
                  handleFirestoreError(err, OperationType.LIST, 'transactions');
                } catch (wrapped) {
                  setFirestoreError(wrapped as Error);
                }
              },
            ),
          );
        }
      } catch (error) {
        if (!isCancelled) {
          setFirestoreError(error as Error);
          setLoadingData(false);
        }
      }
    }

    void subscribe();

    return () => {
      isCancelled = true;
      unsubscribers.forEach((unsub) => unsub());
    };
  }, [authReady, firebaseUser, isAdmin, ensureInitialSeed]);

  const signInWithGoogle = useCallback(async (): Promise<{
    user: User;
    accessToken: string | null;
  } | null> => {
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const token = credential?.accessToken ?? null;
      if (token) {
        setCachedAccessToken(token);
        setSheetsAccessToken(token);
      }
      return { user: result.user, accessToken: token };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('unauthorized-domain')) {
        setAuthError(
          `এই ডোমেইন (${window.location.hostname}) Firebase Authorized Domains-এ যুক্ত নেই। Firebase Console -> Authentication -> Settings -> Authorized domains-এ এটি যোগ করুন।`,
        );
      } else if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Google সাইন-ইন সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
      }
      return null;
    }
  }, []);

  const authorizeGoogleSheets = useCallback(async (): Promise<{
    user: User;
    accessToken: string | null;
  } | null> => {
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleSheetsProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const token = credential?.accessToken ?? null;
      if (token) {
        setCachedAccessToken(token);
        setSheetsAccessToken(token);
      }
      return { user: result.user, accessToken: token };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('unauthorized-domain')) {
        setAuthError(
          `এই ডোমেইন (${window.location.hostname}) Firebase Authorized Domains-এ যুক্ত নেই।`,
        );
      } else if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Google Sheets অনুমোদন সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
      }
      return null;
    }
  }, []);

  const clearSheetsToken = useCallback(() => {
    setCachedAccessToken(null);
    setSheetsAccessToken(null);
  }, []);

  const signOutGoogle = useCallback(async () => {
    setCachedAccessToken(null);
    setSheetsAccessToken(null);
    await signOut(auth);
  }, []);

  const isLocalMode = !firebaseUser;
  const activeMembers = isLocalMode ? localState.members : members;
  const activeSettings = isLocalMode ? localState.settings : settings;
  const activeAdminPin = isLocalMode ? localState.adminPin : adminPin;
  const activeTransactions = isLocalMode ? localState.transactions : transactions;

  const updateMemberLedger = useCallback(
    async (input: MemberUpdateInput): Promise<MutationSyncPayload> => {
      if (firebaseUser && !isAdmin) {
        throw new Error('শুধুমাত্র অ্যাডমিন এই তথ্য পরিবর্তন করতে পারবেন।');
      }
      const existingMember = activeMembers.find((m) => m.id === input.memberId);
      if (!existingMember) {
        throw new Error('সদস্য খুঁজে পাওয়া যায়নি।');
      }

      const cleanPin = input.pin.trim();
      if (!LIMITS.PIN_REGEX.test(cleanPin)) {
        throw new Error('পিন অবশ্যই ৪ থেকে ১২ ডিজিটের সংখ্যা হতে হবে।');
      }

      const prevDue = Math.max(0, Math.min(LIMITS.MAX_AMOUNT, Math.round(input.prevDue)));
      const months = Math.max(0, Math.min(LIMITS.MAX_MONTHS, Math.round(input.months)));
      const currentSavings = Math.max(
        0,
        Math.min(LIMITS.MAX_AMOUNT, Math.round(input.currentSavings)),
      );
      const prevDeposit = Math.max(0, Math.min(LIMITS.MAX_AMOUNT, Math.round(input.prevDeposit)));
      const totalDeposit = prevDeposit + currentSavings;
      const cleanEmail = input.linkedEmail.trim().toLowerCase().slice(0, LIMITS.EMAIL_MAX);
      if (cleanEmail && (cleanEmail.length < 5 || !/^[a-zA-Z0-9_.@+\-]+$/.test(cleanEmail))) {
        throw new Error('সঠিক Google ইমেইল ঠিকানা লিখুন।');
      }
      const cleanNote = input.note.trim().slice(0, LIMITS.NOTE_MAX);

      const nextMembers = activeMembers.map((m) =>
        m.id === existingMember.id
          ? {
              ...m,
              prevDue,
              months,
              currentSavings,
              prevDeposit,
              totalDeposit,
              pin: cleanPin,
              linkedEmail: cleanEmail,
            }
          : m,
      );
      const aggregates = computeSettingsAggregates(nextMembers);

      const actorId = firebaseUser?.uid || 'local_admin';
      const baseSettings: SamitySettings = activeSettings ?? {
        noticeText: INITIAL_NOTICE,
        monthlyRate: INITIAL_MONTHLY_RATE,
        cashInHand: INITIAL_CASH_IN_HAND,
        cashHolderName: INITIAL_CASH_HOLDER,
        activeYear: INITIAL_ACTIVE_YEAR,
        autoRolloverEnabled: true,
        nextYearMonthlyRate: INITIAL_NEXT_YEAR_RATE,
        addUnpaidToDueOnRollover: false,
        ...aggregates,
        updatedBy: actorId,
      };

      const nextCash = Math.max(
        0,
        Math.min(LIMITS.MAX_AMOUNT, Math.round(baseSettings.cashInHand + (input.cashDelta || 0))),
      );

      const nextSettings: SamitySettings = {
        ...baseSettings,
        ...aggregates,
        cashInHand: nextCash,
        updatedBy: actorId,
      };

      const txId = `tx_${Date.now()}_${existingMember.id}`;
      let nextTransactions = activeTransactions;
      const newTxItem: SavingsTransaction | null = input.recordLog
        ? {
            id: txId,
            memberId: existingMember.id,
            memberName: existingMember.name,
            linkedEmail: cleanEmail,
            type: input.txType,
            amount: Math.round(input.txAmount),
            monthsAdded: Math.round(input.monthsAdded),
            note: cleanNote || 'অ্যাডমিন কর্তৃক হিসাব হালনাগাদ',
            recordedBy: actorId,
          }
        : null;

      if (newTxItem) {
        nextTransactions = [newTxItem, ...activeTransactions];
      }

      if (!firebaseUser) {
        const nextLocal: LocalLedgerState = {
          ...localState,
          members: nextMembers,
          settings: nextSettings,
          transactions: nextTransactions,
        };
        setLocalState(nextLocal);
        writeLocalState(nextLocal);
        return {
          members: nextMembers,
          settings: nextSettings,
          transactions: nextTransactions,
        };
      }

      const batch = writeBatch(db);
      const memberRef = doc(db, 'members', existingMember.id);

      batch.update(memberRef, {
        prevDue,
        months,
        currentSavings,
        prevDeposit,
        totalDeposit,
        pin: cleanPin,
        linkedEmail: cleanEmail,
        updatedAt: serverTimestamp(),
      });

      if (existingMember.linkedEmail && existingMember.linkedEmail !== cleanEmail) {
        batch.delete(doc(db, 'member_emails', existingMember.linkedEmail));
      }
      if (cleanEmail && cleanEmail !== existingMember.linkedEmail) {
        const emailDocRef = doc(db, 'member_emails', cleanEmail);
        const existingEmailSnap = await getDoc(emailDocRef);
        if (existingEmailSnap.exists()) {
          batch.update(emailDocRef, { memberId: existingMember.id });
        } else {
          batch.set(emailDocRef, {
            memberId: existingMember.id,
            email: cleanEmail,
            createdAt: serverTimestamp(),
          });
        }
      }

      const settingsRef = doc(db, 'samity_settings', 'main');
      if (settings) {
        batch.update(settingsRef, {
          ...aggregates,
          cashInHand: nextCash,
          updatedAt: serverTimestamp(),
          updatedBy: firebaseUser.uid,
        });
      } else {
        batch.set(settingsRef, {
          noticeText: nextSettings.noticeText,
          monthlyRate: nextSettings.monthlyRate,
          cashInHand: nextCash,
          cashHolderName: nextSettings.cashHolderName,
          activeYear: nextSettings.activeYear ?? INITIAL_ACTIVE_YEAR,
          autoRolloverEnabled: nextSettings.autoRolloverEnabled ?? true,
          nextYearMonthlyRate: nextSettings.nextYearMonthlyRate ?? INITIAL_NEXT_YEAR_RATE,
          addUnpaidToDueOnRollover: nextSettings.addUnpaidToDueOnRollover ?? false,
          ...aggregates,
          updatedAt: serverTimestamp(),
          updatedBy: firebaseUser.uid,
        });
      }

      if (newTxItem) {
        batch.set(doc(db, 'transactions', txId), {
          memberId: newTxItem.memberId,
          memberName: newTxItem.memberName,
          linkedEmail: newTxItem.linkedEmail,
          type: newTxItem.type,
          amount: newTxItem.amount,
          monthsAdded: newTxItem.monthsAdded,
          note: newTxItem.note,
          recordedBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `members/${existingMember.id}`);
      }

      return {
        members: nextMembers,
        settings: nextSettings,
        transactions: nextTransactions,
      };
    },
    [firebaseUser, isAdmin, activeMembers, activeSettings, activeTransactions, settings, localState],
  );

  const updateSamitySettings = useCallback(
    async (input: SettingsUpdateInput): Promise<MutationSyncPayload> => {
      if (firebaseUser && !isAdmin) {
        throw new Error('শুধুমাত্র অ্যাডমিন সেটিংস পরিবর্তন করতে পারবেন।');
      }

      const noticeText = input.noticeText.trim().slice(0, LIMITS.NOTICE_MAX);
      if (!noticeText) {
        throw new Error('নোটিশ বার্তা খালি রাখা যাবে না।');
      }

      const cashHolderName = input.cashHolderName.trim().slice(0, LIMITS.NAME_MAX);
      if (!cashHolderName) {
        throw new Error('ক্যাশ দায়িত্বপ্রাপ্ত ব্যক্তির নাম দিন।');
      }

      const monthlyRate = Math.max(0, Math.min(1_000_000, Math.round(input.monthlyRate)));
      const cashInHand = Math.max(0, Math.min(LIMITS.MAX_AMOUNT, Math.round(input.cashInHand)));
      const activeYear = Math.max(
        LIMITS.MIN_YEAR,
        Math.min(
          LIMITS.MAX_YEAR,
          Math.round(input.activeYear ?? activeSettings?.activeYear ?? INITIAL_ACTIVE_YEAR),
        ),
      );
      const autoRolloverEnabled =
        input.autoRolloverEnabled ?? activeSettings?.autoRolloverEnabled ?? true;
      const nextYearMonthlyRate = Math.max(
        0,
        Math.min(
          1_000_000,
          Math.round(
            input.nextYearMonthlyRate ?? activeSettings?.nextYearMonthlyRate ?? monthlyRate,
          ),
        ),
      );
      const addUnpaidToDueOnRollover =
        input.addUnpaidToDueOnRollover ?? activeSettings?.addUnpaidToDueOnRollover ?? false;

      let validatedNewAdminPin: string | undefined;
      if (input.newAdminPin && input.newAdminPin.trim()) {
        const cleanAdminPin = input.newAdminPin.trim();
        if (
          cleanAdminPin.length < LIMITS.ADMIN_PIN_MIN ||
          cleanAdminPin.length > LIMITS.ADMIN_PIN_MAX ||
          !LIMITS.ADMIN_PIN_REGEX.test(cleanAdminPin)
        ) {
          throw new Error('অ্যাডমিন পাসওয়ার্ড ৪ থেকে ২০ অক্ষরের হতে হবে।');
        }
        validatedNewAdminPin = cleanAdminPin;
      }

      const aggregates = computeSettingsAggregates(activeMembers);
      const actorId = firebaseUser?.uid || 'local_admin';
      const nextSettings: SamitySettings = {
        noticeText,
        monthlyRate,
        cashInHand,
        cashHolderName,
        activeYear,
        autoRolloverEnabled,
        nextYearMonthlyRate,
        addUnpaidToDueOnRollover,
        ...aggregates,
        updatedBy: actorId,
      };

      if (!firebaseUser) {
        const nextLocal: LocalLedgerState = {
          ...localState,
          settings: nextSettings,
          adminPin: validatedNewAdminPin || localState.adminPin,
        };
        setLocalState(nextLocal);
        writeLocalState(nextLocal);
        return {
          members: activeMembers,
          settings: nextSettings,
          transactions: activeTransactions,
        };
      }

      const batch = writeBatch(db);
      const settingsRef = doc(db, 'samity_settings', 'main');
      const payload = {
        ...nextSettings,
        updatedAt: serverTimestamp(),
        updatedBy: firebaseUser.uid,
      };

      if (settings) {
        batch.update(settingsRef, payload);
      } else {
        batch.set(settingsRef, payload);
      }

      if (validatedNewAdminPin) {
        batch.set(doc(db, 'samity_secrets', 'admin_pin'), {
          adminPin: validatedNewAdminPin,
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, 'samity_settings/main');
      }

      return {
        members: activeMembers,
        settings: nextSettings,
        transactions: activeTransactions,
      };
    },
    [firebaseUser, isAdmin, activeMembers, activeSettings, activeTransactions, settings, localState],
  );

  const performYearRollover = useCallback(
    async (input: YearRolloverInput): Promise<AutoRolloverEvent> => {
      if (firebaseUser && !isAdmin) {
        throw new Error('শুধুমাত্র অ্যাডমিন বার্ষিক হিসাব সমাপনী সম্পন্ন করতে পারবেন।');
      }
      if (activeMembers.length === 0) {
        throw new Error('সদস্যদের তথ্য লোড হয়নি।');
      }

      const actorId = firebaseUser?.uid || 'local_admin';
      const baseSettings = activeSettings ?? {
        noticeText: INITIAL_NOTICE,
        monthlyRate: INITIAL_MONTHLY_RATE,
        cashInHand: INITIAL_CASH_IN_HAND,
        cashHolderName: INITIAL_CASH_HOLDER,
        activeYear: INITIAL_ACTIVE_YEAR,
        autoRolloverEnabled: true,
        nextYearMonthlyRate: INITIAL_NEXT_YEAR_RATE,
        addUnpaidToDueOnRollover: false,
        ...computeSettingsAggregates(activeMembers),
        updatedBy: actorId,
      };

      const fromYear = baseSettings.activeYear ?? INITIAL_ACTIVE_YEAR;
      const toYear = Math.max(
        LIMITS.MIN_YEAR,
        Math.min(LIMITS.MAX_YEAR, Math.round(input.targetYear)),
      );
      if (toYear <= fromYear) {
        throw new Error('পরবর্তী বছর অবশ্যই বর্তমান বছরের চেয়ে বড় হতে হবে।');
      }

      const closingMonthlyRate = Math.max(0, Math.round(baseSettings.monthlyRate));
      const effectiveNextRate = Math.max(
        0,
        Math.min(1_000_000, Math.round(input.nextMonthlyRate)),
      );

      const stamp = Date.now();
      const createdTx: SavingsTransaction[] = [];

      const nextMembers: Member[] = activeMembers.map((m, idx) => {
        const unpaidMonths = Math.max(0, 12 - m.months);
        const unpaidDueAdded = input.addUnpaidToDue ? unpaidMonths * closingMonthlyRate : 0;
        const nextPrevDue = Math.min(LIMITS.MAX_AMOUNT, m.prevDue + unpaidDueAdded);
        const nextPrevDeposit = Math.min(LIMITS.MAX_AMOUNT, m.prevDeposit + m.currentSavings);
        const nextTotalDeposit = Math.min(LIMITS.MAX_AMOUNT, nextPrevDeposit);

        const txId = `tx_rollover_${stamp}_${idx}_${m.id}`;
        const noteText =
          unpaidDueAdded > 0
            ? `${fromYear} সমাপনী -> ${toYear}: জমা +${m.currentSavings} ৳, বকেয়া +${unpaidDueAdded} ৳`
            : `${fromYear} সমাপনী -> ${toYear}: সঞ্চয় ${m.currentSavings} ৳ স্থায়ী জমায় যুক্ত`;

        createdTx.push({
          id: txId,
          memberId: m.id,
          memberName: m.name,
          linkedEmail: m.linkedEmail || '',
          type: 'adjustment',
          amount: m.currentSavings,
          monthsAdded: -m.months,
          note: noteText.slice(0, LIMITS.NOTE_MAX),
          recordedBy: actorId,
        });

        return {
          ...m,
          prevDue: nextPrevDue,
          months: 0,
          currentSavings: 0,
          prevDeposit: nextPrevDeposit,
          totalDeposit: nextTotalDeposit,
        };
      });

      const nextAggregates = computeSettingsAggregates(nextMembers);
      const nextNotice = (input.newNoticeText?.trim() || baseSettings.noticeText).slice(
        0,
        LIMITS.NOTICE_MAX,
      );

      const nextSettings: SamitySettings = {
        noticeText: nextNotice,
        monthlyRate: effectiveNextRate,
        cashInHand: baseSettings.cashInHand,
        cashHolderName: baseSettings.cashHolderName,
        activeYear: toYear,
        autoRolloverEnabled: baseSettings.autoRolloverEnabled ?? true,
        nextYearMonthlyRate: effectiveNextRate,
        addUnpaidToDueOnRollover: input.addUnpaidToDue,
        ...nextAggregates,
        updatedBy: actorId,
      };

      const nextTransactions = [...createdTx, ...activeTransactions];

      if (!firebaseUser) {
        const nextLocal: LocalLedgerState = {
          ...localState,
          members: nextMembers,
          settings: nextSettings,
          transactions: nextTransactions,
        };
        setLocalState(nextLocal);
        writeLocalState(nextLocal);
        return {
          fromYear,
          toYear,
          members: nextMembers,
          settings: nextSettings,
          transactions: nextTransactions,
        };
      }

      const batch = writeBatch(db);
      nextMembers.forEach((m) => {
        batch.update(doc(db, 'members', m.id), {
          prevDue: m.prevDue,
          months: 0,
          currentSavings: 0,
          prevDeposit: m.prevDeposit,
          totalDeposit: m.totalDeposit,
          updatedAt: serverTimestamp(),
        });
      });

      createdTx.forEach((tx) => {
        batch.set(doc(db, 'transactions', tx.id), {
          memberId: tx.memberId,
          memberName: tx.memberName,
          linkedEmail: tx.linkedEmail,
          type: tx.type,
          amount: tx.amount,
          monthsAdded: tx.monthsAdded,
          note: tx.note,
          recordedBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
        });
      });

      const settingsPayload = {
        ...nextSettings,
        updatedAt: serverTimestamp(),
        updatedBy: firebaseUser.uid,
      };

      const settingsRef = doc(db, 'samity_settings', 'main');
      if (settings) {
        batch.update(settingsRef, settingsPayload);
      } else {
        batch.set(settingsRef, settingsPayload);
      }

      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'samity_settings/rollover');
      }

      return {
        fromYear,
        toYear,
        members: nextMembers,
        settings: nextSettings,
        transactions: nextTransactions,
      };
    },
    [firebaseUser, isAdmin, activeMembers, activeSettings, activeTransactions, settings, localState],
  );

  // Automatic year-end rollover trigger when a new calendar year begins (both Cloud & Local modes)
  useEffect(() => {
    if (!authReady || !activeSettings || activeMembers.length === 0) {
      return;
    }
    if (firebaseUser && !isAdmin) {
      return;
    }
    const currentYear = new Date().getFullYear();
    const activeYear = activeSettings.activeYear ?? INITIAL_ACTIVE_YEAR;
    if (
      activeSettings.autoRolloverEnabled === false ||
      currentYear <= activeYear ||
      autoRolloverAttemptedYearRef.current === currentYear
    ) {
      return;
    }

    autoRolloverAttemptedYearRef.current = currentYear;
    const nextRate = activeSettings.nextYearMonthlyRate ?? activeSettings.monthlyRate;
    const addUnpaid = activeSettings.addUnpaidToDueOnRollover ?? false;

    void performYearRollover({
      targetYear: currentYear,
      addUnpaidToDue: addUnpaid,
      nextMonthlyRate: nextRate,
    })
      .then((event) => {
        setAutoRolloverEvent(event);
      })
      .catch(() => {
        // Admin can still manually trigger rollover from AdminPanel if needed
      });
  }, [authReady, firebaseUser, isAdmin, activeSettings, activeMembers, performYearRollover]);

  const updateOwnPin = useCallback(
    async (memberId: string, newPin: string) => {
      const cleanPin = newPin.trim();
      if (!LIMITS.PIN_REGEX.test(cleanPin)) {
        throw new Error('পিন অবশ্যই ৪ থেকে ১২ ডিজিটের সংখ্যা হতে হবে।');
      }
      if (!firebaseUser) {
        const nextMembers = localState.members.map((m) =>
          m.id === memberId ? { ...m, pin: cleanPin } : m,
        );
        const nextLocal: LocalLedgerState = { ...localState, members: nextMembers };
        setLocalState(nextLocal);
        writeLocalState(nextLocal);
        return;
      }
      try {
        await updateDoc(doc(db, 'members', memberId), {
          pin: cleanPin,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `members/${memberId}`);
      }
    },
    [firebaseUser, localState],
  );

  const deleteTransaction = useCallback(
    async (txId: string) => {
      if (firebaseUser && !isAdmin) return;
      if (!firebaseUser) {
        const nextLocal: LocalLedgerState = {
          ...localState,
          transactions: localState.transactions.filter((t) => t.id !== txId),
        };
        setLocalState(nextLocal);
        writeLocalState(nextLocal);
        return;
      }
      try {
        await deleteDoc(doc(db, 'transactions', txId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `transactions/${txId}`);
      }
    },
    [firebaseUser, isAdmin, localState],
  );

  return {
    firebaseUser,
    authReady,
    isAdmin,
    isLocalMode,
    isUnlinkedUser,
    loadingData,
    authError,
    sheetsAccessToken,
    members: activeMembers,
    settings: activeSettings,
    adminPin: activeAdminPin,
    transactions: activeTransactions,
    signInWithGoogle,
    authorizeGoogleSheets,
    clearSheetsToken,
    signOutGoogle,
    updateMemberLedger,
    updateSamitySettings,
    performYearRollover,
    autoRolloverEvent,
    clearAutoRolloverEvent: () => setAutoRolloverEvent(null),
    updateOwnPin,
    deleteTransaction,
  };
}
