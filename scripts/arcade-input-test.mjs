// Native touch/keyboard regression on the source game. Observe the input sent
// to GameScreen, forwarding it unchanged; hold one task open to test every ray.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { startStaticServer } from './lib/static-server.mjs';

const server = await startStaticServer({ root: '.', port: 0 });
const browser = await chromium.launch();
const decks = ['klassik', 'mathe', 'memo'];
const corners = ['ul', 'ur', 'dl', 'dr'];
const letters = ['KeyQ', 'KeyE', 'KeyZ', 'KeyC'];
const numpad = ['Numpad7', 'Numpad9', 'Numpad1', 'Numpad3'];
const arrows = { '←': [-1, 0, 'ArrowLeft'], '→': [1, 0, 'ArrowRight'],
  '↑': [0, -1, 'ArrowUp'], '↓': [0, 1, 'ArrowDown'] };

function unit(from, to) {
  const x = to.x - from.x, y = to.y - from.y, length = Math.hypot(x, y);
  return { x: x / length, y: y / length };
}
function offset(from, dx, dy) { return { x: from.x + dx, y: from.y + dy }; }

async function check(mode, lang, width, height) {
  const page = await browser.newPage({ viewport: { width, height }, locale: lang,
    isMobile: true, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce' });
  try {
    const cdp = await page.context().newCDPSession(page);
    async function stroke(from, to) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [to] });
      await page.clock.runFor(24);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    async function expectInput(expected, action, label) {
      await action();
      const actual = await page.evaluate(() => inputLog.splice(0));
      if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        console.error(await page.evaluate(async () => {
          const { default: { swipe } } = await import('/js/appState.js');
          return { start: [swipe._sx, swipe._sy], deckBelow: swipe._deckBelow,
            targets: swipe._hitRects?.map(({dir, rect}) => [dir, rect.toJSON()]),
            viewport: [innerWidth, innerHeight, visualViewport.scale, visualViewport.offsetLeft, visualViewport.offsetTop] };
        }));
      }
      assert.deepEqual(actual, expected, `${mode} ${width}×${height}: ${label}`);
    }
    async function center(selector) {
      const r = await page.locator(selector).boundingBox();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }
    const pad = dir => `#game .corner-shape[data-dir="${dir}"]`;
    await page.addInitScript(lang => {
      localStorage.setItem('scsQa', '1');
      localStorage.setItem('scsQaPerfTier', 'low');
      localStorage.setItem('scs_save:guest', JSON.stringify({ onboardingCompleted: true,
        settings: { language: lang, tutorialDone: true, sound: false, music: false } }));
    }, lang);
    await page.clock.install();
    await page.goto(`${server.baseUrl}?view=arcade`);
    await page.locator('#btnGuest').click();
    await page.locator('#home.active').waitFor();
    if (['klassik', 'mathe'].includes(mode)) {
      await page.locator('#btnAllModes').click();
      assert.equal(await page.locator('[data-mode-choice=expert] .mode-choice-task').innerText(),
        lang === 'de' ? 'Gleiche Form im Ring finden' : 'Find the matching shape in the ring');
      await page.keyboard.press('Escape');
    }
    await page.evaluate(mode => __SCS_QA__.setGameSelection(mode, mode === 'mix' ? 'blitz' : 'endless'), mode);
    await page.locator('#btnPlay').click();
    await page.locator('#game.active').waitFor();
    if (await page.locator('#modeInstructionOverlay.active').count()) await page.locator('#btnStartAfterInstruction').click();
    await page.waitForFunction(mode => mode === 'sequenz' ? document.querySelector('#resonanceStage[data-phase=recall]') :
      __SCS_QA__.gameState()?.stimulusAge > 150, mode);
    // The test runner must send pauseAt back across the browser connection
    // before this instant. Leave headroom for rendering the first frame.
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 500)));
    await page.evaluate(async () => {
      const { default: app } = await import('/js/appState.js');
      globalThis.inputLog = [];
      for (const [callback, kind] of [['onSwipe', 'answer'], ['onCornerTap', 'tap'], ['onSwipeRejected', 'reject']]) {
        const handle = app.swipe[callback];
        app.swipe[callback] = (...args) => { inputLog.push([kind, args[0] ?? null]); handle(...args); };
      }
    });

    if (decks.includes(mode) || mode === 'wissen') {
        const deckBelow = mode === 'wissen' ? height >= 720 : mode !== 'klassik' && width < 700;
        const from = await center('#centerPlatform');
        const rays = {};
        const state = await page.evaluate(() => __SCS_QA__.gameState());
        const directions = width === 320 ? [state.direction, ...corners.filter(dir => dir !== state.direction)] : corners;
        for (const dir of directions) {
          const to = await center(pad(dir));
          assert.equal(to.x < from.x, dir.endsWith('l'), `${mode}/${width}: target on its named side`);
          assert.equal(to.y > from.y, deckBelow || dir.startsWith('d'), `${mode}/${width}: measured deck geometry`);
          rays[dir] = unit(from, to);
          const { x, y } = rays[dir];
          await expectInput([['answer', dir]], () => stroke(from, offset(from, x * 36, y * 36)), `${width}px, 36px flick to ${dir}`);
          if (width === 320 && dir === state.direction) {
            assert.equal(await page.evaluate(() => __SCS_QA__.gameState().correct), state.correct + 1, 'short flick scores in the round');
          }
        }
        if (deckBelow) {
          const mid = unit({ x: 0, y: 0 }, offset(rays.ur, rays.dr.x, rays.dr.y));
          await expectInput([['reject', null]], () => stroke(from, offset(from, mid.x * 36, mid.y * 36)), 'between the two right rows');
          await expectInput([['reject', null]], () => stroke(from, offset(from, 0, -36)), 'away from the entire deck');
        } else {
          await expectInput([['answer', 'ul']], () => stroke(from, offset(from, -36, -3)), 'shallow classic upper-left quadrant');
        }
    }
    if (mode === 'fokus') {
      const from = await center('#centerPlatform');
      const state = await page.evaluate(() => __SCS_QA__.gameState());
      for (const dir of [state.direction, ...corners.filter(dir => dir !== state.direction)]) {
        const [dx, dy, key] = arrows[await page.locator(pad(dir)).getAttribute('data-value')];
        await expectInput([['answer', dir]], () => stroke(from, offset(from, dx * 36, dy * 36)), key);
        if (dir === state.direction) {
          assert.equal(await page.evaluate(() => __SCS_QA__.gameState().correct), state.correct + 1, 'semantic flick scores in the round');
        }
        await expectInput([['answer', dir]], () => page.keyboard.press(key), key);
        const to = await center(pad(dir));
        await expectInput([['answer', dir]], () => stroke(from, to), `drop at ${dir}`);
        await expectInput([['tap', dir]], () => page.touchscreen.tap(to.x, to.y), `tap at ${dir}`);
      }
      const down = await page.locator('#game [data-content=fokus][data-value="↓"]').getAttribute('data-dir');
      const other = await page.locator(pad(down === 'dr' ? 'dl' : 'dr')).boundingBox();
      const end = { x: other.x + other.width / 2, y: other.y - 2 };
      await expectInput([['answer', down]], () => stroke(offset(end, 0, -36), end), 'release outside a pad stays semantic');
    }
    await page.locator(pad('ur')).focus();
    for (const keys of [letters, numpad]) {
      for (const [i, key] of keys.entries()) {
        await expectInput([['answer', corners[i]]], () => page.keyboard.press(key), `focused pad, ${key}`);
      }
    }
    if (mode === 'expert') {
      for (const [i, dir] of ['up', 'right', 'down', 'left'].entries()) {
        const key = ['Numpad8', 'Numpad6', 'Numpad2', 'Numpad4'][i];
        await expectInput([['answer', dir]], () => page.keyboard.press(key), `focused pad, ${key}`);
      }
    }
    const send = (type, point) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints:point ? [point] : []});
    if (width === 360) {
      const start = await center('#centerPlatform');
      const left = await center(pad('ul')), right = await center(pad('ur'));
      const r = await page.locator(pad('ur')).boundingBox();
      const edge = {x:right.x, y:r.y + r.height + 5};
      const preview = page.locator('#game .corner-shape.drag-over');
      await expectInput([], async () => {
        await send('touchStart', start);
        await send('touchMove', left);
        assert.equal(await preview.getAttribute('data-dir'), 'ul');
        await send('touchMove', right);
        assert.equal(await preview.getAttribute('data-dir'), 'ur');
        assert.deepEqual(await preview.boundingBox(), r, 'The highlighted key stays put');
        await send('touchMove', edge);
        assert.equal(await preview.count(), mode === 'fokus' ? 0 : 1, 'Only a held key tolerates lift jitter; Focus stays directional');
        await send('touchMove', offset(edge, 0, 10));
        assert.equal(await preview.count(), 0);
        await send('touchCancel');
      }, 'adjust, move clear, cancel');
      await expectInput([], async () => {
        await send('touchStart', start);
        await send('touchMove', right);
        await page.evaluate(() => window.dispatchEvent(new Event('resize')));
        await send('touchEnd');
        assert.equal(await preview.count(), 0);
      }, 'resizing while dragging cancels');
      await expectInput([], () => stroke(start,{x:width+15,y:left.y}), 'lifting beyond the screen cancels');
      if (mode !== 'fokus') {
        await expectInput([['answer','ur']], async () => {
          await send('touchStart', start);
          await send('touchMove', right);
          await send('touchMove', edge);
          await send('touchEnd');
        }, 'sliding 5px off a selected pad still uses that pad');
      }
    }
    if (mode === 'klassik') {
      const start = await center('#centerPlatform');
      const left = await center(pad('ul')), right = await center(pad('ur'));
      await expectInput([['reject', null]], () => stroke(start, offset(start, 0, -55)), 'straight between two targets');
      await expectInput([], async () => {
        await send('touchStart', start);
        await send('touchMove', left);
        assert.equal(await page.locator('.corner-shape.drag-over').getAttribute('data-dir'), 'ul');
        await send('touchMove', offset(start, -21, -18));
        await send('touchEnd');
      }, 'pulling the piece back to the middle cancels a drag');
      await expectInput([['answer','ur']], async () => {
        await send('touchStart', start);
        await send('touchMove', left);
        await send('touchMove', right);
        await send('touchEnd');
      }, 'changing the target before release answers only the final one');
      await expectInput([], async () => {
        await send('touchStart', start);
        await send('touchMove', right);
        await send('touchCancel');
      }, 'a system-cancelled touch leaves no answer');
      assert.equal(await page.locator('.drag-over').count(),0);
      await expectInput([], async () => {
        await page.mouse.move(start.x,start.y);
        await page.mouse.down();
        await page.mouse.move(left.x,left.y);
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        await page.mouse.up();
      }, 'releasing after a focus loss cannot answer');
      await page.locator('#btnPause').tap();
      await page.locator('#btnResume').focus();
      await expectInput([], () => page.keyboard.press('KeyQ'), 'paused');
      await page.locator('#btnPauseSettings').tap();
      await page.locator('#selectLang').focus();
      await expectInput([], () => page.keyboard.press('ArrowDown'), 'settings selector');
    }
    console.log(`PASS ${mode}/${lang}: native arcade inputs`);
  } finally { await page.context().close(); }
}

try {
  for (const [i, mode] of [...decks, 'beginner', 'expert', 'wissen', 'sequenz', 'stroop', 'fokus', 'chaos', 'mix'].entries()) {
    const sizes = decks.includes(mode) ? [[320, 568], [360, 640], [1024, 768]]
      : mode === 'wissen' ? [[411, 891], [360, 640]] : [[360, 640]];
    for (const [width, height] of sizes) await check(mode, i % 2 ? 'en' : 'de', width, height);
  }
} finally { await browser.close(); await server.close(); }
