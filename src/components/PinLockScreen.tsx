import React, { useCallback, useEffect, useState } from 'react';
import { Delete, ShieldCheck } from 'lucide-react';
import { KenyanBackdrop, KenyanEmblem, MaasaiBeadDivider } from './KenyanMotifs';

interface PinLockScreenProps {
  onUnlock: (token: string) => void;
}

export const PIN_STORAGE_KEY = 'watchvault_pin_token';

export const PinLockScreen: React.FC<PinLockScreenProps> = ({ onUnlock }) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [shaking, setShaking] = useState(false);

  const verifyPin = useCallback(
    async (candidate: string) => {
      if (candidate.length !== 4 || submitting) return;
      setSubmitting(true);
      setError('');
      try {
        const res = await fetch('/api/pin/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: candidate }),
        });
        const data = await res.json();
        if (!res.ok || !data?.token) {
          setError(data?.error || 'Incorrect PIN. Try again.');
          setShaking(true);
          setTimeout(() => setShaking(false), 320);
          setPin('');
          return;
        }
        localStorage.setItem(PIN_STORAGE_KEY, data.token);
        onUnlock(data.token);
      } catch {
        setError('Unable to reach server to verify PIN.');
        setPin('');
      } finally {
        setSubmitting(false);
      }
    },
    [onUnlock, submitting]
  );

  const handleDigit = useCallback(
    (digit: string) => {
      if (submitting || pin.length >= 4) return;
      const next = pin + digit;
      setPin(next);
      setError('');
      if (next.length === 4) {
        verifyPin(next);
      }
    },
    [pin, submitting, verifyPin]
  );

  const handleBackspace = useCallback(() => {
    if (submitting) return;
    setPin((prev) => prev.slice(0, -1));
    setError('');
  }, [submitting]);

  const handleClear = useCallback(() => {
    if (submitting) return;
    setPin('');
    setError('');
  }, [submitting]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleClear();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleBackspace, handleClear, handleDigit]);

  const keypadButtons = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div className="relative min-h-screen bg-[#070709] text-zinc-100 flex flex-col items-center justify-center px-5 py-8">
      <KenyanBackdrop />
      <div className="relative z-10 w-full max-w-sm glass-panel rounded-3xl p-6 sm:p-7 space-y-6">
        <div className="text-center space-y-3">
          <div className="mx-auto w-16 h-16 rounded-2xl glass-subtle flex items-center justify-center">
            <KenyanEmblem className="w-11 h-11" />
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight font-display text-zinc-50">
              WatchVault
            </h1>
            <p className="text-sm text-zinc-400">Enter your 4-digit PIN to unlock</p>
          </div>
          <MaasaiBeadDivider className="w-24 h-[3px] mx-auto rounded-full opacity-90" />
        </div>

        <div
          className={`flex items-center justify-center gap-4 py-1 ${shaking ? 'animate-shake' : ''}`}
          aria-label={`Entered ${pin.length} of 4 digits`}
        >
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < pin.length;
            return (
              <div
                key={idx}
                className={`w-4 h-4 rounded-full border transition-all duration-150 ${
                  filled
                    ? 'bg-amber-400 border-amber-300 scale-110 shadow-[0_0_12px_rgba(245,158,11,0.55)]'
                    : 'bg-white/[0.04] border-white/20'
                }`}
              />
            );
          })}
        </div>

        <div className="min-h-[20px] text-center">
          {error ? (
            <p className="text-xs font-medium text-rose-400">{error}</p>
          ) : submitting ? (
            <p className="text-xs text-amber-300/90">Unlocking vault...</p>
          ) : null}
        </div>

        <div className="grid grid-cols-3 gap-3">
          {keypadButtons.map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={submitting}
              onClick={() => handleDigit(digit)}
              className="min-h-[60px] rounded-2xl glass-subtle text-xl font-mono font-semibold text-zinc-100 hover:bg-white/[0.09] hover:border-amber-400/35 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            disabled={submitting}
            onClick={handleClear}
            className="min-h-[60px] rounded-2xl glass-subtle text-xs font-medium text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.09] active:scale-95 transition-all"
          >
            Clear
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleDigit('0')}
            className="min-h-[60px] rounded-2xl glass-subtle text-xl font-mono font-semibold text-zinc-100 hover:bg-white/[0.09] hover:border-amber-400/35 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            0
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={handleBackspace}
            aria-label="Delete last digit"
            className="min-h-[60px] rounded-2xl glass-subtle flex items-center justify-center text-zinc-400 hover:text-rose-300 hover:bg-white/[0.09] active:scale-95 transition-all"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        <p className="flex items-center justify-center gap-1.5 text-xs text-zinc-400 pt-1">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>Protected by server-verified PIN</span>
        </p>
      </div>
    </div>
  );
};
