/**
 * Mentoria Hub · Telegram Bot — context flavor
 *
 * grammY lets us attach our own properties to the Context object so
 * middleware and commands can share data without re-fetching. Here we
 * declare:
 * - `ctx.user`       — current TelegramUser row (or null when not onboarded)
 * - `ctx.webAppUrl`  — base URL used to build .webApp(...) keyboard buttons
 *
 * The flavor is composed with grammY's built-in `Context` and the
 * `ConversationFlavor` from @grammyjs/conversations.
 */
import type { Context as GrammyContext, SessionFlavor } from 'grammy';
import type { ConversationFlavor } from '@grammyjs/conversations';
import type { TelegramUser } from './types';

/**
 * Per-user in-memory session. Used by /start conversation to pass
 * collected answers between steps. For a hackathon MVP we don't persist
 * this to the DB — once the conversation ends, we write to telegram_users.
 */
export interface SessionData {
  /** Step the conversation is currently on. Mirrors onboarding_state. */
  step?: 'locale' | 'grade' | 'interests' | 'format' | 'done';
  /** Locale picked during /start. */
  pendingLocale?: 'en' | 'ru' | 'kz';
  /** Grade picked during /start. */
  pendingGrade?: number;
  /** Interests accumulated during /start (multi-select). */
  pendingInterests?: string[];
  /** Format picked during /start. */
  pendingFormat?: 'online' | 'offline' | 'hybrid';
}

export type BotContext = GrammyContext &
  SessionFlavor<SessionData> &
  ConversationFlavor & {
    /** Loaded by load-user middleware on every update. */
    user: TelegramUser | null;
    /** Base URL used to build Mini App launch buttons. */
    webAppUrl: string;
  };
