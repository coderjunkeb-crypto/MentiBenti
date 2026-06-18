/**
 * Mentoria Hub · Telegram Bot — webhook runner
 *
 * Lazily build the grammY bot and dispatch one update through it.
 *
 * The runner is split out of webhook/route.ts so the bot is only built
 * once per Lambda/container, not once per request. grammY keeps internal
 * client state across requests in long-lived runtimes (Vercel Functions
 * stay warm for ~5 min between requests).
 */
import { buildBot } from './bot';

let botInstance: ReturnType<typeof buildBot> | null = null;

function getBot() {
  if (!botInstance) botInstance = buildBot();
  return botInstance;
}

export async function runWebhook(update: unknown): Promise<void> {
  await getBot().handleUpdate(update as Parameters<ReturnType<typeof buildBot>['handleUpdate']>[0]);
}
