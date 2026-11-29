import { useEffect, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  Eye,
  EyeOff,
  Lock,
  LogIn,
  LogOut,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import type { ActivePortalSession, Member } from '../types/samity';

interface AuthModalProps {
  isOpen: boolean;
  initialMode: 'user' | 'admin';
  onClose: () => void;
  firebaseUser: User | null;
  isAdmin: boolean;
  isUnlinkedUser: boolean;
  loadingData: boolean;
  authError: string | null;
  members: Member[];
  adminPin: string;
  onSignInGoogle: () => Promise<unknown>;
  onSignOutGoogle: () => Promise<void>;
  onEnterSession: (session: ActivePortalSession) => void;
}

export function AuthModal({
  isOpen,
  initialMode,
  onClose,
  firebaseUser,
  isAdmin,
  isUnlinkedUser,
  loadingData,
  authError,
  members,
  adminPin,
  onSignInGoogle,
  onSignOutGoogle,
  onEnterSession,
}: AuthModalProps) {
  const [mode, setMode] = useState<'user' | 'admin'>(initialMode);
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [userPin, setUserPin] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setMode(initialMode);
    setErrorMsg('');
  }, [initialMode, isOpen]);

  useEffect(() => {
    if (members.length > 0 && !members.some((m) => m.id === selectedMemberId)) {
      setSelectedMemberId(members[0].id);
    }
  }, [members, selectedMemberId]);

  if (!isOpen) return null;

  const handleMemberLogin = (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const member = members.find((m) => m.id === selectedMemberId);
    if (!member) {
      setErrorMsg('অনুগ্রহ করে আপনার নাম নির্বাচন করুন।');
      return;
    }
    if (member.pin !== userPin.trim()) {
      setErrorMsg('ভুল পিন দিয়েছেন! সঠিক পিন দিন।');
      return;
    }
    onEnterSession({ mode: 'member', memberId: member.id, memberName: member.name });
    onClose();
  };

  const handleAdminLogin = (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (firebaseUser && !isAdmin) {
      setErrorMsg('এই Google অ্যাকাউন্টটি অ্যাডমিন হিসেবে অনুমোদিত নয়।');
      return;
    }
    if (adminPassword.trim() !== adminPin) {
      setErrorMsg('ভুল অ্যাডমিন পাসওয়ার্ড!');
      return;
    }
    onEnterSession({ mode: 'admin' });
    onClose();
  };

  const isSignedInBlockedMember = Boolean(firebaseUser && !isAdmin && isUnlinkedUser);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="সদস্য ও অ্যাডমিন লগইন"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full overflow-hidden">
        <div className="px-5 py-3.5 bg-gradient-to-r from-indigo-950 via-slate-900 to-emerald-950 text-white flex items-center justify-between">
          <h2 className="text-base font-bold">
            {mode === 'user' ? 'সদস্যগণ লগইন' : 'অ্যাডমিন লগইন'}
          </h2>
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
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setMode('user');
                setErrorMsg('');
              }}
              className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'user'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              সদস্যগণ
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('admin');
                setErrorMsg('');
              }}
              className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'admin'
                  ? 'bg-indigo-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              অ্যাডমিন লগইন
            </button>
          </div>

          {firebaseUser && loadingData ? (
            <div className="py-6 text-center text-xs text-slate-600">
              সদস্যদের ডেটা লোড হচ্ছে...
            </div>
          ) : isSignedInBlockedMember && mode === 'user' ? (
            <div className="space-y-3">
              <div className="flex items-start gap-2.5 text-xs text-slate-700">
                <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <p>
                  <span className="font-mono font-semibold">{firebaseUser?.email}</span> এখনো সদস্য তালিকায় লিংক করা হয়নি। অ্যাডমিনকে আপনার ইমেইলটি লিংক করতে বলুন অথবা সাইন-আউট করে পিন দিয়ে প্রবেশ করুন।
                </p>
              </div>
              <button
                type="button"
                onClick={() => void onSignOutGoogle()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Google সাইন-আউট করুন
              </button>
            </div>
          ) : (
            <>
              {firebaseUser && (
                <div className="flex items-center justify-between text-xs pb-2 border-b border-slate-100">
                  <span className="font-mono text-emerald-700 font-semibold truncate">
                    ক্লাউড সংযুক্ত: {firebaseUser.email}
                  </span>
                  <button
                    type="button"
                    onClick={() => void onSignOutGoogle()}
                    className="text-rose-600 font-semibold hover:underline shrink-0 ml-2 cursor-pointer"
                  >
                    সাইন-আউট
                  </button>
                </div>
              )}

              {mode === 'user' ? (
                <form onSubmit={handleMemberLogin} className="space-y-3">
                  <div>
                    <label htmlFor="modal-member-select" className="block text-xs font-semibold text-slate-700 mb-1">
                      সদস্যের নাম
                    </label>
                    <select
                      id="modal-member-select"
                      value={selectedMemberId}
                      onChange={(e) => setSelectedMemberId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50"
                    >
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.englishName})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="modal-member-pin" className="block text-xs font-semibold text-slate-700 mb-1">
                      গোপন পিন (PIN)
                    </label>
                    <div className="relative">
                      <input
                        id="modal-member-pin"
                        type={showPin ? 'text' : 'password'}
                        inputMode="numeric"
                        value={userPin}
                        onChange={(e) => setUserPin(e.target.value)}
                        placeholder="আপনার পিন দিন"
                        required
                        className="w-full pl-3 pr-10 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPin((p) => !p)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {errorMsg && <p className="text-xs font-semibold text-rose-600">{errorMsg}</p>}

                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                  >
                    <UserCheck className="w-4 h-4" />
                    সদস্য হিসেবে প্রবেশ করুন
                  </button>
                </form>
              ) : (
                <form onSubmit={handleAdminLogin} className="space-y-3">
                  <div>
                    <label htmlFor="modal-admin-pass" className="block text-xs font-semibold text-slate-700 mb-1">
                      অ্যাডমিন পাসওয়ার্ড
                    </label>
                    <div className="relative">
                      <input
                        id="modal-admin-pass"
                        type={showPin ? 'text' : 'password'}
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder="অ্যাডমিন পাসওয়ার্ড দিন (ডিফল্ট: 9999)"
                        required
                        className="w-full pl-3 pr-10 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPin((p) => !p)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {errorMsg && <p className="text-xs font-semibold text-rose-600">{errorMsg}</p>}

                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-lg cursor-pointer"
                  >
                    <Lock className="w-4 h-4" />
                    অ্যাডমিন হিসেবে প্রবেশ করুন
                  </button>

                  {firebaseUser && isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        onEnterSession({ mode: 'admin' });
                        onClose();
                      }}
                      className="w-full px-4 py-2 text-xs font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 rounded-lg cursor-pointer"
                    >
                      ভেরিফাইড Google অ্যাডমিন হিসেবে সরাসরি প্রবেশ করুন
                    </button>
                  )}
                </form>
              )}

              {!firebaseUser && (
                <div className="pt-3 border-t border-slate-200 space-y-2">
                  <button
                    type="button"
                    onClick={() => void onSignInGoogle()}
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5 text-indigo-700" />
                    Google ক্লাউড সিঙ্ক চালু করুন (ঐচ্ছিক)
                  </button>
                  {authError && (
                    <p className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2 leading-relaxed">
                      {authError} (উপরে পিন/পাসওয়ার্ড দিয়ে সরাসরি প্রবেশ করতে পারবেন।)
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
