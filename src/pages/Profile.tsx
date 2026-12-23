import React, { useEffect, useState, useRef } from 'react';
import type { ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import './Profile.css';

import {
  exportProgress,
  loadProfile,
  saveProfile,
  readAndValidateFile,
  defaultProfile,
} from '../systems/storage';

import { getXPProgress } from '../systems/gameEngine';
import { ACHIEVEMENTS } from '../systems/achievements';
import { getAllMissions } from '../systems/missionLoader';
import { avatars, AVATAR_PACKS, isAvatarPack, isAvatarUnlocked } from '../data/avatars';
import {
  getVolume,
  setVolume,
  isMuted,
  setMuted,
  playClick,
} from '../systems/soundManager';

// Hooks and Utilities
import { useToast } from '../systems/ToastContext';
import { useGameState } from '../systems/GameStateContext';
import { logActivity, ACTIVITY_TYPES } from '../systems/activityLogger';
import useDocumentTitle from '../systems/useDocumentTitle';
import { useTranslation } from '../i18n/useTranslation';
import { authService } from '../systems/authService';
import { cloudSyncService, getCloudSyncStatus } from '../systems/cloudSync';
import PremiumBadge from '../components/PremiumBadge';
import type { ExportData, LocalizedMission } from '../types/game';

// Total rank entries: 0..10. Anything >= 10 maps to the last rank.
const MAX_RANK_INDEX = 10;

export default function Profile() {
  useDocumentTitle('Profile');
  const { showToast } = useToast();
  const { t, language } = useTranslation();
  const {
    progress: state,
    profile,
    profiles,
    activeProfileId,
    maxProfiles,
    updateProgress,
    updateProfile,
    switchProfile,
    createProfile,
    equipItem,
    unequipItem,
    resetProgress,
  } = useGameState();

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(profile.name || '');
  const [avatar, setAvatar] = useState(profile.avatar || '🛡️');

  // The edit draft belongs to one profile: when another profile becomes
  // active, start from that profile's values so an unsaved choice (e.g. a
  // pack avatar) is never saved onto it.
  const [draftProfileId, setDraftProfileId] = useState(activeProfileId);
  if (draftProfileId !== activeProfileId) {
    setDraftProfileId(activeProfileId);
    setName(profile.name || '');
    setAvatar(profile.avatar || '🛡️');
  }

  const [importStatus, setImportStatus] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [importPreview, setImportPreview] = useState<ExportData | null>(null);
  const importModalRef = useRef<HTMLDivElement | null>(null);
  const [authForm, setAuthForm] = useState({ email: '', username: '' });
  const [syncStatus, setSyncStatus] = useState(() => getCloudSyncStatus());
  // Translation key under profile.sync, so it follows the language.
  const [syncMessage, setSyncMessage] = useState('intro');

  // Inventory is part of the active profile's progress, so pack unlocks are per profile.
  const ownedItems = state.inventory?.owned ?? [];

  const xpProgress = getXPProgress(state);
  const rankIndex = Math.min(Math.max(state.level - 1, 0), MAX_RANK_INDEX);
  const rankTitle = t(`ranks.${rankIndex}`);
  const missions = getAllMissions(language);
  const [soundVolume, setSoundVolume] = useState(() => getVolume());
  const [soundMuted, setSoundMuted] = useState(() => isMuted());

  const cancelImport = () => {
    setImportPreview(null);
  };

  // Focus trap for import preview modal
  useEffect(() => {
    if (!importPreview || !importModalRef.current) return;
    const modal = importModalRef.current;
    const focusableSelectors =
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
    const getFocusable = (): HTMLElement[] =>
      Array.from(modal.querySelectorAll<HTMLElement>(focusableSelectors));

    const focusable = getFocusable();
    if (focusable.length) focusable[0].focus();

    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cancelImport();
        return;
      }
      if (e.key !== 'Tab') return;
      const els = getFocusable();
      const first = els[0];
      const last = els[els.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    modal.addEventListener('keydown', handleKeyDown);
    return () => modal.removeEventListener('keydown', handleKeyDown);
  }, [importPreview, cancelImport]);

  /* ---------------- SAVE PROFILE ---------------- */
  const saveUserProfile = () => {
    // Never save a locked pack avatar (keeps an existing one, e.g. from an import).
    const canUseAvatar = isAvatarUnlocked(avatar, ownedItems) || avatar === profile.avatar;
    const updated = {
      name: name.trim() || 'Player',
      avatar: canUseAvatar ? avatar : profile.avatar,
    };

    updateProfile(updated);
    setEditing(false);

    // Trigger global success toast alert
    showToast('Profile layout saved successfully!', 'success');
  };

  const openEdit = () => {
    setName(profile.name);
    setAvatar(profile.avatar);
    setEditing(true);
  };

  const handleCreateProfile = () => {
    const nextNumber = profiles.length + 1;
    createProfile({
      name: t('profile.selector.defaultName', { number: nextNumber }),
      avatar: avatars[(nextNumber - 1) % avatars.length],
    });
    setEditing(true);
  };

  /* ---------------- PROGRESS ACTIONS ---------------- */
  const handleExport = async () => {
    await exportProgress();
    const statusMsg = t('profile.data.status.exported');
    setImportStatus(statusMsg);

    playClick();
    showToast(statusMsg, 'success');
    logActivity(ACTIVITY_TYPES.EXPORT, {}, t('profile.data.log.exported'));

    setTimeout(() => setImportStatus(''), 3000);
  };

  const handleFileSelect = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file) return;

    const result = await readAndValidateFile(file);

    if (result.success) {
      setImportPreview(result.data);
    } else {
      const errorMsg = t('profile.data.status.importFailed');
      setImportStatus(errorMsg);
      showToast(result.errors.join('\n'), 'error');
      showToast(errorMsg, 'error');
      setTimeout(() => setImportStatus(''), 3000);
    }

    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const confirmImport = async (): Promise<void> => {
    if (!importPreview) return;

    try {
      await exportProgress();
      if (importPreview.state) {
        updateProgress(importPreview.state);
      }
      if (importPreview.profile) {
        updateProfile(importPreview.profile);
      }

      const successMsg = t('profile.data.status.imported');
      setImportStatus(successMsg);

      showToast('Progress state imported successfully!', 'success');
      showToast(successMsg, 'success');
      logActivity(ACTIVITY_TYPES.IMPORT, {}, t('profile.data.log.imported'));
    } catch {
      const errorMsg = t('profile.data.status.importFailed');
      setImportStatus(errorMsg);
      showToast('Could not parse file. Verify structure format.', 'error');
      showToast(errorMsg, 'error');
    }

    setImportPreview(null);
    setTimeout(() => setImportStatus(''), 3000);
  };

  // Compares with the saved copy, so neither side is overwritten unseen.
  const syncWithCopy = async (doneMessage: string): Promise<void> => {
    setSyncStatus('syncing');
    try {
      const synced = await cloudSyncService.sync();
      setSyncMessage(synced ? doneMessage : 'offline');
    } catch {
      setSyncMessage('failed');
    }
    setSyncStatus(getCloudSyncStatus());
  };

  const handleAuthSubmit = async (mode: 'signin' | 'signup'): Promise<void> => {
    if (!authForm.email.trim()) {
      setSyncMessage('emailRequired');
      showToast(t('profile.sync.emailRequired'), 'error');
      return;
    }
    try {
      if (mode === 'signup') {
        authService.signUp(authForm.email, authForm.username);
      } else {
        authService.signIn(authForm.email, authForm.username);
      }
    } catch {
      setSyncMessage('failed');
      showToast(t('profile.sync.failed'), 'error');
      return;
    }
    showToast(t('profile.sync.signedIn'), 'success');
    await syncWithCopy('signedIn');
  };

  const handleSyncNow = async () => {
    if (!authService.isAuthenticated()) {
      setSyncMessage('signInFirst');
      return;
    }
    await syncWithCopy('finished');
  };

  const handleSignOut = () => {
    authService.signOut();
    setSyncStatus(getCloudSyncStatus());
    setSyncMessage('signedOut');
  };

  const handleReset = async () => {
    const confirmed = await resetProgress();
    if (confirmed) {
      const resetMsg = t('profile.data.status.resetDone');
      setImportStatus(resetMsg);

      showToast('All missions, XP levels, and badges have been cleared.', 'warning');
      showToast(resetMsg, 'warning');
      setTimeout(() => setImportStatus(''), 3000);
    }
  };

  const handleSoundMute = () => {
    const nextMuted = !soundMuted;
    setMuted(nextMuted);
    setSoundMuted(nextMuted);
    if (!nextMuted) playClick();
  };

  const handleVolumeChange = (e: ChangeEvent<HTMLInputElement>): void => {
    const nextVolume = Number(e.target.value);
    setVolume(nextVolume);
    setSoundVolume(nextVolume);
  };

  const completedMissions: LocalizedMission[] = missions.filter((m: LocalizedMission) =>
    state.completedMissions.includes(m.id),
  );

  return (
    <div id="main-content" className="profile-page">
      <section className="profile-selector-panel" aria-labelledby="profile-selector-heading">
        <div>
          <h2 id="profile-selector-heading" className="profile-section-title">
            {t('profile.selector.title')}
          </h2>
          <p className="profile-selector-help">
            {t('profile.selector.help', {
              count: profiles.length,
              max: maxProfiles,
            })}
          </p>
        </div>

        <div className="profile-selector-grid">
          {profiles.map((slot) => {
            const isActive = slot.id === activeProfileId;
            return (
              <button
                key={slot.id}
                type="button"
                className={`profile-selector-card ${isActive ? 'active' : ''}`}
                onClick={() => switchProfile(slot.id)}
                aria-pressed={isActive}
              >
                <span className="profile-selector-avatar" aria-hidden="true">
                  {slot.profile.avatar}
                </span>
                <span className="profile-selector-name">{slot.profile.name}</span>
                <span className="profile-selector-meta">
                  {t('profile.selector.meta', {
                    level: slot.progress.level,
                    xp: slot.progress.xp,
                  })}
                </span>
              </button>
            );
          })}

          {profiles.length < maxProfiles && (
            <button
              type="button"
              className="profile-selector-card create"
              onClick={handleCreateProfile}
            >
              <span className="profile-selector-avatar" aria-hidden="true">
                +
              </span>
              <span className="profile-selector-name">{t('profile.selector.create')}</span>
              <span className="profile-selector-meta">{t('profile.selector.emptySlot')}</span>
            </button>
          )}
        </div>
      </section>

      {/* HEADER */}
      <div className="profile-header">
        {/* AVATAR */}
        <div
          className="profile-avatar text-5xl"
          role="img"
          aria-label={`Active avatar character: ${profile.avatar}`}
        >
          {profile.avatar}
        </div>

        {/* INFO */}
        <div className="profile-info" style={{ flex: 1 }}>
          <h1 className="profile-name">
            <span className="sr-only">Adventurer Name: </span>
            {profile.name}
            <PremiumBadge t={t} inventory={state.inventory} />
          </h1>

          <div className="profile-rank">
            <span className="sr-only">Rank Title: </span>
            {rankTitle}
          </div>

          <div
            className="xp-bar-container"
            aria-label={`XP progress bar: ${xpProgress.percentage}% complete`}
          >
            <div className="xp-bar-track">
              <div className="xp-bar-fill" style={{ width: `${xpProgress.percentage}%` }} />
            </div>

            <div className="xp-bar-label">
              <span>
                {t('profile.xpBar.current', {
                  current: xpProgress.current,
                  needed: xpProgress.needed,
                })}
              </span>
              <span>{t('profile.xpBar.total', { xp: state.xp })}</span>
            </div>
          </div>

          {/* ACTIONS */}
          <div className="flex gap-2 mt-3">
            <button type="button" className="btn btn-secondary" onClick={openEdit}>
              {t('profile.edit')}
            </button>
            <Link to="/journal" className="btn btn-ghost">
              {t('profile.viewJournal')}
            </Link>
          </div>
        </div>

        {/* STATS */}
        <div
          style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}
          role="region"
          aria-label="Adventurer stats dashboard"
        >
          <div className="card">
            <div style={{ fontSize: '1.3rem', fontWeight: 800 }}>
              {state.completedMissions.length}
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
              {t('profile.stats.missions')}
            </div>
          </div>

          <div className="card">
            <div style={{ fontSize: '1.3rem', fontWeight: 800 }}>{state.badges.length}</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
              {t('profile.stats.badges')}
            </div>
          </div>
        </div>
      </div>

      {/* EDIT PANEL */}
      {editing && (
        <div className="card mt-4" role="form" aria-labelledby="edit-profile-heading">
          <h3 id="edit-profile-heading" className="mb-3">
            {t('profile.editPanel.title')}
          </h3>

          {/* NAME */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label htmlFor="profile-name-edit-input" className="text-sm font-semibold">
              {t('profile.editPanel.nameLabel')}
            </label>
            <input
              id="profile-name-edit-input"
              className="w-full p-2 mb-3 rounded"
              style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('profile.editPanel.namePlaceholder')}
            />
          </div>

          {/* AVATARS */}
          <fieldset className="mb-3" style={{ border: 'none', padding: 0, margin: 0 }}>
            <legend className="text-sm font-semibold mb-2">
              {t('profile.editPanel.avatarLegend')}
            </legend>
            <p id="free-avatars-label" className="text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
              {t('profile.editPanel.freeAvatars')}
            </p>
            <div className="grid grid-cols-6 gap-2" role="group" aria-labelledby="free-avatars-label">
              {avatars.map((a) => (
                <button
                  type="button"
                  key={a}
                  onClick={() => setAvatar(a)}
                  className="text-2xl p-2 rounded transition"
                  aria-label={t('profile.aria.selectAvatar', { avatar: a })}
                  aria-pressed={avatar === a}
                  style={{
                    backgroundColor: avatar === a ? 'var(--cyan-dim)' : 'var(--bg-glass)',
                    transform: avatar === a ? 'scale(1.1)' : 'none',
                  }}
                >
                  {a}
                </button>
              ))}
            </div>

            {AVATAR_PACKS.map((pack) => {
              const unlocked = ownedItems.includes(pack.id);
              const packName = t(pack.nameKey);
              const labelId = `${pack.id}-label`;
              return (
                <div key={pack.id} className="mt-3" data-testid={`${pack.id}-avatars`}>
                  <p id={labelId} className="text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                    {unlocked ? packName : `🔒 ${t('profile.editPanel.lockedPackHint', { pack: packName })}`}
                  </p>
                  <div className="grid grid-cols-6 gap-2" role="group" aria-labelledby={labelId}>
                    {pack.avatars.map((a) => (
                      <button
                        type="button"
                        key={a}
                        onClick={() => {
                          if (unlocked) setAvatar(a);
                        }}
                        className="text-2xl p-2 rounded transition"
                        aria-label={
                          unlocked
                            ? t('profile.aria.selectAvatar', { avatar: a })
                            : t('profile.aria.lockedAvatar', { avatar: a, pack: packName })
                        }
                        aria-pressed={unlocked ? avatar === a : undefined}
                        aria-disabled={unlocked ? undefined : true}
                        title={unlocked ? undefined : t('profile.editPanel.lockedPackHint', { pack: packName })}
                        style={{
                          backgroundColor: unlocked && avatar === a ? 'var(--cyan-dim)' : 'var(--bg-glass)',
                          transform: unlocked && avatar === a ? 'scale(1.1)' : 'none',
                          opacity: unlocked ? 1 : 0.4,
                          filter: unlocked ? 'none' : 'grayscale(1)',
                          cursor: unlocked ? 'pointer' : 'not-allowed',
                        }}
                      >
                        {a}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </fieldset>

          {/* ACTIONS */}
          <div className="flex gap-2">
            <button type="button" className="btn btn-primary" onClick={saveUserProfile}>
              {t('common.save')}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>
              {t('common.cancel')}
            </button>
          </div>
        </div>
      )}

      {/* BADGES */}
      <h2 className="profile-section-title">{t('profile.sections.badges')}</h2>

      <div className="profile-badges-grid" role="region" aria-label="Badges progression collection">
        {ACHIEVEMENTS.map((badge) => {
          const earned = state.badges.includes(badge.id);

          return (
            <div
              key={badge.id}
              className={`profile-badge-card ${earned ? 'earned' : 'locked'}`}
              aria-label={`Badge record: ${badge.name}. Description: ${badge.description}. Status: ${earned ? 'Earned' : 'Locked'}`}
            >
              <div className="profile-badge-icon" aria-hidden="true">
                {badge.icon}
              </div>
              <div className="profile-badge-info" aria-hidden="true">
                <h4>{t(badge.nameKey)}</h4>
                <p>{t(badge.descriptionKey)}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* INVENTORY */}
      <h2 className="profile-section-title">Inventory</h2>
      <div className="profile-badges-grid">
        {(state.inventory?.owned || []).map((itemId) => {
          const isEquipped = state.inventory?.equipped.includes(itemId) ?? false;
          return (
            <div key={itemId} className="card p-4">
              <h4>{itemId}</h4>
              {isAvatarPack(itemId) ? (
                // Owning a pack is enough: its avatars show up in the profile editor.
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                  {t('profile.inventory.avatarPackOwned')}
                </p>
              ) : (
                <button
                  type="button"
                  className={`btn ${isEquipped ? 'btn-ghost' : 'btn-primary'}`}
                  onClick={() => isEquipped ? unequipItem(itemId) : equipItem(itemId)}
                >
                  {isEquipped ? 'Unequip' : 'Equip'}
                </button>
              )}
            </div>
          );
        })}
        {(state.inventory?.owned || []).length === 0 && <p>No items owned.</p>}
      </div>

      {/* COMPLETED MISSIONS LIST */}
      <h2 className="profile-section-title">{t('profile.sections.completedMissions')}</h2>
      <div
        className="flex flex-col gap-2"
        role="region"
        aria-label={t('profile.aria.completedListing')}
      >
        {completedMissions.length === 0 ? (
          <div className="card text-center p-6" role="status">
            {t('profile.noMissions')}
          </div>
        ) : (
          completedMissions.map((m) => (
            <div
              key={m.id}
              className="card flex justify-between"
              aria-label={t('profile.aria.completedEntry', { title: m.title, xp: m.xpReward })}
            >
              <span aria-hidden="true">{m.title}</span>
              <span className="text-gold" aria-hidden="true">
                +{m.xpReward} XP
              </span>
            </div>
          ))
        )}
      </div>

      {/* SOUND SETTINGS */}
      <section className="card profile-sound-card" aria-labelledby="sound-settings-heading">
        <div className="profile-space-between">
          <div>
            <h3 id="sound-settings-heading" className="profile-section-title profile-sound-title" style={{ marginBottom: 0 }}>
              Sound Settings
            </h3>

            <p className="profile-selector-help profile-sound-description">
              Adjust game sound effects and audio feedback.
            </p>
          </div>

          <button
            type="button"
            className="btn btn-ghost"
            onClick={handleSoundMute}
            aria-pressed={soundMuted}
          >
            {soundMuted ? '🔇 Sound Off' : '🔊 Sound On'}
          </button>
        </div>

        <div className="profile-sound-volume">
          <label
            htmlFor="sound-volume"
            className="profile-sound-volume-label"
          >
            <span className="profile-sound-volume-name">Volume</span>
            <span className="profile-sound-volume-value">{Math.round(soundVolume * 100)}%</span>
          </label>

          <input
            id="sound-volume"
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={soundVolume}
            onChange={handleVolumeChange}
            disabled={soundMuted}
            style={{ width: '100%' }}
            aria-label="Sound volume"
          />
        </div>
      </section>

      <div className="card profile-sync-card">
        <div className="profile-space-between">
          <div>
            <h3 className="profile-section-title" style={{ marginBottom: 0 }}>{t('profile.sync.title')}</h3>
            <p className="profile-selector-help">{t(`profile.sync.${syncMessage}`)}</p>
          </div>
          <span className={`sync-status-pill ${syncStatus === "synced" ? "success" : syncStatus === "syncing" ? "syncing" : syncStatus === "offline" ? "offline" : "idle"}`}>
            {t(`profile.sync.status.${syncStatus}`)}
          </span>
        </div>

        <div className="profile-sync-form">
          <input
            className="profile-input-full"
            type="email"
            placeholder={t('profile.sync.email')}
            value={authForm.email}
            onChange={(e) => setAuthForm((prev) => ({ ...prev, email: e.target.value }))}
          />
          <input
            className="profile-input-full"
            type="text"
            placeholder={t('profile.sync.displayName')}
            value={authForm.username}
            onChange={(e) => setAuthForm((prev) => ({ ...prev, username: e.target.value }))}
          />

          <div className="flex gap-2 mt-3">
            <button type="button" className="btn btn-secondary" onClick={() => handleAuthSubmit("signin")}>{t('profile.sync.signIn')}</button>
            <button type="button" className="btn btn-secondary" onClick={() => handleAuthSubmit("signup")}>{t('profile.sync.signUp')}</button>
            <button type="button" className="btn btn-ghost" onClick={handleSyncNow}>{t('profile.sync.syncNow')}</button>
            {authService.isAuthenticated() && (
              <button type="button" className="btn btn-ghost" onClick={handleSignOut}>{t('profile.sync.signOut')}</button>
            )}
          </div>
        </div>
      </div>

      {/* CONFIGURATION DATA MANAGEMENT */}
      <h2 className="profile-section-title">{t('profile.sections.data')}</h2>
      <div className="profile-actions" role="group" aria-label="Game progress backup controls">
        <button type="button" className="btn btn-secondary" onClick={handleExport}>
          {t('profile.data.export')}
        </button>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => fileInputRef.current?.click()}
        >
          {t('profile.data.import')}
        </button>

        <button
          type="button"
          className="btn btn-ghost"
          style={{ color: 'var(--red)' }}
          onClick={handleReset}
        >
          {t('profile.data.reset')}
        </button>

        <input
          ref={fileInputRef}
          type="file"
          id="progress-import-hidden-file"
          accept=".json,.json.gz"
          hidden
          onChange={handleFileSelect}
          aria-label="Hidden file progress backup uploader tool"
        />
      </div>

      {importStatus && <p className="mt-3 text-sm text-gray-400">{importStatus}</p>}

      {/* IMPORT PREVIEW MODAL */}
      {importPreview && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
          role="presentation"
          onClick={cancelImport}
        >
          <div
            className="card max-w-2xl w-full mx-4 max-h-[80vh] overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-preview-heading"
            ref={importModalRef}
            onClick={(e: React.MouseEvent<HTMLDivElement>) => e.stopPropagation()}
          >
            <h3 id="import-preview-heading" className="text-xl font-bold mb-4">
              Import Preview
            </h3>

            {importPreview.state && (
              <div className="mb-4">
                <h4 className="font-semibold mb-2">Game State</h4>
                <ul className="list-disc list-inside text-sm">
                  <li>XP: {importPreview.state.xp}</li>
                  <li>Level: {importPreview.state.level}</li>
                  <li>Completed Missions: {importPreview.state.completedMissions?.length || 0}</li>
                  <li>Badges: {importPreview.state.badges?.length || 0}</li>
                  <li>Skill Points: {importPreview.state.skillPoints?.length || 0}</li>
                </ul>
              </div>
            )}

            {importPreview.profile && (
              <div className="mb-4">
                <h4 className="font-semibold mb-2">Profile</h4>
                <ul className="list-disc list-inside text-sm">
                  <li>Name: {importPreview.profile.name}</li>
                  <li>Avatar: {importPreview.profile.avatar}</li>
                </ul>
              </div>
            )}

            <div className="flex gap-2 mt-4">
              <button type="button" className="btn btn-primary" onClick={confirmImport}>
                Confirm Import
              </button>
              <button type="button" className="btn btn-ghost" onClick={cancelImport}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
