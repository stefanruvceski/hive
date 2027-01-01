// The coach's questions to Claude (`@/lib/claude`), and its answers cleaned up.
import { askClaude, notWhole } from '@/lib/claude';

import { cleanAnswer, coachInstructions, type CoachKind } from '../domain/coach';

export {
  askClaude,
  type ClaudeModel as CoachModel,
  fetchClaudeModels as fetchCoachModels,
  pickModel,
} from '@/lib/claude';

export async function askCoach(kind: CoachKind, prompt: string, chosen: string): Promise<string> {
  const clean = cleanAnswer(await askClaude(coachInstructions[kind], prompt, chosen));
  if (!clean) throw notWhole();
  return clean;
}
