import type { User } from "./authService";
import type { GameState, Profile, ProfileSlot } from "../types/game";

/** A profile in a saved copy, with the time it last really changed. */
export interface SavedProfile extends ProfileSlot {
  changedAt: number;
}

export interface SyncCopy {
  user: Pick<User, "id" | "email"> | null;
  /** When the copy was written. */
  timestamp: number;
  data: {
    profiles: SavedProfile[];
    activeProfileId: string;
  };
}

/** Where saved copies live. A real backend only has to implement this. */
export interface SyncStore {
  /** Every copy that belongs to the user, newest first. */
  read(_user: User): Promise<SyncCopy[]>;
  /** Save the copy as the user's only one. */
  write(_user: User, _copy: SyncCopy): Promise<void>;
}

const KEY_PREFIX = "soroban_quest_cloud_sync_";

/** Copies written before change times existed, when every field was optional. */
interface StoredCopy {
  user?: { id: string; email?: string } | null;
  timestamp?: number;
  data?: {
    progress?: GameState;
    profile?: Profile;
    profiles?: Array<ProfileSlot & { changedAt?: number }>;
    activeProfileId?: string;
  };
}

function parseCopy(value: string | null): SyncCopy | null {
  let stored: StoredCopy | null;
  try {
    stored = value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
  if (!stored?.data) return null;

  const { data } = stored;
  const timestamp = stored.timestamp || 0;
  const activeProfileId = data.activeProfileId || "player-1";
  let slots = Array.isArray(data.profiles) ? data.profiles : [];
  if (slots.length === 0 && data.progress && data.profile) {
    slots = [{ id: activeProfileId, profile: data.profile, progress: data.progress }];
  }

  return {
    user: stored.user ? { id: stored.user.id, email: stored.user.email || "" } : null,
    timestamp,
    data: {
      profiles: slots
        .filter((slot) => slot?.id && slot.progress)
        .map((slot) => ({ ...slot, changedAt: slot.changedAt ?? timestamp })),
      activeProfileId,
    },
  };
}

/**
 * Keys of the user's copies: the one under the current id, plus copies that
 * were stored under an old random id but carry the same email.
 */
function findCopies(user: User): Array<{ key: string; copy: SyncCopy }> {
  const storage = window.localStorage;
  const found: Array<{ key: string; copy: SyncCopy }> = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (!key?.startsWith(KEY_PREFIX)) continue;
    const copy = parseCopy(storage.getItem(key));
    if (copy && (key === KEY_PREFIX + user.id || copy.user?.email === user.email)) {
      found.push({ key, copy });
    }
  }
  return found.sort((a, b) => b.copy.timestamp - a.copy.timestamp);
}

/** Keeps the copies in the localStorage of this browser. */
export const localStorageSyncStore: SyncStore = {
  async read(user) {
    return findCopies(user).map(({ copy }) => copy);
  },

  async write(user, copy) {
    const key = KEY_PREFIX + user.id;
    window.localStorage.setItem(key, JSON.stringify(copy));
    // Old copies are already part of the one just written.
    for (const old of findCopies(user)) {
      if (old.key !== key) window.localStorage.removeItem(old.key);
    }
  },
};
