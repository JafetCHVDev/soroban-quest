import { test, expect, type Page } from '@playwright/test';

async function openMission(page: Page, id: string): Promise<void> {
  await page.addInitScript(() => localStorage.setItem('sorobanQuest_onboarding_done', '1'));
  await page.goto(`/#/mission/${id}`);
  await expect(page.locator('.monaco-editor .view-lines').first()).toBeVisible({ timeout: 30000 });
}

const getCode = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const { __MONACO_EDITOR__: editor } = window as unknown as {
      __MONACO_EDITOR__: { getValue(): string };
    };
    return editor.getValue();
  });

/** Press the keys and report whether the browser default was blocked. */
async function isBlocked(page: Page, keys: string): Promise<boolean> {
  await page.evaluate(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (['Control', 'Shift'].includes(event.key)) return;
      window.removeEventListener('keydown', onKeyDown, true);
      (window as unknown as { blocked: boolean }).blocked = event.defaultPrevented;
      // Keep the browser from really reloading during the test.
      event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown, true);
  });
  await page.keyboard.press(keys);
  return page.evaluate(() => (window as unknown as { blocked: boolean }).blocked);
}

for (const focus of ['inside', 'outside'] as const) {
  test(`every mission shortcut works with the focus ${focus} the editor`, async ({ page }) => {
    await openMission(page, 'greetings-protocol');
    const template = await getCode(page);
    const setFocus = async (): Promise<void> => {
      if (focus === 'inside') await page.locator('.monaco-editor .view-lines').first().click();
      else await page.getByRole('button', { name: /Unlock contextual hint/ }).focus();
    };
    await setFocus();

    await page.keyboard.press('Control+Shift+S');
    await expect.poll(() => getCode(page)).not.toBe(template);
    const solution = await getCode(page);

    await page.keyboard.press('Control+Shift+E');
    await expect(page.getByText(/Hint 1/).first()).toBeVisible();

    const theme = await page.locator('html').getAttribute('data-theme');
    await page.keyboard.press('Control+Shift+H');
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', theme ?? '');

    await page.keyboard.press('Control+Shift+Slash');
    await expect(page.locator('.shortcuts-modal-content')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.shortcuts-modal-content')).toBeHidden();
    expect(await getCode(page)).toBe(solution);

    await page.keyboard.press('Control+Shift+R');
    await expect.poll(() => getCode(page)).toBe(template);

    // Runs the tests without also inserting Monaco's new line.
    await page.keyboard.press('Control+Enter');
    await expect(page.locator('.terminal-line.pass, .terminal-line.fail').first()).toBeVisible();
    expect(await getCode(page)).toBe(template);

    await page.keyboard.press('Control+1');
    await expect(page).toHaveURL(/#\/$/);
  });
}

test('P and N go to the previous and next mission', async ({ page }) => {
  await openMission(page, 'greetings-protocol');
  await page.keyboard.press('p');
  await expect(page).toHaveURL(/hello-soroban/);
  await page.keyboard.press('n');
  await expect(page).toHaveURL(/greetings-protocol/);
});

test('Ctrl + Shift + R is only taken over on the mission page', async ({ page }) => {
  await openMission(page, 'greetings-protocol');
  expect(await isBlocked(page, 'Control+Shift+R')).toBe(true);

  await page.goto('/#/profile');
  await expect(page.locator('.profile-name')).toBeVisible();
  expect(await isBlocked(page, 'Control+Shift+R')).toBe(false);
});
