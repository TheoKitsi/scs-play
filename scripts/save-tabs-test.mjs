import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { startStaticServer } from './lib/static-server.mjs';

const server = await startStaticServer({ root: '.', port: 0 });
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('scs_save:guest')));
const setSetting = (page, key, value) => page.evaluate(async ([key, value]) => {
  const { default: app } = await import('/js/appState.js');
  await app.save.setSetting(key, value);
}, [key, value]);

async function exerciseQuotaMigration(a, b) {
  const legacy = await a.evaluate(() => {
    const raw = JSON.stringify({ fire: 31, pb_indie: 900, archived: { untouched: [3, 5] } });
    localStorage.setItem('scs_save', raw);
    // Exhaust this profile's actual quota, down to the last character.
    let filler = '';
    for (let size = 1024 * 1024; size >= 1; size /= 2) {
      const block = 'x'.repeat(size);
      for (;;) {
        try { localStorage.setItem('quota-fixture', filler + block); }
        catch (error) { if (error.name !== 'QuotaExceededError') throw error; break; }
        filler += block;
      }
    }
    return raw;
  });
  const load = page => page.evaluate(async () => {
    const { SaveService } = await import('/js/save.js');
    window.quotaSave = new SaveService({ isGuest: true });
    await quotaSave.load();
    return quotaSave.getFireBalance();
  });
  assert.deepEqual(await Promise.all([load(a), load(b)]), [31, 31],
    'Both tabs must display the original balance even when migration cannot copy it');
  const reward = page => page.evaluate(() => quotaSave.withBatch(() => quotaSave.addFire(2)));
  await assert.rejects(reward(a), /QuotaExceededError/);
  assert.equal(await a.evaluate(() => quotaSave.getFireBalance()), 31);
  assert.equal(await stored(a), null);
  assert.equal(await a.evaluate(() => localStorage.getItem('scs_save')), legacy);

  await a.evaluate(() => localStorage.removeItem('quota-fixture'));
  // A different writer can replace the legacy record before copy is retried.
  const replacement = JSON.stringify({ ...JSON.parse(legacy), fire: 41 });
  await b.evaluate(raw => localStorage.setItem('scs_save', raw), replacement);
  await assert.rejects(a.evaluate(() => quotaSave.save()), /another tab/);
  assert.equal(await stored(a), null);
  assert.equal(await a.evaluate(() => localStorage.getItem('scs_save')), replacement);
  await b.evaluate(raw => localStorage.setItem('scs_save', raw), legacy);

  await reward(a); // Explicit retry in the same tab, without reloading.
  assert.equal((await stored(a)).fire, 33);
  assert.equal(await a.evaluate(() => localStorage.getItem('scs_save')), null);
  await assert.rejects(reward(b), /another tab/);
  await b.evaluate(() => quotaSave.setSetting('music', false));
  const saved = await stored(b);
  assert.equal(saved.fire, 33);
  assert.equal(saved.settings.music, false);
  assert.equal(saved.pb_beginner, 900);
  assert.deepEqual(saved.archived, { untouched: [3, 5] });
  assert.equal(await load(a), 33);
}

async function exercise(useFallback) {
  const profile = await chromium.launchPersistentContext('', {
    headless: true, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'de-DE',
  });
  try {
    if (useFallback) await profile.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }));
    const [a, b] = await Promise.all([profile.newPage(), profile.newPage()]);
    const errors = [];
    for (const page of [a, b]) page.on('pageerror', error => errors.push(error.message));
    await Promise.all([a, b].map(page => page.goto(`${server.baseUrl}/privacy-policy.html`)));
    await exerciseQuotaMigration(a, b);
    await a.evaluate(() => {
      localStorage.removeItem('scs_save:guest');
      localStorage.setItem('scs_guest', JSON.stringify({ id: 'guest-test', name: 'Gast' }));
      localStorage.setItem('scs_save', JSON.stringify({
        fire: 11, pb_indie: 900, avatar: { icon: 'star', colorIndex: 1 },
        lastLoginDate: new Date().toISOString().slice(0, 10),
        hintsShown: { hint_carousel: true, hint_playflow: true },
        archived: { untouched: [3, 5], obsolete: true },
      }));
    });
    const arcade = `${server.baseUrl}/?view=arcade`;
    await a.goto(arcade);
    await a.locator('#home.active').waitFor();
    await a.evaluate(async () => (await import('/js/appState.js')).default.save.save());
    await b.goto(arcade);
    await b.locator('#home.active').waitFor();

    // Both handlers already saw an unused spin. Hold the real browser lock so
    // both actual wheel commits are waiting before allowing either to write.
    if (!useFallback) await a.evaluate(async () => {
      await new Promise(ready => {
        navigator.locks.request('scs-local-save', () => new Promise(release => {
          window.releaseSaveLock = release;
          ready();
        }));
      });
    });
    for (const page of [a, b]) {
      await page.locator('#btnWheel').click();
      await page.evaluate(() => { Math.random = () => 0.45; }); // +3 fire segment
    }
    await Promise.all([a, b].map(page => page.locator('#btnWheelSpin').click()));
    if (!useFallback) {
      await a.evaluate(async () => {
        const deadline = performance.now() + 5000;
        while (performance.now() < deadline) {
          const { pending } = await navigator.locks.query();
          if (pending.filter(lock => lock.name === 'scs-local-save').length === 2) {
            window.releaseSaveLock();
            return;
          }
          await new Promise(resolve => setTimeout(resolve, 10));
        }
        throw new Error('Both wheel commits must be queued on the lock');
      });
    }
    for (const page of [a, b]) {
      await page.waitForFunction(() => !document.querySelector('#wheelResultCard').hidden ||
        document.querySelector('#wheelStatusNote').textContent.includes('neu laden'));
    }
    const winners = await Promise.all([a, b].map(page => page.locator('#wheelResultCard').isVisible()));
    assert.equal(winners.filter(Boolean).length, 1, 'Only the committed spin may show a reward');
    const [winner, stale] = winners[0] ? [a, b] : [b, a];
    assert.ok(await stale.locator('#btnWheelSpin').isDisabled());
    assert.match(await stale.locator('#wheelStatusNote').textContent(), /Kein weiterer Gewinn/);
    const spin = await stored(winner);
    assert.equal(spin.fire, 14);
    assert.equal(spin.wheelSpinsToday, 1);
    assert.ok(spin.lastWheelSpin);
    await winner.evaluate(async () => {
      const { save } = (await import('/js/appState.js')).default;
      await save.withBatch(() => {
        delete save.data.archived.obsolete;
        save.data.newChapter = { completed: ['first'] };
      });
    });

    // Exercise both original stale writers: sound first in one profile, the
    // actual background-session handler first in the other.
    if (!useFallback) {
      await setSetting(stale, 'sound', false);
      assert.equal((await stored(stale)).fire, spin.fire);
    }
    await stale.bringToFront();
    const start = await stale.evaluate(async () => (await import('/js/appState.js')).default.engagement._sessionStartPerf);
    await stale.waitForFunction(start => performance.now() - start > 2100, start);
    await stale.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide')));
    await stale.waitForFunction(() => JSON.parse(localStorage.getItem('scs_save:guest')).engagement.sessions.length > 0);
    await Promise.all([setSetting(winner, 'music', false), setSetting(stale, 'haptics', false)]);
    if (useFallback) await setSetting(stale, 'sound', false);
    const saved = await stored(stale);
    assert.equal(saved.settings.music, false);
    assert.equal(saved.settings.haptics, false);
    assert.equal(saved.settings.sound, false);
    assert.equal(saved.fire, spin.fire);
    assert.equal(saved.wheelSpinsToday, 1);
    assert.equal(saved.lastWheelSpin, spin.lastWheelSpin);
    assert.equal(saved.pb_beginner, 900);
    assert.deepEqual(saved.archived, { untouched: [3, 5] });
    assert.deepEqual(saved.newChapter, { completed: ['first'] });
    await stale.reload();
    await stale.locator('#home.active').waitFor();
    await stale.locator('#btnWheel').click();
    assert.ok(await stale.locator('#btnWheelSpin').isDisabled(), 'Reload may not resurrect the spin');
    assert.deepEqual(errors, []);
  } finally { await profile.close(); }
}

try {
  await exercise(false);
  await exercise(true);
  console.log('Quota migration and concurrent two-page saves passed with Web Locks and the IndexedDB fallback.');
} finally { await server.close(); }
