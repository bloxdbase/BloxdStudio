import React, { useEffect, useState } from 'react';
import { X, ExternalLink, LogOut, UserCircle2, Search, CheckCircle2, Loader2 } from 'lucide-react';
import {
  BLOXD_USERNAME_MAX,
  BLOXD_USERNAME_MIN,
  BloxdAccount,
  BloxdProfileLookupResult,
  lookupBloxdProfile,
  validateBloxdUsername,
} from '../../utils/bloxdAccount';

interface AccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  account: BloxdAccount | null;
  onSignIn: (account: BloxdAccount) => void;
  onSignOut: () => void;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  isOpen,
  onClose,
  account,
  onSignIn,
  onSignOut,
}) => {
  const [usernameInput, setUsernameInput] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [lookupResult, setLookupResult] = useState<BloxdProfileLookupResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showSwitcher, setShowSwitcher] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setLookupResult(null);
    setShowSwitcher(false);
    setUsernameInput('');
  }, [isOpen, account?.username]);

  if (!isOpen) return null;

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLookupResult(null);

    const validationErr = validateBloxdUsername(usernameInput);
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setIsSearching(true);
    try {
      const found = await lookupBloxdProfile(usernameInput);
      setLookupResult(found);
    } catch (err: any) {
      setError(err?.message || 'Could not find that Bloxd.io player.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleConfirmSignIn = () => {
    if (!lookupResult) return;
    onSignIn({
      username: lookupResult.username,
      playerId: lookupResult.playerId,
      profileUrl: lookupResult.profileUrl,
      description: lookupResult.description,
      signedInAt: Date.now(),
    });
    setLookupResult(null);
    setShowSwitcher(false);
    setUsernameInput('');
    onClose();
  };

  const handleSignOut = () => {
    onSignOut();
    setLookupResult(null);
    setShowSwitcher(false);
    setUsernameInput('');
    onClose();
  };

  const showingLookupForm = !account || showSwitcher;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
    >
      <div className="w-full max-w-md rounded-xl bg-[#18181b] border border-[#27272a] text-zinc-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#27272a] bg-[#141418]">
          <div className="flex items-center gap-2.5">
            <UserCircle2 className="w-5 h-5 text-[#38bdf8]" />
            <h2 id="account-modal-title" className="text-sm font-semibold text-white">
              {showingLookupForm ? 'Sign in with Bloxd.io Username' : 'Bloxd.io Account'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account dialog"
            className="p-1 rounded hover:bg-[#27272a] text-zinc-400 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 flex flex-col gap-4">
          {showingLookupForm ? (
            <>
              <p className="text-xs text-zinc-300 leading-relaxed">
                Enter your Bloxd.io username. We check Bloxd.io directly to confirm the player
                exists and load their public profile link — no Google sign-in or password needed.
              </p>

              <form onSubmit={handleLookup} className="flex flex-col gap-3">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="bloxd-username-lookup"
                    className="text-xs font-medium text-zinc-200"
                  >
                    Bloxd.io username
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="bloxd-username-lookup"
                      type="text"
                      autoFocus
                      required
                      minLength={BLOXD_USERNAME_MIN}
                      maxLength={BLOXD_USERNAME_MAX}
                      value={usernameInput}
                      onChange={(e) => {
                        setUsernameInput(e.target.value);
                        if (error) setError(null);
                        if (lookupResult) setLookupResult(null);
                      }}
                      placeholder="e.g. WanderingCannoli"
                      className="flex-1 min-w-0 px-3 py-2 rounded-md bg-[#121214] border border-[#3f3f46] focus:border-[#0284c7] text-sm text-white placeholder:text-zinc-500 outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isSearching || !usernameInput.trim()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#0284c7] hover:bg-[#0369a1] disabled:opacity-50 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                    >
                      {isSearching ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Search className="w-3.5 h-3.5" />
                      )}
                      <span>{isSearching ? 'Checking...' : 'Find'}</span>
                    </button>
                  </div>
                </div>
              </form>

              {error && (
                <div className="p-3 rounded-md bg-rose-950/60 border border-rose-800/80 text-xs text-rose-200">
                  {error}
                </div>
              )}

              {lookupResult && (
                <div className="p-4 rounded-lg bg-[#121214] border border-[#0284c7]/50 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-md bg-[#1f2937] border border-[#334155] flex items-center justify-center text-[#38bdf8] font-bold text-sm shrink-0">
                        {lookupResult.username.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-white truncate">
                            {lookupResult.username}
                          </span>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        </div>
                        <div className="text-[11px] text-zinc-400 tabular-nums">
                          Player ID #{lookupResult.playerId} · Found on Bloxd.io
                        </div>
                      </div>
                    </div>
                  </div>

                  <a
                    href={lookupResult.profileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-[#38bdf8] hover:text-[#7dd3fc] w-fit truncate max-w-full"
                  >
                    <span className="truncate">{lookupResult.profileUrl}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>

                  <button
                    type="button"
                    onClick={handleConfirmSignIn}
                    className="w-full px-4 py-2 rounded-md bg-[#0284c7] hover:bg-[#0369a1] text-white text-sm font-medium transition-colors"
                  >
                    Sign in as {lookupResult.username}
                  </button>
                </div>
              )}

              {showSwitcher && account && (
                <button
                  type="button"
                  onClick={() => {
                    setShowSwitcher(false);
                    setError(null);
                    setLookupResult(null);
                  }}
                  className="text-xs text-zinc-400 hover:text-zinc-200 w-fit"
                >
                  Back to {account.username}
                </button>
              )}
            </>
          ) : (
            <>
              <div className="p-4 rounded-lg bg-[#121214] border border-[#27272a] flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-md bg-[#1f2937] border border-[#334155] flex items-center justify-center text-[#38bdf8] font-bold text-base shrink-0">
                    {account.username.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-base font-semibold text-white truncate">
                      {account.username}
                    </div>
                    <div className="text-xs text-zinc-400 tabular-nums">
                      Player ID #{account.playerId} · Bloxd.io Profile
                    </div>
                  </div>
                </div>

                <a
                  href={account.profileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[#1f1f24] hover:bg-[#27272a] border border-[#3f3f46] text-xs font-medium text-[#38bdf8] transition-colors"
                >
                  <span>Open Bloxd.io Profile</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#27272a] hover:bg-[#323238] text-xs font-medium text-zinc-200 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign out</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowSwitcher(true)}
                  className="px-4 py-2 rounded-md bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-medium transition-colors"
                >
                  Switch account
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
