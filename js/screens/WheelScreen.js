/* ═══════════════════════════════════════
   SCS Play — Wheel of Fortune
   Daily spin with streak milestones,
   bonus spin, and richer presentation.
   ═══════════════════════════════════════ */
import { t, getLanguage } from '../i18n.js';
import { $ } from '../helpers/dom.js';
import app from '../appState.js';
import { CONFIG } from '../config.js';
import { closeModal, openModal } from '../helpers/modal.js';
import { SaveConflict } from '../services/LocalSaveCommit.js';

const PRIZES = [
  { type: 'life', amount: 1, weight: 25, color: '#EF4444', icon: '+1', label: () => t('wheel_prize_life', { n: 1 }) },
  { type: 'life', amount: 2, weight: 8, color: '#F87171', icon: '+2', label: () => t('wheel_prize_life', { n: 2 }) },
  { type: 'fire', amount: 3, weight: 28, color: '#FFA502', icon: '+3', label: () => t('wheel_prize_fire', { n: 3 }) },
  { type: 'fire', amount: 10, weight: 12, color: '#FBBF24', icon: '+10', label: () => t('wheel_prize_fire', { n: 10 }) },
  { type: 'xp', amount: 30, weight: 18, color: '#7C3AED', icon: 'XP', label: () => t('wheel_prize_xp', { n: 30 }) },
  { type: 'xp', amount: 150, weight: 4, color: '#9D4EDD', icon: 'XP+', label: () => t('wheel_prize_xp', { n: 150 }) },
  { type: 'jackpot', amount: 0, weight: 2, color: '#FFD700', icon: 'MAX', label: () => t('wheel_prize_jackpot') },
  { type: 'fire', amount: 5, weight: 3, color: '#EC4899', icon: '+5', label: () => t('wheel_prize_fire', { n: 5 }) },
];

const SEGMENTS = PRIZES.slice(0, 8);
const FEATURED_SEGMENTS = [SEGMENTS[1], SEGMENTS[5], SEGMENTS[6]];
const STREAK_MILESTONES = [
  { every: 14, type: 'life', amount: 1, color: '#FFD700', label: () => t('wheel_prize_life', { n: 1 }) },
  { every: 7, type: 'fire', amount: 5, color: '#F59E0B', label: () => t('wheel_prize_fire', { n: 5 }) },
  { every: 3, type: 'xp', amount: 40, color: '#A855F7', label: () => t('wheel_prize_xp', { n: 40 }) },
];
const SEG_COUNT = SEGMENTS.length;
const SEG_ANGLE = (2 * Math.PI) / SEG_COUNT;

let spinning = false;
let currentAngle = 0;
let finishSpinAnimation = null;
let pointerFrame = 0;
let restoringWheelHistory = false;
let lastReceipt = null;
let pendingCredit = null;
let conflictedSave = null;

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function usedBaseSpinToday() {
  return app.save?.data?.lastWheelSpin === todayKey();
}

function hasBonusSpinUnlocked() {
  return app.save?.data?.wheelBonusSpinUnlockedDate === todayKey();
}

function hasBonusSpinUsed() {
  return app.save?.data?.wheelBonusSpinUsedDate === todayKey();
}

function hasBonusSpinAvailable() {
  return hasBonusSpinUnlocked() && !hasBonusSpinUsed();
}

function canSpinNow() {
  return !usedBaseSpinToday() || hasBonusSpinAvailable();
}

function isBonusSpinActive() {
  return usedBaseSpinToday() && hasBonusSpinAvailable();
}

function hasFinishedWheelToday() {
  return usedBaseSpinToday() && !hasBonusSpinAvailable();
}

function getWheelStreak() {
  return app.save?.data?.wheelStreak || 0;
}

function getUpcomingSpinStreak() {
  const save = app.save;
  if (!save) return 1;
  if (isBonusSpinActive()) return Math.max(1, save.data.wheelStreak || 1);

  const today = todayKey();
  const wasYesterday = save.data.lastWheelDate && isConsecutiveDay(save.data.lastWheelDate, today);
  return wasYesterday ? (save.data.wheelStreak || 0) + 1 : 1;
}

function getMilestoneBonus(streak) {
  for (const milestone of STREAK_MILESTONES) {
    if (streak > 0 && streak % milestone.every === 0) return milestone;
  }
  return null;
}

function getNextMilestone(streak) {
  return STREAK_MILESTONES.map(reward => ({ days: reward.every - streak % reward.every, reward }))
    .reduce((first, next) => next.days < first.days ? next : first);
}

function isPremiumPrize(prize) {
  return prize.type === 'jackpot'
    || (prize.type === 'life' && prize.amount >= 2)
    || (prize.type === 'xp' && prize.amount >= 150)
    || (prize.type === 'fire' && prize.amount >= 10);
}

function getPrizeWeight(prize, streak, bonusSpin = false) {
  let weight = prize.weight || 1;
  if (streak >= 7 && isPremiumPrize(prize)) weight *= 1.2;
  if (streak >= 14 && prize.type === 'jackpot') weight *= 1.6;
  if (bonusSpin && isPremiumPrize(prize)) weight *= 1.35;
  return weight;
}

function pickPrize(streak = 0, bonusSpin = false) {
  const weights = SEGMENTS.map(prize => getPrizeWeight(prize, streak, bonusSpin));
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  let roll = Math.random() * totalWeight;

  for (let i = 0; i < SEGMENTS.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return i;
  }
  return 0;
}

function drawWheel(canvas, angle) {
  // Draw one crisp, themed disk on opening. Spinning transforms that bitmap;
  // it does not repaint eight gradients/text labels on every animation frame.
  const ratio = Math.min(2, devicePixelRatio || 1);
  if (canvas.width !== 300 * ratio) canvas.width = canvas.height = 300 * ratio;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const paint = getComputedStyle(canvas);
  const surface = paint.getPropertyValue('--surface').trim();
  const card = paint.getPropertyValue('--card').trim();
  const ink = paint.getPropertyValue('--text').trim();
  const cx = 150;
  const cy = 150;
  const r = cx - 8;

  ctx.clearRect(0, 0, 300, 300);
  ctx.save();
  ctx.translate(cx, cy);

  for (let i = 0; i < SEG_COUNT; i++) {
    const start = i * SEG_ANGLE;
    const end = start + SEG_ANGLE;
    const prize = SEGMENTS[i];
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, start, end);
    ctx.closePath();
    const enamel = ctx.createRadialGradient(0, 0, 24, 0, 0, r);
    enamel.addColorStop(0, surface);
    enamel.addColorStop(.80, card);
    enamel.addColorStop(1, surface);
    ctx.fillStyle = enamel;
    ctx.fill();
    ctx.fillStyle = prize.color;
    ctx.globalAlpha = i % 2 ? .14 : .09;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r - 9, start + .14, end - .14);
    ctx.strokeStyle = prize.color;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.save();
    const middle = start + SEG_ANGLE / 2;
    ctx.translate(Math.cos(middle) * r * .60, Math.sin(middle) * r * .60);
    // Numbers face the rim: the awarded segment is upright at the pointer,
    // independent of the number of rotations or reopening the sheet.
    ctx.rotate(middle + Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = ink;
    ctx.font = '500 21px "Space Grotesk", sans-serif';
    ctx.shadowBlur = 0;
    ctx.fillText(prize.type === 'xp' ? String(prize.amount) : prize.icon, 0, -6, 53);
    ctx.font = '500 13px "Outfit", sans-serif';
    ctx.fillText(prize.label().replace(/^\d+\s*/, ''), 0, 10, 53);
    ctx.restore();
  }

  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < SEG_COUNT; i++) {
    ctx.rotate(SEG_ANGLE);
    ctx.beginPath();
    ctx.moveTo(0, -r - 2);
    ctx.lineTo(0, -r + 12);
    ctx.stroke();
  }
  ctx.restore();
  ctx.save();
  for (let i = 0; i < SEG_COUNT * 4; i++) {
    ctx.rotate(SEG_ANGLE / 4);
    ctx.fillStyle = i % 4 === 3 ? ink : '#8791a0';
    ctx.fillRect(-.65, -r + 2, 1.3, i % 4 === 3 ? 4 : 2);
  }
  ctx.restore();

  ctx.beginPath();
  ctx.arc(0, 0, r + 2, 0, 2 * Math.PI);
  ctx.strokeStyle = '#738095';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.beginPath();
  ctx.arc(0, 0, 25, 0, 2 * Math.PI);
  ctx.fillStyle = surface;
  ctx.fill();
  ctx.strokeStyle = '#A9B4C5';
  ctx.lineWidth = 1;
  ctx.stroke();

  // An engraved prism on the centre bearing.
  ctx.beginPath();
  ctx.moveTo(0, -12); ctx.lineTo(10, 4); ctx.lineTo(0, 12); ctx.lineTo(-10, 4); ctx.closePath();
  ctx.moveTo(0,-12); ctx.lineTo(0,12); ctx.moveTo(-10,4); ctx.lineTo(10,4);
  ctx.strokeStyle = ink;
  ctx.stroke();

  ctx.restore();
  canvas.style.transform = `rotate(${angle}rad)`;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', SEGMENTS.map(prize => prize.label()).join(', '));
}

function pulsePointer() {
  const pointer = $('#wheelPointer');
  if (!pointer) return;
  pointer.classList.remove('ticking');
  cancelAnimationFrame(pointerFrame);
  pointerFrame = requestAnimationFrame(() => { pointerFrame = 0; pointer.classList.add('ticking'); });
  clearTimeout(pointer._tickTimer);
  pointer._tickTimer = setTimeout(() => pointer.classList.remove('ticking'), 140);
}

function spinWheel(prizeIdx, bonusSpin = false) {
  return new Promise(resolve => {
    const canvas = $('#wheelCanvas');
    if (!canvas) return resolve();

    const spinBtn = $('#btnWheelSpin');
    if (spinBtn) spinBtn.disabled = true;
    const closeBtn = $('#btnWheelClose');
    if (closeBtn) { closeBtn.disabled = true; closeBtn.setAttribute('aria-disabled', 'true'); }
    const targetAngle = -(prizeIdx * SEG_ANGLE + SEG_ANGLE / 2) - Math.PI / 2;
    const fullRotations = (bonusSpin ? 4 : 6) + Math.floor(Math.random() * 2);
    const totalAngle = fullRotations * 2 * Math.PI + (targetAngle - (currentAngle % (2 * Math.PI)));
    const endAngle = currentAngle + totalAngle;
    const skip = $('#btnWheelSkip');
    let frameId = 0;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(frameId);
      cancelAnimationFrame(pointerFrame);
      pointerFrame = 0;
      const pointer = $('#wheelPointer');
      clearTimeout(pointer?._tickTimer);
      pointer?.classList.remove('ticking');
      finishSpinAnimation = null;
      currentAngle = endAngle;
      canvas.style.transform = `rotate(${endAngle}rad)`;
      if (skip) skip.hidden = true;
      resolve();
    };
    finishSpinAnimation = finish;
    if (document.hidden || document.body.hasAttribute('data-reduced-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finish();
      return;
    }
    if (skip) { skip.hidden = false; skip.focus(); }
    const duration = (bonusSpin ? 3200 : 4200) + Math.random() * 900;

    let lastTickSegment = -1;
    const start = performance.now();

    function frame(now) {
      if (finished) return;
      if (document.hidden || document.body.hasAttribute('data-reduced-motion')) return finish();
      const elapsed = now - start;
      const progress = document.hidden ? 1 : Math.min(1, elapsed / duration);
      const tEase = 1 - progress;
      const eased = 1 - (tEase * tEase * tEase * tEase);
      const angle = currentAngle + totalAngle * eased;
      const normalized = ((angle % (2 * Math.PI)) + (2 * Math.PI)) % (2 * Math.PI);
      const tickSegment = Math.floor(normalized / SEG_ANGLE);

      if (tickSegment !== lastTickSegment && progress < 0.985) {
        lastTickSegment = tickSegment;
        pulsePointer();
        if (app.audio) app.audio.tap();
      }

      canvas.style.transform = `rotate(${angle}rad)`;

      if (progress < 1) {
        frameId = requestAnimationFrame(frame);
      } else {
        finish();
      }
    }

    frameId = requestAnimationFrame(frame);
  });
}

async function applyPrize(prize) {
  const { save } = app;
  if (!save || !prize) return;

  if (prize.type === 'life') {
    await save.addLives(prize.amount);
  } else if (prize.type === 'fire') {
    await save.addFire(prize.amount);
  } else if (prize.type === 'xp') {
    await save.grantXP(prize.amount);
  } else if (prize.type === 'jackpot') {
    await save.addLives(5);
    await save.addFire(50);
  }
}

function syncMetaUI() {
  const { save } = app;
  if (!save) return;

  const livesEl = $('#homeLivesCount');
  const fireEl = $('#homeFireCount');
  const levelNum = $('#xpLevelNum');
  const title = $('#xpTitle');
  const numbers = $('#xpNumbers');
  const percent = $('#xpPercent');
  const bar = $('#xpBarFill');
  const prog = save.getXPProgress();

  if (livesEl) livesEl.textContent = save.getLives();
  if (fireEl) fireEl.textContent = save.getFireBalance();
  if (bar) bar.style.width = (prog.pct * 100) + '%';
  if (levelNum) levelNum.textContent = `${t('level')} ${save.getLevel() + 1}`;
  if (title) title.textContent = save.getLevelName();
  if (numbers) numbers.textContent = `${prog.current.toLocaleString()} / ${prog.needed.toLocaleString()} XP`;
  if (percent) percent.textContent = `${Math.round(prog.pct * 100)}%`;
}

async function awardPrize(prizeIdx, streak, allowMilestone = true) {
  const prize = SEGMENTS[prizeIdx];
  const milestoneBonus = allowMilestone ? getMilestoneBonus(streak) : null;

  const balance = () => ({ life: app.save.getLives(), fire: app.save.getFireBalance(), xp: app.save.getTotalXP() });
  const before = balance();
  await applyPrize(prize);
  if (milestoneBonus) await applyPrize(milestoneBonus);

  return { prize, milestoneBonus, before, after: balance() };
}

function clearResultCard() {
  const resultCard = $('#wheelResultCard');
  const titleEl = $('#wheelResultTitle');
  const resultEl = $('#wheelResult');
  const extraEl = $('#wheelResultExtra');

  if (resultCard) {
    resultCard.hidden = true;
    resultCard.classList.remove('revealed', 'premium');
    resultCard.style.removeProperty('--wheel-win-color');
  }
  if (titleEl) titleEl.textContent = '';
  if (resultEl) {
    resultEl.textContent = '';
    resultEl.classList.remove('wheel-result-show');
  }
  if (extraEl) {
    extraEl.textContent = '';
    extraEl.style.display = 'none';
  }
}

function renderPrizeStrip() {
  const strip = $('#wheelPrizeStrip');
  if (!strip) return;

  const upcomingStreak = getUpcomingSpinStreak();
  const milestoneBonus = usedBaseSpinToday() ? null : getMilestoneBonus(upcomingStreak);
  const chips = FEATURED_SEGMENTS.map(prize => `
    <span class="wheel-prize-chip${isPremiumPrize(prize) ? ' premium' : ''}">${prize.label()}</span>
  `);

  if (milestoneBonus) {
    chips.unshift(`<span class="wheel-prize-chip streak">${t('wheel_milestone_bonus')} ${milestoneBonus.label()}</span>`);
  }

  strip.innerHTML = chips.join('');
}

function renderWheelStatus() {
  const card = $('#wheelCard');
  const btn = $('#btnWheel');
  const reward = $('#wheelReward');
  const streakPill = $('#wheelStreakPill');
  const subline = $('#wheelSubline');
  const overlayStreak = $('#wheelOverlayStreak');
  const overlayBonus = $('#wheelOverlayBonus');
  const statusNote = $('#wheelStatusNote');
  const spinBtn = $('#btnWheelSpin');
  const retry = pendingCredit?.save === app.save && pendingCredit.date === todayKey() && !spinning && canSpinNow();

  const streak = getWheelStreak();
  const upcomingStreak = getUpcomingSpinStreak();
  const nextMilestone = getNextMilestone(usedBaseSpinToday() ? streak : upcomingStreak - 1);
  const milestoneBonus = usedBaseSpinToday() ? null : getMilestoneBonus(upcomingStreak);
  const finished = hasFinishedWheelToday();
  const bonusSpin = isBonusSpinActive();
  const bonusReady = hasBonusSpinAvailable();
  const streakText = streak > 0 ? t('wheel_streak', { n: streak }) : '';
  const bonusText = milestoneBonus
    ? `${t('wheel_milestone_bonus')} ${milestoneBonus.label()}`
    : t('wheel_next_bonus', { n: nextMilestone.days, reward: nextMilestone.reward.label() });

  if (card) {
    card.classList.toggle('wheel-done', finished);
    card.classList.toggle('wheel-bonus-live', bonusReady);
  }
  if (btn) btn.textContent = t('wheel_open');
  if (reward) {
    if (finished) reward.textContent = t('wheel_used');
    else if (bonusReady) reward.textContent = t('wheel_bonus_ready');
    else reward.textContent = t('wheel_daily_spin');
  }
  if (streakPill) {
    streakPill.textContent = streakText;
    streakPill.style.display = streakText ? 'inline-flex' : 'none';
  }
  if (subline) subline.textContent = bonusReady ? t('wheel_bonus_ready') : bonusText;
  if (overlayStreak) overlayStreak.textContent = streakText || t('wheel_daily_spin');
  if (overlayBonus) overlayBonus.textContent = bonusReady ? t('wheel_bonus_ready') : bonusText;
  if (statusNote) {
    if (conflictedSave === app.save) statusNote.textContent = getLanguage() === 'de'
      ? 'Der Spielstand hat sich geändert. Kein weiterer Gewinn gebucht. Bitte neu laden.'
      : 'The save has changed. No additional reward was credited. Please reload.';
    else if (retry) statusNote.textContent = getLanguage() === 'de' ? 'Gewinn nicht gespeichert. Dein Dreh bleibt verfügbar.' : 'Reward not saved. Your spin is still available.';
    else if (finished) statusNote.textContent = t('wheel_status_complete');
    else if (bonusReady) statusNote.textContent = t('wheel_bonus_ready');
    else if (usedBaseSpinToday()) statusNote.textContent = t('wheel_status_complete');
    else statusNote.textContent = '';
    statusNote.hidden = !statusNote.textContent;
  }
  if (spinBtn) {
    spinBtn.disabled = !canSpinNow() || spinning || conflictedSave === app.save;
    spinBtn.textContent = retry ? t('settings_save_retry') : bonusSpin ? t('wheel_bonus_spin') : finished ? t('wheel_used') : t('wheel_spin');
  }
  const overlay = $('#wheelOverlay');
  if (overlay) overlay.dataset.phase = spinning ? 'spinning' : finished ? 'complete' : 'ready';
  const done = $('#btnWheelDone');
  if (done) done.hidden = spinning || !finished;
}

function revealResult(result, bonusSpin, focus = true) {
  const { prize, milestoneBonus, before, after } = result;
  const resultCard = $('#wheelResultCard');
  const titleEl = $('#wheelResultTitle');
  const resultEl = $('#wheelResult');
  const extraEl = $('#wheelResultExtra');

  if (titleEl) titleEl.textContent = bonusSpin ? t('wheel_bonus_spin') : t('wheel_won');
  if (resultEl) {
    const fullReserve = prize.type === 'life' && before.life === CONFIG.LIVES_MAX && after.life === before.life;
    resultEl.textContent = fullReserve ? (getLanguage() === 'de' ? 'Vorrat voll' : 'Reserve full') : prize.label();
    if (fullReserve && titleEl) titleEl.textContent = prize.label();
    resultEl.classList.add('wheel-result-show');
  }
  if (extraEl) {
    const keys = new Set(prize.type === 'jackpot' ? ['life', 'fire'] : [prize.type]);
    if (milestoneBonus) keys.add(milestoneBonus.type);
    Object.keys(after).forEach(k => { if (before[k] !== after[k]) keys.add(k); });
    const labels = { life: t('reserve_lives'), fire: t('fire_balance'), xp: t('total_xp') };
    extraEl.innerHTML = (milestoneBonus ? `<div class="wheel-milestone">${t('wheel_milestone_bonus')} ${milestoneBonus.label()}</div>` : '') +
      [...keys].map(k => `<div class="wheel-ledger-row"><span>${labels[k]}</span><b>${Number(before[k]).toLocaleString(getLanguage())} → ${Number(after[k]).toLocaleString(getLanguage())}${k === 'life' ? ` / ${CONFIG.LIVES_MAX}` : ''}</b></div>`).join('');
    extraEl.style.display = 'block';
  }
  if (resultCard) {
    resultCard.hidden = false;
    resultCard.style.setProperty('--wheel-win-color', prize.color);
    resultCard.classList.add('revealed');
    resultCard.classList.toggle('premium', prize.type === 'jackpot' || Boolean(milestoneBonus));
    if (focus) resultCard.focus();
  }
}

function showWheel() {
  const overlay = $('#wheelOverlay');
  if (!overlay || restoringWheelHistory || overlay.classList.contains('active')) return;
  // The wheel opens on the root screen: without its own same-document entry,
  // browser Back could leave the app before the modal back handler runs.
  history.pushState({ ...history.state, scsWheel: true }, '', location.href);
  openModal(overlay, {
    returnFocus: $('#btnWheel'),
    initialFocus: '#btnWheelClose',
    canDismiss: () => {
      if (spinning) {
        finishSpinAnimation?.();
        if (!history.state?.scsWheel) history.pushState({ ...history.state, scsWheel: true }, '', location.href);
      }
      return !spinning;
    },
    onDismiss: hideWheel,
  });

  const canvas = $('#wheelCanvas');
  if (canvas) drawWheel(canvas, currentAngle);

  clearResultCard();
  if (!pendingCredit && lastReceipt?.save === app.save && lastReceipt.date === todayKey() && usedBaseSpinToday()) {
    revealResult(lastReceipt.result, lastReceipt.bonusSpin, false);
  }
  renderPrizeStrip();
  renderWheelStatus();
}

function hideWheel() {
  const overlay = $('#wheelOverlay');
  if (!overlay?.classList.contains('active') || spinning) return;
  closeModal(overlay);
  if (history.state?.scsWheel) {
    restoringWheelHistory = true;
    history.back();
  }
}

export function updateWheelCard() {
  renderWheelStatus();
}

export function bindWheel() {
  const done = document.createElement('button');
  done.type = 'button';
  done.id = 'btnWheelDone';
  done.className = 'btn btn-primary';
  done.dataset.i18n = 'dialog_ok';
  done.textContent = t('dialog_ok');
  done.hidden = true;
  done.addEventListener('click', hideWheel);
  $('#wheelOverlay .wheel-actions')?.append(done);
  if (history.state?.scsWheel) {
    const state = { ...history.state };
    delete state.scsWheel;
    history.replaceState(state, '', location.href);
  }
  window.addEventListener('popstate', event => {
    if (!restoringWheelHistory) return;
    restoringWheelHistory = false;
    event.stopImmediatePropagation();
  }, true);
  $('#btnWheel')?.addEventListener('click', () => showWheel());
  $('#btnWheelClose')?.addEventListener('click', () => hideWheel());
  $('#btnWheelSkip')?.addEventListener('click', () => finishSpinAnimation?.());
  window.addEventListener('scs:motionpreference', ({ detail }) => { if (detail?.reduced) finishSpinAnimation?.(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) finishSpinAnimation?.(); });

  $('#btnWheelSpin')?.addEventListener('click', async () => {
    if (spinning || !canSpinNow() || conflictedSave === app.save) return;

    const { save } = app;
    const today = todayKey();
    const bonusSpin = isBonusSpinActive();
    const upcomingStreak = getUpcomingSpinStreak();
    const retry = pendingCredit?.save === save && pendingCredit.date === today && pendingCredit.bonusSpin === bonusSpin;
    const prizeIdx = retry ? pendingCredit.prizeIdx : pickPrize(upcomingStreak, bonusSpin);

    // Busy spans animation AND persistence. Repeated Skip/Back/clicks must not
    // open a second transaction while the original prize is being credited.
    spinning = true;
    clearResultCard();
    renderWheelStatus();
    try {
      if (!retry) await spinWheel(prizeIdx, bonusSpin);
      let result;
      try {
        result = await save.withBatch(async () => {
          // A different save in this tab can import another tab's spin while
          // the wheel animation is running. Never turn that spin into a bonus.
          if (today !== todayKey() || !canSpinNow() || bonusSpin !== isBonusSpinActive() || upcomingStreak !== getUpcomingSpinStreak()) {
            throw new SaveConflict();
          }
          save.data.wheelSpinsToday = (save.data.wheelSpinsToday || 0) + 1;
          if (!bonusSpin) {
            save.data.lastWheelSpin = today;
            save.data.wheelStreak = upcomingStreak;
            save.data.lastWheelDate = today;
          } else {
            save.data.wheelBonusSpinUsedDate = today;
          }
          return awardPrize(prizeIdx, upcomingStreak, !bonusSpin);
        });
      } catch (error) {
        if (error instanceof SaveConflict) {
          conflictedSave = save;
          pendingCredit = null;
        } else {
          pendingCredit = { save, date: today, bonusSpin, prizeIdx };
        }
        return;
      }
      pendingCredit = null;
      syncMetaUI();
      lastReceipt = { result, bonusSpin, save, date: today };
      revealResult(result, bonusSpin);

      renderPrizeStrip();
      if (app.audio) app.audio.tap();
    } finally {
      spinning = false;
      const close = $('#btnWheelClose');
      if (close) { close.disabled = false; close.removeAttribute('aria-disabled'); }
      renderWheelStatus();
      if (pendingCredit) $('#btnWheelSpin')?.focus();
    }
  });

  $('#wheelOverlay')?.addEventListener('click', (e) => {
    if (e.target.id === 'wheelOverlay') hideWheel();
  });
}

function isConsecutiveDay(prev, current) {
  const [py, pm, pd] = prev.split('-').map(Number);
  const [cy, cm, cd] = current.split('-').map(Number);
  const prevDate = new Date(py, pm - 1, pd);
  const currDate = new Date(cy, cm - 1, cd);
  const diff = Math.round((currDate - prevDate) / (1000 * 60 * 60 * 24));
  return diff === 1;
}
