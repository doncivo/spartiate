import { DEFAULT_PROGRESSION_CONFIG } from '../../../domain/training/config';
import { formatNumber } from '../../../i18n/trainingText';
import { formatMinutes } from '../../../i18n/units';
import { tMaxEffort } from '../../../i18n/maxEffortText';
import type { MaxEffortProposal } from './maxEffortData';

const tenth = (n: number): number => Math.round(n * 10) / 10;

/** MAX-0340 (D-1249, D-1414, D-1415, D-1436, D-1438) : phrase « reportée » ou « non proposée » et son ⓘ (mesures et seuils) ; null : la séance est proposée. */
export function postponementText(proposal: MaxEffortProposal): { readonly title: string; readonly info: string } | null {
  if (proposal.kind === 'offer') return null;
  if (proposal.kind === 'testedToday') return { title: tMaxEffort('testedToday'), info: [tMaxEffort('testedTodayInfo'), ...(proposal.lastDay ? [] : [tMaxEffort('testedTodayLater', { name: proposal.dayName })])].join(' ') };
  // Dernier jour de la fenêtre : la séance ne reviendra pas, rien ne le promet.
  if (proposal.kind === 'unreadable') return { title: tMaxEffort('unreadable'), info: [tMaxEffort('unreadableInfo'), ...(proposal.lastDay ? [] : [tMaxEffort('unreadableLater')])].join(' ') };
  if (proposal.kind === 'importFailed') return { title: tMaxEffort('importFailed'), info: [tMaxEffort('importFailedInfo'), ...(proposal.lastDay ? [] : [tMaxEffort('importFailedLater')])].join(' ') };
  const { lowRecovery, lowSleepHours, highRestingHrDelta } = DEFAULT_PROGRESSION_CONFIG;
  const parts = proposal.postponements.map((p) => {
    if (p.kind === 'recovery') return { reason: tMaxEffort('reasonRecovery'), detail: tMaxEffort('postponedInfo', { score: Math.round(p.score), threshold: lowRecovery }) };
    if (p.kind === 'sleep') return { reason: tMaxEffort('reasonSleep', { hours: lowSleepHours }), detail: tMaxEffort('postponedInfoSleep', { duration: formatMinutes(p.minutes), hours: lowSleepHours }) };
    return {
      reason: tMaxEffort('reasonRestingHr'),
      detail: tMaxEffort('postponedInfoRestingHr', {
        bpm: Math.round(p.bpm),
        percent: formatNumber(tenth((p.bpm / p.baseBpm - 1) * 100)),
        base: formatNumber(tenth(p.baseBpm)),
        threshold: Math.round(highRestingHrDelta * 100),
      }),
    };
  });
  return { title: tMaxEffort('postponed', { reasons: parts.map((p) => p.reason).join(tMaxEffort('reasonJoin')) }), info: [...parts.map((p) => p.detail), ...(proposal.lastDay ? [] : [tMaxEffort('tomorrow')])].join(' ') };
}
