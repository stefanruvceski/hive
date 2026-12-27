import type { HealthData } from '../domain/health-data';
import { nightStats } from '../domain/sleep';

/** The score every card shows for a night: from its stages, else the watch's own; null without one. */
export function sleepScoreOn(data: HealthData, date: string): number | null {
  const night = data.nightOn.get(date);
  if (night) return nightStats(night, data.prefs.targets.sleepHours).score;
  const score = data.wellnessOn.get(date)?.sleepScore;
  return score ? Math.round(score) : null;
}
