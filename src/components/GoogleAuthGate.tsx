import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { Film, LogIn, Shield } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';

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
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex items-center justify-center px-6 py-8">
      <div className="w-full max-w-sm rounded-2xl bg-[#111114] border border-zinc-800 p-7 space-y-6">
        <div className="space-y-2 text-center">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center">
            <Film className="w-6 h-6 text-amber-400" />
          </div>
          <h1 className="text-xl font-bold font-display text-zinc-50">Connect WatchVault Sync</h1>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Sign in with Google to sync your Movies, TV Shows, and Animations in real time across your phone and laptop.
          </p>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-3.5 py-2.5 text-xs text-rose-300">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={handleSignIn}
          className="w-full min-h-[48px] flex items-center justify-center gap-2.5 rounded-xl bg-amber-500 px-4 py-3 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-60 transition-colors"
        >
          <LogIn className="w-4 h-4" />
          {loading ? 'Connecting...' : 'Continue with Google'}
        </button>

        <div className="pt-2 border-t border-zinc-800/80 flex items-center justify-between text-xs text-zinc-500">
          <span className="flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5" />
            Private Cloud Firestore
          </span>
          <button
            type="button"
            onClick={onLockApp}
            className="text-zinc-400 hover:text-zinc-200 transition-colors"
          >
            Lock PIN
          </button>
        </div>
      </div>
    </div>
  );
};
