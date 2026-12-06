import { recordRuleset } from '../../game/roundRules.js';
import { saveBestRun } from '../../helpers/bestRun.js';
import { recordGameResult, autoClaim } from '../../services/DailyQuestService.js';
import { finishModeMastery } from './modeMasteryLifecycle.js';

// Only return awards after the score, mastery and reward receipt are durable.
export function saveRound(save, mastery, stats, sessionGames) {
  return save.withBatch(async () => {
    const previousPB = save.getPB(stats.mode, recordRuleset(stats));
    const score = await save.addScore(stats);
    if (score.duplicate) return { ...score, previousPB };

    finishModeMastery(stats.mode, mastery, stats, previousPB);
    saveBestRun(mastery, stats.mode, stats.bestRun);
    let ultraUnlocked = false;
    if (stats.playType === 'competition' && stats.competitionWon) {
      const wasUnlocked = save.isUltraUnlockedViaCompetition();
      ultraUnlocked = await save.completeCompetitionLevel(stats.competitionLevel, stats.competitionStars) && !wasUnlocked;
    }
    const completedGoal = recordGameResult(save, stats).length > 0;
    const claim = await autoClaim(save);
    const dailyReward = stats.isDaily ? await save.claimDailyReward(stats) : null;
    const awards = {
      xpEarned: score.xpEarned + claim.xp + (dailyReward?.xp || 0),
      fireEarned: score.fireEarned + claim.fire + (dailyReward?.fire || 0),
      leveledUp: Boolean(score.leveledUp || claim.leveledUp || dailyReward?.leveledUp),
    };
    const unlocked = save.checkAchievements(stats, sessionGames);
    mastery?.getMasteryTier(stats.mode);
    const receipt = save.data.progression.recentRounds.find(round => round.id === stats.roundId);
    if (receipt) Object.assign(receipt.result, awards);
    return { ...score, ...awards, previousPB, ultraUnlocked, completedGoal, dailyReward, unlocked };
  });
}
