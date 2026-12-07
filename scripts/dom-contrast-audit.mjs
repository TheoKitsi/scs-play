#!/usr/bin/env node
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { startStaticServer } from './lib/static-server.mjs';

const EXTERNAL_BASE = process.env.SCS_BASE || '';
const DEVICE = {
  viewport: { width: 412, height: 915 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 15; SM-S936B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};

async function clickIfPresent(page, selector, wait = 700) {
  const clicked = await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return false;
    el.click();
    return true;
  }, selector);
  if (clicked) await page.waitForTimeout(wait);
  return clicked;
}

async function forceHome(page) {
  await page.evaluate(() => {
    if (!document.querySelector('#home.active')) document.querySelector('.screen.active .btn-back-bottom')?.click();
  });
  await page.waitForSelector('#home.active');
  await page.waitForTimeout(400);
}

async function scan(page, label, endRound = false) {
  const failures = await page.evaluate(({ screenLabel, endRound }) => {
    // Take a real end-cue DOM snapshot in the same task that starts it, without
    // lengthening the production hold or racing CI/browser command latency.
    if (endRound) globalThis.__SCS_QA__.forceGameOver();
    function parseRgb(value) {
      const match = String(value).match(/rgba?\(([^)]+)\)/i);
      if (!match) return null;
      const parts = match[1].split(',').map(part => Number(part.trim()));
      return { r: parts[0], g: parts[1], b: parts[2], a: Number.isFinite(parts[3]) ? parts[3] : 1 };
    }
    function blend(fg, bg) {
      const a = fg.a + bg.a * (1 - fg.a);
      if (!a) return { r: 0, g: 0, b: 0, a: 0 };
      return {
        r: Math.round((fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a),
        g: Math.round((fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a),
        b: Math.round((fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a),
        a,
      };
    }
    function linear(channel) {
      const s = channel / 255;
      return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    }
    function luminance(color) {
      return 0.2126 * linear(color.r) + 0.7152 * linear(color.g) + 0.0722 * linear(color.b);
    }
    function contrast(fg, bg) {
      const l1 = luminance(fg);
      const l2 = luminance(bg);
      const lighter = Math.max(l1, l2);
      const darker = Math.min(l1, l2);
      return (lighter + 0.05) / (darker + 0.05);
    }
    function hasDirectText(el) {
      return [...el.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim().length > 0);
    }
    function selectorFor(el) {
      if (el.id) return `#${el.id}`;
      const classes = [...el.classList].slice(0, 3).join('.');
      return `${el.tagName.toLowerCase()}${classes ? `.${classes}` : ''}`;
    }
    function effectiveBackground(el) {
      let color = { r: 3, g: 0, b: 20, a: 1 };
      const chain = [];
      for (let node = el; node && node.nodeType === Node.ELEMENT_NODE; node = node.parentElement) chain.push(node);
      chain.reverse().forEach(node => {
        const bg = parseRgb(getComputedStyle(node).backgroundColor);
        if (bg && bg.a > 0) color = blend(bg, color);
      });
      return color;
    }

    const failures = [];
    for (const el of document.querySelectorAll('body *')) {
      if (!hasDirectText(el)) continue;
      if (el.closest('.sr-only,[aria-hidden="true"],[hidden],template,script,style')) continue;
      if (el.matches(':disabled,.disabled') || el.closest(':disabled,.disabled')) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      const opacity = Number(style.opacity || 1);
      if (opacity <= 0.05) continue;
      const color = parseRgb(style.color);
      if (!color) continue;
      const fontSize = parseFloat(style.fontSize || '16');
      if (fontSize < 10) continue;
      const fontWeight = Number(style.fontWeight) || (style.fontWeight === 'bold' ? 700 : 400);
      const min = fontSize >= 24 || (fontSize >= 18.5 && fontWeight >= 700) ? 3 : 4.5;
      const bg = effectiveBackground(el);
      const fg = opacity < 1 ? blend({ ...color, a: color.a * opacity }, bg) : color;
      const ratio = contrast(fg, bg);
      if (ratio + Number.EPSILON < min) {
        failures.push({
          screen: screenLabel,
          selector: selectorFor(el),
          text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 80),
          ratio: Number(ratio.toFixed(2)),
          required: min,
        });
      }
    }
    return failures.slice(0, 40);
  }, { screenLabel: label, endRound });

  if (failures.length) {
    console.error(`\n${label}: ${failures.length} contrast failures`);
    failures.forEach(failure => {
      console.error(`  ${failure.ratio}:1 < ${failure.required}:1 ${failure.selector} "${failure.text}"`);
    });
  } else {
    console.log(`PASS ${label}`);
  }
  return failures;
}

// Text contrast alone misses transparent dialog panels, SVGs, and game ink.
async function checkForcedColors(browser, baseUrl) {
  const context = await browser.newContext({ ...DEVICE, forcedColors: 'active', reducedMotion: 'reduce', serviceWorkers: 'block' });
  try {
    await context.addInitScript(() => {
      localStorage.setItem('scsQa', '1');
      localStorage.setItem('scs_save:guest', JSON.stringify({
        onboardingCompleted: true, settings: { tutorialDone: true, colorblind: true, music: false, sound: false },
      }));
    });
    const page = await context.newPage();
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    const region = page.getByRole('region', {name:/^(Spielauswahl|Choose a game)$/});
    const choices = region.getByRole('button');
    await region.waitFor();
    assert.deepEqual(await choices.evaluateAll(nodes => nodes.map(el => el.dataset.action)), ['klassik','beginner','mix','garden']);
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme, forcedColors: 'active' });
      await page.locator('#hub [data-action=settings]').focus();
      for (const button of await choices.all()) {
        await page.keyboard.press('Tab');
        assert.ok(await button.evaluate(el => el.matches(':focus-visible')), `${colorScheme}: Tab focuses each game in order`);
        // The global button transition animates the outline width after focus.
        await page.waitForFunction(() => parseFloat(getComputedStyle(document.activeElement).outlineWidth) >= 1);
        assert.ok(await button.evaluate(el => {
          const style = getComputedStyle(el);
          const background = getComputedStyle(el.closest('#hub')).backgroundColor;
          const labels = [...el.querySelectorAll('strong,small')];
          return style.outlineStyle !== 'none' && style.outlineColor !== background &&
            labels.length === 2 && labels.every(label => label.checkVisibility() &&
              label.innerText.trim() && getComputedStyle(label).color !== background);
        }), `${colorScheme}: game choice exposes its name, detail and keyboard focus in forced colors`);
      }
    }
    console.log('PASS forced colors / all four game choices and keyboard focus');
    await page.goto(`${baseUrl}?view=arcade`, { waitUntil: 'networkidle' });
    await page.locator('#btnGuest,#home.active').filter({ visible: true }).first().waitFor();
    if (await page.locator('#btnGuest').isVisible()) await page.locator('#btnGuest').click();
    await page.locator('#btnAllModes').click();
    const panel = page.locator('#modePicker .mode-picker-panel');
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme, forcedColors: 'active' });
      assert.match(await panel.evaluate(el => getComputedStyle(el).backgroundColor), /^rgb\(/,
        `${colorScheme}: removing the gradient leaves an opaque catalog panel`);
    }
    await page.setViewportSize({ width: 320, height: 568 });
    await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
    const cover = page.locator('#modePicker [data-mode-choice=klassik] .catalog-cover');
    for (const forcedColors of ['none', 'active']) {
      await page.emulateMedia({ forcedColors });
      assert.ok(await cover.evaluate(el => {
        const bounds = el.getBoundingClientRect();
        const marks = [...el.querySelectorAll('.preview-print')];
        const prints = marks.map(mark => mark.getBoundingClientRect());
        return marks.map(mark => mark.textContent).join('') === '12344' && prints.every((r, i) => r.width > 0 && r.height > 0 &&
          r.left >= bounds.left && r.right <= bounds.right && r.top >= bounds.top && r.bottom <= bounds.bottom &&
          prints.slice(i + 1).every(b => r.right <= b.left || r.left >= b.right || r.bottom <= b.top || r.top >= b.bottom));
      }), `At 200% the four digits and matching stimulus fit separately inside the card (forced colors: ${forcedColors})`);
    }
    await page.locator('#btnCloseModes').click();
    await page.evaluate(() => __SCS_QA__.setGameSelection('stroop', 'endless'));
    await page.locator('#btnPlay').click();
    await page.locator('#btnStartAfterInstruction').click();
    const word = page.locator('#centerShape .stroop-display');
    await word.waitFor();
    // Choose by the visible mark alone; the running game's scorer verifies it.
    const pad = await (await page.waitForFunction(() => {
      const { stimulusAge } = __SCS_QA__.gameState();
      if (!(stimulusAge >= 180 && stimulusAge <= 450)) return false;
      const mark = document.querySelector('#centerShape .colorblind-pattern-mark');
      const marks = [...document.querySelectorAll('.corner-shape[data-content=stroop] .colorblind-pattern-mark')];
      if (!mark || marks.length !== 4) return false;
      const match = marks.find(el => el.textContent === mark.textContent);
      const word = document.querySelector('.stroop-display');
      return {
        dir: match?.parentElement.dataset.dir,
        marks: marks.map(el => el.textContent),
        swatches: marks.map(el => getComputedStyle(el.parentElement).backgroundColor),
        ink: getComputedStyle(word).color,
        word: word.textContent,
        label: document.querySelector('#centerPlatform').getAttribute('aria-label'),
        answerLabel: match?.parentElement.getAttribute('aria-label'),
        lang: document.documentElement.lang,
        separated: word.getBoundingClientRect().bottom <= mark.getBoundingClientRect().top + 1,
        chosenColor: match && getComputedStyle(match.parentElement).backgroundColor,
        legible: [mark, ...marks].every(el => {
          const s = getComputedStyle(el);
          return el.checkVisibility() && parseFloat(s.fontSize) >= 14 &&
            /^rgb\(/.test(s.backgroundColor) && s.color !== s.backgroundColor;
        }),
      };
    })).jsonValue();
    assert.deepEqual(pad.marks.sort(), ['1', '2', '3', '4']);
    const names = {
      'rgb(239, 68, 68)': ['ROT', 'RED'], 'rgb(59, 130, 246)': ['BLAU', 'BLUE'],
      'rgb(16, 185, 129)': ['GRÜN', 'GREEN'], 'rgb(251, 191, 36)': ['GELB', 'YELLOW'],
    };
    assert.deepEqual(pad.swatches.sort(), Object.keys(names).sort(), 'All four swatches retain their literal ink with both color aids active');
    assert.equal(pad.ink, pad.chosenColor, 'The same mark identifies matching ink');
    const de = pad.lang === 'de';
    const inkName = names[pad.ink][de ? 0 : 1];
    assert.ok(pad.answerLabel.endsWith(`: ${inkName}`));
    assert.equal(pad.label, de ? `Wort ${pad.word}, Schriftfarbe ${inkName}` : `Word ${pad.word}, ink color ${inkName}`);
    assert.ok(pad.separated, 'The digit must not cover the word at 200%');
    assert.ok(pad.legible, 'Each digit has readable type on an opaque contrasting badge');
    await page.locator(`.corner-shape[data-dir="${pad.dir}"]`).tap();
    await page.waitForFunction(() => __SCS_QA__.gameState().correct === 1);
    console.log('PASS forced colors / catalog and playable Stroop ink and digits');
  } finally {
    await context.close();
  }
}

async function run() {
  const staticServer = EXTERNAL_BASE ? null : await startStaticServer({ root: process.env.SCS_TEST_ROOT || 'docs', port: 0 });
  const baseUrl = EXTERNAL_BASE || staticServer.baseUrl;
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext(DEVICE);
  await context.addInitScript(() => localStorage.setItem('scsQa', '1'));
  const page = await context.newPage();
  const failures = [];

  await page.goto(`${baseUrl}?view=arcade`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2200);
  failures.push(...await scan(page, 'auth'));

  await clickIfPresent(page, '#btnGuest', 1200);
  for (let i = 0; i < 3; i++) {
    if (!await page.locator('.onboarding-overlay.active .onboarding-btn-ok').isVisible()) break;
    await page.locator('.onboarding-overlay.active .onboarding-btn-ok').click();
    await page.waitForTimeout(500);
  }
  await clickIfPresent(page, '#btnAllModes', 500);
  failures.push(...await scan(page, 'mode catalog'));
  await clickIfPresent(page, '#btnCloseModes', 400);
  failures.push(...await scan(page, 'home'));
  await page.locator('#btnPrism').click();
  await page.waitForSelector('.pw-map-view');
  failures.push(...await scan(page, 'Prism world map'));
  await page.locator('#pwContinue').click();
  await page.waitForSelector('#pwArena canvas');
  await page.waitForFunction(() => !document.querySelector('#pwArena .pw-loading'));
  failures.push(...await scan(page, 'Prism arena and controls'));
  await page.locator('#pwFire').click();
  await page.waitForSelector('#pwNext:not(:disabled)');
  failures.push(...await scan(page, 'Prism earned result'));
  await page.locator('#pwNext').click();
  await page.waitForSelector('#pwArena canvas');
  await page.locator('#pwPause').click();
  failures.push(...await scan(page, 'Prism pause'));
  await page.keyboard.press('Escape');
  await page.locator('#pwBack').click();
  await page.locator('#pwBack').click();
  await page.waitForSelector('#home.active');
  await clickIfPresent(page, '#homeLivesBadge', 300);
  failures.push(...await scan(page, 'application dialog'));
  await page.keyboard.press('Escape');
  await clickIfPresent(page, '#btnWheel', 400);
  failures.push(...await scan(page, 'wheel'));
  await clickIfPresent(page, '#btnWheelClose', 300);
  await clickIfPresent(page, '#homeAvatar', 500);
  failures.push(...await scan(page, 'avatar'));
  await forceHome(page);

  for (const theme of ['neon', 'ocean', 'sunset', 'forest', 'cosmic', 'retro', 'crystal']) {
    await page.evaluate(theme => {
      document.body.className = document.body.className.replace(/\btheme-\w+/g, '').trim();
      document.body.classList.add(`theme-${theme}`);
    }, theme);
    failures.push(...await scan(page, `home / ${theme}`));
    await clickIfPresent(page, '#btnWheel', 200);
    failures.push(...await scan(page, `wheel / ${theme}`));
    await clickIfPresent(page, '#btnWheelClose', 200);
  }
  await page.evaluate(() => { document.body.className = document.body.className.replace(/\btheme-\w+/g, '').trim(); });

  for (const [button, label] of [['#btnLeaderboard', 'leaderboard'], ['#btnAchievements', 'achievements'], ['#btnSettings', 'settings'], ['#btnStore', 'store']]) {
    await forceHome(page);
    if (await clickIfPresent(page, button, 900)) failures.push(...await scan(page, label));
    if (label === 'settings') {
      await page.evaluate(() => {
        window.auditStorageWrite = Storage.prototype.setItem;
        Storage.prototype.setItem = function(key, value) {
          if (key === 'scs_save:guest') throw new DOMException('Contrast fixture', 'QuotaExceededError');
          return window.auditStorageWrite.call(this, key, value);
        };
      });
      try {
        await page.locator('#toggleMotion').check();
        await page.locator('#settingsSaveNotice:not([hidden])').waitFor();
        failures.push(...await scan(page, 'settings save failure and retry'));
      } finally {
        await page.evaluate(() => { Storage.prototype.setItem = window.auditStorageWrite; delete window.auditStorageWrite; });
      }
      await page.locator('#btnSettingsRetrySave').click();
      await page.locator('#toggleMotion').uncheck();
    }
    if (label === 'store') {
      await page.locator('[data-preview-id="ocean"]').click();
      await page.locator('#designPreviewOverlay.active').waitFor();
      failures.push(...await scan(page, 'static design preview'));
      await page.keyboard.press('Escape');
    }
  }

  await forceHome(page);
  if (await clickIfPresent(page, '#btnPlay', 1200)) {
    if (await page.locator('#tutorial.active').isVisible({ timeout: 1000 }).catch(() => false)) await clickIfPresent(page, '#btnTutorialSkip', 1200);
    await page.waitForFunction(() => document.querySelector('#game')?.classList.contains('active'), null, { timeout: 5000 });
    await page.waitForTimeout(4200);
    failures.push(...await scan(page, 'game'));
    for (const reducedMotion of ['no-preference', 'reduce']) {
      await page.emulateMedia({ reducedMotion });
      const penalty = await (await page.waitForFunction(() => {
        const blitz = document.querySelector('#game').hasAttribute('data-blitz-clock');
        const label = [...document.querySelectorAll(blitz ? '#hudTimeChange' : '.score-pop-go')]
          .find(el => /^[−-]\d+s$/.test(el.textContent));
        if (!label) return null;
        const fades = label.getAnimations().some(a => a.effect.getKeyframes().some(k => Number(k.opacity) < 1));
        const clearOfScores = !blitz || label.getBoundingClientRect().bottom <= document.querySelector('.hud-scores').getBoundingClientRect().top;
        return { opacity: getComputedStyle(label).opacity, fades, clearOfScores };
      })).jsonValue();
      assert.deepEqual(penalty, { opacity: '1', fades: false, clearOfScores: true }, `Time penalty remains opaque and clear of scores (${reducedMotion})`);
    }
    await page.emulateMedia({ reducedMotion: null });
    await clickIfPresent(page, '#btnPause', 300);
    failures.push(...await scan(page, 'pause'));
    await clickIfPresent(page, '#btnResume', 200);
    failures.push(...await scan(page, 'round completion cue', true));
    await page.waitForFunction(() => document.querySelector('#results')?.classList.contains('active'), null, { timeout: 5000 });
    await page.waitForTimeout(1200);
    failures.push(...await scan(page, 'results'));
    if (await page.locator('#btnResContinueNo').isVisible()) {
      await page.locator('#btnResContinueNo').click();
      await page.locator('#resNormalBtns').waitFor({ state: 'visible' });
      failures.push(...await scan(page, 'settled results'));
    }
  }

  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.locator('#hub.active .hub-game-list').waitFor();
  failures.push(...await scan(page, 'game selection'));
  for (const file of ['privacy-policy.html', 'terms-of-service.html']) {
    for (const lang of ['de', 'en']) {
      await page.goto(new URL(`${file}?lang=${lang}`, baseUrl).href, { waitUntil: 'networkidle' });
      failures.push(...await scan(page, `${file}/${lang}`));
    }
  }
  await context.close();
  await checkForcedColors(browser, baseUrl);
  await browser.close();
  if (staticServer) await staticServer.close();

  if (failures.length) {
    console.error(`\nDOM contrast audit failed: ${failures.length} failures.`);
    process.exit(1);
  }
  console.log('\nDOM contrast audit passed.');
}

run().catch(err => {
  console.error('DOM contrast audit crashed:', err);
  process.exit(1);
});
