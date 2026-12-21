import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { startStaticServer } from './lib/static-server.mjs';

const server = await startStaticServer({root:process.env.SCS_TEST_ROOT || 'docs',port:0});
const browser = await chromium.launch();
try {
  const context = await browser.newContext({viewport:{width:320,height:568},hasTouch:true,isMobile:true,locale:'de-DE'});
  const page = await context.newPage();
  const errors = [];
  context.on('weberror', error => errors.push(error.error().message));

  // Use physical hit points: locator.click()/tap() could silently scroll the
  // requested button into view and conceal an unreachable page or control.
  async function walk(container, required, persistent = [], tab = page) {
    const box = tab.locator(container);
    const bar = box.locator(':scope > .page-controls');
    await bar.waitFor();
    await bar.evaluate(el => {
      window.pagerEvents = [];
      for (const type of ['touchstart','touchend','touchcancel','click']) {
        el.addEventListener(type, event => {
          window.pagerEvents.push([type, event.target.getAttribute('aria-label'), Math.round(event.timeStamp)]);
        }, {capture:true});
      }
    });
    async function turn(point, top, direction) {
      await tab.touchscreen.tap(point.x,point.y);
      try {
        await tab.waitForFunction(([selector,from,step]) =>
          (document.querySelector(selector).scrollTop - from) * step > 0, [container,top,direction], {timeout:5000});
      } catch (error) {
        console.error(container, {point,top,direction}, await box.evaluate(el => ({
          actual:el.scrollTop, max:el.scrollHeight-el.clientHeight, scale:visualViewport.scale,
          label:el.querySelector(':scope > .page-controls')?.innerText, events:window.pagerEvents.slice(-6),
        })));
        throw error;
      }
    }
    const reached = new Set();
    for (let i = 0; i < 80; i++) {
      // Repeated taps on a sticky button should be distinct gestures, even
      // when the headless compositor runs much faster than a phone display.
      if (i) await tab.waitForTimeout(180);
      await tab.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const state = await box.evaluate((el, selectors) => {
        const point = node => {
          if (!node) return null;
          const r = node.getBoundingClientRect();
          const x = r.x + r.width / 2, y = r.y + r.height / 2;
          return node.contains(document.elementFromPoint(x,y)) ? {x,y} : null;
        };
        const rail = el.querySelector(':scope > .page-controls');
        const next = rail.lastElementChild;
        return {overflow:getComputedStyle(el).overflowY,top:el.scrollTop,
          reached:selectors.filter(s => point(el.querySelector(s))),
          done:next.disabled,next:point(next),prev:point(rail.firstElementChild)};
      },required);
      assert.equal(state.overflow,'hidden');
      for (const selector of persistent) {
        assert.ok(state.reached.includes(selector), `${container}: ${selector} stays above the pager on page ${i + 1}`);
      }
      state.reached.forEach(item => reached.add(item));
      if (state.done) {
        assert.ok(i > 0 && state.prev);
        await turn(state.prev,state.top,-1);
        break;
      }
      assert.ok(state.next,`${container}: next button is hittable`);
      await turn(state.next,state.top,1);
      assert.ok(i < 79,`${container}: finite page count`);
    }
    assert.deepEqual(required.filter(s => !reached.has(s)),[],`${container}: controls reachable by paging alone`);
  }
  await page.goto(server.baseUrl);
  const gameChoices = ['klassik','beginner','mix','garden'].map(action => `.hub-game-list .hub-game-choice[data-action="${action}"]`);
  await walk('#hub .hub-scroll',[...gameChoices,'[data-action=catalog]','[data-action=today]']);
  const chapter = page.locator('#hub .hub-scroll');
  await page.mouse.move(140,310);
  await page.mouse.wheel(0,120);
  await page.waitForFunction(() => document.querySelector('.hub-scroll').scrollTop > 0);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type,y,x=135) => cdp.send('Input.dispatchTouchEvent', {type,touchPoints:y ? [{x,y}] : []});
  await touch('touchStart',160);
  await touch('touchMove',310);
  await touch('touchEnd');
  await page.waitForFunction(() => document.querySelector('#hub.active .hub-scroll')?.scrollTop === 0);
  await touch('touchStart',310);
  await touch('touchMove',180);
  await touch('touchEnd');
  assert.ok(await chapter.evaluate(el => el.scrollTop > 0), 'Swipe over a game pages the list without launching a round');
  await chapter.locator(':scope > .page-controls button').first().tap();
  await page.locator('#hub [data-action=settings]').tap();
  await walk('#settings .screen-content',['#toggleMotion','#toggleSound','#selectLang','#btnEngagementReport','.btn-back-bottom'],['.btn-back-bottom']);
  await page.locator('#btnAvatar').tap();
  await walk('#avatarSelect .screen-content',['#avatarUploadLabel','[data-icon=sakura]','[data-ci="7"]','#btnAvatarSave','.btn-back-bottom'],['#btnAvatarSave','.btn-back-bottom']);
  await page.setViewportSize({width:823,height:390});
  await page.goto(server.baseUrl);
  await page.locator('#hub.active').waitFor();
  await page.evaluate(() => {document.documentElement.style.fontSize='32px';});
  await page.evaluate(() => document.fonts.ready);
  const settings = await page.locator('#hub [data-action=settings]').boundingBox();
  assert.ok(settings.y >= 0 && settings.y + settings.height <= 390, 'Settings remain in reach in landscape at 200%');
  await page.touchscreen.tap(settings.x + settings.width / 2,settings.y + settings.height / 2);
  await page.locator('#settings.active').waitFor();
  await page.setViewportSize({width:320,height:568});
  await page.goto(server.baseUrl+'/?view=arcade');
  await page.locator('#btnAllModes').click();
  await walk('#modePickerGrid',['[data-mode-choice=klassik]','[data-mode-choice=mix]','[data-mode-choice=chaos]']);
  await page.locator('[data-mode-choice=klassik]').tap();
  const current = page.locator('#heroSlider [data-pos=current]');
  await current.waitFor();
  const dailyPhoto = () => page.locator('#dailyCard').evaluate(el => getComputedStyle(el).backgroundImage);
  const daily = await dailyPhoto();
  const home = page.locator('#home .home-viewport');
  await home.evaluate(el => {el.scrollTop = 0;});
  const slide = await current.boundingBox();
  const y = Math.round(slide.y + slide.height / 2);
  await touch('touchStart',y,245);
  await touch('touchMove',y-130,182);
  await touch('touchEnd');
  assert.equal(await current.getAttribute('data-mode'),'klassik','A vertical swipe does not change modes');
  assert.ok(await home.evaluate(el => el.scrollTop > 0),'Vertical swipe pages the arcade details');
  await home.evaluate(el => {el.scrollTop = 0;});
  await touch('touchStart',y,245);
  await touch('touchMove',y-15,80);
  await touch('touchEnd');
  await page.locator('#heroSlider [data-pos=current][data-mode=beginner]').waitFor();
  assert.equal(await home.evaluate(el => el.scrollTop),0,'Horizontal swipe only changes modes');
  assert.equal(await dailyPhoto(),daily,'Browsing another mode keeps the daily location');
  // Settings opens legal documents in a separate tab. Keep the carousel's
  // preceding touch sequence and scroll state on the original page.
  const legal = await context.newPage();
  await legal.goto(server.baseUrl+'/privacy-policy.html?lang=en');
  await walk('body',['h1:lang(en)','footer a'],[],legal);
  assert.deepEqual(errors,[]);
  console.log('PASS compact touch and wheel paging, avatar controls, landscape settings at 200%, carousel gestures, daily location and legal footer.');
} finally {
  await browser.close();
  await server.close();
}
