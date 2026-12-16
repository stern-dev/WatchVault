import React, { useCallback, useEffect, useState } from 'react';
import { Delete, Lock, ShieldCheck } from 'lucide-react';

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
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex flex-col items-center justify-center px-6 py-8">
      <div className="w-full max-w-xs space-y-8">
        <div className="text-center space-y-2">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-[#111114] border border-zinc-800 flex items-center justify-center">
            <Lock className="w-6 h-6 text-amber-400" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight font-display text-zinc-50">
            WatchVault
          </h1>
          <p className="text-sm text-zinc-400">Enter your 4-digit PIN to unlock</p>
        </div>

        <div
          className={`flex items-center justify-center gap-4 py-2 ${shaking ? 'animate-shake' : ''}`}
          aria-label={`Entered ${pin.length} of 4 digits`}
        >
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < pin.length;
            return (
              <div
                key={idx}
                className={`w-4 h-4 rounded-full border transition-all duration-150 ${
                  filled
                    ? 'bg-amber-500 border-amber-400 scale-110'
                    : 'bg-zinc-900 border-zinc-700'
                }`}
              />
            );
          })}
        </div>

        <div className="min-h-[20px] text-center">
          {error ? (
            <p className="text-xs font-medium text-rose-400">{error}</p>
          ) : submitting ? (
            <p className="text-xs text-zinc-400">Unlocking vault...</p>
          ) : null}
        </div>

        <div className="grid grid-cols-3 gap-3">
          {keypadButtons.map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={submitting}
              onClick={() => handleDigit(digit)}
              className="min-h-[60px] rounded-2xl bg-[#111114] border border-zinc-800 text-xl font-mono font-semibold text-zinc-100 hover:bg-zinc-800/80 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            disabled={submitting}
            onClick={handleClear}
            className="min-h-[60px] rounded-2xl bg-[#111114] border border-zinc-800 text-xs font-medium text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/80 active:scale-95 transition-all"
          >
            Clear
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleDigit('0')}
            className="min-h-[60px] rounded-2xl bg-[#111114] border border-zinc-800 text-xl font-mono font-semibold text-zinc-100 hover:bg-zinc-800/80 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            0
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={handleBackspace}
            aria-label="Delete last digit"
            className="min-h-[60px] rounded-2xl bg-[#111114] border border-zinc-800 flex items-center justify-center text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/80 active:scale-95 transition-all"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        <p className="flex items-center justify-center gap-1.5 text-xs text-zinc-500">
          <ShieldCheck className="w-3.5 h-3.5 text-zinc-500" />
          <span>Protected by server-verified PIN</span>
        </p>
      </div>
    </div>
  );
};
