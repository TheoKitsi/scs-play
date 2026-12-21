/** Compiled, deterministic presentation fixtures, NOT earned progression/FPS.
 * Identical frozen playheads/seeds support honest before/after pictures.
 * Real natural-round and 100-answer gates remain mandatory independently. */
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';
import { startStaticServer } from './lib/static-server.mjs';
import { publicModes } from './lib/arcade-modes.mjs';

const baseline = process.argv.includes('--baseline');
const server = process.env.SCS_BASE ? null : await startStaticServer({ root: process.env.SCS_ARENA_ROOT || 'docs', port: 0 });
const base = process.env.SCS_BASE || server.baseUrl;
const out = process.env.SCS_REVIEW_OUT && resolve(process.env.SCS_REVIEW_OUT, 'arena');
if (out) mkdirSync(out, { recursive: true });
const reports = [];
const modes = process.env.SCS_ARENA_MODES?.split(',') || publicModes;
const smallPhone = { width: 320, height: 568 };
const tallPhone = { width: 411, height: 891 };

async function checkMixSwitch(page, touch) {
  const pads = page.locator('#game .corner-shape:visible');
  const readPads = () => pads.evaluateAll(nodes => nodes.map(node => {
    const r = node.getBoundingClientRect();
    return { label: node.getAttribute('aria-label'), x: r.x, y: r.y, width: r.width, height: r.height };
  }));
  const initial = await readPads();
  assert.equal(initial.length, 4);
  const counts = () => page.evaluate(() => {
    const { total, correct } = __SCS_QA__.gameState();
    return [total, correct];
  });
  assert.deepEqual(await counts(), [0, 0]);
  // The actual rule changes after four tasks. The unused attribute points at
  // a different pad, so always matching by color would fail on the fifth tap.
  for (let i = 0; i < 6; i++) {
    const cue = i < 4 ? 'Farbe zuordnen' : 'Form zuordnen';
    await page.clock.runFor(i ? 500 : 160);
    const rule = page.locator('#modeRuleLabel:visible');
    assert.equal(await rule.innerText(), cue);
    assert.equal(await rule.getAttribute('data-beat'), i === 3 ? '4/4 → FORM' : `${i % 4 + 1}/4`);
    if (i === 3) assert.match(await page.locator('#a11yLive').textContent(), /Danach: Form zuordnen/);
    if (out && (i === 3 || i === 4)) {
      await page.screenshot({path:resolve(out, `mix-${page.viewportSize().width}-${i === 3 ? 'before' : 'after'}-switch.png`)});
    }
    const stimulus = await page.locator('#centerPlatform').getAttribute('aria-label');
    const [, prompt, color, shape] = /^([^:]+): ([^,]+), (.+)$/.exec(stimulus) || [];
    assert.equal(prompt, cue, `Accessible Mix prompt agrees with visible rule: ${stimulus}`);
    const targets = await readPads();
    assert.deepEqual(targets, initial, 'All four labelled targets stay in the same rectangles through the switch');
    const matchesColor = targets.filter(pad => pad.label.split(': ')[1]?.split(', ')[0] === color);
    const matchesShape = targets.filter(pad => pad.label.split(': ')[1]?.split(', ')[1] === shape);
    assert.equal(matchesColor.length, 1, `Unique target for ${color}`);
    assert.equal(matchesShape.length, 1, `Unique target for ${shape}`);
    assert.notEqual(matchesColor[0], matchesShape[0], 'Only the current rule resolves the competing matches');
    const selected = cue === 'Farbe zuordnen' ? matchesColor[0] : matchesShape[0];
    const x = selected.x + selected.width / 2, y = selected.y + selected.height / 2;
    if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
    assert.deepEqual(await counts(), [i + 1, i + 1], `One Mix input produces exactly one correct answer (${cue})`);
    assert.deepEqual(await readPads(), initial, 'Hit feedback keeps the four targets fixed');
  }
  console.log(`PASS Mix: ${touch ? 'touch' : 'mouse'} matched color → shape, six inputs / six hits, four fixed targets`);
}

async function checkFocusKeys(page) {
  const arrowKeys = { 0: 'ArrowRight', 90: 'ArrowDown', 180: 'ArrowLeft', 270: 'ArrowUp' };
  const positionKeys = { ul: 'KeyQ', ur: 'KeyE', dl: 'KeyZ', dr: 'KeyC' };
  const numpadKeys = { ul: 'Numpad7', ur: 'Numpad9', dl: 'Numpad1', dr: 'Numpad3' };
  const seen = new Set();
  // Keep a real pad focused, as after a keyboard or mouse selection.
  await page.locator('#game [data-content=fokus][data-dir=ul]').focus();
  for (let n = 0; n < 40 && seen.size < 12; n++) {
    const arrow = page.locator('#centerShape .fokus-center path');
    const transform = await arrow.getAttribute('transform');
    const [, angle] = /^rotate\((\d+) /.exec(transform);
    const matchingPad = page.locator(`#game .corner-shape:has(path[transform="${transform}"])`);
    const position = await matchingPad.getAttribute('data-dir');
    const key = [arrowKeys[angle], positionKeys[position], numpadKeys[position]].find(k => !seen.has(k)) || arrowKeys[angle];
    await page.keyboard.press(key);
    assert.equal(await matchingPad.evaluate(el => el.classList.contains('corner-correct')), true, `${key} selects the displayed center arrow`);
    seen.add(key);
    await page.clock.runFor(600);
  }
  assert.equal(seen.size, 12, 'Four semantic arrows, four letter keys and four diagonal numpad keys accepted');
}

async function checkChaosSamples(page) {
  const samples = await page.evaluate(() => {
    const center = document.querySelector('#centerShape .chaos-shape');
    const size = el => el.querySelector('svg').getBoundingClientRect().width;
    const face = center.querySelector('[data-material-face]').getBoundingClientRect();
    const corners = [...document.querySelectorAll('#game .chaos-corner-shape')];
    return {
      rule: document.querySelector('#game').dataset.focusRule,
      size: size(center), face: Math.min(face.width, face.height),
      match: size(corners.find(el => el.dataset.size === center.dataset.size)),
      marked: [center, ...corners].every(el => {
        const mark = getComputedStyle(el, '::after');
        return mark.content !== 'none' && parseFloat(mark.borderBottomWidth) >= 2 &&
          parseFloat(mark.borderLeftWidth) >= 2 && parseFloat(mark.borderRightWidth) >= 2;
      }),
      scale: ['tiny','small','medium','large'].map(s => size(corners.find(el => el.dataset.size === s))),
    };
  });
  assert.ok(samples.scale.every((px, i) => px >= 32 && (!i || px - samples.scale[i - 1] >= 8)), `Four distinct, readable Chaos sizes: ${samples.scale}`);
  if (samples.rule === 'size') {
    assert.ok(samples.marked, 'All five size samples have visible measurement brackets');
    assert.ok(Math.abs(samples.size - samples.match) < 1, 'Same size ruler on keys and plinth');
  } else {
    assert.ok(!samples.marked, 'Only the size rule needs measurement brackets');
    assert.ok(samples.face >= 44, `Decisive ${samples.rule} face measures ${samples.face}px`);
  }
  return samples.rule;
}

async function finishThroughMisses(page, mode, capture) {
  // Use real inputs and the engine's five round lives. No forced game-over,
  // injected score or result fixture; only the presentation clock is stepped.
  for (let misses = 0; misses < 5; misses++) {
    let target;
    for (let n = 0; n < 30 && !target; n++) {
      await page.clock.runFor(100);
      target = await page.evaluate(() => {
        const { direction, stimulusAge } = __SCS_QA__.gameState();
        return direction && stimulusAge >= 180
          ? [...document.querySelectorAll('#game .corner-shape')].find(el => el.offsetWidth && el.dataset.dir !== direction)?.dataset.dir : null;
      });
    }
    assert.ok(target, 'Each miss needs a new, open answer window');
    await page.locator(`#game [data-dir="${target}"].corner-shape`).tap();
    if (!misses) {
      await page.clock.runFor(40);
      const stamp = await page.locator('#game .corner-wrong').evaluate(el => getComputedStyle(el, '::after').content);
      assert.match(stamp, /×/);
      assert.equal(await page.locator('#gameNotice.visible').isVisible(), true);
      assert.equal(await page.locator('#game .mode-metric:visible').count(), 0, 'Life notice owns its footer');
      await capture('wrong');
    }
  }
  await page.clock.runFor(650);
  await page.locator('#results.active').waitFor();
  const summary = await page.locator('#resSummary').innerText();
  assert.match(summary, mode === 'memo' ? /Karten wiedergefunden: 1 \/ 6/ : /Rechnungen gelöst: 1 \/ 6/);
  await capture('result');
  await page.locator('#resDetails > summary').evaluate(el => el.click());
  assert.equal(await page.locator('#resReview').isVisible(), true);
  assert.match(await page.locator('#resMissSplit').innerText(), /Falsch gewählt: 5 · Ohne Eingabe: 0/);
}

// Run on the live task at the frozen playhead, before feedback replaces it.
// Compare rendered lines, not the bounds of full-screen scenery/wrappers.
async function checkTask(page, mode, phase) {
  const viewportSize = page.viewportSize();
  const issues = await page.evaluate(({ mode, phase, viewportSize }) => {
    const game = document.querySelector('#game.active');
    const issues = [];
    if (innerWidth !== viewportSize.width || innerHeight !== viewportSize.height) issues.push(`Unexpected viewport: ${innerWidth}×${innerHeight}`);
    const visible = el => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const pads = [...game.querySelectorAll('.corner-shape')].filter(visible);
    if (pads.length !== (mode === 'expert' ? 8 : 4)) issues.push(`${pads.length} visible pads`);
    const center = game.querySelector('#centerPlatform');
    const controls = mode === 'memo' && phase === 'watch' ? pads : [...pads, center];
    const name = el => el.dataset.dir || el.id || el.tagName;
    const outside = (a, b) => a.left < b.left - 1 || a.right > b.right + 1 || a.top < b.top - 1 || a.bottom > b.bottom + 1;
    const viewport = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    if (mode === 'beginner') {
      for (const pad of pads) {
        const face = pad.querySelector('[data-material-face]');
        const stone = face.getBoundingClientRect();
        const key = pad.getBoundingClientRect();
        if (outside(stone, key) || Math.min(stone.width, stone.height) < .72 * Math.min(key.width, key.height)) {
          issues.push(`${name(pad)}: the shape must fill its key without clipping`);
        }
        const rgb = getComputedStyle(face).fill.match(/\d+/g).map(Number);
        if (Math.max(...rgb) - Math.min(...rgb) > 40) issues.push(`${name(pad)}: saturated pigment competes with the shape`);
      }
    }
    const overlaps = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
      Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
    for (const el of controls) {
      const r = el.getBoundingClientRect();
      if (outside(r, viewport) || r.width < 44 || r.height < 44) issues.push(`${name(el)} lacks an on-screen 44px target`);
      // Watch is a visual cue, not an open answer window.
      if (phase === 'watch') continue;
      for (const [x, y] of [[.5, .5], [.25, .5], [.75, .5], [.5, .25], [.5, .75]]) {
        const hit = document.elementFromPoint(r.left + x * r.width, r.top + y * r.height);
        if (!el.contains(hit)) { issues.push(`${name(el)} blocked at ${x},${y} by ${hit ? name(hit) : 'nothing'}`); break; }
      }
    }

    // A pointer-transparent caption can still cover an answer. A wrapped quiz
    // line can extend beyond its decorative plinth without actually clipping.
    // Measure each text fragment against its clipping ancestors and other tasks.
    const copy = [...game.querySelectorAll('#modeIndicator, #modeDetail, #gameNotice, #modeRuleLabel, .hud-score-group, #hudTimer')];
    if (!game.querySelector('#modeDetail')) issues.push('Missing shared #modeDetail host');
    // Status may intentionally share the plinth with a sequence counter. Its
    // text must clear the actual glyphs/shape, not an empty part of the plinth.
    const occupied = pads.map(root => ({ root, r: root.getBoundingClientRect() }));
    if (controls.includes(center)) {
      for (const svg of center.querySelectorAll('#centerShape svg')) {
        if (visible(svg)) occupied.push({ root: center, r: svg.getBoundingClientRect() });
      }
    }
    for (const root of [...controls, ...copy]) {
      let hasText = false;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node; (node = walker.nextNode());) {
        const el = node.parentElement;
        if (!node.textContent.trim() || el.closest('svg,.sr-only') || !visible(el)) continue;
        // An accessible-only instruction can coexist with its visual readout.
        let clippedAway = false;
        for (let p = el; p && p !== game; p = p.parentElement) {
          if (getComputedStyle(p).clipPath === 'inset(50%)') { clippedAway = true; break; }
        }
        if (clippedAway) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const r of range.getClientRects()) {
          if (!r.width || !r.height) continue;
          hasText = true;
          const label = `${name(root)} "${node.textContent.trim()}"`;
          if (outside(r, viewport)) issues.push(`${label} outside viewport: x=${r.x}, y=${r.y}, w=${r.width}, h=${r.height}`);
          for (let parent = el; parent && parent !== game; parent = parent.parentElement) {
            const style = getComputedStyle(parent), box = parent.getBoundingClientRect();
            if ((/hidden|clip|auto|scroll/.test(style.overflowX) && (r.left < box.left - 1 || r.right > box.right + 1)) ||
                (/hidden|clip|auto|scroll/.test(style.overflowY) && (r.top < box.top - 1 || r.bottom > box.bottom + 1))) {
              issues.push(`${label} clipped by ${name(parent)}`); break;
            }
          }
          for (const other of occupied) {
            if (root !== other.root && !root.contains(other.root) && !other.root.contains(root) && overlaps(r, other.r)) {
              issues.push(`${label} overlaps ${name(other.root)}`);
            }
          }
          occupied.push({ root, r });
        }
      }
      if (['mathe','wissen'].includes(mode) && controls.includes(root) && !hasText) issues.push(`${name(root)} has no visible task text`);
    }
    return issues;
  }, { mode, phase, viewportSize });
  assert.deepEqual(issues, [], `${mode}/${phase} at ${viewportSize.width}×${viewportSize.height}: task must remain readable and reachable`);
}

try {
  for (const engine of (process.env.SCS_BROWSERS || 'chromium').split(',')) {
    const browser = await ({ chromium, firefox, webkit })[engine].launch();
    try {
      for (const viewport of [{ width: 360, height: 640 }, { width: 1440, height: 900 }]) {
        for (const mode of modes) {
          const context = await browser.newContext({ viewport, deviceScaleFactor: 1, locale: 'de-DE', serviceWorkers: 'block',
            hasTouch: viewport.width < 768, ...(engine === 'firefox' ? {} : { isMobile: viewport.width < 768 }) });
          try {
            await context.addInitScript(() => {
              localStorage.setItem('scsQa', '1'); localStorage.setItem('scsQaPerfTier', 'high');
              localStorage.setItem('scs_save:guest', JSON.stringify({ settings: { tutorialDone: true, sound: false, music: false },
                onboardingCompleted: true }));
              globalThis.__watchedDirections = [];
              new MutationObserver(records => {
                for (const record of records) {
                  if (record.target.matches?.('#game .sequenz-flash') && !record.oldValue?.includes('sequenz-flash')) __watchedDirections.push(record.target.dataset.dir);
                }
              }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
            });
            const page = await context.newPage();
            const checkRound = !baseline && viewport.width === 360 && ['memo', 'mathe'].includes(mode);
            if (checkRound) await page.emulateMedia({ reducedMotion: 'reduce' });
            const capture = async step => {
              if (out) await page.screenshot({ path: resolve(out, `${engine}-${page.viewportSize().width}-${mode}-${step}.png`) });
            };
            const checkEnlargedDialog = async (selector, step) => {
              await page.setViewportSize(smallPhone);
              await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
              await page.clock.runFor(64);
              const dialog = page.locator(selector);
              const horizontalOverflow = await dialog.evaluate(el => el.scrollWidth - el.clientWidth);
              assert.ok(horizontalOverflow <= 1, `${step} reflows on a narrow phone`);
              await capture(`${step}-large-type`);
              await page.evaluate(() => document.documentElement.style.removeProperty('font-size'));
              await page.setViewportSize(viewport);
            };
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            await page.goto(`${base}?view=arcade`, { waitUntil: 'networkidle' });
            await page.locator('#btnGuest').click();
            await page.locator('#home.active').waitFor();
            await page.waitForTimeout(1000);
            for (let i = 0; i < 3; i++) {
              const hint = page.locator('.onboarding-overlay.active .onboarding-btn-ok');
              if (!await hint.isVisible()) break;
              await hint.click(); await page.waitForTimeout(400);
            }
            const time = new Date('2026-10-19T12:00:00Z');
            await page.clock.install({ time });
            await page.clock.pauseAt(new Date(time.getTime() + 1000));
            // GameEngine seeds mulberry32 from Date.now(), independently of
            // decorative Math.random. Pin that seed too; timers/performance
            // still advance. This is an explicit presentation fixture only.
            await page.clock.setFixedTime(time);
            // Constant fixture RNG isolates task choice from decorative RNG
            // consumption between versions; never used in the real-play gate.
             await page.evaluate(mode => { Math.random = () => .37; __SCS_QA__.setGameSelection(mode, mode === 'mix' ? 'blitz' : 'endless'); document.querySelector('#btnPlay').click(); }, mode);
             // Engine/module download is real asynchronous work, not part of
             // the fixture's virtual countdown budget. Do not race cold WebKit.
             await page.waitForSelector('#game.active,#tutorial.active');
            if (await page.locator('#modeInstructionOverlay.active').count()) await page.evaluate(() => document.querySelector('#btnStartAfterInstruction').click());
            let started = false;
            let sawWatch = false;
            let briefing = '';
            for (let i = 0; i < 100; i++) {
              await page.evaluate(() => {
                document.querySelector('#modeInstructionOverlay.active #btnStartAfterInstruction')?.click();
                document.querySelector('#tutorial.active #btnTutorialSkip')?.click();
              });
              await page.clock.runFor(100);
              if (checkRound && !briefing && await page.locator('#countdownOverlay.active #countdownNum:visible').count()) {
                briefing = await page.locator('.round-count-guide').innerText();
                assert.equal(await page.locator('#countdownOverlay[aria-live], #countdownOverlay [aria-live]').count(), 1);
                assert.equal(await page.locator('#countdownNum').getAttribute('role'), 'timer');
                 await capture('countdown');
                 await checkEnlargedDialog('#countdownOverlay', 'countdown');
                assert.ok(briefing && await page.locator('#countdownNum').innerText(), 'Visible countdown needs a rule and number');
              }
              if (!baseline && !sawWatch && mode === 'memo' && await page.locator('#resonanceStage[data-phase="watch"]').count()) {
                sawWatch = true;
                assert.match(await page.locator('#deckInstruction').innerText(), /Merk dir/);
                if (checkRound) await capture('watch');
                if (viewport.width === 360) {
                  await page.setViewportSize(smallPhone);
                  await checkTask(page, mode, 'watch');
                  await page.setViewportSize(viewport);
                }
              }
              started = await page.evaluate(mode => __SCS_QA__.gameState().running &&
                (mode === 'sequenz' ? document.querySelector('.sequenz-flash') != null : __SCS_QA__.gameState().stimulusId != null), mode);
              if (!baseline && mode === 'mathe' && await page.evaluate(() => __SCS_QA__.gameState().running)) {
                assert.ok(started, 'Math opens directly on the first playable equation');
                assert.match((await page.locator('#centerShape .math-eq').innerText()).trim(), /^\d+ [+\u2212×÷] \d+$/);
                assert.equal(await page.locator('#game .corner-shape:visible .corner-text').count(), 4);
                await checkTask(page, mode, 'first');
                await capture('first');
              }
              if (started) break;
            }
            assert.ok(started, `${mode}: real start/countdown reaches a live task`);
            // CSS entry fades use the browser animation clock, not the mocked
            // JS clock. Settle only construction/cover fades in BOTH builds;
            // never hide overlays or finish essential watched-pad flashes.
            await page.evaluate(() => {
              for (const animation of document.querySelector('#game').getAnimations({ subtree: true })) {
                if (animation instanceof CSSTransition || ['memoCoverPop', 'memoRevealPulse', 'stimulusReveal'].includes(animation.animationName)) animation.finish();
              }
            });
            const geometry = await page.evaluate(() => {
              const rect = el => { const r = el.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; };
              const targets = [...document.querySelectorAll('#game .corner-shape,#centerPlatform')].filter(el => el.offsetParent);
              return targets.map(rect);
            });
            reports.push({ engine, viewport, mode, geometry, state: await page.evaluate(() => __SCS_QA__.gameState()),
              task: await page.evaluate(() => ({ text: document.querySelector('#centerShape').textContent,
                label: document.querySelector('#centerPlatform').getAttribute('aria-label'),
                faces: [...document.querySelectorAll('#game [data-material-face]')].map(el => el.getAttribute('fill')),
                silhouettes: [...document.querySelectorAll('#game [data-material-face]')].map(el => el.innerHTML),
                arrows: [...document.querySelectorAll('#centerShape .direction-icon path')].map(el => [el.getAttribute('d'), el.getAttribute('transform')]) })) });
            if (out) await page.screenshot({ path: resolve(out, `${engine}-${viewport.width}-${mode}.png`) });
            if (!baseline) {
              const view = await page.evaluate(() => ({ phase: document.querySelector('#resonanceStage').dataset.phase,
                mode: document.querySelector('#game').dataset.arenaMode,
                read: getComputedStyle(document.querySelector('#centerShape')).opacity,
                overlay: document.querySelectorAll('#rushText,#comboText,.fever-overlay').length,
                label: document.querySelector('#arenaPhaseLabel').textContent }));
              assert.equal(view.mode, mode);
              assert.equal(view.overlay, 0, 'No central WATCH/GO or fever celebration obscures tasks');
              assert.ok(view.phase && view.label);
              assert.equal(await page.locator('#game :is(#deckInstruction,#modeRuleLabel):visible').count(), 1, 'One live task instruction');
              if (['memo', 'sequenz'].includes(mode)) {
                assert.equal(view.label, 'Faktor');
                assert.equal(await page.locator('#gameNotice.visible[data-kind=memory]').count(), 0);
              }
              if (checkRound) {
                assert.ok(briefing, 'Normal start passes through countdown');
                await page.locator('#btnPause').tap();
                await page.locator('#pauseOverlay.active').waitFor();
                const rule = await page.locator('.pause-rule').innerText();
                assert.equal(rule, mode === 'memo' ? 'Wo war das Symbol?' : briefing);
                 await capture('pause');
                 await checkEnlargedDialog('#pauseOverlay .pause-panel', 'pause');
                await page.locator('#btnResume').tap();
                assert.equal(await page.locator('#pauseOverlay.active').count(), 0);
              }
              if (mode === 'mathe') {
                const sizes = await page.evaluate(() => ['.math-eq', '.corner-shape[data-content=math] .corner-text', '#modeRuleLabel'].map(s =>
                  parseFloat(getComputedStyle(document.querySelector(s)).fontSize)));
                assert.ok(sizes[0] > sizes[1] && sizes[1] >= sizes[2] * 1.8, `Task, answer, guide font hierarchy: ${sizes}`);
                reports.at(-1).fontPx = sizes;
              }
              const phone = viewport.width === 360;
              if (phone) {
                await page.setViewportSize(tallPhone);
                await page.clock.runFor(64);
                await checkTask(page, mode, view.phase);
                const head = await page.locator('#game .hud').boundingBox();
                assert.ok(head.height < tallPhone.height * .18, `${mode}: compact phone header, got ${head.height}px`);
                await capture('task');
                await page.setViewportSize(smallPhone);
                await page.waitForFunction(height => document.querySelector('#game').clientHeight === height, smallPhone.height, { polling: 30, timeout: 3000 });
                await checkTask(page, mode, view.phase);
                if (mode === 'chaos') await checkChaosSamples(page);
                await capture('task');
              }
              await page.emulateMedia({ reducedMotion: 'reduce' });
              await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
              for (const size of phone ? [viewport, tallPhone, smallPhone] : [viewport]) {
                if (phone) await page.setViewportSize(size);
                await page.waitForFunction(height => document.querySelector('#game').clientHeight === height, size.height, { polling: 30, timeout: 3000 });
                // Resize clears the canvas before its coalesced measurement
                // wakes Phaser. Allow the measurement and the next capped
                // render to finish, including on the 30-FPS fallback.
                await page.clock.runFor(80);
                await capture('large-type');
                await checkTask(page, mode, view.phase);
                if (mode === 'chaos') await checkChaosSamples(page);
              }
              await page.evaluate(() => document.documentElement.style.removeProperty('font-size'));
              if (!checkRound) await page.emulateMedia({ reducedMotion: 'no-preference' });
              await page.clock.runFor(32);
              const answer = async dir => {
                const pad = page.locator(`#game .corner-shape[data-dir="${dir}"]`);
                if (!phone) return pad.evaluate(el => el.click());
                // Coordinate input has no force, scroll, or auto-retry. An
                // intercepting overlay must receive the touch if one exists.
                const r = await pad.boundingBox();
                await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
              };
              if (mode === 'memo') {
                assert.equal(sawWatch, true, 'Memo watch status exists for its full real preview');
                assert.equal(view.phase, 'recall');
                assert.equal(await page.locator('#game .corner-shape.memo-covered').count(), 4);
              }
              if (mode === 'sequenz') {
                assert.equal(view.phase, 'watch');
                await page.emulateMedia({ reducedMotion: 'reduce' });
                await page.clock.runFor(20);
                assert.ok(await page.locator('#game .sequenz-flash').evaluate(el => parseFloat(getComputedStyle(el).outlineWidth) >= 3), 'Reduced motion retains the essential watched-pad cue');
                await page.emulateMedia({ reducedMotion: 'no-preference' });
                for (let i = 0; i < 100 && !await page.locator('#resonanceStage[data-phase="recall"]').count(); i++) await page.clock.runFor(100);
                assert.equal(await page.locator('#resonanceStage[data-phase="recall"]').count(), 1);
                if (phone) await checkTask(page, mode, 'recall');
                const watched = await page.evaluate(() => __watchedDirections);
                assert.equal(watched.length, 3, 'Watch cues remain distinct, including repeated directions');
                for (const direction of watched) {
                  await page.clock.runFor(180);
                  await answer(direction);
                }
                await page.clock.runFor(40);
                assert.equal(await page.locator('#resonanceStage[data-phase="ready"]').count(), 1, 'Completion is not mislabeled as watching a sequence not yet shown');
              }
              if (mode !== 'sequenz') assert.equal(Number(view.read), 1);
              const state = await page.evaluate(() => __SCS_QA__.gameState());
               if (mode === 'mix') {
                 await checkMixSwitch(page, phone);
               } else if (state.stimulusId != null) {
                 if (mode === 'wissen') {
                   await answer(state.direction);
                   assert.match(await page.locator('#gameNotice').innerText(), /Lesezeit|Reading time/);
                   assert.equal(await page.locator('#game .corner-correct,#game .corner-wrong').count(), 0);
                 }
                 await page.clock.runFor(mode === 'wissen' ? 1600 : 180);
                await answer(state.direction);
                const hit = await page.evaluate(() => ({ kind: document.querySelector('.corner-correct')?.dataset.impact,
                  state: __SCS_QA__.gameState() }));
                assert.equal(hit.state.correct, 1, `${mode}: a normal answer drives feedback ${JSON.stringify({ before: state, hit })}`);
                assert.ok(['good', 'perfect', 'bonus'].includes(hit.kind));
                if (checkRound) {
                  await page.clock.runFor(40);
                  assert.match(await page.locator('#game .corner-correct').evaluate(el => getComputedStyle(el, '::after').content), /✓/);
                  await capture('correct');
                }
                if (mode === 'memo') {
                  const badge = await page.locator('#game .memo-covered.corner-correct').evaluate(el => {
                    const style = getComputedStyle(el, '::after');
                    return { left: style.left, top: style.top, right: style.right, bottom: style.bottom,
                      width: parseFloat(style.width), slot: el.clientWidth };
                  });
                  assert.equal(badge.left, '0px'); assert.equal(badge.right, '0px');
                  assert.equal(badge.top, '0px'); assert.equal(badge.bottom, '0px');
                  assert.ok(Math.abs(badge.width - badge.slot) <= 1, 'Covered-memory answer feedback stays centered, not in a conflicting corner badge');
                }
                await page.clock.runFor(500);
                if (phone && mode === 'fokus') await checkFocusKeys(page);
                if (phone && mode === 'chaos') {
                  await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
                  let matched = false;
                  for (let n = 0; n < 40 && !matched; n++) {
                    const state = await page.evaluate(() => __SCS_QA__.gameState());
                    let chosen = state.direction;
                    if (await page.locator('#centerShape .chaos-shape').count() && await checkChaosSamples(page) === 'size') {
                      await capture('size-comparison');
                      const sample = await page.locator('#centerShape .chaos-shape svg').boundingBox();
                      chosen = await page.locator('#game .chaos-corner-shape svg').evaluateAll((svgs, width) =>
                        svgs.find(svg => Math.abs(svg.getBoundingClientRect().width - width) < 1).closest('button').dataset.dir, sample.width);
                      matched = true;
                    }
                    await answer(chosen);
                    assert.equal(await page.evaluate(() => __SCS_QA__.gameState().correct), state.correct + 1);
                    await page.clock.runFor(600);
                  }
                  assert.ok(matched, 'Real touch correctly matched the plinth to a key by rendered size');
                  await page.evaluate(() => document.documentElement.style.removeProperty('font-size'));
                }
              }
              if (phone) {
                await page.setViewportSize(viewport);
                // Chromium can deliver the dynamic viewport resize after the
                // DevTools command resolves (not on the virtual game clock).
                await page.waitForFunction(height => document.querySelector('#game').clientHeight === height, viewport.height, { polling: 30, timeout: 3000 });
              }
              assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#game .corner-shape,#centerPlatform')].filter(el => el.offsetParent).map(el => {
                const r = el.getBoundingClientRect(); return [r.x, r.y, r.width, r.height];
              })), geometry, 'Phases/confirmation never move hit rectangles');
              if (mode === 'chaos') {
                const sizing = await page.locator('#game .chaos-rule-badge .ui-icon').evaluate(el => ({ width: el.getBoundingClientRect().width, height: el.getBoundingClientRect().height }));
                assert.ok(sizing.width <= 16 && sizing.height <= 16, 'Compact rule icons must not inherit legacy 60px task sizing');
              }
              await page.setViewportSize({ width: 320, height: 568 });
              await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
              const reflow = await page.locator('#arenaPhase').evaluate(el => {
                const r = el.getBoundingClientRect();
                return r.left >= 0 && r.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth;
              });
              assert.ok(reflow, 'Enlarged phase status stays within a narrow viewport');
              if (checkRound) {
                await page.evaluate(() => document.documentElement.style.removeProperty('font-size'));
                await page.setViewportSize(viewport);
                await finishThroughMisses(page, mode, capture);
              }
            }
            assert.deepEqual(errors, []);
          } finally { await context.close(); }
        }
        console.log(`PASS ${engine} ${viewport.width}: ${modes.length} world fixtures, fixed hit geometry, state and readable tasks${!baseline && viewport.width === 360 ? '; 320×568 touch answers and task clearance' : ''}`);
      }
    } finally { await browser.close(); }
  }
  if (out) writeFileSync(resolve(out, 'fixtures.json'), JSON.stringify({ baseline, base, fixtureOnly: true, reports }, null, 2));
} finally { if (server) await server.close(); }
