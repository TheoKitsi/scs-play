import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { startStaticServer } from './lib/static-server.mjs';

const server = await startStaticServer({ root: '.', port: 0 });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem('scsQa', '1');
    if (!localStorage.getItem('scs_save:guest')) {
      localStorage.setItem('scs_save:guest', JSON.stringify({
        settings: { tutorialDone: true, music: false, sound: false, gameMode: 'klassik' },
        engagement: { quitPatterns: { midGameQuits: 2, totalGameStarts: 1 } },
      }));
    }
  });

  async function check(starts, pauseQuits) {
    const snapshot = await page.evaluate(async () => {
      const { default: app } = await import('/js/appState.js');
      return { counters: app.save.data.engagement.quitPatterns, rate: app.engagement.exportJSON().signals.quitRate };
    });
    assert.deepEqual(snapshot.counters, {
      totalGameStarts: starts, pauseToQuit: pauseQuits, midGameQuits: 2, earlyQuits: 0,
    });
    assert.equal(snapshot.rate, Math.min(1, Math.round(100 * (2 + pauseQuits) / starts) / 100));
  }
  // Drive the browser lifecycle input; the game's own listener must open the pause menu.
  async function switchAwayAndBack() {
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.locator('#pauseOverlay.active').waitFor();
    await page.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
  }
  const running = () => page.waitForFunction(() => __SCS_QA__.gameState().running && !__SCS_QA__.gameState().paused);

  await page.goto(`${server.baseUrl}/?view=arcade`);
  await page.locator('#btnGuest').click();
  await page.locator('#home.active').waitFor();
  await check(1, 0); // Keep the older counters even when their raw ratio exceeds 100%.

  // Use the classic clock for the cancellable countdown; sorting Blitz opens directly.
  await page.locator('.play-type-btn[data-play=classic]').click();
  await page.locator('#btnPlay').evaluate(button => { button.click(); button.click(); });
  await page.locator('#countdownOverlay.active').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#home.active').waitFor();
  await check(1, 0);

  const app = await page.evaluateHandle(async () => (await import('/js/appState.js')).default);
  await page.waitForFunction(state => !state.gameStarting, app);
  await page.locator('.play-type-btn[data-play=blitz]').click();
  await page.locator('#btnPlay').click();
  await running();
  for (let i = 0; i < 2; i++) {
    await switchAwayAndBack();
    await page.locator('#btnResume').click();
    await running();
    await check(2, 0);
  }
  await page.evaluate(() => __SCS_QA__.forceGameOver());
  await page.locator('#btnResContinueUse:visible').click();
  await running();
  await check(2, 0); // A reserve life continues the same round.
  await page.evaluate(() => __SCS_QA__.forceGameOver());
  await page.locator('#results.active #btnOneMore').click();
  await running();
  await check(3, 0);

  await switchAwayAndBack();
  await page.locator('#btnPauseRestart').click();
  await running();
  await check(4, 1);
  await switchAwayAndBack();
  await page.locator('#btnPauseQuit').evaluate(button => { button.click(); button.click(); });
  await page.locator('#home.active').waitFor();
  await check(4, 2);
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('scs_save:guest')).engagement.quitPatterns.pauseToQuit === 2);
  await page.reload();
  await page.locator('#home.active').waitFor();
  await check(4, 2);
  assert.deepEqual(errors, []);
  console.log('PASS: repeated app switches, cancelled countdown, continue, retry, restart and quit preserve per-round engagement across reload');
} finally {
  await browser.close();
  await server.close();
}
