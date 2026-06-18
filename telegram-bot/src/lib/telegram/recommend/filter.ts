/**
 * Mentoria Hub · Telegram Bot — recommend query helpers
 *
 * Thin layer over the Supabase opportunities table. Centralizes the
 * "which opportunities should we even consider" question.
 */
import { getActiveOpportunities } from '../supabase';
import { rowToOpportunity, type Opportunity, type OpportunityRow } from '../types';

/**
 * Fetch all active opportunities the recommender should consider.
 * For a hackathon MVP there's no soft-delete or status flag — the seed
 * list is the full list. We still wrap this so the call site stays clean.
 */
export async function fetchAllOpportunities(): Promise<Opportunity[]> {
  const rows = await getActiveOpportunities();
  return rows.map(rowToOpportunity);
}

/**
 * Fetch a single opportunity by id. Returns null when not found.
 * Convenience wrapper that also handles the row → domain conversion.
 */
export async function fetchOpportunityById(
  id: string,
): Promise<Opportunity | null> {
  const { getOpportunityById } = await import('../supabase');
  const row: OpportunityRow | null = await getOpportunityById(id);
  return row ? rowToOpportunity(row) : null;
}

/**
 * Deadline filter: 7d keeps items with daysLeft ∈ (0, 7], 30d keeps ≤ 30,
 * 'all' returns everything. Items with a past deadline are dropped from
 * 7d/30d but kept under 'all'.
 */
export function applyDeadlineFilter<T extends { daysLeft: number }>(
  items: T[],
  filter: '7d' | '30d' | 'all',
): T[] {
  if (filter === 'all') return items;
  const cap = filter === '7d' ? 7 : 30;
  return items.filter((it) => it.daysLeft > 0 && it.daysLeft <= cap);
}
