import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { startStaticServer } from './lib/static-server.mjs';
import { PRISM_LEVELS } from '../js/game/prism/levels.js';

const server = await startStaticServer({root:process.env.SCS_TEST_ROOT || 'docs',port:0});
const browser = await chromium.launch();
try {
  const page = await browser.newPage({viewport:{width:360,height:640},hasTouch:true,isMobile:true,locale:'de-DE'});
  const errors = [];
  await page.addInitScript(()=> {
    localStorage.setItem('scsQa','1');
    window.addEventListener('unhandledrejection',e=>console.error(String(e.reason)));
  });
  page.on('pageerror', e=>errors.push(e.message));
  page.on('console', m=>{ if(m.type()==='error') errors.push(m.text()); });
  const pick = name=>page.locator(`#hub.active [data-action="${name}"]`).tap();
  const focused = selector => page.waitForFunction(selector => document.activeElement.matches(selector), selector);
  const cdp = await page.context().newCDPSession(page);
  const accessibleNodes = async () => (await cdp.send('Accessibility.getFullAXTree')).nodes.filter(node => !node.ignored);
  async function checkSelectedCard(mode) {
    const card = page.locator(`#heroSlider [data-pos="current"][data-mode="${mode}"]`);
    const bounds = await card.evaluate(el => {
      const slider = el.parentElement;
      const frame = slider.getBoundingClientRect(), current = el.getBoundingClientRect();
      return { scroll:slider.scrollLeft, left:current.left-frame.left, right:current.right-frame.right };
    });
    assert.equal(bounds.scroll, 0, `${mode}: focus must not scroll the carousel`);
    assert.ok(Math.abs(bounds.left) < 1 && Math.abs(bounds.right) < 1, `${mode}: the chosen card fills the visible frame`);
  }
  const capture = async name => {
    if (!process.env.SCS_REVIEW_OUT) return;
    await mkdir(process.env.SCS_REVIEW_OUT, { recursive:true });
    await page.screenshot({path:join(process.env.SCS_REVIEW_OUT, `hub-${name}.png`),animations:'disabled'});
  };
  const game = name=>page.waitForFunction(mode=>__SCS_QA__.gameState().mode === mode && __SCS_QA__.gameState().running, name);
  const buttons = page.locator('#game .corner-shape:visible');
  const rects = ()=>buttons.evaluateAll(nodes=>nodes.map(el=>{const r=el.getBoundingClientRect(); return [r.x,r.y,r.width,r.height];}));
  async function answer() {
    const dir = await (await page.waitForFunction(()=>__SCS_QA__.gameState().direction)).jsonValue();
    await page.locator(`#game .corner-shape[data-dir="${dir}"]`).tap();
    await page.waitForFunction(()=>__SCS_QA__.gameState().correct > 0);
  }
  const cold = await browser.newPage({serviceWorkers:'block', viewport:{width:320,height:568},
    isMobile:true,hasTouch:true,locale:'de-DE'});
  const coldErrors = [];
  cold.on('pageerror', error => coldErrors.push(error.message));
  await cold.addInitScript(() => {
    window.unhandled = [];
    window.addEventListener('unhandledrejection', event => window.unhandled.push(String(event.reason)));
  });
  let hubAvailable = false;
  await cold.route(/\/PlayHub(?:-[\w-]+)?\.js$/, route =>
    hubAvailable ? route.continue() : route.abort('failed'));
  await cold.goto(`${server.baseUrl}/?view=garden`);
  await cold.locator('#pwFire:not(:disabled)').waitFor();
  await cold.locator('#pwArena .pw-loading').waitFor({state:'detached'});
  await cold.locator('#pwMenu').tap();
  await cold.locator('#appDialog.active #appDialogCancel').tap();
  await cold.locator('#pwPause').tap();
  await cold.locator('#pwResume').tap();
  await cold.locator('#prism.active #pwBack').tap();
  await cold.locator('#prism .play-dock [data-action=collection]').tap();
  await cold.locator('#appDialog.active').waitFor();
  assert.deepEqual(await cold.evaluate(() => window.unhandled), []);
  hubAvailable = true;
  await cold.locator('#appDialog.active #appDialogConfirm').tap();
  await cold.locator('#hub.active [data-action=collection][aria-current]').waitFor();
  assert.deepEqual(coldErrors, [], 'Failed first Hub import remains recoverable from the garden');
  await cold.close();

  const activeTab = tab => page.locator(`.screen.active .play-dock [data-action="${tab}"][aria-current]`).waitFor();
  await page.goto(`${server.baseUrl}/?view=play`);
  await activeTab('play');
  const rootDepth = await page.evaluate(() => history.length);
  await pick('collection'); await activeTab('collection');
  await page.goBack(); await activeTab('play');
  await page.goForward(); await activeTab('collection');
  assert.equal(await page.evaluate(() => history.length), rootDepth + 1);
  await page.goBack(); await activeTab('play');
  await pick('worlds'); await activeTab('worlds');
  await page.locator('#prism .play-dock [data-action=collection]').tap(); await activeTab('collection');
  await page.goBack(); await activeTab('worlds');
  await page.goBack(); await activeTab('play');
  await page.goForward(); await activeTab('worlds');
  await page.goForward(); await activeTab('collection');
  assert.equal(await page.evaluate(() => history.length), rootDepth + 2);

  await page.goto(server.baseUrl); await page.locator('#pwMenu').tap();
  await capture('play');
  await pick('settings');
  assert.match(await page.locator('#settings.active .btn-back-bottom').innerText(),/Spielen/);
  await page.locator('#btnEngagementReport').tap();
  await page.locator('#btnErPlayNow').tap();
  await page.locator('#hub.active [data-action=play][aria-current]').waitFor();
  await pick('settings');
  await page.locator('#settings.active .btn-back-bottom').tap();
  await focused('#hub [data-action=settings]');
  await pick('today'); await focused('#catalogDailyHeading');
  assert.match(await page.locator('#catalogDailyHeading').innerText(), /freiwillig/);
  assert.equal(await page.locator('#wheelOverlay.active').count(),0);
  await page.goBack();
  await focused('#hub [data-action=today]');
  for (const dismiss of ['browser', 'escape', 'close']) {
    await pick('catalog');
    await focused('#modePicker [aria-pressed=true]');
    assert.equal(await page.locator('#modePicker.active [data-mode-choice]').count(),10);
    if (dismiss === 'browser') { await capture('catalog'); await page.goBack(); }
    if (dismiss === 'escape') await page.keyboard.press('Escape');
    if (dismiss === 'close') await page.locator('#btnCloseModes').tap();
    await focused('#hub [data-action=catalog]');
  }
  for (const entry of ['play','arcade']) {
    const opener = entry === 'play' ? '#hub [data-action=catalog]' : '#btnAllModes';
    await page.goto(`${server.baseUrl}/?view=${entry}`);
    await page.locator(opener).tap(); await focused('#modePicker [aria-pressed=true]');
    await page.reload(); await page.locator(opener).waitFor();
    assert.equal(await page.evaluate(()=>history.state?.scsPicker),undefined);
    await page.locator(opener).tap(); await focused('#modePicker [aria-pressed=true]');
    await page.keyboard.press('Escape'); await focused(opener);
  }
  await page.goto(server.baseUrl);
  await pick('catalog'); await page.locator('[data-mode-choice=expert]').press('Enter');
  await focused('[data-trial=expert]');
  await checkSelectedCard('expert');
  assert.equal(await page.locator('#btnPlay').isDisabled(),true);
  await page.locator('#btnAllModes').tap(); await page.goBack();
  await focused('#btnAllModes');
  await page.locator('#btnAllModes').tap(); await page.locator('[data-mode-choice=beginner]').tap();
  await focused('#btnPlay');
  await checkSelectedCard('beginner');
  await page.locator('.play-type-btn[data-play=classic]').tap(); await page.locator('#btnPlay').tap();
  await page.locator('#btnTutorialSkip').tap();
  await game('beginner');
  assert.equal(await page.evaluate(()=>__SCS_QA__.gameState().playType),'classic');
  await page.locator('#btnPause').tap(); await page.locator('#btnPauseQuit').tap();
  await page.locator('#catalogHub').tap(); await focused('#hub [data-action=catalog]');
  await page.setViewportSize({width:320,height:568});
  await page.evaluate(()=>{document.documentElement.style.fontSize='24px';});
  async function clearDock(action) {
    const row=page.locator(`#hub [data-action="${action}"]`);
    await row.scrollIntoViewIfNeeded();
    assert.ok(await row.evaluate(el=>{
      const r=el.getBoundingClientRect(), d=document.querySelector('#hub nav').getBoundingClientRect();
      return r.bottom<=d.top+1 && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }),`${action} stays readable and tappable above the dock`);
  }
  await clearDock('mathe'); await pick('collection'); await clearDock('looks');
  await page.evaluate(()=>{ document.documentElement.style.fontSize='32px'; });
  for (const lang of ['en','de']) {
    await pick('settings'); await page.locator('#selectLang').selectOption(lang);
    await page.locator('#settings.active .btn-back-bottom').tap(); await focused('#hub [data-action=settings]');
    const clipped = await page.locator('.hub-index strong, .hub-index small').evaluateAll(nodes=>nodes.filter(el => {
      const card=el.closest('button').getBoundingClientRect(), text=document.createRange();
      text.selectNodeContents(el);
      return [...text.getClientRects()].some(r=>r.x<card.x-1 || r.right>card.right+1 || r.bottom>card.bottom+1);
    }).map(el=>el.textContent));
    assert.deepEqual(clipped,[],`${lang}: collection text fits each card at 200%`);
    const dockLabels = await page.locator('#hub .play-dock button').evaluateAll(buttons => buttons.map(button => {
      const label = document.createRange();
      label.selectNodeContents(button.querySelector('span'));
      const lines = [...label.getClientRects()], key = button.getBoundingClientRect();
      return lines.length === 1 && lines[0].left >= key.left && lines[0].right <= key.right &&
        key.width >= 44 && key.height >= 44;
    }));
    assert.deepEqual(dockLabels, [true, true, true], `${lang}: 320px / 200% navigation keeps each name whole`);
    await clearDock('awards');
    await pick('play'); await pick('today'); await focused('#catalogDailyHeading');
    await page.locator('#btnPrism').scrollIntoViewIfNeeded();
    const layout = await page.locator('.prism-entry-row').evaluate(row => {
      const arrow = row.querySelector('.prism-entry-arrow').getBoundingClientRect();
      const card = row.querySelector('#btnPrismPlay').getBoundingClientRect();
      const link = row.querySelector('#btnPrism');
      const range = document.createRange();
      const overlaps = [...row.querySelector('.prism-entry-copy').children].some(el => {
        range.selectNodeContents(el);
        return [...range.getClientRects()].some(r => r.left < card.left || r.right > card.right ||
          r.left < arrow.right && r.right > arrow.left && r.top < arrow.bottom && r.bottom > arrow.top);
      });
      range.selectNodeContents(link);
      const lines = [...range.getClientRects()];
      return { overlaps, linkLines:lines.length, linkText:link.innerText };
    });
    assert.deepEqual(layout, {overlaps:false, linkLines:1, linkText:lang === 'de' ? 'Weltkarte' : 'World map'},
      `${lang}: enlarged garden text clears its arrow and map action`);
    await capture(`arcade-garden-${lang}-320-200`);
    await page.locator('#btnPrism').tap(); await activeTab('worlds');
    await page.locator('#prism .play-dock [data-action=collection]').tap(); await activeTab('collection');
    await page.goBack(); await activeTab('worlds');
    await page.goBack(); await focused('#btnPrism');
    await page.goForward(); await activeTab('worlds');
    await page.goForward(); await activeTab('collection');
  }
  await page.setViewportSize({width:360,height:640});
  await page.evaluate(()=>{document.documentElement.style.fontSize='';});
  await clearDock('settings');
  await page.locator('.hub-scroll').evaluate(el => { el.scrollTop = 0; });
  assert.equal(await page.locator('.hub-count').count(),0);
  assert.match(await page.locator('.hub-record').innerText(),/Dein erster Stern/);
  await capture('collection');
  await pick('garden'); await page.locator('#pwMenu').tap(); await focused('#hub [data-action=garden]');
  await pick('records');
  await page.locator('#lbModeSelect').selectOption('mathe');
  await page.locator('#btnLbPlayNow').tap(); await game('mathe');
  await page.waitForFunction(() => __SCS_QA__.gameState().direction);
  const lastEquation = await page.locator('#a11yLive').textContent();
  assert.match(lastEquation, /\d/);
  await page.locator('#btnPause').tap();
  await page.locator('#btnPauseSettings').tap();
  await page.locator('#btnEngagementReport').tap();
  assert.match(await page.locator('#btnErPlayNow').innerText(),/Zurück zum Spiel/);
  await page.locator('#btnErPlayNow').tap();
  await focused('#pauseOverlay.active #btnResume');
  assert.equal(await page.evaluate(()=>__SCS_QA__.gameState().paused),true);
  await page.locator('#btnPauseSettings').tap(); await page.locator('#btnEngagementReport').tap();
  await page.locator('#engagementReport.active .btn-back-bottom').tap();
  await page.locator('#btnAvatar').tap();
  await page.locator('#avatarSelect.active').waitFor();
  await page.goBack();
  await page.locator('#settings.active .btn-back-bottom').tap();
  await page.locator('#pauseOverlay.active #btnPauseQuit').tap();
  await page.locator('#hub [data-action=collection][aria-current]').waitFor();
  assert.equal(await page.locator('#a11yLive').textContent(), '');
  assert.ok(!(await accessibleNodes()).some(node => node.name?.value === lastEquation), 'No previous equation in Collection');
  await pick('play'); await pick('memo');
  await page.locator('#countdownOverlay.active').waitFor();
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(3200); // Longer than the uninterrupted countdown.
  assert.equal(await page.evaluate(() => __SCS_QA__.gameState().running), false);
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  assert.equal(await page.locator('#countdownNum').innerText(), '3');
  await game('memo');
  await page.locator('.corner-shape.memo-revealing:visible').first().waitFor();
  const shown = await rects();
  await page.locator('.corner-shape.memo-covered:visible').first().waitFor();
  assert.deepEqual(await rects(),shown);
  assert.match(await page.locator('#deckInstruction').innerText(), /Wo war/);
  assert.equal(shown.length,4);
  assert.ok(shown.every(([,y,w,h])=>y>320 && w>=88 && h>=44 && y+h<640));
  await answer();
  await page.locator('#results.active #btnOneMore').waitFor({timeout:60000});
  await page.locator('#btnOneMore').tap(); await game('memo');
  const memoLabels = await buttons.evaluateAll(nodes => nodes.map(el => el.getAttribute('aria-label')));
  await page.locator('#btnPause').tap(); await page.locator('#btnPauseQuit').tap();
  // Hold the real countdown/first-spawn boundary for an accessibility-tree read.
  const now = Date.now();
  await page.clock.install({time:now});
  await page.clock.pauseAt(now + 1000);
  await pick('mathe');
  await page.locator('#countdownOverlay.active').waitFor();
  const countdown = await accessibleNodes();
  const timer = countdown.find(node => node.role.value === 'timer');
  assert.equal(timer?.properties.find(p => p.name === 'live')?.value.value, 'polite');
  assert.ok(countdown.some(node => node.role.value === 'StaticText' && node.name.value === '3'));
  assert.ok(!countdown.some(node => node.role.value === 'button' || memoLabels.includes(node.name?.value)),
    'Only the Math countdown is accessible, without Memo targets or actions');
  await page.clock.runFor(800);
  assert.ok((await accessibleNodes()).some(node => node.role.value === 'StaticText' && node.name.value === '2'));
  for (let i = 0; i < 12 && await page.locator('#countdownOverlay.active').count(); i++) await page.clock.runFor(200);
  assert.equal(await page.locator('#countdownOverlay.active').count(), 0);
  assert.equal(await page.evaluate(() => __SCS_QA__.gameState().stimulusId), 1, 'First equation as countdown closes');
  const equation = await page.locator('#centerShape').innerText();
  const task = await accessibleNodes();
  assert.ok(!task.some(node => memoLabels.includes(node.name?.value)), 'No stale Memo targets on the first Math frame');
  assert.ok(task.some(node => node.role.value === 'button' && node.name.value === equation));
  assert.equal(task.filter(node => node.role.value === 'button' && /: -?\d+$/.test(node.name.value)).length, 4);
  await page.clock.resume();
  await page.locator('#btnPause').tap();
  await page.locator('#btnPauseSettings').tap();
  await page.locator('#selectLang').selectOption('en');
  await page.locator('#settings.active .btn-back-bottom').tap(); await focused('#btnResume');
  assert.ok(!(await accessibleNodes()).some(node => node.name?.value === equation), 'No task behind Pause');
  await page.keyboard.press('Enter');
  const dir = await (await page.waitForFunction(() => __SCS_QA__.gameState().direction)).jsonValue();
  const choice = page.locator(`#game .corner-shape[data-dir="${dir}"]`);
  assert.match(await choice.getAttribute('aria-label'), /^(Upper|Lower)/);
  await choice.press('Enter');
  await page.waitForFunction(() => __SCS_QA__.gameState().correct > 0);
  await page.locator('#results.active #btnHome').waitFor({timeout:60000});
  assert.equal(await page.locator('#a11yLive').textContent(), '');
  await page.locator('#btnHome').tap();
  await page.reload(); await page.locator('#hub.active').waitFor();
  assert.match(await page.locator('[data-action=resume]').innerText(), /Math/);
  await pick('resume'); await game('mathe');
  const swipe = await (await page.waitForFunction(() => {
    const { direction, stimulusAge } = __SCS_QA__.gameState();
    if (!direction || stimulusAge < 100) return false;
    const point = selector => {
      const r = document.querySelector(selector).getBoundingClientRect();
      return {x:r.x + r.width / 2, y:r.y + r.height / 2};
    };
    return {from:point('#centerPlatform'), to:point(`.corner-shape[data-dir="${direction}"]`)};
  })).jsonValue();
  await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[swipe.from]});
  await cdp.send('Input.dispatchTouchEvent', {type:'touchMove', touchPoints:[swipe.to]});
  await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]});
  await page.waitForFunction(() => __SCS_QA__.gameState().correct === 1);
  await page.waitForFunction(() => document.querySelector('#a11yLive').textContent);
  await page.locator('#btnPause').tap(); await page.locator('#btnPauseQuit').tap();
  await pick('collection');
  assert.equal(await page.locator('#a11yLive').textContent(), '');
  await pick('play');
  await pick('worlds');
  await page.locator('#prism .play-dock [data-action=collection]').tap();
  await pick('worlds'); await page.locator('#pwContinue').tap(); await page.locator('#pwArena canvas').waitFor();
  assert.equal(await page.locator('.play-dock:visible').count(),0);

  // Completed campaign presentation only; the campaign gate earns its own wins.
  await page.addInitScript(levels => {
    localStorage.setItem('scs_save:guest', JSON.stringify({
      settings:{ language:'en' }, prism:{version:1,levels},
    }));
  }, Object.fromEntries(PRISM_LEVELS.map(l => [l.id, { stars:3,bestShots:l.par }])));
  await page.setViewportSize({width:1280,height:800});
  await page.goto(server.baseUrl);
  assert.match(await page.locator('.hub-resume').innerText(),/Open the world map/);
  await capture('completed-desktop'); await pick('map');
  await page.locator('#prism[data-pw-view=map]').waitFor(); await page.locator('#pwMenu').tap();
  await focused('#hub [data-action=map]'); await pick('collection');
  const stars = PRISM_LEVELS.length * 3;
  assert.ok((await page.locator('.hub-record').innerText()).includes(`${stars} / ${stars} stars`));
  await pick('settings');
  assert.match(await page.locator('#settings.active .btn-back-bottom').innerText(),/Collection/);
  await page.goBack(); await focused('#hub [data-action=settings]');
  // Interrupt a real replay on the completed fixture, away from level one.
  await pick('worlds');
  await page.locator('[data-pw-level="3"]').tap();
  await page.locator('#pwArena canvas').waitFor();
  await page.locator('#pwArena .pw-loading').waitFor({state:'detached'});
  await page.locator('#pwRight').tap();
  const savedAngle = await page.locator('#pwAimReadout').innerText();
  await page.locator('#pwMenu').tap(); await pick('play');
  assert.match(await page.locator('.hub-resume').innerText(), /Around the ruins/i);
  await pick('resume');
  await page.locator('#pwArena canvas').waitFor();
  await page.locator('#pwArena .pw-loading').waitFor({state:'detached'});
  assert.match(await page.locator('#prism h1').innerText(), /Around the ruins/i);
  assert.equal(await page.locator('#pwAimReadout').innerText(), savedAngle);
  assert.deepEqual(errors,[]);
  console.log('PASS: garden → hub import failure and retry, dock Back/Forward, DE/EN 320px enlarged garden card, catalog navigation, Memo → Math accessibility tree, localized input, round exit, replay, persisted arcade return, completed garden map and collection.');
} finally { await browser.close(); await server.close(); }
