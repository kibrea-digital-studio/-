import type { Member, SamitySettings } from '../types/samity';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../types/samity';

export interface SeedMemberInput extends Omit<Member, 'updatedAt'> {}

export const INITIAL_MEMBERS: SeedMemberInput[] = [
  {
    id: 'monir',
    serial: 1,
    name: 'মনির',
    englishName: 'Monir',
    pin: '1111',
    prevDue: 177000,
    months: 8,
    currentSavings: 4000,
    prevDeposit: 69000,
    totalDeposit: 73000,
    linkedEmail: '',
  },
  {
    id: 'kawsar',
    serial: 2,
    name: 'কাওছার',
    englishName: 'Kawsar',
    pin: '2222',
    prevDue: 50000,
    months: 8,
    currentSavings: 4000,
    prevDeposit: 69000,
    totalDeposit: 73000,
    linkedEmail: '',
  },
  {
    id: 'rased',
    serial: 3,
    name: 'রাশেদ',
    englishName: 'Rased',
    pin: '3333',
    prevDue: 55800,
    months: 0,
    currentSavings: 0,
    prevDeposit: 69000,
    totalDeposit: 69000,
    linkedEmail: '',
  },
  {
    id: 'kibrea',
    serial: 4,
    name: 'কিবরিয়া',
    englishName: 'Kibrea',
    pin: '4444',
    prevDue: 20000,
    months: 6,
    currentSavings: 3000,
    prevDeposit: 69000,
    totalDeposit: 72000,
    linkedEmail: BOOTSTRAPPED_ADMIN_EMAIL,
  },
  {
    id: 'aziz',
    serial: 5,
    name: 'আঃ আজিজ',
    englishName: 'Aziz',
    pin: '5555',
    prevDue: 10000,
    months: 7,
    currentSavings: 3500,
    prevDeposit: 69000,
    totalDeposit: 72500,
    linkedEmail: '',
  },
  {
    id: 'siraj',
    serial: 6,
    name: 'সিরাজ',
    englishName: 'Siraj',
    pin: '6666',
    prevDue: 10300,
    months: 2,
    currentSavings: 1000,
    prevDeposit: 69000,
    totalDeposit: 70000,
    linkedEmail: '',
  },
  {
    id: 'imran',
    serial: 7,
    name: 'ইমরান',
    englishName: 'Imran',
    pin: '7777',
    prevDue: 56000,
    months: 8,
    currentSavings: 4000,
    prevDeposit: 69000,
    totalDeposit: 73000,
    linkedEmail: '',
  },
];

export const INITIAL_NOTICE = 'জানুয়ারি ২০২৭ থেকে ১০০০ টাকা করে সঞ্চয় নেওয়া হবে।';
export const INITIAL_CASH_IN_HAND = 123400;
export const INITIAL_CASH_HOLDER = 'কাওছার';
export const INITIAL_MONTHLY_RATE = 500;
export const INITIAL_NEXT_YEAR_RATE = 1000;
export const INITIAL_ACTIVE_YEAR = 2026;
export const INITIAL_ADMIN_PIN = '9999';

export function computeSettingsAggregates(
  members: Array<Pick<Member, 'prevDue' | 'currentSavings' | 'prevDeposit' | 'totalDeposit'>>,
): Pick<SamitySettings, 'totalPrevDue' | 'totalCurrentSavings' | 'totalPrevDeposit' | 'totalCapital'> {
  return {
    totalPrevDue: members.reduce((sum, m) => sum + m.prevDue, 0),
    totalCurrentSavings: members.reduce((sum, m) => sum + m.currentSavings, 0),
    totalPrevDeposit: members.reduce((sum, m) => sum + m.prevDeposit, 0),
    totalCapital: members.reduce((sum, m) => sum + m.totalDeposit, 0),
  };
}

export function formatBDT(amount: number): string {
  return new Intl.NumberFormat('en-IN').format(Math.round(amount));
}
