import type { Timestamp } from 'firebase/firestore';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'kibrea123456789@gmail.com';

// Blueprint validation constants (synchronized with firebase-blueprint.json & firestore.rules)
export const LIMITS = {
  NAME_MAX: 60,
  PIN_MIN: 4,
  PIN_MAX: 12,
  PIN_REGEX: /^[0-9]{4,12}$/,
  ADMIN_PIN_MIN: 4,
  ADMIN_PIN_MAX: 20,
  ADMIN_PIN_REGEX: /^[a-zA-Z0-9_\-@!#]+$/,
  EMAIL_MAX: 150,
  NOTICE_MAX: 300,
  NOTE_MAX: 200,
  MAX_AMOUNT: 100_000_000,
  MAX_MONTHS: 120,
  MIN_YEAR: 2020,
  MAX_YEAR: 2100,
} as const;

export interface Member {
  id: string;
  serial: number;
  name: string;
  englishName: string;
  pin: string;
  prevDue: number;
  months: number;
  currentSavings: number;
  prevDeposit: number;
  totalDeposit: number;
  linkedEmail: string;
  updatedAt?: Timestamp;
}

export interface SamitySettings {
  noticeText: string;
  monthlyRate: number;
  cashInHand: number;
  cashHolderName: string;
  totalPrevDue: number;
  totalCurrentSavings: number;
  totalPrevDeposit: number;
  totalCapital: number;
  activeYear?: number;
  autoRolloverEnabled?: boolean;
  nextYearMonthlyRate?: number;
  addUnpaidToDueOnRollover?: boolean;
  updatedAt?: Timestamp;
  updatedBy: string;
}

export interface SavingsTransaction {
  id: string;
  memberId: string;
  memberName: string;
  linkedEmail: string;
  type: 'deposit' | 'due_payment' | 'adjustment';
  amount: number;
  monthsAdded: number;
  note: string;
  recordedBy: string;
  createdAt?: Timestamp;
}

export type ActivePortalSession =
  | { mode: 'admin' }
  | { mode: 'member'; memberId: string; memberName: string };

export type DashboardTab = 'ledger' | 'transactions' | 'admin' | 'profile';
