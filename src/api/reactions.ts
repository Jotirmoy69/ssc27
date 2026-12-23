import { apiFetch } from './school-memories';

export const REACTION_EMOJIS = ['\u2764\uFE0F', '\uD83D\uDE02', '\uD83D\uDE2E', '\uD83D\uDD25'];

export type ReactionState = {
  counts: Record<string, number>;
  mine: string[];
};

export const EMPTY_REACTION: ReactionState = { counts: {}, mine: [] };

/** Returns null when the Worker has no reactions endpoint yet (older deploy). */
export async function fetchReactions(): Promise<Record<string, ReactionState> | null> {
  const response = await apiFetch('/api/reactions');
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Could not load reactions');
  const data = (await response.json()) as { reactions?: Record<string, ReactionState> };
  return data.reactions ?? {};
}

export async function toggleReaction(key: string, emoji: string): Promise<ReactionState> {
  const response = await apiFetch('/api/reactions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key, emoji }),
  });
  const result = (await response.json().catch(() => ({}))) as {
    reaction?: ReactionState;
    error?: string;
  };
  if (!response.ok || !result.reaction) throw new Error(result.error || 'Could not save reaction');
  return result.reaction;
}
