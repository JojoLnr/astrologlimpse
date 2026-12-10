import { useState } from 'react';
import {
  Loader2,
  LogOut,
  Settings,
  Crown,
  Zap,
  Calendar,
  Send,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { createPortalSession } from '@/lib/stripe';
import { supabase } from '@/lib/supabase';

type SupportRequestType = 'cancel_subscription' | 'delete_account';

export function AccountSettings() {
  const { user, profile, signOut } = useAuth();
  const [portalLoading, setPortalLoading] = useState(false);
  const [portalError, setPortalError] = useState('');

  const [requestType, setRequestType] = useState<SupportRequestType>('cancel_subscription');
  const [requestMessage, setRequestMessage] = useState('');
  const [sendingRequest, setSendingRequest] = useState(false);
  const [requestSent, setRequestSent] = useState(false);
  const [requestError, setRequestError] = useState('');

  if (!profile) return null;

  const isMonthly = profile.subscription_status === 'monthly';
  const hasWeeklyUnlock =
    profile.weekly_unlocked_until && new Date(profile.weekly_unlocked_until) > new Date();

  const handlePortal = async () => {
    setPortalLoading(true);
    setPortalError('');
    try {
      const url = await createPortalSession();
      window.location.href = url;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to open billing portal';
      if (msg.toLowerCase().includes('edge function') || msg.toLowerCase().includes('fetch')) {
        setPortalError(
          'The Stripe billing portal service is not reachable right now. You can use the cancellation request form below and we will process it promptly.',
        );
      } else {
        setPortalError(msg);
      }
      setPortalLoading(false);
    }
  };

  const handleSendAccountRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingRequest(true);
    setRequestError('');
    setRequestSent(false);

    try {
      const { error } = await supabase.from('account_requests').insert({
        user_id: user?.id ?? profile.id,
        email: profile.email,
        request_type: requestType,
        message: requestMessage.trim() || null,
        status: 'pending',
      });

      if (error) {
        throw error;
      }

      setRequestSent(true);
      setRequestMessage('');
    } catch {
      const subject =
        requestType === 'delete_account'
          ? 'Account Deletion Request - Astrologlimpse'
          : 'Subscription Cancellation Request - Astrologlimpse';
      const body = `Account Email: ${profile.email}\nRequest: ${
        requestType === 'delete_account' ? 'Delete Account' : 'Cancel Subscription'
      }\nDetails: ${requestMessage.trim() || 'Please process this request.'}`;
      window.location.href = `mailto:support@astrologlimpse.com?subject=${encodeURIComponent(
        subject,
      )}&body=${encodeURIComponent(body)}`;
      setRequestSent(true);
      setRequestError(
        'Opened your email client so your request reaches support directly.',
      );
    } finally {
      setSendingRequest(false);
    }
  };

  return (
    <div className="rounded-3xl border border-white/[0.08] bg-slate-900/65 p-6 sm:p-8 space-y-6">
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
        <div className="flex items-center gap-2.5">
          <Settings className="w-4 h-4 text-champagne-300" />
          <h3 className="text-lg font-serif text-champagne-50 tracking-wide">
            Account &amp; Subscription Settings
          </h3>
        </div>
        <span className="text-xs font-mono text-slate-400 truncate max-w-[220px]">
          {profile.email}
        </span>
      </div>

      {/* Subscription status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl bg-black/40 border border-white/[0.06] p-4">
        <div className="flex items-center gap-3">
          {isMonthly ? (
            <div className="w-10 h-10 rounded-xl bg-champagne-400/[0.08] border border-champagne-400/15 flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5 text-champagne-300" />
            </div>
          ) : hasWeeklyUnlock ? (
            <div className="w-10 h-10 rounded-xl bg-blue-400/[0.08] border border-blue-400/15 flex items-center justify-center shrink-0">
              <Zap className="w-5 h-5 text-blue-300" />
            </div>
          ) : (
            <div className="w-10 h-10 rounded-xl bg-white/[0.03] border border-white/[0.08] flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5 text-slate-400" />
            </div>
          )}
          <div>
            <p className="text-sm text-champagne-50 font-medium">
              {isMonthly
                ? 'Active Daily Reading Pass'
                : hasWeeklyUnlock
                  ? 'Weekly Pass Active'
                  : 'Free Member Account'}
            </p>
            <p className="text-xs text-slate-400">
              {isMonthly
                ? 'Full daily horoscope & report access active'
                : hasWeeklyUnlock
                  ? `Active until ${new Date(profile.weekly_unlocked_until!).toLocaleDateString()}`
                  : '1 complimentary personal reading included'}
            </p>
          </div>
        </div>

        <span
          className={`self-start sm:self-center px-3 py-1 rounded-full text-xs font-mono uppercase tracking-wider border ${
            isMonthly
              ? 'bg-champagne-400/[0.1] border-champagne-400/25 text-champagne-200'
              : hasWeeklyUnlock
                ? 'bg-blue-400/[0.1] border-blue-400/25 text-blue-200'
                : 'bg-white/[0.04] border-white/[0.1] text-slate-300'
          }`}
        >
          {isMonthly ? 'Active Pass' : hasWeeklyUnlock ? 'Weekly' : 'Free'}
        </span>
      </div>

      {/* Direct Request: Cancel Subscription or Delete Account */}
      <form
        onSubmit={handleSendAccountRequest}
        className="rounded-2xl bg-black/35 border border-white/[0.07] p-4 sm:p-5 space-y-4"
      >
        <div className="space-y-1">
          <p className="text-xs font-mono uppercase tracking-widest text-champagne-300">
            Cancellation &amp; Account Deletion Request
          </p>
          <p className="text-xs text-slate-300 leading-relaxed">
            Want to cancel a subscription or permanently delete your account? Send a quick note below and we will handle it and confirm by email.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setRequestType('cancel_subscription');
              setRequestSent(false);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-mono transition-all border ${
              requestType === 'cancel_subscription'
                ? 'bg-champagne-400/20 border-champagne-400/45 text-champagne-100'
                : 'bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-slate-200'
            }`}
          >
            Cancel Subscription
          </button>

          <button
            type="button"
            onClick={() => {
              setRequestType('delete_account');
              setRequestSent(false);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-mono transition-all border ${
              requestType === 'delete_account'
                ? 'bg-red-500/15 border-red-400/40 text-red-200'
                : 'bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-slate-200'
            }`}
          >
            Delete My Account
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={requestMessage}
            onChange={(e) => setRequestMessage(e.target.value)}
            placeholder={
              requestType === 'delete_account'
                ? 'Optional note (e.g. Please delete all my account data)...'
                : 'Optional note (e.g. Please cancel my subscription renewal)...'
            }
            className="flex-1 rounded-xl bg-black/50 border border-white/[0.1] px-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-champagne-400/45"
          />

          <button
            type="submit"
            disabled={sendingRequest}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.12] text-xs font-mono text-champagne-100 hover:bg-champagne-400/15 hover:border-champagne-400/35 transition-all disabled:opacity-50 shrink-0"
          >
            {sendingRequest ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5 text-champagne-300" />
            )}
            Send Request
          </button>
        </div>

        {requestSent && (
          <p className="flex items-center gap-2 text-xs font-mono text-emerald-300">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            {requestError ||
              'Your request has been logged. We will confirm by email shortly.'}
          </p>
        )}
      </form>

      {/* Billing Portal & Sign Out */}
      <div className="flex flex-col sm:flex-row gap-3 pt-1">
        <button
          type="button"
          onClick={handlePortal}
          disabled={portalLoading}
          className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white/[0.03] border border-white/[0.08] text-champagne-50 text-xs font-mono uppercase tracking-wider hover:bg-white/[0.06] hover:border-champagne-400/25 transition-all disabled:opacity-50"
        >
          {portalLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Crown className="w-4 h-4 text-champagne-400" />
          )}
          Manage Billing
        </button>

        <button
          type="button"
          onClick={signOut}
          className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white/[0.03] border border-white/[0.08] text-slate-400 text-xs font-mono uppercase tracking-wider hover:bg-red-500/[0.06] hover:border-red-400/20 hover:text-red-300 transition-all"
        >
          <LogOut className="w-4 h-4" />
          Log Out
        </button>
      </div>

      {portalError && (
        <p className="flex items-start gap-2 text-xs text-amber-300/90 leading-relaxed">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{portalError}</span>
        </p>
      )}
    </div>
  );
}
