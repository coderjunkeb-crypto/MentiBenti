/**
 * Mentoria Hub · Telegram Bot — recommendation scoring
 *
 * Deterministic, no LLM, no ML model. Pure functions, fully testable.
 * The four scoring factors (per design.md §3) are:
 *   1. Grade match       (hard filter + 30 base)
 *   2. Interest overlap  (Jaccard-style, +20 per matching tag)
 *   3. Deadline urgency  (+25 if 0 < days < 14)
 *   4. Format preference (+10 if format matches)
 *
 * Reasons[] is human-readable: rendered under the card as a thin italic
 * line. We never expose the raw score; the user sees the why.
 */
import type { Opportunity, TelegramUser } from '../types';
import { daysUntil } from '../utils/timezone';

export interface ScoredOpportunity {
  opportunity: Opportunity;
  score: number;
  reasons: string[];
}

/** Hard grade-mismatch sentinel — used to drop out-of-range rows. */
const GRADE_MISMATCH: ScoredOpportunity = {
  opportunity: {} as Opportunity,
  score: 0,
  reasons: ['grade mismatch'],
};

/**
 * Parse a comma-separated `opportunity.direction` into a set of tags.
 * `direction` is the schema's freeform field; we accept "stem,math" or
 * a single "cs" or anything in between.
 */
function directionTags(direction: string): Set<string> {
  return new Set(
    direction
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t.length > 0),
  );
}

/**
 * Compute a deterministic score for a single opportunity against a user.
 *
 * Edge cases:
 * - Missing user.grade or out-of-range → score 0, reason "grade mismatch".
 * - Deadline in the past → still ranked (some users may want to see what
 *   they missed) but earns 0 urgency.
 * - Missing user.interests → interest overlap is 0; we don't penalize.
 */
export function scoreOpportunity(
  opp: Opportunity,
  user: TelegramUser,
  now: Date = new Date(),
): ScoredOpportunity {
  // 1. Grade (hard filter)
  if (user.grade === null) {
    return {
      opportunity: opp,
      score: 0,
      reasons: ['grade not set'],
    };
  }
  if (user.grade < opp.gradeMin || user.grade > opp.gradeMax) {
    return { ...GRADE_MISMATCH, opportunity: opp };
  }

  const reasons: string[] = [];
  let score = 30;
  reasons.push(`grade ${user.grade}`);

  // 2. Interest overlap (Jaccard-style, set intersection)
  const userInterests = new Set(user.interests.map((i) => i.toLowerCase()));
  const oppTags = directionTags(opp.direction);
  if (userInterests.size > 0 && oppTags.size > 0) {
    const matches: string[] = [];
    for (const tag of userInterests) {
      if (oppTags.has(tag)) matches.push(tag);
    }
    if (matches.length > 0) {
      score += matches.length * 20;
      reasons.push(matches.join(', '));
    }
  }

  // 3. Deadline urgency: 0 < days < 14 = +25
  const days = daysUntil(opp.deadline, now);
  if (days > 0 && days < 14) {
    score += 25;
    reasons.push('deadline soon');
  }

  // 4. Format preference: +10 if exact match
  if (user.formatPref && user.formatPref === opp.format) {
    score += 10;
    reasons.push(`${user.formatPref} format`);
  }

  return { opportunity: opp, score, reasons };
}

/**
 * Rank a list of opportunities against a user, descending by score.
 * Drops score-0 results (grade mismatch + no profile).
 *
 * `limit` defaults to 3 per the design.md spec for /recommend.
 */
export function rankOpportunities(
  opps: Opportunity[],
  user: TelegramUser,
  limit = 3,
  now: Date = new Date(),
): ScoredOpportunity[] {
  return opps
    .map((o) => scoreOpportunity(o, user, now))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/**
 * Group scored opportunities by category (olympiad / summer_school / hackathon
 * / internship / scholarship). Used by /recommend to render the result
 * in a non-flat layout.
 */
export function groupByCategory(
  scored: ScoredOpportunity[],
): Record<string, ScoredOpportunity[]> {
  const groups: Record<string, ScoredOpportunity[]> = {};
  for (const item of scored) {
    const cat = item.opportunity.category;
    const bucket = groups[cat] ?? [];
    bucket.push(item);
    groups[cat] = bucket;
  }
  return groups;
}
