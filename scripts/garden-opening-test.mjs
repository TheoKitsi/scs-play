import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { startStaticServer } from './lib/static-server.mjs';

const server = await startStaticServer({ root: process.env.SCS_TEST_ROOT || 'docs', port: 0 });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, locale: 'de-DE' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem('scsQa', '1'));
  const touch = await page.context().newCDPSession(page);
  async function stroke(dx, dy) {
    await page.locator('#pwArena .pw-loading').waitFor({ state: 'detached' });
    const r = await page.locator('#pwArena canvas').boundingBox();
    const x = r.x + r.width / 2, y = r.y + r.height * 508 / 560;
    for (const [type, scale] of [['touchStart',0],['touchMove',.5],['touchMove',1],['touchEnd',1]]) {
      await touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x:x + dx*scale, y:y + dy*scale }] });
    }
    await page.locator('#pwNext:not(:disabled)').waitFor();
  }
  await page.goto(server.baseUrl);
  await page.locator('.hub-game-list .hub-game-choice[data-action=garden]').tap();
  await page.waitForSelector('#pwArena canvas');
  await stroke(0, -40);
  await page.setViewportSize({width:320,height:568});
  await page.evaluate(()=>{document.documentElement.style.fontSize='24px';});
  const next = await page.locator('#pwNext').boundingBox();
  assert.ok(next.y >= 0 && next.y + next.height <= 568 && next.height >= 44, 'Next stays in view at 150% text');
  await page.setViewportSize({width:360,height:640});
  await page.reload();
  const resume = page.locator('.hub-game-list .hub-game-choice[data-action=resume]');
  assert.match(await resume.innerText(), /Level 2 · Hinter dem Stein/);
  await resume.tap();
  await page.waitForSelector('#pwArena canvas');
  assert.match(await page.locator('.pw-level-heading').innerText(), /Hinter dem Stein/);
  await page.setViewportSize({width:980,height:700});
  await page.locator('#pwArena .pw-loading').waitFor({state:'detached'});
  const laptopBoard = await page.locator('#pwArena canvas').boundingBox();
  assert.ok(laptopBoard.y >= 0 && laptopBoard.y + laptopBoard.height <= 700, 'The entire board fits on a short laptop screen');
  await page.setViewportSize({width:800,height:360});
  await page.locator('#pwResume').tap();
  await page.locator('#pwArena .pw-loading').waitFor({state:'detached'});
  const field = page.locator('#pwArena canvas');
  const landscape = await field.boundingBox();
  assert.ok(landscape.y >= 0 && landscape.y + landscape.height <= 360, 'The entire landscape ray and launcher fit without scrolling');
  await page.locator('.pw-hint summary').tap();
  assert.deepEqual(await field.boundingBox(), landscape, 'Reading the instrument panel keeps the board in place');
  // Final release differs from the last move: the mirror must receive the
  // release direction even if the device coalesced the last move sample.
  const x = landscape.x + landscape.width / 2, y = landscape.y + landscape.height * 508 / 560;
  await touch.send('Input.dispatchMouseEvent', {type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1});
  await touch.send('Input.dispatchMouseEvent', {type:'mouseMoved',x,y:y-30,buttons:1});
  await touch.send('Input.dispatchMouseEvent', {type:'mouseReleased',x:x+10,y:y-40,button:'left',buttons:0,clickCount:1});
  await page.locator('#pwNext:not(:disabled)').waitFor();
  await page.setViewportSize({width:360,height:640});
  await page.locator('#pwNext').tap();
  await page.locator('#pwQuickColors').tap();
  const task = await (await page.waitForFunction(() => {
    const state = globalThis.__SCS_QA__.gameState();
    return state.stimulusAge > 100 && state.stimulusAge < 350 && state;
  })).jsonValue();
  const target = page.locator(`#game .corner-shape[data-dir="${task.direction}"]`);
  const r = await target.boundingBox();
  const center = await page.locator('#centerPlatform').boundingBox();
  assert.ok(r.width >= 44 && r.height >= 44 && r.y >= 0 && r.y + r.height <= 640);
  assert.equal(r.y + r.height / 2 < center.y + center.height / 2, task.direction.startsWith('u'));
  assert.equal(r.x + r.width / 2 < center.x + center.width / 2, task.direction.endsWith('l'));
  await target.tap();
  await page.waitForFunction(() => __SCS_QA__.gameState().correct > 0);
  const missed = await (await page.waitForFunction(id=>{
    const state = __SCS_QA__.gameState();
    if (!state.direction || state.stimulusId === id || state.stimulusAge < 100) return false;
    const buttons = [...document.querySelectorAll('#game .corner-shape')].filter(b=>b.offsetParent);
    const picked = buttons.find(b=>b.dataset.dir!==state.direction);
    return {dir:picked.dataset.dir, picked:picked.getAttribute('aria-label'),
      correct:buttons.find(b=>b.dataset.dir===state.direction).getAttribute('aria-label')};
  },task.stimulusId)).jsonValue();
  await page.locator(`#game .corner-shape[data-dir="${missed.dir}"]`).tap();
  await page.locator('#results.active #btnOneMore').waitFor({ timeout: 50000 });
  await page.locator('#resDetails summary').tap();
  assert.equal(await page.locator('#reviewChoice').innerText(),missed.picked);
  assert.equal(await page.locator('#reviewSolution').innerText(),missed.correct);
  await page.locator('#resDetails summary').tap();
  await page.locator('#btnOneMore').tap();
  await page.waitForFunction(() => __SCS_QA__.gameState().running && document.querySelector('#game.active[data-quick-colors]'));
  assert.deepEqual(errors, []);
  console.log('PASS: fresh short touch stroke, saved bloom, mirror, timed one-thumb round and replay at 360×640');
} finally { await browser.close(); await server.close(); }
