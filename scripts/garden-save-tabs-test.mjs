import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { PRISM_SOLUTIONS } from './lib/prism-solutions.mjs';
import { startStaticServer } from './lib/static-server.mjs';

const server = await startStaticServer({ root: '.', port: 0 });
const profile = await chromium.launchPersistentContext('', {
  headless: true, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'de-DE',
  viewport: { width: 900, height: 900 },
});
const levels = page => page.evaluate(() => JSON.parse(localStorage.getItem('scs_save:guest')).prism.levels);
const ready = async page => {
  await page.locator('#pwArena canvas').waitFor();
  await page.locator('#pwArena .pw-loading').waitFor({ state: 'detached' });
};
async function shoot(page, { x, y }) {
  const canvas = page.locator('#pwArena canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  await page.mouse.click(box.x + x / 420 * box.width, box.y + y / 560 * box.height);
  await page.locator('#pwFire').click();
  await page.waitForFunction(() => document.querySelector('#pwDialog.active') || !document.querySelector('#pwFire')?.disabled);
}
async function quota(page, active) {
  await page.evaluate(active => {
    if (active) {
      const original = Storage.prototype.setItem;
      window.restoreSaveWrites = () => { Storage.prototype.setItem = original; };
      Storage.prototype.setItem = function(key, value) {
        if (key === 'scs_save:guest') throw new DOMException('Test quota reached', 'QuotaExceededError');
        return original.call(this, key, value);
      };
    } else window.restoreSaveWrites();
  }, active);
}

try {
  const errors = [];
  await profile.exposeBinding('reportSaveTestRejection', (_, reason) => errors.push(reason));
  await profile.addInitScript(() => {
    addEventListener('unhandledrejection', event => window.reportSaveTestRejection(
      `${document.querySelector('.screen.active')?.id}: ${event.reason?.stack || event.reason}`));
  });
  const [a, b] = await Promise.all([profile.newPage(), profile.newPage()]);
  for (const page of [a, b]) page.on('pageerror', error => errors.push(error.message));
  const garden = `${server.baseUrl}/?view=garden`;
  await a.goto(garden);
  await ready(a);
  await b.goto(garden);
  await ready(b);

  // Both players opened the same unsolved puzzle. A finishes in two shots;
  // B genuinely takes three and must never lower A's stars or pulse record.
  const miss = { x: 30, y: 450 };
  await shoot(a, miss);
  await shoot(b, miss);
  await shoot(b, miss);
  // Hold the real origin lock until BOTH independently played wins are
  // waiting to persist. Queue the stronger record first on purpose.
  await a.evaluate(() => new Promise(ready => {
    navigator.locks.request('scs-local-save', () => new Promise(release => {
      window.releaseGardenLock = release;
      ready();
    }));
  }));
  await shoot(a, PRISM_SOLUTIONS[0][0]);
  await a.locator('#pwNext:disabled').waitFor();
  await shoot(b, PRISM_SOLUTIONS[0][0]);
  await b.locator('#pwNext:disabled').waitFor();
  const pending = await a.evaluate(async () => {
    const { pending } = await navigator.locks.query();
    window.releaseGardenLock();
    return pending.filter(lock => lock.name === 'scs-local-save').length;
  });
  assert.equal(pending, 2, 'Both earned star transactions must contend for the same lock');
  await a.locator('#pwNext:enabled').waitFor();
  const first = await levels(a);
  assert.deepEqual(first['first-light'], { stars: 2, bestShots: 2 });
  await b.locator('#pwRetrySave').waitFor();
  assert.ok(await b.locator('#pwNext').isDisabled());
  assert.deepEqual(await levels(b), first);
  const conflictToast = b.locator('#toastContainer .achievement-toast').filter({ hasText: 'Ein anderer Tab' });
  await conflictToast.waitFor();
  assert.ok(await conflictToast.evaluate(el => el.classList.contains('reduced')));
  await conflictToast.waitFor({ state: 'detached', timeout: 12000 });
  await b.locator('#pwRetrySave').click();
  await b.locator('#pwNext:enabled').waitFor({ timeout: 5000 });
  assert.deepEqual(await levels(b), first);
  assert.match(await b.locator('#pwDialogMessage').innerText(), /2.*Sterne/);

  // Load the earned progress through the collection in fresh documents and
  // actually play two different levels. The first tab's quota retry now races
  // a successful first completion on the other tab.
  for (const [page, index] of [[a, 0], [b, 1]]) {
    await page.goto(`${server.baseUrl}/?view=collection`);
    assert.match(await page.locator('.hub-record').innerText(), /2 \/ \d+ Sterne/);
    await page.locator('#hub [data-action=worlds]').click();
    await page.locator(`[data-pw-level="${index}"]`).click();
    await ready(page);
  }
  await quota(a, true);
  await shoot(a, PRISM_SOLUTIONS[0][0]);
  await a.locator('#pwRetrySave').waitFor();
  assert.ok(await a.locator('#pwNext').isDisabled());
  assert.deepEqual(await levels(a), first);
  await shoot(b, PRISM_SOLUTIONS[1][0]);
  await b.locator('#pwNext:enabled').waitFor();
  await quota(a, false);
  await a.locator('#pwRetrySave').click();
  await a.locator('#pwNext:enabled').waitFor({ timeout: 5000 });
  const expected = { stars: 3, bestShots: 1 };
  assert.deepEqual(await levels(a), { 'first-light': expected, resonance: expected });
  assert.deepEqual(await a.evaluate(() => JSON.parse(localStorage.getItem('scs_save:guest')).prism.blooms), ['resonance']);
  for (const page of [a, b]) {
    await page.reload();
    assert.match(await page.locator('.hub-record').innerText(), /6 \/ \d+ Sterne/);
    await quota(page, true);
    await page.locator('#hub [data-action=settings]').click();
    await page.locator('#toggleMotion').click();
    await page.locator('#settingsSaveNotice').waitFor();
    const motionChoice = await page.locator('#toggleMotion').isChecked();
    await quota(page, false);
    await page.locator('#btnSettingsRetrySave').click();
    await page.locator('#settingsSaveNotice').waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('scs_save:guest')).settings.reducedMotion), motionChoice);
    await quota(page, true);
    await page.locator('#settings .btn-back-bottom').click();
    await page.locator('#hub [data-action=worlds]').click();
    await page.locator('[data-pw-level="1"]').click();
    await ready(page);
    await page.locator('#pwMenu').click();
    await page.locator('#hub.active').waitFor();
    await page.locator('#hub [data-action=play]').click();
    await page.locator('#hub [data-action=catalog]').click();
    await page.locator('#modePicker .mode-choice:not(.mode-choice--locked):not([aria-pressed=true])').first().click();
    await page.locator('#catalogHub').click();
    await page.locator('#hub.active').waitFor();
    await quota(page, false);
  }
  assert.deepEqual(errors, [], 'Rejected writes must not escape screen handlers');
  console.log('Garden: two played tabs, star conflicts, explicit retries, quota, collection and reload passed.');
} finally {
  await profile.close();
  await server.close();
}
