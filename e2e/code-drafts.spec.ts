import { test, expect, type Page } from '@playwright/test';

type EditorWindow = Window & {
  __MONACO_EDITOR__: { getValue(): string; setValue(code: string): void };
};

const CODE = '// my unfinished work';

async function waitForEditor(page: Page): Promise<void> {
  await expect(page.locator('.monaco-editor .view-lines').first()).toBeVisible({ timeout: 30000 });
}

// Monaco may switch to Windows line endings, which is not a change of code.
const getCode = async (page: Page): Promise<string> => {
  const code = await page.evaluate(() =>
    (window as unknown as EditorWindow).__MONACO_EDITOR__.getValue(),
  );
  return code.replace(/\r\n/g, '\n');
};

const setCode = (page: Page, code: string): Promise<void> =>
  page.evaluate((c) => (window as unknown as EditorWindow).__MONACO_EDITOR__.setValue(c), code);

test('code survives a language change and a reload, and reset removes it', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('sorobanQuest_onboarding_done', '1'));
  await page.goto('/#/mission/hello-soroban');
  await waitForEditor(page);
  const template = await getCode(page);
  await setCode(page, CODE);
  await page.getByRole('button', { name: /Unlock contextual hint/ }).click();
  await expect(page.getByText('Hint 1:')).toBeVisible();

  // Spanish missions are downloaded now, with the mission page open.
  await page.getByRole('button', { name: 'Select language' }).click();
  await page.getByRole('option', { name: /Español/ }).press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: /El Despertar/ })).toBeVisible();
  await expect(page.getByText('Pista 1:')).toBeVisible();
  expect(await getCode(page)).toBe(CODE);

  await page.reload();
  await waitForEditor(page);
  await expect(page.getByText('Se restauró tu código guardado')).toBeVisible();
  expect(await getCode(page)).toBe(CODE);

  await page.getByRole('button', { name: /Reset working environment/ }).click();
  await expect.poll(() => getCode(page)).toBe(template);
  await page.reload();
  await waitForEditor(page);
  expect(await getCode(page)).toBe(template);
});
