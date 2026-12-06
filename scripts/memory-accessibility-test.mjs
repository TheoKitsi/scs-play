import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { startStaticServer } from './lib/static-server.mjs';

globalThis.location = { hostname: 'localhost' };
const { CONFIG } = await import('../js/config.js');

// Use the source entry point locally; SCS_BASE can also point at a release build.
const server = process.env.SCS_BASE ? null : await startStaticServer({ root: '.', port: 0 });
const base = process.env.SCS_BASE || server.baseUrl;
const browser = await chromium.launch();

async function openGame(page, mode, practice) {
  await page.locator('#btnAllModes').click();
  // The QA selector can start a scored trial mode; the visible play button
  // belongs to an unlocked card, as it would on a level-four save.
  await page.locator(`[data-mode-choice="${practice ? mode : 'memo'}"]`).click();
  await page.locator('#modePicker.active').waitFor({ state: 'hidden' });
  if (practice) {
    await page.locator(`[data-pos=current] [data-trial="${mode}"]`).click();
  } else {
    await page.evaluate(mode => __SCS_QA__.setGameSelection(mode, mode === 'memo' ? 'blitz' : 'endless'), mode);
    await page.locator('#btnPlay').click();
    await page.locator('#modeInstructionOverlay.active').waitFor();
    if (mode === 'sequenz') {
      const option = page.locator('#modeInstructionOverlay').getByRole('checkbox');
      assert.equal(await option.isChecked(), false, 'Automatic direction announcements are opt-in');
      await option.check();
    }
    await page.locator('#btnStartAfterInstruction').click();
  }
  await page.locator('.memory-readout[data-state=watch]').waitFor();
}

async function quit(page) {
  await page.locator('#btnPause').click();
  await page.locator('#btnPauseQuit').click();
  await page.locator('#home.active').waitFor();
}

async function pauseAndResume(page) {
  await page.locator('#btnPause').click();
  const rule = await page.locator('#pauseGameInfo .pause-rule').innerText();
  await page.locator('#btnResume').press('Enter');
  await page.locator('#pauseOverlay.active').waitFor({ state: 'hidden' });
  return rule;
}

async function checkLocale(lang) {
  const de = lang === 'de';
  const page = await browser.newPage({ viewport: { width: 360, height: 640 }, locale: lang, hasTouch: true, serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(lang => {
    localStorage.setItem('scsQa', '1');
    localStorage.setItem('scsQaPerfTier', 'low');
    localStorage.setItem('scs_save:guest', JSON.stringify({ settings: { language: lang, tutorialDone: true, sound: false, music: false } }));
  }, lang);
  try {
    await page.goto(`${base}/?view=arcade`);
    await page.locator('#btnGuest').click();
    await page.locator('#home.active').waitFor();
    const pads = page.locator('#game .corner-shape:visible');
    const deck = page.locator('#deckInstruction');
    const cover = page.getByRole('button', { name: de ? 'Jetzt verdecken' : 'Cover now' });
    const action = page.locator('.memory-action');

    // Memo is unlocked at level one. Its training entry is on the results
    // ticket; the locked Sequence trial below starts from the catalogue.
    await openGame(page, 'memo', false);
    assert.ok(!await cover.count(), 'Scored preview has no manual cover');
    await page.locator('#game .memo-covered').first().waitFor({ timeout: CONFIG.MEMO_PREVIEW_MS + 1000 });
    await page.waitForFunction(() => __SCS_QA__.gameState().stimulusAge > 100);
    await pads.first().press('Enter');
    await page.waitForFunction(() => __SCS_QA__.gameState().total === 1);
    await page.evaluate(() => { __SCS_QA__.setContinued(); __SCS_QA__.forceGameOver(); });
    await page.locator('#resDetails > summary').click();
    await page.locator('#btnPracticeResult').click();
    await cover.waitFor();
    const labels = await pads.evaluateAll(items => items.map(el => el.getAttribute('aria-label')));
    const corners = new Map(labels.map(label => label.split(': ').reverse()));
    assert.equal(corners.size, 4);
    await page.waitForTimeout(CONFIG.MEMO_PREVIEW_MS + 100);
    await pauseAndResume(page);
    assert.deepEqual(await pads.evaluateAll(items => items.map(el => el.getAttribute('aria-label'))), labels);
    await cover.tap();
    await page.locator('.memory-readout[data-state=recall]').waitFor();
    assert.equal(await page.locator('#game .memo-covered').count(), 4);
    for (let i = 0; i < CONFIG.MEMO_REVEAL_EVERY; i++) {
      await page.waitForFunction(() => __SCS_QA__.gameState().stimulusAge > 100);
      const shape = await page.locator('#centerPlatform').getAttribute('aria-label');
      const direction = corners.get(shape);
      assert.ok(direction, `Previously visible symbol: ${shape}`);
      const hidden = page.getByRole('button', { name: `${de ? 'Verdeckte Ecke' : 'Hidden corner'}, ${direction}`, exact: true });
      await hidden.press('Enter');
      await page.waitForFunction(i => __SCS_QA__.gameState().correct === i + 1, i);
    }
    await cover.waitFor();
    await page.waitForTimeout(CONFIG.MEMO_PREVIEW_MS + 100);
    assert.ok(await cover.isVisible(), 'Re-reveal in practice is self-paced too');
    await cover.press('Space');
    await quit(page);

    await openGame(page, 'sequenz', true);
    await page.waitForTimeout(3300);
    assert.ok(await page.getByRole('button', { name: de ? 'Erste Richtung zeigen' : 'Show first direction' }).isVisible());
    const directions = await pads.evaluateAll(items => items.map(el => el.getAttribute('aria-label')));
    async function readStep(n) {
      await action.press('Enter');
      const title = await deck.innerText();
      assert.ok(title.startsWith(`${de ? 'Schritt' : 'Step'} ${n}/3: `), title);
      const dir = title.split(': ')[1];
      assert.ok(directions.includes(dir), `A cue identifies a real button: ${dir}`);
      return dir;
    }
    const sequence = [await readStep(1)];
    const first = await deck.innerText();
    const repeatedAnnouncements = await deck.evaluate(async instruction => {
      let updates = 0;
      const observer = new MutationObserver(records => { updates += records.length; });
      observer.observe(instruction, { childList: true, subtree: true, characterData: true });
      await new Promise(resolve => setTimeout(resolve, 2100));
      observer.disconnect();
      return updates;
    });
    assert.equal(repeatedAnnouncements, 0, 'HUD ticks cannot queue the same direction again');
    await pauseAndResume(page);
    assert.equal(await deck.innerText(), first, 'Pause keeps the requested step');
    sequence.push(await readStep(2), await readStep(3));
    const recall = page.getByRole('button', { name: de ? 'Jetzt nachspielen' : 'Play it back now' });
    await recall.tap();
    assert.equal(await page.locator('.sequenz-flash').count(), 0);
    for (const dir of directions) assert.ok(!(await page.locator('#modeDetail').ariaSnapshot()).includes(dir));
    const pad = dir => pads.and(page.getByRole('button', { name: dir, exact: true }));
    await pad(sequence[0]).press('Enter');
    const rule = await pauseAndResume(page);
    assert.match(rule, de ? /Schritt 2/ : /step 2/i);
    await page.waitForTimeout(CONFIG.SEQUENZ_INPUT_TIMEOUT_MS + 100);
    await pad(directions.find(dir => dir !== sequence[1])).press('Space');
    assert.match(await deck.innerText(), de ? /Schritt 2: Falsches Feld/ : /Step 2: Wrong pad/);
    await page.locator('.memory-readout[data-state=watch]').waitFor();
    assert.match(await deck.innerText(), de ? /dieselbe Folge/ : /same sequence/);
    assert.deepEqual([await readStep(1), await readStep(2), await readStep(3)], sequence);
    await recall.press('Enter');
    for (const dir of sequence) await pad(dir).press('Enter');
    assert.match(await deck.innerText(), de ? /Folge geschafft/ : /Sequence complete/);
    await quit(page);

    await openGame(page, 'sequenz', false);
    const readTimedSequence = async () => {
      const shown = [];
      for (let n = 1; n <= 3; n++) {
        const cue = await page.waitForFunction(n => {
          const text = document.querySelector('#deckInstruction').textContent;
          return text.includes(`${n}/3:`) && text;
        }, n);
        shown.push(await cue.jsonValue());
      }
      return shown;
    };
    const timed = await readTimedSequence();
    assert.ok(!await action.isVisible());
    await page.locator('.memory-readout[data-state=recall]').waitFor();
    assert.doesNotMatch(await deck.innerText(), /\/3:/);
    await page.waitForFunction(() => /Zeit vorbei|Time ran out/.test(document.querySelector('#deckInstruction').textContent));
    assert.deepEqual(await readTimedSequence(), timed, 'A scored timeout replays the same directions');
    await page.locator('#btnPause').click();
    const option = page.locator('#pauseOverlay').getByRole('checkbox');
    assert.equal(await option.isChecked(), true);
    await option.uncheck();
    await page.locator('#btnResume').click();
    await page.locator('.memory-readout[data-state=watch]').waitFor();
    await page.locator('.corner-shape.sequenz-flash').first().waitFor();
    assert.doesNotMatch(await deck.innerText(), /\/3:/, 'Opt-out restores the ordinary watch instruction');
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
}

try {
  for (const lang of ['de', 'en']) await checkLocale(lang);
  console.log('PASS: DE/EN muted Memo and Sequence, manual watch and recall, pause, same-pattern retry, scored previews and deadline');
} finally {
  await browser.close();
  await server?.close();
}
