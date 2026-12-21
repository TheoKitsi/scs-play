/* Real timed controls in every public arcade mode. The existing QA
   selector chooses otherwise locked modes; it never assigns a score or win. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { chromium, firefox, webkit } from 'playwright';
import { startStaticServer } from './lib/static-server.mjs';
import { MATERIAL_ASSETS } from '../js/engine/materialAssets.js';
import { arenaWorld } from '../js/renderers/arenaWorld.js';
import { publicModes } from './lib/arcade-modes.mjs';

const modes = process.env.SCS_ARCADE_MODES?.split(',') || publicModes;
const qaRoot = process.env.LOCALAPPDATA ? resolve(process.env.LOCALAPPDATA, 'Temp/opencode') : resolve(tmpdir(), 'opencode');
const out = process.env.SCS_REVIEW_OUT || resolve(qaRoot, 'scs-prism-arcade');
const server = process.env.SCS_BASE ? null : await startStaticServer({ root: 'docs', port: 0 });
const base = process.env.SCS_BASE || server.baseUrl;
const receipts = [];
await mkdir(out, { recursive: true });

// The preview uses the deck image. The live scene sits behind the engine.
async function checkDeck(page, file) {
  const finish = await page.evaluate(async file => {
    const image = new Image();
    image.src = file;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const light = (x, y) => data[(y * canvas.width + x) * 4];
    let sharp = 0, samples = 0;
    for (let y = 64; y < 448; y += 3) for (let x = 48; x < 336; x += 3) {
      if (Math.abs(light(x, y) - light(x + 2, y + 2)) > 6) sharp++;
      samples++;
    }
    return {
      sharpShare: sharp / samples,
      faceContrast: light(58, 70) - light(315, 420),
      sideContrast: light(190, 477) - light(190, 494),
    };
  }, file);
  assert.ok(finish.sharpShare < .01 && finish.faceContrast > 16 && finish.sideContrast > 20,
    `${file}: smooth face, directional light and visible material thickness: ${JSON.stringify(finish)}`);
}

try {
  for (const name of (process.env.SCS_BROWSERS || 'chromium').split(',')) {
    const browser = await ({ chromium, firefox, webkit })[name].launch();
    try {
      for (const mode of modes) {
          const viewport = mode === 'mathe' ? { width: 360, height: 640 } : { width: 412, height: 915 };
          const context = await browser.newContext({ viewport, locale: 'de-DE', hasTouch: true, serviceWorkers: 'block' });
        const errors = [];
        try {
          await context.addInitScript(({ tier, depth, theme }) => {
            localStorage.setItem('scsQa', '1');
            localStorage.setItem('scsQaPerfTier', tier);
            localStorage.setItem('scs_save:guest', JSON.stringify({ activeTheme: theme, settings: { tutorialDone: true, sound: false, music: false, arenaDepth: depth } }));
            globalThis.arcadeWatched = [];
            new MutationObserver(records => {
              for (const r of records) if (r.target.matches?.('#game .sequenz-flash') && !r.oldValue?.includes('sequenz-flash')) arcadeWatched.push(r.target.dataset.dir);
            }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
            window.addEventListener('error', e => console.error('[Arcade engine]', e.message));
            window.addEventListener('unhandledrejection', e => console.error('[Arcade rejection]', String(e.reason?.stack || e.reason)));
          }, { tier: mode === 'mathe' ? 'low' : 'high', depth: mode === 'klassik', theme: mode === 'mathe' ? 'ocean' : 'default' });
          const page = await context.newPage();
          page.on('pageerror', e => errors.push(e.message));
          page.on('console', msg => { if (msg.type() === 'error') errors.push(`${msg.text()} (${msg.location().url})`); });
          if (mode === 'sequenz') await page.emulateMedia({ reducedMotion: 'reduce' });
           await page.goto(`${base}?view=arcade`, { waitUntil: 'networkidle' });
           await page.locator('#btnGuest').click(); await page.waitForSelector('#home.active');
           await checkDeck(page, MATERIAL_ASSETS.decks[mode === 'mix' ? 'beginner' : mode]);
          await page.evaluate(mode => __SCS_QA__.setGameSelection(mode, mode === 'mix' ? 'blitz' : 'endless'), mode);
          if (mode === 'klassik') {
            // Hold the actual lazy request, then navigate normally. A late
            // engine download must not steal the settings screen or start twice.
            let release;
            const gate = new Promise(resolve => { release = resolve; });
             const arenaModule = /\/js\/(?:chunks\/ArcadeArena-[\w-]+|engine\/ArcadeArena)\.js$/;
             const requestSeen = page.waitForRequest(arenaModule);
             await page.route(arenaModule, async route => {
              await gate; await route.continue();
            });
            try {
              await page.locator('#btnPlay').click();
              await requestSeen;
              await page.locator('#btnPlay').click();
              await page.locator('#btnSettings').click();
            } finally { release(); }
            await page.waitForFunction(() => !document.querySelector('#btnPlay').hasAttribute('aria-busy'));
            assert.equal(await page.locator('#settings.active').count(), 1, 'Navigation cancels a pending game start');
            assert.equal(await page.locator('.arcade-engine-layer').count(), 0);
             await page.unroute(arenaModule);
            await page.locator('#settings .btn-back-bottom').click();
          }
          await page.locator('#btnPlay').click();
          await page.waitForSelector('#game.active');
          if (await page.locator('#modeInstructionOverlay.active').count()) await page.locator('#btnStartAfterInstruction').click();
          // Scene creation and the first POST_RENDER are separate, especially
          // on the capped low tier. Require an actual paint before sampling it.
          await page.waitForFunction(() => {
            const stage = __SCS_QA__.arcadeRendererState();
            return __SCS_QA__.gameState().running && stage?.ready && stage.targets > 0 && stage.renderedFrames > 0;
          }, null, { timeout: 15000 });
          const hasStations = ['mathe', 'wissen', 'memo'].includes(mode);
          if (hasStations && mode !== 'mathe') await page.waitForFunction(() => {
            const solid = __SCS_QA__.arcadeRendererState()?.solid;
            return solid?.draws > 0 || solid?.error;
          });
          const renderer = await page.evaluate(() => __SCS_QA__.arcadeRendererState());
          assert.equal(renderer.mode, mode); assert.equal(renderer.live, true);
          assert.equal(renderer.targets, mode === 'expert' ? 8 : 4);
          assert.ok(renderer.renderedFrames > 0, 'The engine must paint the real stage');
          assert.equal(renderer.fpsLimit, mode === 'mathe' ? 30 : 60);
          assert.equal(renderer.palette.floor, await page.locator('#game').evaluate(el => Number.parseInt(getComputedStyle(el).getPropertyValue('--surface').trim().slice(1), 16)), 'Engine architecture uses the selected theme, not a fixed substitute palette');
          assert.ok(renderer.pixels <= 1024 * 1536);
          assert.equal(renderer.material, true);
          assert.equal(renderer.materialFile, null);
          const scenery = await page.locator('.arcade-engine-layer').evaluate(el => getComputedStyle(el).backgroundImage);
          const tall = await page.evaluate(() => matchMedia('(max-aspect-ratio:3/4)').matches);
          const sorting = ['klassik','beginner','mix'].includes(mode);
          assert.match(scenery, tall || sorting ? /^linear-gradient\(/ : /^radial-gradient\(/);
          if (tall) {
            const size = await page.locator('.arcade-engine-layer').evaluate(el => getComputedStyle(el).backgroundSize);
            assert.match(size, /auto 74%$/, `${mode}: phone landscape keeps more of the illustration in view`);
          }
          assert.ok(scenery.includes(`/${arenaWorld(mode).room}`), `${mode}: location matches the catalog`);
          assert.equal(await page.locator('#game').getAttribute('data-arena-material'), mode);
          if (!hasStations) {
            assert.equal(renderer.solid, null, 'No mesh or material pass behind standalone stimuli');
            const faces = page.locator('#centerPlatform,#game .corner-shape:visible:not([data-content=stroop],.sequenz-flash,:focus-visible)');
            assert.ok(await faces.evaluateAll(nodes => nodes.every(node => {
              const style = getComputedStyle(node);
              return style.backgroundImage === 'none' && style.backgroundColor === 'rgba(0, 0, 0, 0)'
                && style.boxShadow === 'none' && style.borderStyle === 'none'
                && getComputedStyle(node, '::before').content === 'none';
            })), `${mode}: input rectangles have no idle painted body`);
          } else assert.equal(renderer.solid.enabled, mode !== 'mathe');
          if (hasStations && mode !== 'mathe') {
            assert.equal(renderer.solid.model, 'mesh-ggx');
            assert.equal(renderer.solid.error, null);
            assert.equal(renderer.solid.finish, 'normal-roughness-atlas');
            assert.equal(renderer.solid.resources.textureBytes, 512 * 128 * 4);
            assert.equal(renderer.solid.objects, renderer.targets + 1);
            assert.deepEqual(renderer.solid.kinds, { station: renderer.targets + 1 }, 'Reading surfaces and cards have no perimeter frame');
            assert.ok(renderer.solid.triangles <= 3500);
          }
          assert.equal(await page.locator('.arcade-engine-layer canvas').count(), 1);
          if (mode === 'mathe') {
            await page.waitForFunction(() => !__SCS_QA__.arcadeRendererState().loopRunning);
            const idleFrames = await page.evaluate(() => __SCS_QA__.arcadeRendererState().renderedFrames);
            await page.waitForTimeout(150);
            assert.equal(await page.evaluate(() => __SCS_QA__.arcadeRendererState().renderedFrames), idleFrames, 'A static live stage has no idle render loop');
          }
          if (mode === 'memo') {
            await page.waitForSelector('#game .corner-shape.memo-covered');
            assert.ok((await page.locator('#game .memo-covered').evaluateAll(nodes => nodes.map(el => el.getAttribute('aria-label'))))
              .every(label => /verdeckt/i.test(label)), 'The engine never reveals a covered Memo target');
            assert.ok(await page.locator('#game .memo-covered').evaluateAll(nodes => nodes.every(el => [...el.children].every(child => getComputedStyle(child).opacity === '0'))), 'A material skin cannot expose hidden Memo contents');
          }
          if (mode === 'stroop') {
            await page.waitForSelector('.stroop-display');
            assert.equal(await page.locator('#game .colorblind-pattern-mark:visible').count(), 0, 'Unassisted Stroop has no extra ink clues');
            assert.equal(await page.locator('.stroop-display').evaluate(el => getComputedStyle(el).textShadow), 'none', 'Ink is readable without the legacy neon halo');
            assert.equal(await page.locator('.stroop-display').evaluate(el => getComputedStyle(el).backgroundColor),
              'rgb(16, 16, 16)', 'Exact ink sits on the audited opaque neutral plate, independent of theme and specular highlights');
            assert.ok(await page.locator('#game [data-content="stroop"]').evaluateAll(nodes => nodes.every(el => el.style.backgroundColor === getComputedStyle(el).backgroundColor)), 'All answer swatches retain their exact assigned background colour');
          }
          if (mode === 'sequenz') {
            // Observe the live cue and its computed style in one browser task;
            // automation must not inspect the same target after its cue ended.
            const cue = await (await page.waitForFunction(() => {
              const el = document.querySelector('#game .sequenz-flash');
              if (!el) return false;
              const style = getComputedStyle(el);
              return { width: parseFloat(style.outlineWidth), style: style.outlineStyle, color: style.outlineColor, class: el.className };
            })).jsonValue();
            assert.ok(cue.width >= 3, `Reduced motion keeps the necessary watch cue: ${JSON.stringify(cue)}`);
            await page.waitForFunction(() => __SCS_QA__.arcadeRendererState()?.phase === 'recall');
          }
          else await page.waitForFunction(() => __SCS_QA__.gameState().stimulusId != null);
          const geometry = await page.locator('#game .corner-shape,#centerPlatform').evaluateAll(nodes => nodes.filter(n => n.offsetParent).map(n => {
            const r = n.getBoundingClientRect(); return [r.x, r.y, r.width, r.height];
          }));
          if (mode === 'klassik') {
            // Explicit pointer-depth fixture; native Chromium touch is also
            // exercised independently by presentation-release-test.
            const depth = await page.evaluate(async () => {
              document.querySelector('#game').dispatchEvent(new PointerEvent('pointermove', { clientX: 400, clientY: 850, isPrimary: true }));
              await new Promise(resolve => requestAnimationFrame(resolve));
              return __SCS_QA__.arcadeRendererState().depth;
            });
             assert.ok(depth.x > 0 && Math.abs(depth.x) <= 4 && Math.abs(depth.y) <= 3, `Only architecture has bounded opt-in depth: ${JSON.stringify(depth)}`);
          }
          await page.screenshot({ path: resolve(out, `${name}-${mode}.png`) });
          if (mode === 'sequenz') {
            const watched = await page.evaluate(() => arcadeWatched);
            assert.ok(watched.length >= 3);
            for (const dir of watched) {
              await page.locator(`#game .corner-shape[data-dir="${dir}"]`).tap();
              await page.waitForTimeout(150);
            }
          } else if (mode === 'mathe') {
            const equation = await page.locator('#centerShape .math-eq').innerText();
            const [, left, operator, right] = /^(\d+) ([+−]) (\d+)$/.exec(equation);
            const result = operator === '+' ? Number(left) + Number(right) : Number(left) - Number(right);
            const choice = page.locator('#game .corner-shape').filter({ hasText: new RegExp(`^${result}$`) });
            await choice.tap();
          } else if (mode === 'klassik') {
            const choices = page.locator('#game .corner-shape:visible .colorblind-pattern-mark:visible');
            assert.equal(await choices.count(), 0, 'The normal Farben palette has no overlay on its pigment');
            await page.emulateMedia({ forcedColors: 'active' });
            assert.deepEqual((await choices.allInnerTexts()).sort(), ['1','2','3','4'], 'System colors enable unique readable digits even without the alternate palette');
            const digit = await (await page.waitForFunction(() => {
              const age = __SCS_QA__.gameState().stimulusAge;
              return age >= 180 && age <= 450 && document.querySelector('#centerShape .colorblind-pattern-mark')?.innerText;
            })).jsonValue();
            await page.locator('#game .corner-shape:visible').filter({ has: page.getByText(digit, { exact: true }) }).tap();
            await page.waitForFunction(() => __SCS_QA__.gameState().correct === 1);
            await page.emulateMedia({ forcedColors: 'none' });
          } else {
            const state = await page.evaluate(() => __SCS_QA__.gameState());
            await page.waitForTimeout(mode === 'wissen' ? 1550 : 100);
            await page.locator(`#game .corner-shape[data-dir="${state.direction}"]`).tap();
          }
          await page.waitForFunction(() => __SCS_QA__.arcadeRendererState().hits > 0);
          assert.equal(await page.evaluate(() => __SCS_QA__.arcadeRendererState().effects), 0, 'Accepted hits leave the field still');
          assert.deepEqual(await page.locator('#game .corner-shape,#centerPlatform').evaluateAll(nodes => nodes.filter(n => n.offsetParent).map(n => {
            const r = n.getBoundingClientRect(); return [r.x, r.y, r.width, r.height];
          })), geometry, `${mode}: engine contact never moves an input rectangle`);
          await page.locator('#btnPause').click();
          assert.equal(await page.evaluate(() => __SCS_QA__.arcadeRendererState().live), false);
          assert.equal(await page.evaluate(() => __SCS_QA__.arcadeRendererState().loopRunning), false);
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await page.waitForFunction(() => __SCS_QA__.arcadeRendererState().reduced);
          assert.equal(await page.evaluate(() => __SCS_QA__.arcadeRendererState().effects), 0);
          assert.deepEqual(await page.evaluate(() => __SCS_QA__.arcadeRendererState().depth), { x: 0, y: 0 });
          assert.equal(await page.evaluate(() => __SCS_QA__.arcadeRendererState().loopRunning), false, 'Changing policy never wakes a paused engine');
          await page.locator('#btnResume').click();
          assert.equal(await page.evaluate(() => __SCS_QA__.arcadeRendererState().live), true);
          if (mode === 'klassik') {
            // Explicit lifecycle fixture, not a claim of physical GPU failure.
            const before = await page.evaluate(() => __SCS_QA__.gameState());
            await page.locator('.arcade-engine-layer canvas').evaluate(canvas => canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true })));
            await page.waitForSelector('#pauseOverlay.active');
            await page.waitForSelector('.arcade-engine-layer', { state: 'detached' });
            assert.equal(await page.locator('#game').getAttribute('data-arcade-engine'), null);
            await page.locator('#btnResume').click();
            await page.waitForFunction(id => __SCS_QA__.gameState().stimulusId !== id, before.stimulusId);
            const fallback = await page.evaluate(() => __SCS_QA__.gameState());
            await page.waitForTimeout(120);
            await page.locator(`#game .corner-shape[data-dir="${fallback.direction}"]`).tap();
            await page.waitForFunction(count => __SCS_QA__.gameState().correct > count, fallback.correct);
          }
          await page.locator('#btnPause').click(); await page.locator('#btnPauseQuit').click();
          await page.waitForSelector('#home.active');
          assert.equal(await page.locator('.arcade-engine-layer').count(), 0);
          assert.equal(await page.locator('#game').getAttribute('data-arena-material'), null, 'The material skin is disposed with its renderer');
          receipts.push({ browser: name, mode, renderer, fixedGeometry: true, realInput: true });
          assert.deepEqual(errors, [], `${name}/${mode}: no runtime errors`);
          console.log(`PASS ${name}/${mode}: engine stage, real input, fixed targets, pause, motion and disposal${mode === 'klassik' ? ', depth and graphics fallback' : ''}`);
        } finally { await context.close(); }
      }
    } finally { await browser.close(); }
  }
  await writeFile(resolve(out, 'arcade-engine-receipts.json'), JSON.stringify(receipts, null, 2));
} finally { await server?.close(); }
