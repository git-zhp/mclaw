import { expect, test } from './fixtures/electron';

test.describe('ClawX desktop pet flows', () => {
  test('keeps bubble and pet speaking animation in sync before movement resumes', async ({ electronApp, page }) => {
    await page.waitForLoadState('domcontentloaded');
    await page.waitForFunction(() => Boolean(window.electron?.ipcRenderer));

    const petWindowPromise = electronApp.waitForEvent('window');
    await page.evaluate(async () => {
      await window.electron.ipcRenderer.invoke('pet:show');
    });

    const petPage = await petWindowPromise;
    await petPage.waitForLoadState('domcontentloaded');
    await expect(petPage.getByTestId('desktop-pet-page')).toBeVisible();
    await expect(petPage.getByTestId('desktop-pet-image')).toBeVisible();
    await expect(petPage.getByTestId('desktop-pet-page')).toHaveAttribute('data-state', 'idle');

    await petPage.evaluate(() => {
      window.dispatchEvent(new CustomEvent('pet:test-transition', { detail: 'random-resume' }));
    });
    await expect(petPage.getByTestId('desktop-pet-page')).toHaveAttribute('data-state', /walk-left|walk-right/);

    const xBeforeSpeech = await electronApp.evaluate(({ BrowserWindow }) => {
      const petWindow = BrowserWindow.getAllWindows()
        .find((win) => !win.isDestroyed() && win.isVisible() && win.getBounds().width === 128 && win.getBounds().height === 180);
      return petWindow?.getBounds().x ?? 0;
    });

    const bubbleWindowPromise = electronApp.waitForEvent('window');
    await petPage.evaluate(() => {
      window.dispatchEvent(new CustomEvent('pet:test-trigger-speech', {
        detail: {
          text: '同步测试中',
          type: 'info',
          typingSpeedMs: 20,
          holdDurationMs: 400,
        },
      }));
    });

    const bubblePage = await bubbleWindowPromise;
    await bubblePage.waitForLoadState('domcontentloaded');
    await expect(bubblePage.getByTestId('result-bubble-page')).toBeVisible();
    await expect(petPage.getByTestId('desktop-pet-page')).toHaveAttribute('data-state', 'speaking');
    await expect(petPage.getByTestId('desktop-pet-mouth')).toBeVisible();
    await expect(bubblePage.getByTestId('result-bubble-text')).toHaveText('同步测试中');

    await petPage.waitForTimeout(180);

    const xDuringSpeech = await electronApp.evaluate(({ BrowserWindow }) => {
      const petWindow = BrowserWindow.getAllWindows()
        .find((win) => !win.isDestroyed() && win.isVisible() && win.getBounds().width === 128 && win.getBounds().height === 180);
      return petWindow?.getBounds().x ?? 0;
    });

    expect(xDuringSpeech).toBe(xBeforeSpeech);

    const bounds = await electronApp.evaluate(({ BrowserWindow }) => {
      const windows = BrowserWindow.getAllWindows()
        .filter((win) => !win.isDestroyed() && win.isVisible())
        .map((win) => win.getBounds());

      const petWindow = windows.find((win) => win.width === 128 && win.height === 180);
      const bubbleWindow = windows.find((win) => win.width === 320 && win.height === 132);

      return { petWindow, bubbleWindow };
    });

    expect(bounds.petWindow).toBeTruthy();
    expect(bounds.bubbleWindow).toBeTruthy();
    expect((bounds.petWindow?.y ?? 0) + 52 - ((bounds.bubbleWindow?.y ?? 0) + (bounds.bubbleWindow?.height ?? 0))).toBeLessThanOrEqual(16);
  });
});
