import { useState } from 'react';
import { CheckCircle2, KeyRound, LogOut, ShieldCheck, Sparkles, Wallet } from 'lucide-react';
import { useGameStore } from '../../lib/store';
import { hasInjectedWallet, signInWithEthereum } from '../../lib/web3Siwe';

export function SiweGateModal() {
  const siweSession = useGameStore((s) => s.siweSession);
  const gateDismissed = useGameStore((s) => s.gateDismissed);
  const setGateDismissed = useGameStore((s) => s.setGateDismissed);
  const applySiweSession = useGameStore((s) => s.applySiweSession);
  const signOutSiwe = useGameStore((s) => s.signOutSiwe);
  const selectedBear = useGameStore((s) => s.selectedBear);
  const unlockedBearNums = useGameStore((s) => s.unlockedBearNums);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (gateDismissed) return null;

  const walletPresent = hasInjectedWallet();

  const handleSiwe = async () => {
    setError(null);
    setLoading(true);
    try {
      const session = await signInWithEthereum();
      applySiweSession(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'SIWE sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-md">
      <div className="hud-glass w-full max-w-lg overflow-hidden rounded-3xl border-sky-400/40 shadow-2xl">
        {/* Header */}
        <div className="border-b border-white/10 bg-gradient-to-r from-sky-500/20 via-indigo-500/15 to-amber-500/20 px-6 py-5 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl ring-2 ring-amber-400/60">
            <img src={selectedBear.imageUrl} alt={selectedBear.name} className="h-full w-full object-cover" />
          </div>
          <h1 className="mt-3 font-display text-2xl font-black tracking-tight text-white">
            Musical Bears
          </h1>
          <p className="mt-1 text-xs text-slate-300">
            Sign-In With Ethereum (SIWE) to verify Musical Bears, Shirleys &amp; LMO Company Ownership tokens.
          </p>
        </div>

        {/* Body */}
        <div className="space-y-4 p-6">
          {siweSession ? (
            <div className="space-y-3 rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" /> Ethereum Verified
                </span>
                <span className="font-mono text-[11px] text-slate-300">
                  {siweSession.address.slice(0, 6)}…{siweSession.address.slice(-4)}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center font-mono text-xs">
                <div className="rounded-xl bg-slate-950/70 p-2">
                  <div className="text-[10px] text-slate-400">Bears</div>
                  <div className="text-base font-black text-sky-300">{siweSession.verifiedBearsCount}</div>
                </div>
                <div className="rounded-xl bg-slate-950/70 p-2">
                  <div className="text-[10px] text-slate-400">Shirleys</div>
                  <div className="text-base font-black text-rose-300">{siweSession.verifiedShirleysCount}</div>
                </div>
                <div className="rounded-xl bg-slate-950/70 p-2">
                  <div className="text-[10px] text-slate-400">LMO</div>
                  <div className="text-base font-black text-amber-300">{siweSession.verifiedLmoCount}</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setGateDismissed(true)}
                  className="flex-1 rounded-xl bg-emerald-400 py-2.5 text-xs font-black text-slate-950 hover:bg-emerald-300"
                >
                  Enter World
                </button>
                <button
                  onClick={signOutSiwe}
                  className="flex items-center gap-1 rounded-xl bg-white/10 px-3 py-2.5 text-xs font-bold text-slate-200 hover:bg-white/20"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign Out
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-2 rounded-2xl border border-white/10 bg-slate-900/75 p-4 text-xs text-slate-300">
                <div className="flex items-center gap-2 font-bold text-white">
                  <ShieldCheck className="h-4 w-4 text-sky-400" /> Token &amp; Boss Progression Access
                </div>
                <p className="leading-relaxed">
                  Holders unlock their Bears, Shirleys, and LMO Company Ownership perks via SIWE. Players without a wallet start with{' '}
                  <strong className="text-amber-300">{selectedBear.name}</strong> and unlock each Level Bear by defeating its Boss!
                </p>
                <div className="font-mono text-[10px] text-sky-300">
                  Unlocked Bears: {unlockedBearNums.length} · Quarterly BBF Records tracked per account
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200">
                  {error}
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  disabled={loading}
                  onClick={handleSiwe}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-black text-slate-950 shadow-lg transition hover:bg-sky-400 disabled:opacity-60"
                >
                  <Wallet className="h-4 w-4" />
                  {loading
                    ? 'Verifying SIWE & On-Chain Ownership…'
                    : walletPresent
                    ? 'Sign-In With Ethereum (SIWE)'
                    : 'Connect Ethereum Wallet (SIWE)'}
                </button>

                <button
                  onClick={() => setGateDismissed(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-white/20"
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" /> Play as Guest (Unlock Bears via Bosses)
                </button>
              </div>
            </>
          )}

          <div className="flex items-center justify-center gap-1.5 text-[10px] text-slate-500">
            <KeyRound className="h-3 w-3" /> EIP-4361 Sign-In With Ethereum · Ethereum Mainnet
          </div>
        </div>
      </div>
    </div>
  );
}
