/** Compiled round lifecycle. Natural timeout/continuation and normal inputs;
 * explicit early-end fixtures are used only for cancellation/empty/reduced UI. */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';
import { startStaticServer } from './lib/static-server.mjs';

const server = process.env.SCS_BASE ? null : await startStaticServer({ root: 'docs', port: 0 });
const base = process.env.SCS_BASE || server.baseUrl;
const engines = { chromium, firefox, webkit };
const out = process.env.SCS_REVIEW_OUT ? resolve(process.env.SCS_REVIEW_OUT, 'round-finale') : '';
if (out) mkdirSync(out, { recursive: true });

async function enter(context) {
  await context.addInitScript(() => {
    localStorage.setItem('scsQa', '1');
    globalThis.__finaleErrors = [];
    addEventListener('error', event => { if (event.message) __finaleErrors.push(event.message); });
    addEventListener('unhandledrejection', event => __finaleErrors.push(String(event.reason?.stack || event.reason)));
  });
  const page = await context.newPage();
  await page.goto(`${base}?view=arcade`, { waitUntil: 'networkidle' });
  await page.locator('#btnGuest').click();
  await page.locator('#home.active').waitFor();
  await page.waitForTimeout(1000);
  for (let n = 0; n < 3; n++) {
    const hint = page.locator('.onboarding-overlay.active .onboarding-btn-ok');
    if (!await hint.isVisible()) break;
    await hint.click(); await page.waitForTimeout(450);
  }
  await page.evaluate(() => {
    globalThis.__finaleTrace = { cues: [], resultVisits: 0 };
    let phase = '';
    new MutationObserver(() => {
      const current = document.querySelector('#game').dataset.roundPhase || '';
      if (current && current !== phase) __finaleTrace.cues.push({ phase: current, active: document.querySelector('.screen.active')?.id,
        running: __SCS_QA__.gameState().running, score: __SCS_QA__.gameState().score,
        label: document.querySelector('#roundCueLabel').textContent,
        rects: [...document.querySelectorAll('#game .corner-shape')].filter(el => el.offsetParent).map(el => { const r = el.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }) });
      phase = current;
    }).observe(document.querySelector('#game'), { subtree: true, attributes: true, attributeFilter: ['data-round-phase', 'hidden'] });
    addEventListener('scs:screenchange', ({ detail }) => { if (detail.id === 'results') __finaleTrace.resultVisits++; });
  });
  return page;
}

async function start(page, fixtureMode = null) {
  if (fixtureMode) {
    // Explicit renderer/lifecycle fixture, not an earned mode unlock. The QA
    // selection hook does not repaint the real home's locked-mode carousel.
    await page.evaluate(mode => { __SCS_QA__.setGameSelection(mode); document.querySelector('#btnPlay').click(); }, fixtureMode);
  } else await page.locator('#btnPlay').click();
  await page.waitForFunction(() => {
    document.querySelector('#tutorial.active #btnTutorialSkip')?.click();
    document.querySelector('#modeInstructionOverlay.active #btnStartAfterInstruction')?.click();
    return __SCS_QA__.gameState()?.stimulusId != null;
  }, null, { timeout: 15000 });
}

async function answers(page, count) {
  let last = null;
  for (let n = 0; n < count; n++) {
    await page.waitForFunction(id => {
      const state = __SCS_QA__.gameState();
      return state.running && state.stimulusId != null && state.stimulusId !== id;
    }, last);
    const state = await page.evaluate(() => __SCS_QA__.gameState());
    last = state.stimulusId;
    await page.waitForTimeout(180);
    await page.locator(`#game .corner-shape[data-dir="${state.direction}"]`).click();
  }
}

async function noErrors(page) { assert.deepEqual(await page.evaluate(() => __finaleErrors), []); }

async function checkSortReplay(browser) {
  const context = await browser.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true,
    locale: 'de-DE', serviceWorkers: 'block', reducedMotion: 'reduce' });
  try {
    await context.addInitScript(() => {
      localStorage.setItem('scsQa', '1');
      // A pre-scoped save: only its Blitz entry belongs to the Shapes record.
      localStorage.setItem('scs_save:guest', JSON.stringify({
        pb_beginner: 8000, scores_beginner: [
          { mode: 'beginner', playType: 'classic', score: 8000 },
          { mode: 'beginner', playType: 'blitz', score: 4000 },
        ],
      }));
    });
    const page = await context.newPage();
    await page.clock.install();
    await page.goto(`${base}?view=play`);
    for (const mode of ['klassik', 'beginner', 'mix']) {
      await page.locator(`#hub.active [data-action="${mode}"]`).tap();
      await answers(page, 2);
      let missed;
      if (mode !== 'beginner') {
        await page.waitForFunction(() => __SCS_QA__.gameState().stimulusId === 3 && __SCS_QA__.gameState().stimulusAge > 150);
        const dir = await page.evaluate(() => __SCS_QA__.gameState().direction);
        const correct = page.locator(`#game .corner-shape[data-dir="${dir}"]`);
        const wrong = page.locator(`#game .corner-shape:visible:not([data-dir="${dir}"])`).first();
        missed = {prompt: await page.locator('#centerPlatform').getAttribute('aria-label'),
          right: await correct.getAttribute('aria-label'), wrong: await wrong.getAttribute('aria-label')};
        await wrong.tap();
      }
      const secondsLeft = await page.evaluate(() => __SCS_QA__.gameState().timer);
      await page.clock.fastForward((secondsLeft + 1) * 1000);
      const result = page.locator('#results.active[data-sort-result]');
      await result.waitFor();
      const facts = result.locator('.sort-result-facts');
      assert.deepEqual(await facts.locator('dt').allTextContents(), ['Richtig', 'Beste Serie', 'Bestwert']);
      const score = Number(await result.locator('#resScore').getAttribute('data-final-score'));
      const record = mode === 'beginner' ? Math.max(4000, score) : score;
      assert.deepEqual(await facts.locator('dd').allTextContents(), ['2', '2', record.toLocaleString('de')]);
      const replay = result.getByRole('button', { name: 'Nochmal', exact: true });
      const metricsBox = await facts.boundingBox(), actionBox = await replay.boundingBox();
      assert.ok(metricsBox.y >= 0 && metricsBox.y + metricsBox.height <= actionBox.y);
      assert.ok(actionBox.height >= 44 && actionBox.y + actionBox.height <= page.viewportSize().height);
      const before = await page.evaluate(() => __SCS_QA__.progressionState());
      const card = result.locator('#sortRetry');
      assert.equal(await card.isVisible(), !!missed);
      if (missed) {
        await card.locator('summary').tap();
        assert.equal(await card.locator('#sortRetryPrompt').innerText(), missed.prompt);
        await card.getByRole('button', {name:missed.wrong, exact:true}).tap();
        assert.match(await card.getByRole('status').innerText(), /anderes Ziel/);
        const solution = card.getByRole('button', {name:missed.right, exact:true});
        await solution.focus();
        await solution.press('Enter');
        assert.match(await card.getByRole('status').innerText(), /Richtig!/);
        assert.equal(await card.locator('button[aria-disabled=true]').count(), 4);
        assert.equal(Number(await result.locator('#resScore').getAttribute('data-final-score')), score);
        assert.deepEqual(await page.evaluate(() => __SCS_QA__.progressionState()), before);
      }
      await replay.tap();
      await page.waitForFunction(mode => {
        const game = __SCS_QA__.gameState();
        return game.running && game.mode === mode && game.playType === 'blitz' && game.stimulusId != null;
      }, mode);
      const after = await page.evaluate(() => __SCS_QA__.progressionState());
      assert.equal(after.lives, before.lives);
      assert.equal(after.fire, before.fire);
      await page.locator('#btnPause').tap();
      await page.locator('#btnPauseQuit').tap();
    }
    console.log('PASS: all three sorting Blitz results show hits, best streak and scoped record; one tap replays the mode without spending a life or fire');
  } finally { await context.close(); }
}

async function checkHubStorage(browser, engine) {
  const context = await browser.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true,
    locale: 'de-DE', serviceWorkers: 'block', reducedMotion: 'reduce' });
  try {
    await context.addInitScript(() => {
      localStorage.setItem('scsQa', '1');
      window.__finaleErrors = [];
      window.addEventListener('error', e => __finaleErrors.push(e.message));
      window.addEventListener('unhandledrejection', e => __finaleErrors.push(String(e.reason)));
    });
    const page = await context.newPage();
    await page.goto(`${base}?view=play`);
    const pick = page.locator('#hub.active [data-action=mathe]');
    await pick.tap();
    await answers(page, 11);
    const readSave = () => page.evaluate(() => JSON.parse(localStorage.getItem('scs_save:guest')));
    const before = await readSave();
    // Exhaust only this fresh browser context's real localStorage quota.
    await page.evaluate(() => {
      let payload = '';
      for (let size = 1024 * 1024; size >= 1; size = Math.floor(size / 2)) {
        const block = 'x'.repeat(size);
        for (;;) {
          try { localStorage.setItem('quota-fixture', payload + block); }
          catch (error) { if (error.name !== 'QuotaExceededError') throw error; break; }
          payload += block;
        }
      }
    });
    const failed = page.locator('#results.active[data-result-state=unsaved]');
    const retry = failed.locator('#btnRetryRoundSave');
    await failed.waitFor({ timeout: 65000 });
    assert.ok(await retry.isEnabled());
    assert.equal(await page.locator('#game.active').count(), 0);
    assert.match(await failed.innerText(), /Runde nicht gespeichert/);
    assert.equal(await page.locator('#resXPSection').isVisible(), false);
    assert.equal(await page.locator('#resMilestone').isVisible(), false);
    const points = Number(await page.locator('#resScore').getAttribute('data-final-score'));
    assert.ok(points > 0);
    assert.deepEqual(await readSave(), before);
    if (out) await page.screenshot({ path: resolve(out, `${engine}-quota-unsaved.png`) });

    // A denied read on retry must also leave a usable result and no receipt.
    await page.evaluate(() => {
      window.allowReads = Storage.prototype.getItem;
      window.deniedReads = 0;
      Storage.prototype.getItem = function(key) {
        if (key === 'scs_save:guest') {
          window.deniedReads++;
          throw new DOMException('Access denied', 'SecurityError');
        }
        return window.allowReads.call(this, key);
      };
    });
    await retry.tap();
    await page.waitForFunction(() => window.deniedReads > 0 && !document.querySelector('#btnRetryRoundSave').disabled);
    assert.equal(await page.locator('#btnHome').isEnabled(), true);
    await page.evaluate(() => { Storage.prototype.getItem = window.allowReads; localStorage.removeItem('quota-fixture'); });
    assert.deepEqual(await readSave(), before);
    await retry.evaluate(button => { button.click(); button.click(); });
    await page.locator('#results.active:not([data-result-state=unsaved]) #btnOneMore').waitFor();
    assert.match(await page.locator('#resSaveStatus').innerText(), /Runde gespeichert/);
    const after = await readSave();
    const receipt = after.progression.recentRounds.at(-1);
    assert.equal(after.progression.recentRounds.length, before.progression.recentRounds.length + 1);
    assert.equal(after.gamesPlayed, before.gamesPlayed + 1);
    assert.equal(after.scores_mathe.length, (before.scores_mathe?.length || 0) + 1);
    assert.equal(after.scores_mathe[0].score, points);
    assert.equal(after.modeMastery.mathe.totalGames, (before.modeMastery?.mathe?.totalGames || 0) + 1);
    assert.equal(after.progression.qualifiedRounds, before.progression.qualifiedRounds + 1);
    assert.equal(after.dailyQuests.quests[0].progress, 1);
    assert.ok(receipt.result.xpEarned > 0 && receipt.result.fireEarned > 0);
    assert.equal(after.totalXP - before.totalXP, receipt.result.xpEarned);
    assert.equal(after.fire - before.fire, receipt.result.fireEarned);
    await page.locator('#btnHome').tap();
    await pick.tap();
    await answers(page, 1);
    // Browser policy can deny access to the storage object itself, including
    // reads. Keep it denied until the player has actually returned to the hub.
    await page.evaluate(() => {
      window.restoreStorage = Object.getOwnPropertyDescriptor(window, 'localStorage');
      Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('Denied', 'SecurityError'); } });
      __SCS_QA__.forceGameOver();
    });
    await failed.waitFor();
    await page.locator('#btnHome').tap();
    await pick.waitFor();
    await page.evaluate(() => Object.defineProperty(window, 'localStorage', window.restoreStorage));
    assert.equal((await readSave()).gamesPlayed, after.gamesPlayed);
    await noErrors(page);
    console.log(`PASS ${engine}: real full quota at Hub Blitz timeout, denied retry, double-click saves ${points} points, ${receipt.result.xpEarned} XP and ${receipt.result.fireEarned} fire once; unsaved exit on denied writes`);
  } finally { await context.close(); }
}

try {
  for (const engine of (process.env.SCS_BROWSERS || 'chromium').split(',')) {
    assert.ok(engines[engine]);
    const browser = await engines[engine].launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true,
      ...(engine === 'firefox' ? {} : { isMobile: true }), locale: 'de-DE', serviceWorkers: 'block' });
    try {
      const page = await enter(context);
      await start(page);
      const rects = await page.locator('#game .corner-shape').evaluateAll(els => els.filter(el => el.offsetParent).map(el => {
        const r = el.getBoundingClientRect(); return [r.x, r.y, r.width, r.height];
      }));
      await answers(page, 12);
      await page.locator('#results.active[data-result-state="continue"]').waitFor({ timeout: 65000 });
      const preview = await page.evaluate(() => ({ state: __SCS_QA__.gameState(), trace: __finaleTrace,
        display: document.querySelector('#resScore').dataset.finalScore,
        inert: document.querySelector('#resPhase3').inert,
        balance: __SCS_QA__.progressionState().lives }));
      assert.equal(preview.trace.cues.length, 1);
      assert.equal(preview.trace.cues[0].active, 'game', 'Finale must start before navigation');
      assert.equal(preview.trace.cues[0].running, false, 'No scoring grace during presentation');
      assert.equal(preview.trace.cues[0].label, 'Zeit abgelaufen');
      assert.deepEqual(preview.trace.cues[0].rects, rects, 'Ending never transforms the target buttons');
      assert.equal(Number(preview.display), preview.state.score, 'Continue shows the raw score, not already-awarded bonuses');
      assert.equal(await page.locator('.sort-result-facts').count(), 0, 'No final record on a provisional card');
      assert.equal(preview.inert, false);
      assert.equal(await page.locator('#btnResContinueUse').isVisible(), true, 'No animation gate on decisions');
      if (out) await page.screenshot({ path: resolve(out, `${engine}-continue.png`) });
      await page.locator('#btnResContinueNo').click();
      await page.waitForFunction(() => document.querySelector('#results').dataset.resultState !== 'continue');
      assert.equal(await page.evaluate(() => __finaleTrace.resultVisits), 1, 'Decline updates the same result card');
      assert.equal(await page.evaluate(() => __finaleTrace.cues.length), 1, 'Decline does not play a second ending');
      assert.equal(await page.locator('#btnOneMore').isVisible(), true);
      assert.ok(await page.locator('#results .sort-result-facts').isVisible(), 'Declining settles the same Blitz result as direct timeout');
      assert.equal(await page.locator('.game-over-flash,.game-over-text').count(), 0);
      await page.waitForTimeout(450);
      const reference = await page.evaluate(() => JSON.parse(localStorage.getItem('scs_save:guest')).modeMastery.klassik.bestRuns);
      assert.ok(reference['v1:blitz:30'], 'A naturally completed, unextended run is saved as a scoped reference');
      if (out) await page.screenshot({ path: resolve(out, `${engine}-complete.png`) });

      // Use the existing practice engine, not a secretly modified scoring round.
      await page.locator('#resDetails > summary').click();
      const earned = await page.evaluate(() => __SCS_QA__.progressionState());
      await page.locator('#btnPracticeResult').click();
      await page.waitForFunction(() => __SCS_QA__.gameState()?.practice && __SCS_QA__.gameState()?.stimulusId != null, null, { timeout: 15000 });
      assert.equal(await page.locator('#practiceLabel').isVisible(), true);
      assert.equal(await page.locator('#btnStopPractice').isVisible(), true);
      const heldItem = await page.evaluate(() => __SCS_QA__.gameState().stimulusId);
      await page.waitForTimeout(1700);
      assert.equal(await page.evaluate(() => __SCS_QA__.gameState().stimulusId), heldItem, 'Practice waits for an answer instead of replacing the task');
      await answers(page, 2);
      await page.locator('#btnStopPractice').click();
      await page.locator('#home.active').waitFor();
      const afterPractice = await page.evaluate(() => __SCS_QA__.progressionState());
      assert.equal(afterPractice.xp, earned.xp);
      assert.equal(afterPractice.progression.qualifiedRounds, earned.progression.qualifiedRounds);
      assert.equal(afterPractice.lives, earned.lives);

      await page.locator('#btnSettings').click();
      await page.locator('#toggleBestRun').check();
      await page.locator('#settings .btn-back-bottom').click();
      await start(page);
      await page.locator('#bestRunComparison').waitFor({ state: 'visible' });
      assert.match(await page.locator('#bestRunComparison').textContent(), /Bestlauf/);
      assert.equal(await page.locator('#pbProximity').evaluate(el => el.classList.contains('visible')), false, 'Only one comparison system is shown');
      const comparisonGeometry = await page.locator('#bestRunComparison').evaluate(el => {
        const a = el.getBoundingClientRect();
        return [...document.querySelectorAll('#game .corner-shape,#centerPlatform')].filter(target => target.offsetParent).every(target => {
          const b = target.getBoundingClientRect();
          return a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom;
        });
      });
      assert.equal(comparisonGeometry, true, 'Comparison stays outside all answer areas');
      if (out) await page.screenshot({ path: resolve(out, `${engine}-comparison.png`) });
      await answers(page, 3);
      await page.locator('#results.active[data-result-state="continue"]').waitFor({ timeout: 65000 });
      const lives = await page.evaluate(() => __SCS_QA__.progressionState().lives);
      await page.evaluate(() => {
        window.allowWrites = Storage.prototype.setItem;
        Storage.prototype.setItem = function(key, value) {
          if (key === 'scs_save:guest') throw new DOMException('Denied', 'SecurityError');
          return window.allowWrites.call(this, key, value);
        };
      });
      await page.locator('#btnResContinueUse').click();
      await page.waitForFunction(() => document.querySelector('#resSummary').textContent.includes('nicht eingelöst'));
      assert.equal(await page.evaluate(() => __SCS_QA__.progressionState().lives), lives);
      await page.evaluate(() => { Storage.prototype.setItem = window.allowWrites; });
      await page.evaluate(() => { document.querySelector('#btnResContinueUse').click(); document.querySelector('#btnResContinueUse').click(); });
      await page.waitForFunction(() => __SCS_QA__.gameState().continued && __SCS_QA__.gameState().running, null, { timeout: 10000 });
      assert.equal(await page.evaluate(() => __SCS_QA__.progressionState().lives), lives - 1, 'Double activation consumes one life');
      assert.equal(await page.locator('#bestRunComparison').isVisible(), false, 'No ghost comparison after extending a round');
      const correctBefore = await page.evaluate(() => __SCS_QA__.gameState().correct);
      await answers(page, 2);
      assert.ok(await page.evaluate(n => __SCS_QA__.gameState().correct >= n + 2, correctBefore), 'Real controls work again after presentation cleanup');
      await page.locator('#results.active').waitFor({ timeout: 35000 });
      assert.equal(await page.locator('#resContinue').isVisible(), false);
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('scs_save:guest')).modeMastery.klassik.bestRuns), reference, 'An extended run never replaces the comparison reference');
      await noErrors(page);
      console.log(`PASS ${engine}: natural end, one finale, raw→bonus settlement, immediate actions, scoped optional comparison, practice and single-charge continuation with restored input`);

      await page.locator('#btnHome').click();
      await start(page);
      await page.evaluate(() => __SCS_QA__.forceGameOver());
      await page.waitForFunction(() => document.querySelector('#game').hasAttribute('data-round-phase'));
      await page.goBack();
      await page.locator('#home.active').waitFor();
      await page.waitForTimeout(650);
      assert.equal(await page.locator('#results.active').count(), 0, 'Back cancels the pending end navigation');
      assert.equal(await page.locator('#roundCue').isVisible(), false);
      await noErrors(page);
      console.log(`PASS ${engine}: Back during the ending cannot reopen stale results`);

      // Explicit lifecycle fixtures: no progress/achievement claim is made.
      await start(page, 'memo');
      await page.locator('#game .corner-shape.memo-covered').first().waitFor();
      await page.evaluate(() => __SCS_QA__.forceGameOver());
      await page.locator('#results.active[data-result-state="continue"]').waitFor();
      await page.locator('#btnResContinueUse').click();
      await page.waitForFunction(() => __SCS_QA__.gameState().continued && __SCS_QA__.gameState().running);
      assert.equal(await page.locator('#game .corner-shape.memo-covered').count(), 4, 'Continuation must not reveal covered Memo targets');
      assert.equal(await page.locator('#bestRunComparison').isVisible(), false, 'An extended run without a reference must not show a pending-reference prompt');
      await page.locator('#btnPause').click();
      await page.locator('#btnPauseQuit').click();
      await start(page, 'klassik');
      await page.evaluate(() => __SCS_QA__.forceGameOver());
      await page.locator('#results.active[data-result-state="continue"]').waitFor();
      const beforeReadyCancel = await page.evaluate(() => __SCS_QA__.progressionState().lives);
      await page.evaluate(() => {
        const observer = new MutationObserver(() => {
          if (document.querySelector('#game').dataset.roundPhase === 'ready') { observer.disconnect(); history.back(); }
        });
        observer.observe(document.querySelector('#game'), { attributes: true, attributeFilter: ['data-round-phase'] });
      });
      await page.locator('#btnResContinueUse').click();
      await page.locator('#home.active').waitFor();
      await page.waitForFunction(n => __SCS_QA__.progressionState().lives === n, beforeReadyCancel);
      await page.waitForTimeout(650);
      assert.equal(await page.locator('#game.active').count(), 0, 'Cancelling readiness cannot start a paid round later');
      await noErrors(page);
      console.log(`PASS ${engine}: covered Memo continuation, no-reference extension and readiness cancellation/refund`);

      const reducedContext = await browser.newContext({ viewport: { width: 320, height: 568 }, locale: 'en-US', serviceWorkers: 'block', reducedMotion: 'reduce' });
      try {
        await reducedContext.addInitScript(() => localStorage.setItem('scs_save:guest', JSON.stringify({ lives: 0, lastLoginDate: new Date().toISOString().slice(0, 10), settings: { tutorialDone: true } })));
        const reduced = await enter(reducedContext);
        await start(reduced);
        await reduced.evaluate(() => __SCS_QA__.forceGameOver());
        await reduced.locator('#results.active').waitFor();
        assert.equal(await reduced.locator('#resContinue').isVisible(), false, 'No continuation offer without a reserve life');
        assert.equal(await reduced.locator('#roundCue').isVisible(), false, 'Reduced motion does not wait for the decorative hold');
        assert.equal(await reduced.locator('#btnOneMore').isVisible(), true);
        assert.equal(await reduced.evaluate(() => __SCS_QA__.progressionState().xp), 0, 'An empty result still earns nothing');
        assert.equal(await reduced.locator('#resScore').textContent(), '—');
        const emptyFacts = reduced.locator('#results .sort-result-facts');
        assert.deepEqual(await emptyFacts.locator('dt').allTextContents(), ['Correct', 'Best streak', 'Best score']);
        assert.deepEqual(await emptyFacts.locator('dd').allTextContents(), ['0', '0', '—']);
        await reduced.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
        assert.equal(await reduced.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
        await noErrors(reduced);
        console.log(`PASS ${engine}: empty/no-life result, reduced motion, immediate actions and enlarged English layout`);
      } finally { await reducedContext.close(); }
      await checkSortReplay(browser);
      await checkHubStorage(browser, engine);
    } finally { await context.close(); await browser.close(); }
  }
} finally { if (server) await server.close(); }
