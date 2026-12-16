import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { LogIn, Shield } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { KenyanBackdrop, KenyanEmblem, MaasaiBeadDivider } from './KenyanMotifs';

export const GoogleAuthGate: React.FC<{ onLockApp: () => void }> = ({ onLockApp }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSignIn = async () => {
    setLoading(true);
    setError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      const msg = err?.message || 'Sign-in could not be completed.';
      setError(msg.includes('popup-closed') ? 'Sign-in window was closed. Please try again.' : msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#070709] text-zinc-100 flex items-center justify-center px-6 py-8">
      <KenyanBackdrop />
      <div className="relative z-10 w-full max-w-sm glass-panel rounded-3xl p-7 space-y-6">
        <div className="space-y-3 text-center">
          <div className="mx-auto w-16 h-16 rounded-2xl glass-subtle flex items-center justify-center">
            <KenyanEmblem className="w-11 h-11" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold font-display text-zinc-50">Connect WatchVault Sync</h1>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Sign in with Google to sync your Movies, TV Shows, and Animations in real time across your phone and laptop.
            </p>
          </div>
          <MaasaiBeadDivider className="w-24 h-[3px] mx-auto rounded-full opacity-90" />
        </div>

        {error && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 px-3.5 py-2.5 text-xs text-rose-200">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={handleSignIn}
          className="w-full min-h-[48px] flex items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-amber-400 px-4 py-3 text-sm font-semibold text-zinc-950 hover:brightness-105 disabled:opacity-60 shadow-lg shadow-amber-500/20 transition-all"
        >
          <LogIn className="w-4 h-4" />
          {loading ? 'Connecting...' : 'Continue with Google'}
        </button>

        <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between text-xs text-zinc-400">
          <span className="flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-emerald-400" />
            Private Cloud Firestore
          </span>
          <button
            type="button"
            onClick={onLockApp}
            className="text-zinc-300 hover:text-amber-300 transition-colors"
          >
            Lock PIN
          </button>
        </div>
      </div>
    </div>
  );
};
