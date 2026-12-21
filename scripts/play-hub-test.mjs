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
  async function swipeToTarget(direction) {
    const points = await page.evaluate(dir => {
      const center = selector => {
        const r = document.querySelector(selector).getBoundingClientRect();
        return {x:r.x + r.width / 2, y:r.y + r.height / 2};
      };
      return {from:center('#centerPlatform'), to:center(`#game .corner-shape[data-dir="${dir}"]`)};
    }, direction);
    await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[points.from]});
    await cdp.send('Input.dispatchTouchEvent', {type:'touchMove', touchPoints:[points.to]});
    await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]});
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
  await page.goto(server.baseUrl);
  await activeTab('play');
  const choices = page.locator('#hub.active .hub-game-list .hub-game-choice');
  async function checkSelection(lang, gardenAction = 'garden') {
    const region = page.getByRole('region', {name:lang === 'de' ? 'Spielauswahl' : 'Choose a game', exact:true});
    await region.waitFor();
    const actions = ['klassik','beginner','mix',gardenAction];
    assert.deepEqual(await choices.evaluateAll(nodes => nodes.map(el => el.dataset.action)), actions);
    assert.deepEqual(await choices.locator('.hub-duration').allTextContents(), ['30 s','30 s','30 s','∞']);
    assert.equal(await choices.locator('.choice-scene').evaluateAll(nodes => new Set(nodes.map(el => el.src)).size),4);
    assert.equal(await region.getByRole('button').count(), 4);
    const names = lang === 'de' ? [/^Farben-Blitz/, /^Formen/, /^Farbe × Form/, /^Lichtgarten/] :
      [/^Color Blitz/, /^Shapes/, /^Color × Shape/, /^Light garden/i];
    for (const [i, name] of names.entries()) {
      assert.equal(await region.getByRole('button', {name}).getAttribute('data-action'), actions[i]);
    }
    assert.equal(await page.locator('#hub :is(canvas, [data-dir], [draggable=true], .hub-color-board)').count(), 0);
    assert.ok(await choices.evaluateAll(nodes => nodes.every(el => {
      const style = getComputedStyle(el), r = el.getBoundingClientRect();
      return el.tagName === 'BUTTON' && !el.disabled && el.tabIndex === 0 &&
        ['Top','Right','Bottom','Left'].every(side => parseFloat(style[`border${side}Width`]) === 0) &&
        style.backgroundImage === 'none' && style.backgroundColor === 'rgba(0, 0, 0, 0)' &&
        Math.abs(r.width - nodes[0].getBoundingClientRect().width) <= 1 &&
        r.width >= 44 && r.height >= 44;
    })), `${lang}: four borderless, keyboard-accessible touch targets`);
  }
  for (const viewport of [{width:360,height:640}, {width:320,height:568}]) {
    await page.setViewportSize(viewport);
    await checkSelection('de');
    await page.locator('#hub .hub-scroll > .page-controls').waitFor();
    assert.ok(await choices.evaluateAll(nodes => nodes.every(el => {
      const r = el.getBoundingClientRect(), pager = document.querySelector('#hub .page-controls').getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= pager.top + 1 &&
        el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    })), `All choices are reachable on the first page at ${viewport.width}px`);
  }
  assert.match(await choices.last().innerText(), /Level 1 · Erstes Licht/);
  assert.ok(!await page.evaluate(() => __SCS_QA__.gameState()?.running));
  await capture('play');
  await page.setViewportSize({width:360,height:640});
  for (const mode of ['klassik','beginner','mix']) {
    if (mode === 'beginner') {
      await page.keyboard.press('Tab'); // Quit restored focus to Colors.
      await focused('.hub-game-choice[data-action=beginner]');
      await page.keyboard.press('Space');
    } else await page.locator(`.hub-game-choice[data-action="${mode}"]`).tap();
    const first = await (await page.waitForFunction(mode => {
      const state = __SCS_QA__.gameState();
      return document.querySelector('#game.active') && state?.mode === mode && state.running &&
        state.direction && state.stimulusAge >= 120 && state;
    }, mode)).jsonValue();
    assert.equal(first.playType, 'blitz');
    assert.deepEqual([first.stimulusId, first.total, first.correct, first.score], [1,0,0,0], `${mode}: launching does not score a move`);
    const target = page.locator(`#game .corner-shape[data-dir="${first.direction}"]`);
    if (mode === 'klassik') await swipeToTarget(first.direction);
    else if (mode === 'beginner') await target.press('Enter');
    else await target.tap();
    await page.waitForFunction(() => __SCS_QA__.gameState().correct === 1 && __SCS_QA__.gameState().score > 0);
    await page.locator('#btnPause').tap(); await page.locator('#btnPauseQuit').tap();
    await focused(`#hub [data-action="${mode}"]`);
  }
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

  await page.goto(server.baseUrl); await activeTab('play');
  await pick('settings');
  assert.match(await page.locator('#settings.active .btn-back-bottom').innerText(),/Spielen/);
  await page.locator('#selectCoast').selectOption('night');
  await page.locator('#settings.active .btn-back-bottom').tap();
  await page.locator('#hub.active[data-light=night]').waitFor();
  await page.reload();
  await page.locator('#hub.active[data-light=night]').waitFor();
  await pick('settings');
  await page.locator('#selectCoast').selectOption('auto');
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
    assert.equal(await page.locator('#modePicker.active [data-mode-choice]').count(), 11);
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
    await pick('play'); await activeTab('play');
    await checkSelection(lang);
    const clippedText = await choices.evaluateAll(buttons => buttons.flatMap(button => {
      const card = button.getBoundingClientRect();
      const range = document.createRange();
      return [...button.children].filter(child => !child.matches('[aria-hidden]')).filter(child => {
        range.selectNodeContents(child);
        return [...range.getClientRects()].some(rect => rect.left < card.left - 1 || rect.right > card.right + 1 ||
          rect.top < card.top - 1 || rect.bottom > card.bottom + 1);
      }).map(child => child.textContent);
    }));
    assert.deepEqual(clippedText, [], `${lang}: game choices fit at 320px and 200%`);
    await pick('today'); await focused('#catalogDailyHeading');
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
  assert.match(await page.locator('[data-action=replay]').innerText(), /Math/);
  await pick('replay'); await game('mathe');
  const replayDirection = await (await page.waitForFunction(() => {
    const { direction, stimulusAge } = __SCS_QA__.gameState();
    return stimulusAge >= 100 && direction;
  })).jsonValue();
  await swipeToTarget(replayDirection);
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
  await checkSelection('en', 'map');
  assert.match(await choices.last().innerText(), /Campaign complete/i);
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
  await checkSelection('en', 'resume');
  assert.match(await choices.last().innerText(), /Level 4 · Around the ruins/i);
  await pick('klassik'); await game('klassik');
  await page.locator('#btnPause').tap(); await page.locator('#btnPauseQuit').tap();
  assert.match(await page.locator('[data-action=replay]').innerText(), /Colors/);
  await choices.last().press('Enter');
  await page.locator('#pwArena canvas').waitFor();
  await page.locator('#pwArena .pw-loading').waitFor({state:'detached'});
  assert.match(await page.locator('#prism h1').innerText(), /Around the ruins/i);
  assert.equal(await page.locator('#pwAimReadout').innerText(), savedAngle);
  await page.locator('#pwMenu').tap();
  await focused('.hub-game-choice[data-action=resume]');
  assert.deepEqual(errors,[]);
  console.log('PASS: four game choices, touch and keyboard Blitz launches with the first answer in-game, garden → hub import retry, dock history, catalog, Memo → Math accessibility and input, replay, completed campaign and checkpoint resume after arcade.');
} finally { await browser.close(); await server.close(); }
