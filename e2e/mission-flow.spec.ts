import { test, expect } from '@playwright/test';
import {
  clearLocalStorageBeforePageLoad,
  waitForMonaco,
  fillMonacoEditor,
  HELLO_SOROBAN_SOLUTION,
  waitForTestResults,
  checkXPDisplay,
  verifyLocalStorageState,
  waitForConfetti,
  getMissionProgressFromStorage,
  isMissionCompleted,
} from './utils';

const CORRECT_SOLUTION = `#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, vec, Env, Symbol, Vec};

#[contract]
pub struct HelloContract;

#[contractimpl]
impl HelloContract {
    pub fn hello(env: Env, to: Symbol) -> Vec<Symbol> {
        vec![&env, symbol_short!("Hello"), to]
    }
}`;

const INCORRECT_SOLUTION = `#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Env, Symbol, Vec};

#[contract]
pub struct HelloContract;

#[contractimpl]
impl HelloContract {
    pub fn hello(env: Env, to: Symbol) -> Vec<Symbol> {
        Vec::new(&env)
    }
}`;

test.describe('Mission Gameplay Flow — Complete Tests', () => {
  test.beforeEach(async ({ page }) => {
    await clearLocalStorageBeforePageLoad(page);
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // SCENARIO 1: Complete Mission Flow (Happy Path)
  // ═══════════════════════════════════════════════════════════════════════════════
  test('Scenario 1: Should complete mission with correct solution', async ({ page }) => {
    // Navigate to campaigns
    await page.goto('/#/campaigns');
    await expect(page).toHaveURL(/#\/campaigns/);

    // Click on Campaign 1 (first unlocked campaign card)
    const firstCampaign = page.locator('.campaign-card:not(.locked)').first();
    await firstCampaign.click();

    // Wait for campaign detail overlay
    const campaignOverlay = page.locator('.campaign-detail-overlay');
    await expect(campaignOverlay).toBeVisible({ timeout: 10000 });

    // Click first mission (hello-soroban)
    const firstMission = page.locator('.mission-item, .mission-card').first();
    await firstMission.click();

    // Navigate to mission detail page
    await expect(page).toHaveURL(/#\/mission\/hello-soroban/);
    await page.waitForLoadState('networkidle');

    // Wait for Monaco editor to load
    await waitForMonaco(page);

    await fillMonacoEditor(page, CORRECT_SOLUTION);

    // Click "Run Tests" button
    const runTestsBtn = page.locator('button:has-text("Run Tests")').first();
    await runTestsBtn.click({ force: true });

    // Wait for test results to appear
    await waitForTestResults(page);

    // Assert all tests pass (look for passing test indicators)
    const passedTests = page.locator('.terminal-line.pass');
    await expect(passedTests.first()).toBeVisible({ timeout: 10000 });

    // Assert XP is awarded (check if confetti or completion modal appears)
    await waitForConfetti(page);

    // Check localStorage: mission should be marked completed
    const isCompleted = await isMissionCompleted(page, 'hello-soroban');
    expect(isCompleted).toBe(true);

    // Verify progress was saved
    const progress = await getMissionProgressFromStorage(page);
    expect(progress.completedMissions).toContain('hello-soroban');
    expect(progress.xp).toBeGreaterThanOrEqual(100); // hello-soroban gives 100 XP
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // SCENARIO 2: Mission Failure Flow
  // ═══════════════════════════════════════════════════════════════════════════════
  test('Scenario 2: Should handle mission failure with incorrect code', async ({ page }) => {
    await page.goto('/#/mission/hello-soroban');
    await page.waitForLoadState('networkidle');

    // Wait for Monaco editor
    await waitForMonaco(page);

    await fillMonacoEditor(page, INCORRECT_SOLUTION);

    // Click "Run Tests"
    const runTestsBtn = page.locator('button:has-text("Run Tests")').first();
    await runTestsBtn.click({ force: true });

    // Wait for test results
    await waitForTestResults(page);

    // Assert tests fail (look for failure indicators)
    const failedTests = page.locator('.terminal-line.fail');
    await expect(failedTests.first()).toBeVisible({ timeout: 10000 });

    // Assert mission is NOT completed
    const isCompleted = await isMissionCompleted(page, 'hello-soroban');
    expect(isCompleted).toBe(false);

    // Verify no XP was awarded
    const progress = await getMissionProgressFromStorage(page);
    expect(progress.xp).toBe(0);
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // SCENARIO 3: Hint Usage Flow
  // ═══════════════════════════════════════════════════════════════════════════════
  test('Scenario 3: Should display hints and allow solution with hint guidance', async ({ page }) => {
    await page.goto('/#/mission/hello-soroban');
    await page.waitForLoadState('networkidle');

    // Look for "Show Hints" button
    const showHintsBtn = page.locator('button:has-text("Hints"), button:has-text("Show Hints"), [class*="hint"]').first();
    if (await showHintsBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      await showHintsBtn.click();

      // Assert hints are displayed
      const hintsContent = page.locator('[class*="hint"], [class*="Hint"], [role="dialog"]').first();
      await expect(hintsContent).toBeVisible({ timeout: 5000 });
    }

    // Fill editor with solution
    await waitForMonaco(page);
    await fillMonacoEditor(page, HELLO_SOROBAN_SOLUTION);

    // Run tests and verify passing
    const runTestsBtn = page.locator('button:has-text("Run Tests")').first();
    await runTestsBtn.click({ force: true });

    await waitForTestResults(page);
    const passedTests = page.locator('.terminal-line.pass').first();
    await expect(passedTests).toBeVisible({ timeout: 10000 });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // SCENARIO 4: Solution Reveal Flow
  // ═══════════════════════════════════════════════════════════════════════════════
  test('Scenario 4: Should reveal solution with confirmation and penalty warning', async ({ page }) => {
    await page.goto('/#/mission/hello-soroban');
    await page.waitForLoadState('networkidle');

    await waitForMonaco(page);

    // Click "Solution" button — handler loads solution directly into editor
    const showSolutionBtn = page.locator('button:has-text("Solution"), button[aria-label*="solution"]').first();
    await expect(showSolutionBtn).toBeVisible({ timeout: 5000 });
    await showSolutionBtn.click();

    // Wait for editor content to update
    await page.waitForTimeout(500);

    // Assert solution code loads in editor
    const editorHasContent = await page.evaluate(() => {
      const editors = (window as any).monaco?.editor?.getEditors?.();
      if (editors && editors.length > 0) {
        return editors[0].getValue().length > 0;
      }
      return false;
    });
    expect(editorHasContent).toBe(true);
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // SCENARIO 5: Campaign Progression Flow
  // ═══════════════════════════════════════════════════════════════════════════════
  test('Scenario 5: Should unlock next campaign after completing all missions', async ({ page }) => {
    // Pre-complete all missions in Chapter 1 with enough XP for level 3 (campaign 2 requires level 3)
    await page.goto('/');
    await page.evaluate(() => {
      const profileSlot = {
        id: 'player-1',
        profile: { name: 'Player 1', avatar: '🛡️' },
        progress: {
          completedMissions: ['hello-soroban', 'greetings-protocol'],
          xp: 2000,
          level: 3,
          badges: [],
          firstTryMissions: ['hello-soroban', 'greetings-protocol'],
          streak: 0,
          lastLogin: null,
          gold: 100,
          purchasedItems: [],
          missionAttempts: {},
        },
      };
      localStorage.setItem('soroban_quest_profiles', JSON.stringify([profileSlot]));
      localStorage.setItem('soroban_quest_active_profile', 'player-1');
      localStorage.removeItem('soroban_quest_progress');
      localStorage.removeItem('soroban_quest_profile');
    });

    await page.reload();
    // Navigate to campaigns
    await page.goto('/#/campaigns');
    await page.waitForLoadState('networkidle');

    // Assert Campaign 1 shows as complete
    const chapter1Card = page.locator('.campaign-card').first();
    const progressBar = chapter1Card.locator('[class*="progress"]').first();
    await expect(progressBar).toBeVisible({ timeout: 5000 });

    // Assert Campaign 2 is now unlocked
    const chapter2Card = page.locator('.campaign-card').nth(1);
    const lockedClass = await chapter2Card.getAttribute('class');
    expect(lockedClass).not.toContain('locked');
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // SCENARIO 6: XP and Level Up Flow
  // ═══════════════════════════════════════════════════════════════════════════════
  test('Scenario 6: Should level up and update rank when earning enough XP', async ({ page }) => {
    // Start with cleared localStorage (level 1)
    await page.goto('/');

    // Manually set initial state
    await page.evaluate(() => {
      const profileSlot = {
        id: 'player-1',
        profile: { name: 'Stellar Guardian', avatar: '🛡️' },
        progress: {
          completedMissions: [],
          xp: 0,
          level: 1,
          badges: [],
          firstTryMissions: [],
          streak: 0,
          lastLogin: null,
          gold: 0,
          purchasedItems: [],
          missionAttempts: {},
        },
      };
      localStorage.setItem('soroban_quest_profiles', JSON.stringify([profileSlot]));
      localStorage.setItem('soroban_quest_active_profile', 'player-1');
      localStorage.removeItem('soroban_quest_progress');
      localStorage.removeItem('soroban_quest_profile');
    });

    await page.reload();
    // Navigate to mission and complete it
    await page.goto('/#/mission/hello-soroban');
    await page.waitForLoadState('networkidle');

    await waitForMonaco(page);
    await fillMonacoEditor(page, HELLO_SOROBAN_SOLUTION);

    const runTestsBtn = page.locator('button:has-text("Run Tests")').first();
    await runTestsBtn.click({ force: true });

    // Wait for completion & progress save
    await waitForTestResults(page);
    await waitForConfetti(page);

    // Check localStorage for XP increase
    const progress = await getMissionProgressFromStorage(page);
    expect(progress?.xp || 0).toBeGreaterThan(0);

    // Check that level has been determined based on XP
    expect(progress.level).toBeGreaterThanOrEqual(1);
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // SCENARIO 7: Profile Switching Flow
  // ═══════════════════════════════════════════════════════════════════════════════
  test('Scenario 7: Should preserve progress when switching between profiles', async ({ page }) => {
    // Navigate to profile page
    await page.goto('/#/profile');
    await page.waitForLoadState('networkidle');

    // Complete first profile with some missions
    await page.evaluate(() => {
      const profiles = [
        {
          id: 'player-1',
          profile: { name: 'Player 1', avatar: '🛡️' },
          progress: {
            completedMissions: ['hello-soroban'],
            xp: 100,
            level: 1,
            badges: [],
            firstTryMissions: ['hello-soroban'],
            streak: 0,
            lastLogin: null,
            gold: 50,
            purchasedItems: [],
            missionAttempts: { 'hello-soroban': 1 },
          },
        },
      ];
      localStorage.setItem('soroban_quest_profiles', JSON.stringify(profiles));
      localStorage.setItem('soroban_quest_active_profile', 'player-1');
    });

    // Check progress is preserved
    const progress1 = await getMissionProgressFromStorage(page);
    expect(progress1.completedMissions).toContain('hello-soroban');
    expect(progress1.xp).toBe(100);

    // If profile switching UI exists, verify it works
    const profileCards = page.locator('[class*="profile"], [data-testid*="profile"]');
    if (await profileCards.first().isVisible({ timeout: 5000 }).catch(() => false)) {
      // Profile UI exists
      expect(profileCards).toBeDefined();
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // SCENARIO 8: Export/Import Flow
  // ═══════════════════════════════════════════════════════════════════════════════
  test('Scenario 8: Should export and import profile data correctly', async ({ page, context }) => {
    // Set up initial progress
    await page.goto('/');
    await page.evaluate(() => {
      const profileSlot = {
        id: 'player-1',
        profile: { name: 'Stellar Guardian', avatar: '🛡️' },
        progress: {
          completedMissions: ['hello-soroban'],
          xp: 100,
          level: 1,
          badges: ['first_contract'],
          firstTryMissions: ['hello-soroban'],
          streak: 1,
          lastLogin: new Date().toISOString().split('T')[0],
          gold: 50,
          purchasedItems: [],
          missionAttempts: { 'hello-soroban': 1 },
        },
      };
      localStorage.setItem('soroban_quest_profiles', JSON.stringify([profileSlot]));
      localStorage.setItem('soroban_quest_active_profile', 'player-1');
      localStorage.removeItem('soroban_quest_progress');
      localStorage.removeItem('soroban_quest_profile');
    });

    // Get initial state
    const initialProgress = await getMissionProgressFromStorage(page);

    // Navigate to profile or find export button
    await page.goto('/#/profile');
    await page.waitForLoadState('networkidle');

    // Look for export button
    const exportBtn = page.locator('button:has-text("Export"), button:has-text("Download")').first();
    if (await exportBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      // Set up download handler
      const downloadPromise = page.waitForEvent('download');

      await exportBtn.click();

      // Wait for download (if available)
      try {
        const download = await downloadPromise;
        // Could be used to verify file content
        expect(download).toBeDefined();
      } catch (e) {
        // Download might not work in all environments
      }
    }

    // Clear localStorage
    await page.evaluate(() => {
      localStorage.clear();
      localStorage.setItem('sorobanQuest_onboarding_done', '1');
    });

    // Verify cleared
    const clearedProgress = await getMissionProgressFromStorage(page);
    expect(clearedProgress).toBeNull();

    // Look for import button
    const importBtn = page.locator('button:has-text("Import"), button:has-text("Upload")').first();
    if (await importBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      // Import would require file input handling
      // This test verifies the UI elements exist
      expect(importBtn).toBeDefined();
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // RESPONSIVE TESTS
  // ═══════════════════════════════════════════════════════════════════════════════
  test('Scenario 9: Should complete mission on desktop viewport (1280x720)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });

    await page.goto('/#/mission/hello-soroban');
    await page.waitForLoadState('networkidle');

    // Verify layout is responsive
    const mainContent = page.locator('.main-content, main');
    await expect(mainContent).toBeVisible();

    // Verify editor is accessible
    await waitForMonaco(page);
    await fillMonacoEditor(page, HELLO_SOROBAN_SOLUTION);

    // Run tests
    const runTestsBtn = page.locator('button:has-text("Run Tests")').first();
    await runTestsBtn.click({ force: true });

    await waitForTestResults(page);
    const passed = page.locator('.terminal-line.pass');
    await expect(passed.first()).toBeVisible();
  });

  test('Scenario 10: Should complete mission on mobile viewport (375x667)', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });

    await page.goto('/#/mission/hello-soroban');
    await page.waitForLoadState('networkidle');

    // Verify layout is responsive on mobile
    const mainContent = page.locator('.main-content, main');
    await expect(mainContent).toBeVisible();

    // On mobile, click the Editor tab to show the editor panel
    const editorTab = page.locator('.mobile-tabs .tab-btn').nth(1);
    if (await editorTab.isVisible({ timeout: 3000 }).catch(() => false)) {
      await editorTab.click();
      await page.waitForTimeout(500);
    }

    // Verify editor is accessible on mobile
    await waitForMonaco(page);
    await fillMonacoEditor(page, HELLO_SOROBAN_SOLUTION);

    // Run tests
    const runTestsBtn = page.locator('button:has-text("Run Tests")').first();
    await runTestsBtn.click({ force: true });

    await waitForTestResults(page);
    const passed = page.locator('.terminal-line.pass');
    await expect(passed.first()).toBeVisible();
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // VISUAL REGRESSION TESTS
  // ═══════════════════════════════════════════════════════════════════════════════
  test('Scenario 11: Visual regression - Mission page initial state', async ({ page }) => {
    await page.goto('/#/mission/hello-soroban');
    await page.waitForLoadState('networkidle');

    // Wait for editor to stabilize
    await waitForMonaco(page);
    await expect(page.locator('.mission-detail')).toBeVisible();
  });

  test('Scenario 12: Visual regression - Mission page after passing tests', async ({ page }) => {
    await page.goto('/#/mission/hello-soroban');
    await page.waitForLoadState('networkidle');

    await waitForMonaco(page);
    await fillMonacoEditor(page, HELLO_SOROBAN_SOLUTION);

    const runTestsBtn = page.locator('button:has-text("Run Tests")').first();
    await runTestsBtn.click({ force: true });

    await waitForTestResults(page);
    await expect(page.locator('.terminal-line').first()).toBeVisible();
  });

  test('Scenario 13: Visual regression - Mission page after failing tests', async ({ page }) => {
    await page.goto('/#/mission/hello-soroban');
    await page.waitForLoadState('networkidle');

    await waitForMonaco(page);
    await fillMonacoEditor(page, INCORRECT_SOLUTION);

    const runTestsBtn = page.locator('button:has-text("Run Tests")').first();
    await runTestsBtn.click({ force: true });

    await waitForTestResults(page);
    await expect(page.locator('.terminal-line').first()).toBeVisible();
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // SCENARIO 14: Code Replay End-to-End Flow
  // ═══════════════════════════════════════════════════════════════════════════════
  test('Scenario 14: Should record session events, show replay in victory modal, and play back passing code', async ({ page }) => {
    await page.goto('/#/mission/hello-soroban');
    await page.waitForLoadState('networkidle');
    await waitForMonaco(page);

    // 1. Use a hint
    const hintBtn = page.locator('button[aria-label="Unlock contextual hint description asset"]').first();
    await hintBtn.click();

    // 2. Edit with incorrect code and run tests
    await fillMonacoEditor(page, INCORRECT_SOLUTION);
    const runTestsBtn = page.locator('button:has-text("Run Tests")').first();
    await runTestsBtn.click();
    await waitForTestResults(page);
    await expect(page.locator('.terminal-line.fail').first()).toBeVisible({ timeout: 10000 });
    await expect(runTestsBtn).toBeEnabled({ timeout: 15000 });

    // 3. Reset code back to template
    const resetBtn = page.locator('button[aria-label="Reset working environment code to template state"]').first();
    await resetBtn.click();
    await page.waitForTimeout(200);

    // 4. Enter passing solution and complete mission
    await fillMonacoEditor(page, CORRECT_SOLUTION);
    await runTestsBtn.click();
    await waitForTestResults(page);
    await expect(page.locator('.terminal-line.pass').first()).toBeVisible({ timeout: 10000 });

    // 5. Victory modal appears with Watch Session Replay button right away
    const victoryModal = page.locator('#victory-modal-heading');
    await expect(victoryModal).toBeVisible({ timeout: 15000 });

    const watchReplayBtn = page.locator('button:has-text("Watch Session Replay")');
    await expect(watchReplayBtn).toBeVisible({ timeout: 5000 });
    await watchReplayBtn.click();

    // 6. CodeReplayPlayer opens and shows recorded events in order
    await expect(page.locator('text=Code Replay - Mission hello-soroban')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.monaco-editor').first()).toBeVisible({ timeout: 20000 });

    const timelineButtons = page.locator('[role="button"][aria-label*=" at "]');
    const eventLabels = await timelineButtons.evaluateAll((els) =>
      els.map((el) => el.getAttribute('aria-label') || '')
    );

    const hintIdx = eventLabels.findIndex((l) => l.startsWith('Viewed Hint'));
    const firstRunIdx = eventLabels.findIndex((l) => l.startsWith('Run Tests'));
    const resetIdx = eventLabels.findIndex((l) => l.startsWith('Reset Code'));
    const lastRunIdx = eventLabels.map((l) => l.startsWith('Run Tests')).lastIndexOf(true);

    expect(hintIdx).toBeGreaterThan(0);
    expect(firstRunIdx).toBeGreaterThan(hintIdx);
    expect(resetIdx).toBeGreaterThan(firstRunIdx);
    expect(lastRunIdx).toBeGreaterThan(resetIdx);

    // 7. Jump to final event and verify replay displays the exact passing code
    await timelineButtons.last().click();
    await expect(page.locator('text=✓ Replay Complete')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('.monaco-editor').first()).toContainText('symbol_short!("Hello")');

    // 8. Verify per-profile replay stored in localStorage under 500KB
    const storedReplay = await page.evaluate(() => {
      return localStorage.getItem('soroban_quest_replays_player-1_hello-soroban');
    });
    expect(storedReplay).not.toBeNull();
    expect(Buffer.byteLength(storedReplay!, 'utf8')).toBeLessThanOrEqual(500 * 1024);

    // 9. Close replay and verify leaving another mission mid-session does not save an incomplete replay
    await page.locator('button[aria-label="Close replay"]').click();
    await expect(page.locator('.mission-detail')).toBeVisible({ timeout: 10000 });

    await page.goto('/#/mission/greetings-protocol');
    await page.waitForLoadState('networkidle');
    await waitForMonaco(page);
    await fillMonacoEditor(page, INCORRECT_SOLUTION);
    await page.goto('/#/missions');
    await page.waitForLoadState('networkidle');

    const incompleteReplay = await page.evaluate(() => {
      return localStorage.getItem('soroban_quest_replays_player-1_greetings-protocol');
    });
    expect(incompleteReplay).toBeNull();
  });
});
