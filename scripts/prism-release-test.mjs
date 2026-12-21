/* Real compiled gameplay. Only the separate final-level fixture seeds prior
   progress; the original campaign and its saved turns are played from zero. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { chromium, firefox, webkit } from 'playwright';
import { startStaticServer } from './lib/static-server.mjs';
import { PRISM_LEVELS } from '../js/game/prism/levels.js';
import { PRISM_SOLUTIONS } from './lib/prism-solutions.mjs';

const qaRoot = process.env.LOCALAPPDATA ? resolve(process.env.LOCALAPPDATA, 'Temp/opencode') : resolve(tmpdir(), 'opencode');
const out = process.env.SCS_REVIEW_OUT || resolve(qaRoot, 'scs-prism-worlds');
const server = process.env.SCS_BASE ? null : await startStaticServer({ root: process.env.SCS_TEST_ROOT || 'docs', port: 0 });
const base = process.env.SCS_BASE || server.baseUrl;
const receipts = [];
const originalCount = 18;
const total = PRISM_LEVELS.length;
await mkdir(out, { recursive: true });

async function guest(page, url) {
  await page.goto(url, { waitUntil: 'networkidle' });
  if (await page.locator('#btnGuest').isVisible()) await page.locator('#btnGuest').click();
  await page.waitForSelector('#prism.active');
}
async function open(page) {
  await page.locator('#btnPrism').click();
  await page.waitForSelector('.pw-map-view');
}
async function ready(page) {
  await page.waitForSelector('#pwArena canvas');
  await page.waitForFunction(() => !document.querySelector('#pwArena .pw-loading'));
  await page.waitForFunction(() => {
    const renderer = __SCS_QA__.prismRendererState();
    return renderer?.enabled && renderer.draws >= 2;
  });
  const renderer = await page.evaluate(() => __SCS_QA__.prismRendererState());
  assert.ok(renderer.kinds.crystal >= 1 && renderer.kinds.ring >= 2, 'Puzzle crystals and launcher use physical meshes');
  assert.ok(renderer.objects <= 32 && renderer.triangles <= 3500);
}
async function aim(page, action, touch = false) {
  const canvas = page.locator('#pwArena canvas');
  await canvas.scrollIntoViewIfNeeded();
  const b = await canvas.boundingBox();
  const p = { x: b.x + action.x / 420 * b.width, y: b.y + action.y / 560 * b.height };
  if (touch) await page.touchscreen.tap(p.x, p.y);
  else await page.mouse.click(p.x, p.y);
}
async function shoot(page, action, touch = false) {
  if (action.color) await page.locator(`[data-pw-color="${action.color}"]`).click();
  await aim(page, action, touch);
  await page.locator('#pwFire').click();
  await page.waitForFunction(() => document.querySelector('#pwDialog.active') || !document.querySelector('#pwFire')?.disabled);
}
async function dragShot(page, action) {
  const canvas = page.locator('#pwArena canvas');
  await canvas.scrollIntoViewIfNeeded();
  const b = await canvas.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + 508 / 560 * b.height);
  await page.mouse.down();
  await page.mouse.move(b.x + action.x / 420 * b.width, b.y + action.y / 560 * b.height, { steps: 12 });
  await page.mouse.up();
  await page.waitForSelector('#pwNext:not(:disabled)');
}
async function stored(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('scs_save:guest') || '{}').prism || null);
}
async function shootWithPicker(page, level, action) {
  if (action.color) await page.locator(`[data-pw-color="${action.color}"]`).press('Enter');
  if (!await page.locator('.pw-targets').evaluate(el => el.open)) await page.locator('.pw-targets summary').press('Enter');
  const node = level.nodes.find(n => n.x === action.x && n.y === action.y);
  await page.locator(`[data-pw-target="${node.id}"]`).press('Enter');
  await page.locator('#pwTargetFire').press('Enter');
  await page.waitForFunction(() => document.querySelector('#pwDialog.active') || !document.querySelector('#pwTargetFire')?.disabled);
}

async function openMapLevel(page, index) {
  const card = page.locator(`[data-pw-level="${index}"]`);
  if (!await card.count()) await page.locator('#pwChapter').selectOption(String(Math.floor(index / 18)));
  await card.click();
}

async function checkLargeTextAndUndo(browser, name) {
  for (const locale of ['de', 'en']) {
    const page = await browser.newPage({ viewport: { width: 320, height: 640 }, locale });
    try {
      await page.goto(`${base}/?prism=unavailable-garden`);
      const notice = page.locator('#pwLinkNotice');
      await notice.waitFor();
      assert.match(await notice.innerText(), locale === 'de' ? /in dieser Version nicht verfügbar/ : /unavailable in this version/);
      assert.ok(await notice.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight));
      assert.equal(await page.locator('[data-pw-level]:not(:disabled)').count(), 1);
      assert.equal(await stored(page), null);
      await page.locator('#pwContinue').click();
      await page.waitForSelector('#pwArena canvas');
      await page.locator('#pwArena .pw-loading').waitFor({ state: 'detached' });
      assert.match(await page.locator('#pwStatus').innerText(), locale === 'de' ? /Zieh.*Ziel wählen.*Impuls auslösen/ : /Drag.*Choose a target.*Launch pulse/);
      assert.equal(await page.locator('.pw-hint').evaluate(el => el.open), false);
      assert.equal(await page.locator('.pw-goal').isVisible(),false);
      await page.locator('.pw-info>summary').click();
      assert.match(await page.locator('.pw-goal:visible').innerText(), locale === 'de' ? /Drei Sterne mit einem Impuls/ : /Three stars with one pulse/);
      await page.locator('.pw-info [data-pw-close]').click();
      await page.evaluate(async () => { document.documentElement.style.fontSize = '32px'; await document.fonts.ready; });
      // Check painted line fragments: absence of horizontal overflow alone
      // would also pass when a word splits into three tiny lines.
      async function intact(selector) {
        const fragments = await page.locator(selector).evaluateAll(elements => {
          const broken = [];
          for (const el of elements) {
            const text = el.firstChild;
            for (const match of text.textContent.matchAll(/[^\t\r\n ]+/gu)) {
              const range = document.createRange();
              range.setStart(text, match.index);
              range.setEnd(text, match.index + match[0].length);
              const rects = [...range.getClientRects()].filter(r => r.width > 0);
              if (rects.length !== 1 || rects[0].left < 0 || rects[0].right > innerWidth) broken.push(match[0]);
            }
          }
          return broken;
        });
        assert.deepEqual(fragments, [], `${name} ${locale}: complete labels fit at 320px / 200%`);
      }
      const undo = page.locator('#pwUndo');
      await page.locator('.pw-tools').scrollIntoViewIfNeeded();
      for (const id of ['#pwUndo','#pwRestart','#pwFire','.pw-info>summary','.pw-targets>summary']) {
        const key = page.locator(id);
        assert.ok(await key.getAttribute('aria-label'));
        const r = await key.boundingBox();
        assert.ok(r.width >= 44 && r.height >= 44 && r.x>=0 && r.x+r.width<=320 && r.y+r.height<=640,`${id} fits at 200%`);
      }
      for (let turn = 0; turn < 6; turn++) await page.locator('#pwLeft').click();
      await page.locator('#pwFire').click();
      await page.locator('#pwUndo[aria-disabled=false]').waitFor();
      await undo.press('Enter');
      assert.equal(await undo.isDisabled(), true);
      assert.equal(await page.locator(':focus').getAttribute('id'), 'pwUndo');
      await page.keyboard.press('Enter');
      await page.keyboard.press('Space');
      assert.equal(await page.locator('#pwPulses').innerText(), '3', 'Repeated activation after the last undo cannot launch');
      assert.equal(await page.locator(':focus').getAttribute('id'), 'pwUndo');
      assert.ok(await undo.evaluate(el => parseFloat(getComputedStyle(el).outlineWidth) >= 2), 'Retained focus stays visible');
      await page.screenshot({path: resolve(out, `${name}-${locale}-200-undo.png`)});
      await page.locator('#pwRestart').click();
      await page.locator('#pwArena .pw-loading').waitFor({state:'detached'});
      await page.locator('#pwFire').click();
      await page.locator('#pwNext:not(:disabled)').waitFor();
      await page.locator('.pw-art-count').scrollIntoViewIfNeeded();
      await intact('.pw-art-count, .pw-art-count strong');
      await page.screenshot({path: resolve(out, `${name}-${locale}-200-result.png`)});
    } finally { await page.close(); }
  }
}

async function checkTurns(page) {
  const level = index => openMapLevel(page, index);
  const target = id => page.locator(`[data-pw-target="${id}"]`);
  const picker = page.locator('.pw-targets summary');
  // The hub must resume this particular replay ahead of the next campaign unlock.
  await page.locator('#prism .play-dock [data-action=play]').click();
  await page.locator('#hub.active [data-action=worlds]').click();
  await level(1); await ready(page);
  await shoot(page, {x: 30, y: 450});
  await page.locator('#pwMenu').click();
  const card = page.locator('#hub.active .hub-game-choice[data-action=resume]');
  assert.match(await card.innerText(), /Hinter dem Stein/);
  await card.click(); await ready(page);
  assert.equal(await page.locator('#pwPulses').innerText(), '2');
  // Legacy checkpoint fixture: the real saved turn predates a loadable
  // selection history. A new document must still discover the open replay.
  await page.evaluate(() => localStorage.removeItem('scs_prism_route:guest'));
  const fresh = await page.context().newPage();
  try {
    await fresh.goto(base);
    const freshCard = fresh.locator('#hub.active .hub-game-choice[data-action=resume]');
    assert.match(await freshCard.innerText(), /Hinter dem Stein/);
    await freshCard.click(); await ready(fresh);
    assert.match(await fresh.locator('#prism h1').innerText(), /Hinter dem Stein/);
    assert.equal(await fresh.locator('#pwPulses').innerText(), '2');
    await fresh.locator('#pwBack').click();
    await fresh.locator('[data-pw-level="2"]').click(); await ready(fresh);
    await shoot(fresh, PRISM_SOLUTIONS[2][0]);
    // The older page checkpoints a new angle as it leaves. Its own turn is
    // preserved, but that lifecycle callback must not supersede the newer selection.
    await page.locator('#pwLeft').click();
    await page.locator('#pwMenu').click();
    assert.match(await card.innerText(), /Zwei Frequenzen/);
    await card.click(); await ready(page);
    assert.equal(await page.locator('#pwCrystals').innerText(), '2/4');
    await page.locator('#pwRestart').click(); await ready(page);
    await page.locator('#pwMenu').click();
    assert.match(await card.innerText(), /Hinter dem Stein/, 'Earlier open replay still available after restarting the newest');
    await card.click(); await ready(page);
    await page.locator('#pwRestart').click(); await ready(page);
    await page.locator('#pwBack').click();
  } finally { await fresh.close(); }
  await level(2); await ready(page);
  await picker.press('Enter');
  const targetOrder = () => page.locator('[data-pw-target]').evaluateAll(els => els.map(el => el.dataset.pwTarget));
  assert.deepEqual(await targetOrder(), ['b','a','c','d'], 'Top to bottom, then left to right on the same row');
  await target('a').press('Enter');
  assert.match(await target('a').innerText(), /Kristall 2.*Mint/);
  assert.match(await page.locator('#pwForecast').innerText(), /Kristall 2.*Mint/);
  await page.locator('#pwTargetFire').press('Enter');
  await page.waitForSelector('#pwUndo[aria-disabled=false]');
  assert.equal(await page.locator('.pw-targets').evaluate(el=>el.open),false);
  await picker.press('Enter');
  assert.equal(await page.locator('#pwCrystals').innerText(), '2/4');
  assert.deepEqual(await targetOrder(), ['b','a','c','d'], 'Awakened targets retain their names and slots');
  assert.match(await target('a').innerText(), /Kristall 2.*Mint/);
  await page.locator('[data-pw-color="amber"]').click();
  await target('c').press('Enter');
  // Suspend during the second flight, before the next renderer frame.
  await page.evaluate(() => {
    document.getElementById('pwFire').click();
    window.dispatchEvent(new Event('scs:native-pause'));
  });
  await page.waitForSelector('#pwResume');
  await page.reload({waitUntil:'networkidle'});
  await page.locator('#hub [data-action=worlds]').click();
  assert.match(await page.locator('[data-pw-level="2"]').innerText(), /Versuch fortsetzen/);
  await level(2); await ready(page);
  assert.equal(await page.locator('#pwPulses').innerText(), '3');
  assert.equal(await page.locator('#pwCrystals').innerText(), '2/4');
  assert.equal(await page.locator('[data-pw-color="amber"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await target('c').getAttribute('aria-pressed'), 'true');

  // The same puzzle opened as a challenge is fresh; restarting it cannot
  // clear the campaign turn. A different campaign puzzle keeps its own turn.
  await page.goto(`${base}/?prism=two-frequencies`, {waitUntil:'networkidle'});
  await ready(page);
  assert.equal(await page.locator('#pwPulses').innerText(), '4');
  await shoot(page, PRISM_SOLUTIONS[2][0]);
  await page.locator('#pwRestart').click(); await ready(page);
  assert.equal(await page.locator('#pwPulses').innerText(), '4');
  await page.locator('#pwBack').click();
  await level(0); await ready(page);
  await shoot(page, { x: 30, y: 450 });
  await page.locator('#pwBack').click();
  await level(2); await ready(page);
  assert.equal(await page.locator('#pwCrystals').innerText(), '2/4');
  await page.locator('#pwUndo').click();
  assert.equal(await page.locator('#pwCrystals').innerText(), '0/4');
  assert.equal(await page.locator('#pwPulses').innerText(), '4');
  assert.equal(await page.locator('[data-pw-color="mint"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await target('a').getAttribute('aria-pressed'), 'true');
  await page.locator('#pwRestart').click(); await ready(page);
  await page.locator('#pwBack').click();
  await level(0); await ready(page);
  assert.equal(await page.locator('#pwPulses').innerText(), '2');
  await page.locator('#pwRestart').click(); await ready(page);
  await page.locator('#pwBack').click();
  await level(0); await ready(page);
  assert.equal(await page.locator('#pwPulses').innerText(), '3');
  assert.equal(await page.locator('#pwUndo').isDisabled(), true);
  await page.evaluate(() => {
    window.turnStorageWrite = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key.startsWith('scs_prism_turn:')) throw new DOMException('Turn storage full', 'QuotaExceededError');
      return window.turnStorageWrite.call(this, key, value);
    };
  });
  try {
    await shoot(page, {x: 30, y: 450});
    await page.locator('#pwTurnError').waitFor();
    assert.equal(await page.locator('#pwPulses').innerText(), '2', 'A failed checkpoint does not block the current game');
    await page.locator('#pwUndo').click();
    assert.equal(await page.locator('#pwPulses').innerText(), '3');
  } finally {
    await page.evaluate(() => { Storage.prototype.setItem = window.turnStorageWrite; delete window.turnStorageWrite; });
  }
  // Return to the ordinary URL so subsequent reload/offline tests cover the campaign.
  await page.goto(base, {waitUntil:'networkidle'});
  await page.locator('#hub [data-action=worlds]').click();
}

try {
  for (const name of (process.env.SCS_BROWSERS || 'chromium').split(',')) {
    const browser = await ({ chromium, firefox, webkit })[name].launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, locale: 'de-DE' });
    const errors = [];
    await context.addInitScript(() => {
      localStorage.setItem('scsQa', '1'); localStorage.setItem('scsQaPerfTier', 'high');
      window.addEventListener('error', e => console.error('[Prism runtime]', e.message));
      window.addEventListener('unhandledrejection', e => console.error('[Prism rejection]', String(e.reason?.stack || e.reason)));
    });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    try {
      await page.goto(base, { waitUntil: 'networkidle' });
      await page.locator('#hub.active [data-action=garden]').click();
      await ready(page);
      assert.equal(await page.locator('#pwCrystals').innerText(), '0/3');
      const firstArena = await page.locator('#pwArena canvas').boundingBox();
      assert.ok(firstArena.width >= 360, 'The garden fills the phone width');
      const retired = await page.locator('#pwArena canvas').elementHandle();
      await page.locator('#pwMenu').click();
      await page.waitForFunction(canvas => !canvas.parentElement, retired);
      await retired.evaluate(canvas => canvas.dispatchEvent(new Event('webglcontextrestored')));
      await retired.dispose();
      await page.locator('#hub [data-action=catalog]').click();
      await page.locator('#modePicker [data-mode-choice=klassik]').click();
      assert.ok((await page.locator('#prismEntryProgress').innerText()).includes(`1/${total}`));
      assert.doesNotMatch(await page.locator('#btnPrismPlay').innerText(), /ENGINE/);
      // A real preference stays usable in-session when storage is unavailable,
      // with a visible retry instead of an unhandled rejected event listener.
      await page.locator('#btnSettings').click();
      await page.evaluate(() => {
        window.originalPreferenceWrite = Storage.prototype.setItem;
        Storage.prototype.setItem = function(key, value) {
          if (key === 'scs_save:guest') throw new DOMException('Fixture storage full', 'QuotaExceededError');
          return window.originalPreferenceWrite.call(this, key, value);
        };
      });
      try {
        await page.locator('#toggleMotion').check();
        await page.waitForSelector('#settingsSaveNotice:not([hidden])');
        assert.equal(await page.evaluate(() => document.body.hasAttribute('data-reduced-motion')), true);
        assert.ok(await page.locator('#btnSettingsRetrySave').evaluate(el => {
          const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight;
        }), 'The save failure recovery action is actually in the viewport');
      } finally {
        await page.evaluate(() => { Storage.prototype.setItem = window.originalPreferenceWrite; delete window.originalPreferenceWrite; });
      }
      await page.screenshot({ path: resolve(out, `${name}-settings-save-retry.png`) });
      await page.locator('#btnSettingsRetrySave').click();
      await page.waitForSelector('#settingsSaveNotice', { state: 'hidden' });
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('scs_save:guest')).settings.reducedMotion), true);
      await page.locator('#toggleMotion').uncheck();
      await page.locator('#settings .btn-back-bottom').click();
      await open(page);
      assert.equal(await page.locator('[data-pw-level]:not(:disabled)').count(), 1, 'Only the first puzzle is unlocked');
      const readOrder = [];
      const chapters = page.locator('#pwChapter');
      for (const value of await chapters.locator('option').evaluateAll(options => options.map(o => o.value))) {
        await chapters.selectOption(value);
        const cards = page.locator('[data-pw-level]');
        assert.ok(await cards.count() <= 18, 'Only the chosen chapter is rendered');
        readOrder.push(...await cards.evaluateAll(nodes => nodes.map(n => [Number(n.dataset.pwLevel), n.querySelector('.pw-level-name').firstChild.textContent])));
      }
      assert.deepEqual(readOrder, PRISM_LEVELS.map((l,i) => [i,l.name[0]]), 'Every authored title is reachable in linear unlock order');
      await chapters.selectOption('0');
      await page.locator('[data-pw-pin="1"]').press('Enter');
      assert.equal(await page.locator(':focus').evaluate(el => el.closest('[data-pw-zone]')?.dataset.pwZone), '1');
      assert.deepEqual(await page.locator('.pw-world-art [data-pw-region]').evaluateAll(nodes => nodes.map(n => [Number(n.dataset.pwRegion), Number(n.dataset.restored)]).sort((a, b) => a[0] - b[0])), [[0, 0], [1, 0], [2, 0]], 'A fresh map has no invented restoration');
      await page.screenshot({ path: resolve(out, `${name}-map-new.png`) });
      await page.locator('#pwContinue').click(); await ready(page);
      await page.locator('#pwLeft').click();
      assert.ok(parseInt(await page.locator('#pwAimReadout').innerText()) < 0, 'Aim buttons report their actual angle');
      await page.locator('#pwRight').click();
      assert.equal(await page.locator('#pwAimReadout').innerText(), '0°');
      await page.screenshot({ path: resolve(out, `${name}-first-light.png`) });
      // Naturally miss, undo, pause and resume the very same untouched puzzle.
      await shoot(page, { x: 30, y: 450 }, true);
      assert.equal(await page.locator('#pwPulses').innerText(), '2');
      assert.equal(await page.locator('#pwCharge .charged').count(), 2);
      await page.locator('#pwUndo').click();
      assert.equal(await page.locator('#pwPulses').innerText(), '3');
      assert.equal(await page.locator('#pwCharge .charged').count(), 3, 'Undo restores the visible pulse reserve as well as the number');
      await page.locator('#pwPause').click();
      await page.waitForSelector('#pwResume');
      await page.keyboard.press('Escape');
      await page.waitForSelector('#pwDialog', { state: 'hidden' });
      assert.equal(await page.locator('#pwPulses').innerText(), '3');
      await page.locator('#pwFire').focus();
      await page.keyboard.press('Escape');
      await page.waitForSelector('#pwResume');
      await page.keyboard.press('Escape');
      await page.waitForSelector('#pwDialog', { state: 'hidden' });

      const campaignCanvas = await page.locator('#pwArena canvas').elementHandle();
      for (let index = 0; index < originalCount; index++) {
        await ready(page);
        assert.ok(await campaignCanvas.evaluate(el => el === document.querySelector('#pwArena canvas')), 'Next level reuses the active renderer');
        if (index === 10) {
          const hint = page.locator('.pw-hint');
          await page.locator('.pw-info>summary').press('Enter');
          assert.equal(await hint.locator('.pw-tip').isVisible(), false, 'Late puzzle does not disclose its route by default');
          await hint.locator('summary').press('Enter');
          assert.equal(await hint.locator('.pw-tip').isVisible(), true);
          await hint.locator('summary').press('Enter');
          await page.keyboard.press('Escape');
        }
        if (index === 2) {
          const before = await page.evaluate(() => __SCS_QA__.prismRendererState());
          for (const color of ['amber', 'mint']) {
            const draws = await page.evaluate(() => __SCS_QA__.prismRendererState().draws);
            await page.locator(`[data-pw-color="${color}"]`).click();
            await page.waitForFunction(draws => __SCS_QA__.prismRendererState().draws > draws, draws);
          }
          assert.equal(await page.evaluate(() => __SCS_QA__.prismRendererState().uploads), before.uploads, 'Colour choice updates its exact symbol, never rebuilds static architecture/crystals');
        }
        if ([0, 3, 4, 6, 8, 10, 11].includes(index)) {
          await page.waitForTimeout(180); // Settle only the real screen-entry fade; the untouched puzzle remains ready.
          await page.screenshot({ path: resolve(out, `${name}-architecture-${index + 1}.png`), scale: 'css' });
        }
        for (const action of PRISM_SOLUTIONS[index]) {
          if (index === 1) await dragShot(page, action);
          else await shoot(page, action, index < 3);
        }
        await page.waitForFunction(() => Boolean(document.querySelector('#pwNext:not(:disabled)'))).catch(async err => {
          throw new Error(`${PRISM_LEVELS[index].id}: ${await page.locator('#pwStatus').innerText()} (${await page.locator('#pwAimReadout').innerText()})`, { cause: err });
        });
        const save = await stored(page), level = PRISM_LEVELS[index];
        assert.equal(save.levels[level.id].stars, 3, `${name}: earned ${level.id}`);
        assert.equal(save.levels[level.id].bestShots, level.par);
        const restored = PRISM_LEVELS.slice(0, index + 1).filter(l => l.zone === level.zone).length;
        const island = page.locator(`.pw-result-art [data-pw-region="${level.zone}"]`);
        assert.equal(await island.getAttribute('data-restored'), String(restored));
        assert.equal(await island.locator('image').getAttribute('x'), String(-640 * restored), 'Each earned puzzle reveals a different island frame');
        assert.match(await page.locator('.pw-efficiency').innerText(), new RegExp(String(level.par)), 'The earned result explains pulse efficiency');
        if ([1, 4, 7, 10, 11].includes(index)) await page.screenshot({ path: resolve(out, `${name}-earned-${index + 1}.png`) });
        receipts.push({ browser: name, level: level.id, ...save.levels[level.id] });
        await page.locator('#pwNext').click();
      }
      await ready(page);
      assert.equal(await page.locator('.pw-level-heading h1').innerText(), PRISM_LEVELS[originalCount].name[0]);
      await page.locator('#pwBack').click();
      await page.waitForSelector('.pw-map-view');
      await campaignCanvas.dispose();
      assert.equal(await page.locator('#pwChapter').inputValue(), '1', 'A completed original save opens the chapter containing puzzle 19');
      assert.equal(await page.locator('[data-pw-level="18"]').getAttribute('aria-current'), 'step');
      assert.equal(await page.locator('[data-pw-level="19"]').isDisabled(), true);
      assert.match(await page.locator('.pw-world-caption').innerText(), new RegExp(`18/${total}`));
      assert.match(await page.locator('.pw-world-caption').innerText(), new RegExp(`54/${total * 3}`));
      await page.locator('#pwChapter').selectOption('0');
      assert.equal(await page.locator('.pw-level--done').count(), originalCount);
      assert.deepEqual(await page.locator('.pw-world-art [data-pw-region]').evaluateAll(nodes => nodes.map(n => Number(n.dataset.restored))), [6, 6, 6]);
      assert.deepEqual(await page.locator('.pw-region-heading [data-pw-region]').evaluateAll(nodes => nodes.map(n => Number(n.dataset.restored))), [6, 6, 6], 'Region cards and map share earned states');
      await page.screenshot({ path: resolve(out, `${name}-map-restored.png`) });
      const earned = JSON.stringify(await stored(page));
      await page.locator('#prism .play-dock [data-action=collection]').click();
      const collection = await page.locator('#hub.active .hub-record').innerText();
      assert.match(collection, new RegExp(`18\\s*/\\s*${total}`));
      assert.ok(collection.includes(`54 / ${total * 3} Sterne`));
      await page.locator('#hub.active [data-action=map]').click();
      await checkTurns(page);
      assert.equal(JSON.stringify(await stored(page)), earned, 'Restoring, restarting, switching levels and challenges cannot change earned stars');
      // Replay cannot farm stars or mutate arcade currency.
      await openMapLevel(page, 0); await ready(page);
      await shoot(page, PRISM_SOLUTIONS[0][0]);
      await page.waitForFunction(() => Boolean(document.querySelector('#pwNext:not(:disabled)')));
      assert.equal(JSON.stringify(await stored(page)), earned);
      // Natural loss and undo do not consume reserve lives or award anything.
      await page.locator('#pwResultReplay').click(); await ready(page);
      for (let i = 0; i < 3; i++) await shoot(page, { x: 30, y: 450 });
      await page.waitForSelector('#pwResultUndo');
      await page.locator('#pwResultUndo').click();
      assert.equal(await page.locator('#pwPulses').innerText(), '1');
      await shoot(page, PRISM_SOLUTIONS[0][0]);
      await page.waitForSelector('#pwNext:not(:disabled)');
      assert.match(await page.locator('#pwDialogMessage').innerText(), /3\/3/);
      assert.equal(JSON.stringify(await stored(page)), earned, 'A worse replay keeps the existing best');
      // Inject a storage failure, not a score/result. The win is still played.
      await page.locator('#pwResultReplay').click(); await ready(page);
      await page.evaluate(() => {
        window.prismOriginalSetItem = Storage.prototype.setItem;
        Storage.prototype.setItem = function(key, value) {
          if (key === 'scs_save:guest') throw new DOMException('Test storage full', 'QuotaExceededError');
          return window.prismOriginalSetItem.call(this, key, value);
        };
      });
      await shoot(page, PRISM_SOLUTIONS[0][0]);
      await page.waitForSelector('#pwRetrySave');
      assert.equal(await page.locator('#pwNext').isDisabled(), true);
      await page.evaluate(() => { Storage.prototype.setItem = window.prismOriginalSetItem; delete window.prismOriginalSetItem; });
      await page.locator('#pwRetrySave').click();
      await page.waitForSelector('#pwNext:not(:disabled)');
      assert.equal(JSON.stringify(await stored(page)), earned);
      await page.reload({ waitUntil: 'networkidle' });
      assert.equal(JSON.stringify(await stored(page)), earned, 'Earned progress survives reload');
      await page.locator('#hub [data-action=worlds]').click();
      // Reflow: normal and doubled root text, narrow phone and wide desktop.
      for (const [width, height, font] of [[320, 640, 16], [360, 640, 32], [915, 412, 16], [1440, 900, 16]]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(font => { document.documentElement.style.fontSize = `${font}px`; }, font);
        assert.ok(await page.evaluate(() => document.querySelector('#prism').scrollWidth <= innerWidth + 1), `${name}: map reflows at ${width}px / ${font}px`);
        await openMapLevel(page, 4); await ready(page);
        assert.ok(await page.evaluate(() => document.querySelector('#prism').scrollWidth <= innerWidth + 1), `${name}: game reflows at ${width}px / ${font}px`);
        if (width === 320) assert.ok(await page.locator('#pwFire').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight), 'Launch remains above the fold on a small phone');
        await page.screenshot({ path: resolve(out, `${name}-${width}-${font}.png`), fullPage: true });
        await page.locator('#pwBack').click();
        assert.equal(await page.locator(':focus').getAttribute('data-pw-level'), '4', 'Returning to the map restores the selected puzzle');
      }
      await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
      await page.setViewportSize({ width: 412, height: 915 });
      await page.locator('#pwBack').click();
      await page.locator('#hub [data-action=catalog]').click();
      await page.locator('#modePicker [data-mode-choice=klassik]').click();
      await page.waitForSelector('#home.active');
      const homeNote = await page.locator('#prismEntryProgress').innerText();
      assert.ok(homeNote.includes('Level 19') && homeNote.includes(`18/${total}`) && homeNote.includes(`54/${total * 3}`));
      assert.equal(await page.locator(`#prismEntryArt [data-pw-region="${PRISM_LEVELS[18].zone}"]`).getAttribute('data-restored'), '6', 'Home shares the next playable region');
      assert.equal(await page.locator('#prism canvas').count(), 0, 'Leaving releases the arena');
      // Previously earned data, but all visual state and code are loaded offline.
      await page.evaluate(async () => { await navigator.serviceWorker.ready; });
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
      // Windows WebKit's context-level offline toggle fails navigation with
      // an internal browser error. For local tests cut the actual HTTP server
      // transport instead: the service worker must still supply every byte.
      if (name === 'webkit' && server) server.setNetworkAvailable(false);
      else await context.setOffline(true);
      await page.reload({ waitUntil: 'load' });
      await page.locator('#hub .hub-game-choice[data-action=resume]').click();
      await ready(page);
      assert.equal(await page.locator('.pw-level-heading h1').innerText(), PRISM_LEVELS[18].name[0], 'The first expansion puzzle opens offline');
      for (const action of PRISM_SOLUTIONS[18]) await shoot(page, action);
      await page.waitForSelector('#pwNext:not(:disabled)');
      const expanded = await stored(page);
      assert.deepEqual(expanded.levels, { ...JSON.parse(earned).levels, [PRISM_LEVELS[18].id]: {stars:3, bestShots:PRISM_LEVELS[18].par} });
      await page.locator('#pwNext').click(); await ready(page);
      await page.locator('#pwBack').click();
      await openMapLevel(page, 4); await ready(page);
      await shoot(page, PRISM_SOLUTIONS[4][0]);
      await page.waitForFunction(() => Boolean(document.querySelector('#pwNext:not(:disabled)')));
      assert.deepEqual(await stored(page), expanded, 'Real offline replay is idempotent');
      if (name === 'webkit' && server) server.setNetworkAvailable(true);
      else await context.setOffline(false);

      // A shared late puzzle on a fresh profile is explicitly free play.
      const free = await browser.newContext({ viewport: { width: 412, height: 915 }, locale: 'en-US' });
      await free.addInitScript(() => { localStorage.setItem('scsQa', '1'); localStorage.setItem('scsQaPerfTier', 'high'); });
      const shared = await free.newPage();
      shared.on('pageerror', e => errors.push(e.message));
      shared.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
      for (const index of [10, 38, Math.floor(total / 2), total - 2]) {
        const level = PRISM_LEVELS[index];
        await guest(shared, `${base}/?prism=${level.id}`);
        await ready(shared);
        assert.match(await shared.locator('.pw-level-heading').innerText(), /SHARED PUZZLE/);
        for (const action of PRISM_SOLUTIONS[index]) await shootWithPicker(shared, level, action);
        await shared.waitForSelector('#pwNext');
        assert.equal(await stored(shared), null, 'Shared challenge cannot award campaign progress');
        assert.equal(await shared.locator(`.pw-result-art [data-pw-region="${level.zone}"]`).getAttribute('data-restored'), '0');
      }
      // Separate final-boundary fixture: all earlier wins are seeded here.
      // The final win itself still takes real controls and a real save.
      const prior = Object.fromEntries(PRISM_LEVELS.slice(0, -1).map(l => [l.id, { stars:3, bestShots:l.par }]));
      await shared.evaluate(levels => {
        const key = 'scs_save:guest', save = JSON.parse(localStorage.getItem(key) || '{}');
        localStorage.setItem(key, JSON.stringify({...save, prism:{version:1,levels}}));
      }, prior);
      await shared.goto(base);
      await shared.locator('#hub .hub-game-choice[data-action=resume]').click(); await ready(shared);
      const final = PRISM_LEVELS.at(-1);
      assert.equal(await shared.locator('.pw-level-heading h1').innerText(), final.name[1]);
      for (const action of PRISM_SOLUTIONS.at(-1)) await shootWithPicker(shared, final, action);
      await shared.waitForSelector('#pwNext:not(:disabled)');
      assert.deepEqual((await stored(shared)).levels, {...prior, [final.id]:{stars:3, bestShots:final.par}});
      await shared.locator('#pwNext').click();
      assert.ok((await shared.locator('.pw-world-caption').innerText()).includes(`${total}/${total}`));
      // The completed fixture can have visited every puzzle. Preserve the most
      // recently selected open replay even when the route now exceeds 1 KiB.
      const ids = PRISM_LEVELS.map(l => l.id);
      const history = JSON.stringify(ids);
      assert.ok(history.length > 1024);
      await shared.evaluate(({history, replays}) => {
        localStorage.setItem('scs_prism_route:guest', history);
        for (const {id, color} of replays) localStorage.setItem(`scs_prism_turn:guest:${id}`,
          JSON.stringify({version:1, level:id, color, aim:{x:120, y:140}, moves:[]}));
      }, {history, replays:[PRISM_LEVELS[2], final].map(l => ({id:l.id, color:l.colors[0]}))});
      await shared.goto(base);
      const resume = shared.locator('#hub .hub-game-choice[data-action=resume]');
      assert.ok((await resume.innerText()).includes(PRISM_LEVELS[2].name[1]));
      await resume.click(); await ready(shared);
      assert.equal(await shared.locator('#prism h1').innerText(), PRISM_LEVELS[2].name[1]);
      await free.close();
      await checkLargeTextAndUndo(browser, name);
      assert.deepEqual(errors, [], `${name}: zero runtime/console errors`);
      console.log(`PASS ${name}: original 18 campaign wins, puzzle 19 offline, representative late puzzles, final-level fixture, checkpoints, touch, pause and map reflow (${total} puzzles)`);
    } finally { await context.close(); await browser.close(); }
  }
  await writeFile(resolve(out, 'earned-campaign.json'), JSON.stringify(receipts, null, 2));
} finally { await server?.close(); }
