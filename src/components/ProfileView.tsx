import { useState, type FormEvent } from 'react';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { LIMITS, type Member } from '../types/samity';

interface ProfileViewProps {
  userEmail: string;
  isAdmin: boolean;
  linkedMember?: Member;
  onUpdateOwnPin: (memberId: string, newPin: string) => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export function ProfileView({
  userEmail,
  isAdmin,
  linkedMember,
  onUpdateOwnPin,
  onNotify,
}: ProfileViewProps) {
  const [newPin, setNewPin] = useState('');
  const [saving, setSaving] = useState(false);

  const handlePinUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!linkedMember) return;
    if (!LIMITS.PIN_REGEX.test(newPin.trim())) {
      onNotify('error', 'নতুন পিন অবশ্যই ৪ থেকে ১২ ডিজিটের সংখ্যা হতে হবে।');
      return;
    }
    setSaving(true);
    try {
      await onUpdateOwnPin(linkedMember.id, newPin.trim());
      setNewPin('');
      onNotify('success', 'আপনার গোপন পিন সফলভাবে পরিবর্তন করা হয়েছে!');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'পিন পরিবর্তন করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <section className="bg-white border border-emerald-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 bg-gradient-to-r from-emerald-800 to-teal-900 text-white flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-200" />
          <h2 className="text-sm font-bold">অ্যাকাউন্ট ও নিরাপত্তার তথ্য</h2>
        </div>

        <dl className="p-4 space-y-2.5 text-sm">
          <div className="flex items-center justify-between py-2 border-b border-slate-100">
            <dt className="text-slate-500">ভেরিফাইড Google ইমেইল</dt>
            <dd className="font-mono text-xs text-slate-900 font-semibold">{userEmail}</dd>
          </div>
          <div className="flex items-center justify-between py-2 border-b border-slate-100">
            <dt className="text-slate-500">পোর্টাল ভূমিকা</dt>
            <dd className="font-semibold text-indigo-700">
              {isAdmin ? 'অ্যাডমিন (সম্পূর্ণ নিয়ন্ত্রণ)' : 'সমিতি সদস্য'}
            </dd>
          </div>
          {linkedMember && (
            <div className="flex items-center justify-between py-1.5">
              <dt className="text-slate-500">লিংক করা সদস্য প্রোফাইল</dt>
              <dd className="font-semibold text-emerald-700">
                {linkedMember.name} ({linkedMember.englishName})
              </dd>
            </div>
          )}
        </dl>
      </section>

      {linkedMember && (
        <section className="bg-white border border-indigo-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 bg-gradient-to-r from-indigo-900 to-slate-900 text-white flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-indigo-200" />
            <h2 className="text-sm font-bold">নিজের গোপন পিন পরিবর্তন</h2>
          </div>

          <form onSubmit={(e) => void handlePinUpdate(e)} className="p-4 space-y-3">
            <p className="text-xs text-slate-500 leading-relaxed">
              সদস্য পোর্টালে প্রবেশের জন্য আপনার ব্যক্তিগত ৪ থেকে ১২ ডিজিটের সংখ্যাগত পিন সেট করুন।
            </p>
            <div>
              <label htmlFor="self-new-pin" className="block text-xs font-semibold text-slate-700 mb-1">
                নতুন পিন নম্বর
              </label>
              <input
                id="self-new-pin"
                type="password"
                inputMode="numeric"
                pattern="[0-9]{4,12}"
                maxLength={LIMITS.PIN_MAX}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                placeholder="যেমন: 4829"
                required
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600/20 focus:border-indigo-600"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full px-4 py-2 text-sm font-semibold text-white bg-gradient-to-r from-indigo-700 to-slate-900 hover:from-indigo-800 hover:to-slate-950 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              {saving ? 'আপডেট হচ্ছে...' : 'পিন পরিবর্তন করুন'}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
