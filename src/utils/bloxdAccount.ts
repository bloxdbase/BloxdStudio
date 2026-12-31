export interface BloxdAccount {
  username: string;
  playerId: string;
  profileUrl: string;
  description?: string;
  signedInAt: number;
}

export interface BloxdProfileLookupResult {
  exists: true;
  username: string;
  playerId: string;
  profileUrl: string;
  title: string;
  description: string;
}

export const BLOXD_USERNAME_MIN = 3;
export const BLOXD_USERNAME_MAX = 24;
export const BLOXD_USERNAME_REGEX = /^[a-zA-Z0-9_.\-]+$/;

const ACCOUNT_STORAGE_KEY = 'bloxd_studio_account_v1';

export function validateBloxdUsername(raw: string): string | null {
  const cleaned = raw.trim();
  if (cleaned.length < BLOXD_USERNAME_MIN) {
    return `Bloxd.io username must be at least ${BLOXD_USERNAME_MIN} characters.`;
  }
  if (cleaned.length > BLOXD_USERNAME_MAX) {
    return `Bloxd.io username must be at most ${BLOXD_USERNAME_MAX} characters.`;
  }
  if (!BLOXD_USERNAME_REGEX.test(cleaned)) {
    return 'Use only letters, numbers, underscores, periods, or hyphens.';
  }
  return null;
}

export async function lookupBloxdProfile(rawUsername: string): Promise<BloxdProfileLookupResult> {
  const cleaned = rawUsername.trim();
  const validationError = validateBloxdUsername(cleaned);
  if (validationError) {
    throw new Error(validationError);
  }

  const res = await fetch(`/api/bloxd/profile?username=${encodeURIComponent(cleaned)}`);
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok || !data?.exists) {
    throw new Error(data?.error || `No Bloxd.io player named "${cleaned}" was found.`);
  }

  const profileUrl =
    typeof data.profileUrl === 'string' && data.profileUrl.startsWith('https://bloxd.io/player/')
      ? data.profileUrl
      : `https://bloxd.io/player/${encodeURIComponent(String(data.playerId))}/${encodeURIComponent(String(data.username))}`;

  return {
    exists: true,
    username: String(data.username || cleaned),
    playerId: String(data.playerId || ''),
    profileUrl,
    title: String(data.title || `${cleaned} on Bloxd.io`),
    description: String(data.description || `View ${cleaned}'s public profile on Bloxd.io.`),
  };
}

export function loadStoredBloxdAccount(): BloxdAccount | null {
  try {
    const raw = window.localStorage.getItem(ACCOUNT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed.username !== 'string' ||
      typeof parsed.playerId !== 'string' ||
      typeof parsed.profileUrl !== 'string' ||
      !parsed.profileUrl.startsWith('https://bloxd.io/player/')
    ) {
      return null;
    }
    return {
      username: parsed.username,
      playerId: parsed.playerId,
      profileUrl: parsed.profileUrl,
      description: typeof parsed.description === 'string' ? parsed.description : undefined,
      signedInAt: Number(parsed.signedInAt) || Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveStoredBloxdAccount(account: BloxdAccount): void {
  try {
    window.localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(account));
  } catch {
    // Ignore storage errors
  }
}

export function clearStoredBloxdAccount(): void {
  try {
    window.localStorage.removeItem(ACCOUNT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
