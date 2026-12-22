/* ==========================================
   Mission completion: awards a completed mission and the
   daily-challenge bonus on top of the given progress state
   ========================================== */

import { completeMission, getLevelFromXP } from "./gameEngine";
import { getAllMissions } from "./missionLoader";
import {
  getDailyChallengeMission,
  isDailyChallengeCompleted,
  getTodayDateString,
} from "./dailyChallenge";
import type { GameState, Language } from "../types/game";

export const DAILY_CHALLENGE_BONUS_XP = 25;

export interface CompletedMissionState extends GameState {
  // Transient flags set by gameEngine.completeMission
  alreadyCompleted?: boolean;
  leveledUp?: boolean;
  newBadges?: string[];
}

export interface MissionCompletionResult {
  newState: CompletedMissionState;
  bonusXp: number;
  xpEarned: number;
  goldEarned: number;
}

/**
 * Applies a mission completion to the provided progress state and, when the
 * mission is today's daily challenge and the bonus has not been claimed yet,
 * adds the daily bonus XP. A repeat completion comes back flagged
 * `alreadyCompleted` with no bonus. Pure transformation: does not read or
 * persist storage directly.
 */
export function completeMissionWithDailyBonus(
  state: GameState,
  missionId: string | undefined,
  xpReward: number,
  language: Language,
): MissionCompletionResult {
  const completedState: CompletedMissionState = missionId
    ? completeMission(state, missionId, xpReward)
    : { ...state };
  // A repeat completion awards nothing, so there is no daily bonus to add.
  if (completedState.alreadyCompleted) {
    return { newState: completedState, bonusXp: 0, xpEarned: 0, goldEarned: 0 };
  }

  const today = getTodayDateString();
  const dailyChallengeMission = getDailyChallengeMission(getAllMissions(language));
  const isDaily = missionId === dailyChallengeMission.id;
  const isAlreadyCompletedToday = isDailyChallengeCompleted(
    state.dailyChallengeCompletedDates || [],
    new Date(),
  );

  let bonusXp = 0;
  let newCompletedDates = state.dailyChallengeCompletedDates || [];

  if (isDaily && !isAlreadyCompletedToday) {
    bonusXp = DAILY_CHALLENGE_BONUS_XP;
    newCompletedDates = [...newCompletedDates, today];
  }

  const newState = completedState;
  if (bonusXp > 0) {
    newState.xp += bonusXp;
    newState.level = getLevelFromXP(newState.xp);
    newState.leveledUp = newState.level > state.level;
  }
  newState.dailyChallengeCompletedDates = newCompletedDates;

  const xpEarned = newState.xp - state.xp;
  const goldEarned = (newState.gold || 0) - (state.gold || 0);

  return { newState, bonusXp, xpEarned, goldEarned };
}
