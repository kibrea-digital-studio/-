import { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  RefreshCw,
  Unlink,
  X,
} from 'lucide-react';
import {
  createSamitySpreadsheet,
  fetchSpreadsheetInfo,
  writeDataToSheets,
  type SpreadsheetInfo,
} from '../lib/googleSheets';
import type { Member, SamitySettings, SavingsTransaction } from '../types/samity';

interface BackupSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: Member[];
  settings: SamitySettings;
  transactions: SavingsTransaction[];
  sheetsAccessToken: string | null;
  linkedSheet: SpreadsheetInfo | null;
  autoSyncEnabled: boolean;
  onSetLinkedSheet: (info: SpreadsheetInfo | null) => void;
  onSetAutoSyncEnabled: (enabled: boolean) => void;
  onAuthorizeSheets: () => Promise<{ accessToken: string | null } | null>;
  onClearSheetsToken: () => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export function BackupSyncModal({
  isOpen,
  onClose,
  members,
  settings,
  transactions,
  sheetsAccessToken,
  linkedSheet,
  autoSyncEnabled,
  onSetLinkedSheet,
  onSetAutoSyncEnabled,
  onAuthorizeSheets,
  onClearSheetsToken,
  onNotify,
}: BackupSyncModalProps) {
  const [sheetUrlOrId, setSheetUrlOrId] = useState(linkedSheet?.spreadsheetId || '');
  const [pendingOverwriteInfo, setPendingOverwriteInfo] = useState<SpreadsheetInfo | null>(null);
  const [busySheets, setBusySheets] = useState(false);

  if (!isOpen) return null;

  const handleSheetsError = (err: unknown, fallback: string) => {
    const msg = err instanceof Error ? err.message : fallback;
    if (msg === 'SHEETS_TOKEN_EXPIRED') {
      onClearSheetsToken();
      onNotify('error', 'Google Sheets অনুমোদনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার অনুমোদন দিন।');
      return;
    }
    onNotify('error', msg);
  };

  const handleCreateNewSheet = async () => {
    if (!sheetsAccessToken) return;
    setBusySheets(true);
    try {
      const created = await createSamitySpreadsheet(
        sheetsAccessToken,
        members,
        settings,
        transactions,
      );
      onSetLinkedSheet(created);
      onSetAutoSyncEnabled(true);
      setSheetUrlOrId(created.spreadsheetId);
      onNotify('success', 'নতুন Google Sheet তৈরি ও অটো-সিঙ্ক চালু করা হয়েছে!');
    } catch (err) {
      handleSheetsError(err, 'Google Sheet তৈরি করা যায়নি।');
    } finally {
      setBusySheets(false);
    }
  };

  const handleSyncLinkedNow = async () => {
    if (!sheetsAccessToken || !linkedSheet) return;
    setBusySheets(true);
    try {
      await writeDataToSheets(
        sheetsAccessToken,
        linkedSheet.spreadsheetId,
        linkedSheet.sheetTitles[0] || 'সদস্য হিসাব',
        linkedSheet.sheetTitles[1],
        members,
        settings,
        transactions,
      );
      onNotify('success', `"${linkedSheet.title}" Google Sheet-এ সকল হিসাব আপডেট হয়েছে!`);
    } catch (err) {
      handleSheetsError(err, 'Google Sheet সিঙ্ক ব্যর্থ হয়েছে।');
    } finally {
      setBusySheets(false);
    }
  };

  const handlePrepareOverwrite = async () => {
    if (!sheetsAccessToken || !sheetUrlOrId.trim()) {
      onNotify('error', 'অনুগ্রহ করে Google Sheet-এর লিংক বা ID দিন।');
      return;
    }
    setBusySheets(true);
    try {
      const info = await fetchSpreadsheetInfo(sheetsAccessToken, sheetUrlOrId);
      setPendingOverwriteInfo(info);
    } catch (err) {
      handleSheetsError(err, 'স্প্রেডশিট পাওয়া যায়নি।');
    } finally {
      setBusySheets(false);
    }
  };

  const handleConfirmOverwrite = async () => {
    if (!sheetsAccessToken || !pendingOverwriteInfo) return;
    setBusySheets(true);
    try {
      await writeDataToSheets(
        sheetsAccessToken,
        pendingOverwriteInfo.spreadsheetId,
        pendingOverwriteInfo.sheetTitles[0] || 'Sheet1',
        pendingOverwriteInfo.sheetTitles[1],
        members,
        settings,
        transactions,
      );
      onSetLinkedSheet(pendingOverwriteInfo);
      onSetAutoSyncEnabled(true);
      setPendingOverwriteInfo(null);
      onNotify('success', `"${pendingOverwriteInfo.title}" সংযুক্ত ও আপডেট হয়েছে! এখন থেকে প্রতিটি এডিট অটো জমা হবে।`);
    } catch (err) {
      handleSheetsError(err, 'আপডেট ব্যর্থ হয়েছে।');
    } finally {
      setBusySheets(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Google Sheets (গুগল এক্সেল) সিঙ্ক"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto">
        <div className="px-5 py-3.5 bg-gradient-to-r from-indigo-950 via-slate-900 to-emerald-950 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-emerald-300" />
            <h2 className="text-base font-bold">Google Sheets (গুগল এক্সেল) অটো-সিঙ্ক</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            আপনার Google Sheet সংযুক্ত থাকলে নোটিশ এডিট, টাকা জমা, বকেয়া পরিশোধ বা যেকোনো হিসাব পরিবর্তন করলেই তা সরাসরি আপনার গুগল এক্সেল ফাইলে জমা হবে।
          </p>

          {linkedSheet && (
            <div className="border border-emerald-200 bg-emerald-50/70 rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-emerald-950 truncate">
                      সংযুক্ত ফাইল: {linkedSheet.title}
                    </p>
                    <p className="text-[11px] text-emerald-800 font-mono truncate">
                      ID: {linkedSheet.spreadsheetId}
                    </p>
                  </div>
                </div>
                <a
                  href={linkedSheet.spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-50 shrink-0"
                >
                  <ExternalLink className="w-3 h-3" />
                  ফাইল খুলুন
                </a>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-emerald-200/70">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoSyncEnabled}
                    onChange={(e) => onSetAutoSyncEnabled(e.target.checked)}
                    className="rounded border-emerald-400 text-emerald-700"
                  />
                  এডিট করলেই অটো Google Sheet-এ সেভ হবে
                </label>

                <div className="flex items-center gap-1.5">
                  {sheetsAccessToken && (
                    <button
                      type="button"
                      disabled={busySheets}
                      onClick={() => void handleSyncLinkedNow()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-md cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      এখনই সিঙ্ক
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onSetLinkedSheet(null);
                      setSheetUrlOrId('');
                      onNotify('success', 'Google Sheet সংযোগ বিচ্ছিন্ন করা হয়েছে।');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-rose-700 bg-white border border-rose-200 hover:bg-rose-50 rounded-md cursor-pointer"
                  >
                    <Unlink className="w-3 h-3" />
                    বিচ্ছিন্ন
                  </button>
                </div>
              </div>
            </div>
          )}

          {!sheetsAccessToken ? (
            <div className="border border-slate-200 bg-slate-50 rounded-xl p-4 space-y-2.5">
              <p className="text-xs font-semibold text-slate-800">
                {linkedSheet
                  ? 'এই ব্রাউজার সেশনে অটো-সিঙ্ক চালু রাখতে আপনার Google অ্যাকাউন্ট দিয়ে অনুমোদন দিন:'
                  : 'Google Sheet তৈরি বা সংযুক্ত করতে আপনার Google অ্যাকাউন্ট অনুমোদন করুন:'}
              </p>
              <button
                type="button"
                onClick={() => void onAuthorizeSheets()}
                className="inline-flex items-center gap-3 px-4 py-2 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg text-sm font-semibold text-slate-800 shadow-xs transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" viewBox="0 0 48 48" aria-hidden="true">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                </svg>
                <span>Sign in with Google (Sheets অনুমোদন)</span>
              </button>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50/50">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busySheets}
                  onClick={() => void handleCreateNewSheet()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  {busySheets ? 'প্রক্রিয়া চলছে...' : 'নতুন Google Sheet তৈরি ও সংযুক্ত করুন'}
                </button>
              </div>

              <div className="pt-2 border-t border-slate-200 space-y-2">
                <label htmlFor="existing-sheet-url" className="block text-xs font-semibold text-slate-700">
                  অথবা আপনার আগের Google Sheet URL বা ID দিয়ে সংযুক্ত করুন:
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="existing-sheet-url"
                    type="text"
                    value={sheetUrlOrId}
                    onChange={(e) => setSheetUrlOrId(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                  <button
                    type="button"
                    disabled={busySheets || !sheetUrlOrId.trim()}
                    onClick={() => void handlePrepareOverwrite()}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    সংযুক্ত ও আপডেট
                  </button>
                </div>
              </div>

              {pendingOverwriteInfo && (
                <div className="border border-amber-300 bg-amber-50 rounded-lg p-3 space-y-2">
                  <p className="text-xs font-bold text-amber-950">
                    নিশ্চিতকরণ: আপনি কি বিদ্যমান Google Sheet আপডেট ও সংযুক্ত করতে চান?
                  </p>
                  <p className="text-xs text-amber-900">
                    ফাইল: <span className="font-semibold">{pendingOverwriteInfo.title}</span> · ট্যাব:{' '}
                    <span className="font-mono">{pendingOverwriteInfo.sheetTitles[0] || 'Sheet1'}</span> ·{' '}
                    {members.length} জন সদস্যের হিসাব আপডেট/প্রতিস্থাপিত হবে।
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busySheets}
                      onClick={() => void handleConfirmOverwrite()}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-md cursor-pointer"
                    >
                      নিশ্চিত করুন ও সেভ করুন
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingOverwriteInfo(null)}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md cursor-pointer"
                    >
                      বাতিল
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
