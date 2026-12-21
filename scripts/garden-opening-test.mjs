import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { startStaticServer } from './lib/static-server.mjs';

const server = await startStaticServer({ root: process.env.SCS_TEST_ROOT || 'docs', port: 0 });
const browser = await chromium.launch();
async function checkAndroidFullscreen() {
  const page = await browser.newPage({ viewport: { width: 411, height: 891 }, isMobile: true, hasTouch: true });
  try {
    await page.goto(server.baseUrl);
    const garden = page.locator('.hub-game-list [data-action=garden]');
    await garden.waitFor();
    // Keep the compiled Capacitor plugin; simulate only Android's native bridge.
    await page.evaluate(() => {
      window.barCalls = [];
      window.androidBridge = {};
      window.Capacitor = {
        getPlatform: () => 'android',
        PluginHeaders: [{name:'SystemBars', methods:['show','hide'].map(name => ({ name, rtype:'promise' }))}],
        nativePromise: async (plugin, method) => { window.barCalls.push(`${plugin}.${method}`); },
      };
    });
    await garden.tap();
    const board = page.locator('#pwArena canvas');
    await board.waitFor();
    assert.equal((await board.boundingBox()).width, 411);
    await page.waitForFunction(() => window.barCalls.length === 1);
    await page.locator('#pwBack').tap();
    await page.waitForFunction(() => window.barCalls.length === 2);
    await page.locator('#pwContinue').tap();
    await board.waitFor();
    await page.locator('#pwMenu').tap();
    await page.locator('#hub.active').waitFor();
    assert.deepEqual(await page.evaluate(() => window.barCalls),
      ['SystemBars.hide', 'SystemBars.show', 'SystemBars.hide', 'SystemBars.show']);
    await page.locator('.hub-game-list [data-action=klassik]').tap();
    await page.locator('#game.active #btnPause').tap();
    await page.locator('#btnPauseQuit').tap();
    await page.locator('#hub.active').waitFor();
    assert.deepEqual(await page.evaluate(() => window.barCalls.slice(4)), ['SystemBars.hide', 'SystemBars.show']);
    console.log('PASS: full phone width and Android system bar requests for garden, arcade, map and home');
  } finally { await page.close(); }
}
try {
  if (!process.env.SCS_TEST_ROOT || process.env.SCS_TEST_ROOT === 'docs') await checkAndroidFullscreen();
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
  await page.locator('#pwArena .pw-loading').waitFor({ state: 'detached' });
  const board = await page.locator('#pwArena canvas').boundingBox();
  assert.ok(board.width >= 350, 'The garden uses the available phone width');
  assert.equal(await page.locator('#prism .page-controls, #prism .pw-flyout:visible').count(),0);
  const point = (x,y) => ({x:board.x+x*board.width/420, y:board.y+y*board.height/560});
  const launch = point(210,508), aim = point(100,190);
  const pulses = () => page.locator('#pwPulses').innerText();
  const angle = () => page.locator('#pwAimReadout').innerText();
  const available = await pulses();
  await page.mouse.move(launch.x,launch.y);
  await page.mouse.down({button:'right'});
  await page.mouse.move(aim.x,aim.y);
  await page.mouse.up({button:'right'});
  assert.equal(await pulses(),available,'Secondary mouse drag never spends a pulse');
  assert.equal(await angle(),'0°');
  const move = (type, pt) => touch.send('Input.dispatchTouchEvent', {type,touchPoints:pt ? [pt] : []});
  async function checkFrameless(state) {
    const canvas = page.locator('#pwArena canvas');
    assert.equal(await canvas.getAttribute('data-aiming'), state);
    // Android WebView can report a nonzero default width even for "none".
    assert.equal(await canvas.evaluate(el => getComputedStyle(el).outlineStyle), 'none');
  }
  await move('touchStart',aim);
  await move('touchMove',launch);
  await checkFrameless('cancel');
  await move('touchEnd');
  assert.equal(await pulses(),available,'Dragging back onto the launcher cancels');
  await move('touchStart',launch);
  await move('touchMove',aim);
  assert.ok(parseInt(await angle()) < 0);
  await page.keyboard.press('Enter');
  assert.equal(await pulses(),available,'A launch shortcut cannot interrupt a touch gesture');
  const second = {...point(310,210),id:2};
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...aim,id:0},second]});
  await move('touchEnd',second);
  assert.equal(await pulses(),available,'Releasing a second finger cannot fire the first one');
  await checkFrameless('ready');
  await move('touchCancel');
  assert.equal(await pulses(),available);
  assert.equal(await angle(),'0°','Interrupted aim restores the previous guide');
  await move('touchStart',launch);
  await move('touchMove',point(200,-8));
  await move('touchEnd');
  assert.equal(await pulses(),available,'Releasing outside the field cancels');
  assert.equal(await angle(),'0°');
  await page.mouse.move(launch.x,launch.y);
  await page.mouse.down();
  await page.mouse.move(aim.x,aim.y);
  await page.mouse.move(launch.x,launch.y);
  await page.mouse.up();
  assert.equal(await angle(),'0°','Returning a thumb stroke also restores the original aim');
  assert.equal(await pulses(),available);
  await stroke(-15.5, -50);
  assert.match(await page.locator('.pw-efficiency').innerText(),/Sternblüte gesammelt · 1\/180/);
  await page.setViewportSize({width:320,height:568});
  await page.evaluate(()=>{document.documentElement.style.fontSize='24px';});
  const next = await page.locator('#pwNext').boundingBox();
  assert.ok(next.y >= 0 && next.y + next.height <= 568 && next.height >= 44, 'Next stays in view at 150% text');
  await page.setViewportSize({width:360,height:640});
  await page.reload();
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('scs_save:guest')).prism.blooms),['first-light']);
  const resume = page.locator('#hub.active .hub-game-list .hub-game-choice[data-action=resume]');
  assert.match(await resume.innerText(), /Level 2 · Hinter dem Stein/);
  await page.locator('#hub [data-action=worlds]').tap();
  await page.locator('[data-pw-level="0"]').tap();
  await page.locator('#pwArena canvas').waitFor();
  await page.locator('#pwArena .pw-loading').waitFor({state:'detached'});
  await page.locator('#pwRight').tap();
  assert.equal(await angle(),'+5°');
  await page.locator('#pwMenu').tap();
  assert.match(await resume.innerText(), /Level 1 · Erstes Licht/, 'The hub reflects the aim saved on exit');
  await resume.tap();
  await page.locator('#pwArena canvas').waitFor();
  await page.locator('#pwArena .pw-loading').waitFor({state:'detached'});
  assert.equal(await angle(),'+5°');
  await page.locator('#pwRestart').tap();
  await page.locator('#pwArena .pw-loading').waitFor({state:'detached'});
  assert.equal(await angle(),'0°');
  await page.locator('#pwMenu').tap();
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
  await page.locator('.pw-info>summary').tap();
  await page.locator('.pw-hint summary').tap();
  assert.deepEqual(await field.boundingBox(), landscape, 'Reading the instrument panel keeps the board in place');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.pw-info').evaluate(el=>el.open),false);
  // Final release differs from the last move: the mirror must receive the
  // release direction even if the device coalesced the last move sample.
  const x = landscape.x + landscape.width / 2, y = landscape.y + landscape.height * 508 / 560;
  // Unlike locator.tap, raw CDP events don't check which element receives
  // them. Wait for the panel to leave the hit test before starting the drag.
  await page.waitForFunction(({x,y}) => document.elementFromPoint(x,y) === document.querySelector('#pwArena canvas'), {x,y});
  await touch.send('Input.dispatchMouseEvent', {type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1});
  await touch.send('Input.dispatchMouseEvent', {type:'mouseMoved',x,y:y-30,buttons:1});
  await touch.send('Input.dispatchMouseEvent', {type:'mouseReleased',x:x+10,y:y-40,button:'left',buttons:0,clickCount:1});
  assert.equal(await angle(), '+14°', 'The last pointer sample sets the mirror angle');
  assert.equal(await pulses(), '2', 'One mirror shot launched');
  await page.locator('#pwNext:not(:disabled)').waitFor();
  await page.setViewportSize({width:360,height:640});
  await page.locator('#pwNext').tap();
  await page.locator('.pw-info>summary').tap();
  // Only the timed Arcade review needs a simulated clock. Keep Phaser's
  // orientation change, pause and mirror flight on the browser frame clock.
  await page.clock.install();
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
  // Hold the next live task while Playwright measures and taps a wrong key.
  // On a busy machine the real timer can otherwise expire between the two.
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()+600)));
  for (let i=0; i<20; i++) {
    const state = await page.evaluate(() => __SCS_QA__.gameState());
    if (state.direction && state.stimulusId !== task.stimulusId && state.stimulusAge >= 100) break;
    await page.clock.runFor(100);
  }
  const missed = await page.evaluate(()=>{
    const state = __SCS_QA__.gameState();
    const buttons = [...document.querySelectorAll('#game .corner-shape')].filter(b=>b.offsetParent);
    const picked = buttons.find(b=>b.dataset.dir!==state.direction);
    return {total:state.total, dir:picked.dataset.dir, picked:picked.getAttribute('aria-label'),
      correct:buttons.find(b=>b.dataset.dir===state.direction).getAttribute('aria-label')};
  });
  await page.locator(`#game .corner-shape[data-dir="${missed.dir}"]`).tap();
  assert.equal(await page.evaluate(() => __SCS_QA__.gameState().total), missed.total+1, 'Wrong tap registered in its own answer window');
  await page.clock.resume();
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
