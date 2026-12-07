/** Refresh the install listing from a real mobile session, without seeded progress. */
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { startStaticServer } from './lib/static-server.mjs';

const server = await startStaticServer({root:'.',port:0});
const browser = await chromium.launch();
try {
  const dir = 'img/install';
  await mkdir(dir,{recursive:true});
  const page = await browser.newPage({viewport:{width:360,height:640},deviceScaleFactor:1,
    locale:'de-DE',isMobile:true,hasTouch:true,serviceWorkers:'block'});
  page.setDefaultTimeout(30000);
  await page.addInitScript(()=>localStorage.setItem('scsQa','1'));
  await page.goto(`${server.baseUrl}/?view=garden`);
  const cdp = await page.context().newCDPSession(page);
  async function capture(name) {
    const {data} = await cdp.send('Page.captureScreenshot',{format:'webp',quality:80});
    await writeFile(`${dir}/${name}.webp`,Buffer.from(data,'base64'));
    return data;
  }
  await page.locator('#pwArena canvas').waitFor();
  await page.locator('#pwArena .pw-loading').waitFor({state:'detached'});
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
  await capture('garden');
  let colorBoardFrame;
  for (const [mode, file] of [['klassik', 'arcade'], ['beginner', 'shapes']]) {
    await page.goto(server.baseUrl);
    await page.locator(`#hub.active .hub-game-choice[data-action="${mode}"]`).tap();
    // Sample a live stimulus after the reaction floor, with time left to tap.
    const state = await (await page.waitForFunction(mode => {
      const state = globalThis.__SCS_QA__?.gameState();
      return state?.mode === mode && state.direction &&
        state.stimulusAge >= 180 && state.stimulusAge <= 650 && state;
    }, mode)).jsonValue();
    await page.locator(`#game .corner-shape[data-dir="${state.direction}"]`).tap();
    await page.waitForFunction(id => {
      const s = __SCS_QA__.gameState();
      return s.correct > 0 && s.stimulusId !== id && s.direction;
    }, state.stimulusId);
    const frame = await capture(file);
    if (mode === 'klassik') colorBoardFrame = frame;
  }
  const cover = await page.evaluate(async frame => {
    const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=630;
    const g=canvas.getContext('2d'), img=new Image();img.src='img/scenery/optics.webp';await img.decode();
    g.drawImage(img,0,0,1200,630);
    const shade=g.createLinearGradient(0,0,1200,310);shade.addColorStop(0,'#142232');shade.addColorStop(.50,'#172334f0');shade.addColorStop(1,'#17233417');g.fillStyle=shade;g.fillRect(0,0,1200,630);
    const arena=new Image();arena.src=`data:image/webp;base64,${frame}`;await arena.decode();
    g.save();g.beginPath();g.roundRect(805,27,324,576,24);g.clip();g.drawImage(arena,805,27,324,576);g.restore();
    g.fillStyle='#a4e1d9';g.font='600 30px Outfit,sans-serif';g.fillText('SWIPE · SORT · SCORE',64,142);
    await document.fonts.load('600 112px "Space Grotesk"');
    g.fillStyle='#fff3ed';g.font='600 112px "Space Grotesk",sans-serif';g.fillText('SCS Play',58,298);
    g.fillStyle='#a4e1d9';g.fillRect(66,355,70,3);g.font='38px Outfit,sans-serif';g.fillText('Farben und Formen im Blitz',64,429);
    return canvas.toDataURL('image/jpeg',.88).split(',')[1];
  },colorBoardFrame);
  await writeFile(`${dir}/cover.jpg`,Buffer.from(cover,'base64'));
} finally { await browser.close(); await server.close(); }
