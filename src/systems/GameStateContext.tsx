import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
  ReactNode,
  FC,
} from 'react';
import {
  loadProgress,
  saveProgress,
  resetProgress as resetProgressStorage,
  loadProfile,
  saveProfile,
  loadProfiles,
  addProfile,
  getActiveProfileId,
  getActiveProfileSlot,
  setActiveProfileId,
  MAX_PROFILES,
  PROFILE_STORAGE_KEYS,
} from './storage';
import { authService } from './authService';
import { cloudSyncService, scheduleCloudSync } from './cloudSync';
import { clearLog } from './activityLogger';
import ConfirmationDialog from '../components/ConfirmationDialog';
import { useTranslation } from '../i18n/useTranslation';
import { type GameState, type Profile, type ProfileSlot } from '../types/game';

export type ProgressUpdater =
  | Partial<GameState>
  | ((_prev: GameState) => GameState | Partial<GameState>);

export type ProfileUpdater =
  | Partial<Profile>
  | ((_prev: Profile) => Profile | Partial<Profile>);

/**
 * Game state context value type
 */
export interface GameStateContextValue {
  progress: GameState;
  profile: Profile;
  profiles: ProfileSlot[];
  activeProfileId: string;
  maxProfiles: number;
  updateProgress: (_updater: ProgressUpdater) => void;
  updateProfile: (_updater: ProfileUpdater) => void;
  switchProfile: (_profileId: string) => void;
  createProfile: (_profileData: Partial<Profile>) => ProfileSlot | undefined;
  equipItem: (_itemId: string) => void;
  unequipItem: (_itemId: string) => void;
  resetProgress: () => Promise<boolean>;
}

/**
 * Game state context
 */
const GameStateContext = createContext<GameStateContextValue | null>(null);

/**
 * GameStateProvider component manages global game state and persistence.
 * @param props - Component props
 * @param props.children - Child components
 * @returns Game state provider element
 */
export const GameStateProvider: FC<{ children: ReactNode }> = ({
  children,
}) => {
  const { t } = useTranslation();
  const [progress, setProgressState] = useState<GameState>(() =>
    loadProgress(),
  );
  const [profile, setProfileState] = useState<Profile>(() => loadProfile());
  const [profiles, setProfiles] = useState<ProfileSlot[]>(() =>
    loadProfiles(),
  );
  const [activeProfileId, setActiveProfileState] = useState<string>(() =>
    getActiveProfileId(),
  );
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [resetConfirmResolve, setResetConfirmResolve] = useState<
    ((value: boolean) => void) | null
  >(null);

  const progressRef = useRef<GameState>(progress);
  const profileRef = useRef<Profile>(profile);

  const refreshActiveState = useCallback((): void => {
    const nextProgress = loadProgress();
    const nextProfile = loadProfile();
    const nextProfiles = loadProfiles();
    const nextActiveProfileId = getActiveProfileId();

    progressRef.current = nextProgress;
    profileRef.current = nextProfile;

    setProgressState(nextProgress);
    setProfileState(nextProfile);
    setProfiles(nextProfiles);
    setActiveProfileState(nextActiveProfileId);
  }, []);

  // Another tab saved progress or switched profile: show what it stored.
  // Read the profile slots directly instead of loadProgress(): that tab's
  // writes arrive one key at a time, and loadProgress() could copy a
  // half-updated legacy mirror over the fresh slot data.
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const watched = new Set<string>(PROFILE_STORAGE_KEYS);
    const handleStorage = (event: StorageEvent): void => {
      if (event.key !== null && !watched.has(event.key)) return;
      const slot = getActiveProfileSlot();
      progressRef.current = slot.progress;
      profileRef.current = slot.profile;
      setProgressState(slot.progress);
      setProfileState(slot.profile);
      setProfiles(loadProfiles());
      setActiveProfileState(slot.id);
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const updateProgress = useCallback((updater: ProgressUpdater): void => {
    const current = progressRef.current;
    const patch = typeof updater === 'function' ? updater(current) : updater;
    if (patch === current) return;

    const merged: GameState & {
      leveledUp?: boolean;
      alreadyCompleted?: boolean;
      newBadges?: string[];
    } = { ...current, ...patch };
    delete merged.leveledUp;
    delete merged.alreadyCompleted;
    delete merged.newBadges;

    progressRef.current = merged;
    saveProgress(merged);
    setProgressState(merged);
    setProfiles(loadProfiles());
    scheduleCloudSync();
  }, []);

  useEffect(() => {
    // Show restored progress as soon as a sync brings it back.
    const unsubscribe = cloudSyncService.onRestore(refreshActiveState);
    authService.initialize();
    if (authService.isAuthenticated()) {
      cloudSyncService.sync({ automatic: true }).catch((error: unknown) => {
        console.error('Failed to sync with the saved copy:', error);
      });
    }
    return unsubscribe;
  }, [refreshActiveState]);

  const updateProfile = useCallback((updater: ProfileUpdater): void => {
    const current = profileRef.current;
    const patch = typeof updater === 'function' ? updater(current) : updater;
    if (patch === current) return;

    const merged = { ...current, ...patch };
    profileRef.current = merged;
    saveProfile(merged);
    setProfileState(merged);
    setProfiles(loadProfiles());
    scheduleCloudSync();
  }, []);

  const switchProfile = useCallback(
    (profileId: string): void => {
      setActiveProfileId(profileId);
      refreshActiveState();
      scheduleCloudSync();
    },
    [refreshActiveState],
  );

  const createProfile = useCallback(
    (profileData: Partial<Profile>): ProfileSlot | undefined => {
      const updatedProfiles = addProfile(profileData);
      const nextProfile = updatedProfiles[updatedProfiles.length - 1];
      if (nextProfile) {
        setActiveProfileId(nextProfile.id);
      }
      refreshActiveState();
      scheduleCloudSync();
      return nextProfile;
    },
    [refreshActiveState],
  );

  const equipItem = useCallback(
    (itemId: string): void => {
      updateProgress((prev) => {
        const owned = prev.inventory?.owned ?? [];
        if (!owned.includes(itemId)) return prev;

        const equipped = prev.inventory?.equipped ?? [];
        if (equipped.includes(itemId)) return prev;

        return {
          inventory: {
            ...prev.inventory,
            owned,
            equipped: [...equipped, itemId],
          },
        };
      });
    },
    [updateProgress],
  );

  const unequipItem = useCallback(
    (itemId: string): void => {
      updateProgress((prev) => {
        const owned = prev.inventory?.owned ?? [];
        const equipped = prev.inventory?.equipped ?? [];
        if (!equipped.includes(itemId)) return prev;

        return {
          inventory: {
            ...prev.inventory,
            owned,
            equipped: equipped.filter((id) => id !== itemId),
          },
        };
      });
    },
    [updateProgress],
  );

  const resetProgress = useCallback((): Promise<boolean> => {
    setIsResetConfirmOpen(true);
    return new Promise((resolve) => {
      setResetConfirmResolve(() => resolve);
    });
  }, []);

  const handleConfirmReset = useCallback((): void => {
    const defaultState = resetProgressStorage();
    clearLog();
    progressRef.current = defaultState;
    setProgressState(defaultState);
    setProfiles(loadProfiles());
    setIsResetConfirmOpen(false);
    scheduleCloudSync();

    if (resetConfirmResolve) {
      resetConfirmResolve(true);
      setResetConfirmResolve(null);
    }
  }, [resetConfirmResolve]);

  const handleCancelReset = useCallback((): void => {
    setIsResetConfirmOpen(false);

    if (resetConfirmResolve) {
      resetConfirmResolve(false);
      setResetConfirmResolve(null);
    }
  }, [resetConfirmResolve]);

  return (
    <GameStateContext.Provider
      value={{
        progress,
        profile,
        profiles,
        activeProfileId,
        maxProfiles: MAX_PROFILES,
        updateProgress,
        updateProfile,
        switchProfile,
        createProfile,
        equipItem,
        unequipItem,
        resetProgress,
      }}
    >
      {children}
      <ConfirmationDialog
        isOpen={isResetConfirmOpen}
        title={t('profile.data.reset')}
        message={t('profile.data.confirmReset')}
        confirmText={t('common.confirm') || 'Confirm'}
        cancelText={t('common.cancel') || 'Cancel'}
        onConfirm={handleConfirmReset}
        onCancel={handleCancelReset}
      />
    </GameStateContext.Provider>
  );
};

/**
 * Hook to access game state from anywhere in the app.
 * Throws an error if used outside GameStateProvider.
 * @returns Game state context value
 * @throws Error if used outside GameStateProvider
 */
export const useGameState = (): GameStateContextValue => {
  const context = useContext(GameStateContext);
  if (!context) {
    throw new Error('useGameState must be used within a GameStateProvider');
  }
  return context;
};
