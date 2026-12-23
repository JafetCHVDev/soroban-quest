import { authService } from "./authService";
import {
  loadProgress,
  loadProfiles,
  mergeProgress,
  getActiveProfileId,
  readLocalChanges,
  saveSyncedProfiles,
  markProfilesSynced,
} from "./storage";
import {
  localStorageSyncStore,
  type SavedProfile,
  type SyncCopy,
  type SyncStore,
} from "./syncStore";
import type { GameState, ProfileSlot } from "../types/game";

const SYNC_DEBOUNCE_MS = 800;

const store: SyncStore = localStorageSyncStore;

interface LocalChange {
  changedAt: number;
  synced: Record<string, number>;
  reset?: boolean;
}

interface SyncOptions {
  /** Not asked for by the player: never brings back progress they reset. */
  automatic?: boolean;
}

interface Reconciled {
  /** Profiles for this device, local ones first. */
  local: ProfileSlot[];
  /** Profiles for the saved copy. */
  copy: SavedProfile[];
  /** Change time of every profile that is now equal on both sides. */
  times: Record<string, number>;
}

function mergeProfiles(first: SavedProfile, second: SavedProfile): SavedProfile {
  const newest = second.changedAt > first.changedAt ? second : first;
  return {
    id: first.id,
    profile: newest.profile,
    progress: mergeProgress(first.progress, second.progress) as GameState,
    // The combination is a new change, later than both.
    changedAt: Math.max(first.changedAt, second.changedAt) + 1,
  };
}

function toSlot({ id, profile, progress }: SavedProfile): ProfileSlot {
  return { id, profile, progress };
}

/** Compare and combine both sides, profile by profile. */
function reconcile(
  localProfiles: ProfileSlot[],
  changes: Record<string, LocalChange>,
  copies: SyncCopy[],
  accountId: string,
  automatic: boolean,
): Reconciled {
  const saved = new Map<string, SavedProfile>();
  // Found in more than one copy, so the last sync says nothing about them.
  const combined = new Set<string>();
  for (const slot of copies.flatMap((copy) => copy.data.profiles)) {
    const existing = saved.get(slot.id);
    if (existing) combined.add(slot.id);
    saved.set(slot.id, existing ? mergeProfiles(existing, slot) : slot);
  }

  const result: Reconciled = { local: [], copy: [], times: {} };
  const settle = (winner: SavedProfile): void => {
    result.local.push(toSlot(winner));
    result.copy.push(winner);
    result.times[winner.id] = winner.changedAt;
  };

  for (const slot of localProfiles) {
    const change = changes[slot.id];
    const local: SavedProfile = { ...slot, changedAt: change?.changedAt ?? 0 };
    const copy = saved.get(slot.id);
    saved.delete(slot.id);

    if (!copy) {
      settle(local);
      continue;
    }
    if (automatic && change?.reset) {
      result.local.push(slot);
      result.copy.push(copy);
      continue;
    }

    // Without a known last sync either side may hold something the other lacks.
    const lastSync = combined.has(slot.id) ? undefined : change?.synced?.[accountId];
    const localChanged = lastSync === undefined || local.changedAt > lastSync;
    const copyChanged = lastSync === undefined || copy.changedAt > lastSync;

    if (!copyChanged) settle(local);
    else settle(localChanged ? mergeProfiles(local, copy) : copy);
  }

  // Profiles that only exist in the copy.
  saved.forEach(settle);

  return result;
}

let status = "idle";
let queue: Promise<unknown> = Promise.resolve();
const restoreListeners = new Set<() => void>();

async function runSync(automatic: boolean): Promise<boolean> {
  const user = authService.getCurrentUser();
  if (!user) return false;
  if (!cloudSyncService.isEnabled()) {
    status = "offline";
    return false;
  }

  status = "syncing";
  try {
    const copies = await store.read(user);
    if (authService.getCurrentUser()?.id !== user.id) {
      status = "idle";
      return false;
    }

    // No awaits from here until the local save, so no local change is missed.
    loadProgress();
    const before = loadProfiles() as ProfileSlot[];
    const { local, copy, times } = reconcile(
      before,
      readLocalChanges() as Record<string, LocalChange>,
      copies,
      user.id,
      automatic,
    );
    saveSyncedProfiles(local, times);
    if (JSON.stringify(loadProfiles()) !== JSON.stringify(before)) {
      restoreListeners.forEach((listener) => listener());
    }

    await store.write(user, {
      user: { id: user.id, email: user.email },
      timestamp: Date.now(),
      data: { profiles: copy, activeProfileId: getActiveProfileId() },
    });
    markProfilesSynced(user.id, times);

    status = "synced";
    return true;
  } catch (error) {
    status = "idle";
    throw error;
  }
}

export const cloudSyncService = {
  isEnabled(): boolean {
    if (!authService.isAuthenticated()) {
      return false;
    }

    if (
      typeof window !== "undefined" &&
      typeof navigator !== "undefined"
    ) {
      return navigator.onLine;
    }

    return true;
  },

  getStatus(): string {
    return authService.isAuthenticated() ? status : "idle";
  },

  /**
   * Compare this device with the saved copy and bring both up to date. The
   * newer side wins; when both changed they are combined with mergeProgress.
   * Resolves to false when there was nothing to sync with.
   */
  sync({ automatic = false }: SyncOptions = {}): Promise<boolean> {
    // One at a time, so a sync never works with a copy another is replacing.
    const run = queue.then(() => runSync(automatic));
    queue = run.catch(() => {});
    return run;
  },

  /** Keep the saved copy up to date after a local change. */
  syncLocalToCloud(): Promise<boolean> {
    return this.sync({ automatic: true });
  },

  /** Called when a sync changed the local profiles. Returns an unsubscribe. */
  onRestore(listener: () => void): () => void {
    restoreListeners.add(listener);
    return () => {
      restoreListeners.delete(listener);
    };
  },
};

let syncTimer: ReturnType<typeof setTimeout> | null = null;

export function scheduleCloudSync(): void {
  if (typeof window === "undefined") return;

  if (syncTimer) {
    clearTimeout(syncTimer);
  }

  syncTimer = setTimeout(() => {
    cloudSyncService.syncLocalToCloud().catch((error: unknown) => {
      console.error("Failed to save the progress copy:", error);
    });
  }, SYNC_DEBOUNCE_MS);
}

export function getCloudSyncStatus(): string {
  return cloudSyncService.getStatus();
}
