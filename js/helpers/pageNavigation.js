// Keep the original controls, reading order and dialog focus traps. When a
// surface overflows, only its page buttons move the viewport, in discrete steps.
export function installPageNavigation() {
  const books = new Map();
  const legal = document.body.hasAttribute('data-legal-pages');
  const candidates = [
    '.screen', '.screen-content', '.hub-scroll', '.home-viewport', '.home-bottom-sheet',
    '.er-content', '#scoreList', '#achList', '.ach-legacy-list', '#shopTabContent',
    '.results-scroll', '#resPhase3', '.results-panel', '.mode-picker-content',
    '.pw-shell', '.pw-map-view', '.pw-console', '.pw-dialog', '.pw-dialog-card',
    '.pw-dialog-scroll', '.pw-dialog-footer', '.pause-panel', '.mode-instruction-panel',
    '.wheel-panel', '.app-dialog-panel', '.app-dialog-body', '.collection-preview-body',
    '[role="dialog"]', '.onboarding-bubble', '.settings-list',
  ].join(',');
  let frame = 0;
  const schedule = () => { if (!frame) frame = requestAnimationFrame(refresh); };
  const resize = new ResizeObserver(schedule);

  function remove(box, book) {
    resize.unobserve(box);
    box.removeAttribute('data-page-box');
    box.style.removeProperty('--hub-page-height');
    box.style.removeProperty('--page-controls-height');
    book.bar.remove();
    box.removeEventListener('scroll', book.update);
    books.delete(box);
  }

  function setup(box) {
    const bar = document.createElement('div');
    bar.className = 'page-controls';
    bar.setAttribute('role','group');
    const prev = document.createElement('button'), next = document.createElement('button');
    prev.type = next.type = 'button';
    prev.textContent = '‹'; next.textContent = '›';
    const label = document.createElement('span');
    label.setAttribute('aria-live','polite');
    bar.append(prev, label, next);
    box.setAttribute('data-page-box','');
    box.append(bar);
    const book = {bar, stops:[0], page:0, update() {
      const top = box.scrollTop;
      const page = book.stops.findLastIndex(offset => top >= offset - 1);
      book.page = Math.max(0,page);
      const de = document.documentElement.lang.startsWith('de');
      const chapters = box.classList.contains('hub-scroll') && box.querySelector('.hub-intro') && book.stops.length === 2;
      bar.classList.toggle('hub-chapters',Boolean(chapters));
      const prevText = chapters ? (de ? '‹ Zum Start' : '‹ Back to start') : '‹';
      const nextText = chapters ? (de ? 'Mehr Spiele ›' : 'More games ›') : '›';
      if (prev.textContent !== prevText) prev.textContent = prevText;
      if (next.textContent !== nextText) next.textContent = nextText;
      const text = `${de ? 'Seite' : 'Page'} ${book.page + 1} / ${book.stops.length}`;
      if (label.textContent !== text) label.textContent = text;
      bar.setAttribute('aria-label',de ? 'Seiten' : 'Pages');
      prev.setAttribute('aria-label',chapters ? prevText.slice(2) : de ? 'Vorherige Seite' : 'Previous page');
      next.setAttribute('aria-label',chapters ? nextText.slice(0,-2) : de ? 'Nächste Seite' : 'Next page');
      prev.disabled = book.page === 0;
      next.disabled = book.page === book.stops.length - 1;
    }};
    function turn(step) {
      book.update();
      const top = book.stops[book.page + step];
      if (top == null) return;
      box.scrollTo({top, behavior:'instant'});
      book.update();
      if (document.activeElement === document.body || document.activeElement?.disabled)
        (step > 0 ? prev : next).focus({preventScroll:true});
    }
    prev.onclick = () => turn(-1);
    next.onclick = () => turn(1);
    box.addEventListener('scroll',book.update,{passive:true});
    resize.observe(box);
    books.set(box,book);
    return book;
  }

  function measure(box, book) {
    const railHeight = book.bar.offsetHeight;
    box.style.setProperty('--page-controls-height', `${railHeight}px`);
    const chapter = box.classList.contains('hub-scroll') && innerWidth < 800 ? box.querySelector('.hub-secondary') : null;
    if (chapter) box.style.setProperty('--hub-page-height', `${box.clientHeight - railHeight}px`);
    const max = box.scrollHeight - box.clientHeight;
    const footer = box.querySelector('.bottom-back-bar');
    const foot = footer && getComputedStyle(footer).position === 'sticky' ? footer.offsetHeight : 0;
    const room = Math.max(24, box.clientHeight - railHeight - foot - 12);
    const origin = box.getBoundingClientRect().top + box.clientTop - box.scrollTop;
    const starts = [...box.querySelectorAll('h2,h3,p,summary,button,label,li,.store-item,.score-row,.pw-region-heading')]
      .filter(el => el.offsetHeight && el.closest('[data-page-box]') === box && !book.bar.contains(el))
      .map(el => Math.round(el.getBoundingClientRect().top - origin - 4))
      .sort((a,b) => a-b);
    const stops = [0];
    const chapterTop = chapter ? Math.min(max,Math.round(chapter.getBoundingClientRect().top - origin)) : 0;
    let at = 0;
    while (at + room < max - 1) {
      const limit = at + room;
      const row = starts.findLast(offset => offset <= limit && offset > at + room * .7);
      at = chapterTop > at + 1 && chapterTop <= at + box.clientHeight - railHeight + 1 ? chapterTop : (row ?? limit);
      stops.push(at);
    }
    if (chapterTop > at + 1 && chapterTop < max - 1) stops.push(chapterTop);
    if (max > stops.at(-1) + 1) stops.push(max);
    book.stops = stops;
    book.update();
  }

  function refresh() {
    frame = 0;
    const screen = document.querySelector('.screen.active');
    const dialogs = [...document.querySelectorAll('[role="dialog"]:not([hidden]):not([inert]), .pw-dialog.active')]
      .filter(el => el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
    const scopes = legal ? [document.body] : dialogs.length ? dialogs : screen && screen.id !== 'game' ? [screen] : [];
    const boxes = new Set(legal ? [document.body] : scopes.flatMap(scope => [scope,...scope.querySelectorAll(candidates)]));
    for (const [box,book] of books) {
      if (!boxes.has(box) || !book.bar.isConnected || !box.clientHeight ||
          box.scrollHeight - book.bar.offsetHeight <= box.clientHeight + 1) remove(box,book);
    }
    for (const box of boxes) {
      if (!box.clientHeight || box.closest('[hidden],[inert]') || box.scrollHeight <= box.clientHeight + 1) continue;
      if (!books.has(box) && !['auto','scroll'].includes(getComputedStyle(box).overflowY)) continue;
      measure(box,books.get(box) || setup(box));
    }
  }

  const mutations = new MutationObserver(records => {
    if (records.some(({target}) => target instanceof Element && !target.closest('.page-controls') &&
        (!target.closest('#game, #pwArena') || target.closest('[role="dialog"]') || target.matches('#game,.screen')))) schedule();
  });
  mutations.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','open','inert','lang']});
  mutations.observe(document.documentElement,{attributes:true,attributeFilter:['lang','class','style']});
  window.addEventListener('scs:screenchange',schedule);
  window.addEventListener('resize',schedule);
  window.visualViewport?.addEventListener('resize',schedule);
  document.addEventListener('load',schedule,true);
  document.fonts?.ready.then(schedule);
  schedule();
}
