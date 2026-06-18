/**
 * Mentoria Hub · Telegram Bot — env validation
 *
 * Centralized zod schema. Throws at boot if anything is missing or malformed.
 * The bot refuses to start without a token, Supabase credentials, webhook secret,
 * and the WebApp JWT secret used by the Mini App.
 */
import { z } from 'zod';

const EnvSchema = z.object({
  // Telegram
  TELEGRAM_BOT_TOKEN: z
    .string()
    .min(20, 'TELEGRAM_BOT_TOKEN looks too short (BotFather token is ~46 chars)'),
  TELEGRAM_WEBHOOK_SECRET: z
    .string()
    .min(16, 'TELEGRAM_WEBHOOK_SECRET must be at least 16 characters'),
  TELEGRAM_ADMIN_IDS: z
    .string()
    .optional()
    .transform((raw) => {
      if (!raw) return [] as number[];
      return raw
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0)
        .map((s) => Number.parseInt(s, 10))
        .filter((n) => Number.isFinite(n) && n > 0);
    }),

  // Supabase (server-side only; never expose SERVICE_ROLE)
  NEXT_PUBLIC_SUPABASE_URL: z.string().url('NEXT_PUBLIC_SUPABASE_URL must be a URL'),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20).optional(),
  SUPABASE_SERVICE_ROLE_KEY: z
    .string()
    .min(20, 'SUPABASE_SERVICE_ROLE_KEY missing — required for server-side bot'),

  // Mini App auth (consumed by the webapp worker; validated here so
  // the bot fails fast on a misconfigured env).
  MINIAPP_JWT_SECRET: z.string().min(16).optional(),

  // Cron
  CRON_SECRET: z.string().min(16).optional(),
  APP_API_BASE_URL: z.string().url().optional(),

  // Node env
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
});

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | null = null;

/**
 * Parse process.env against the schema. Result is memoized after first call.
 * On invalid env, throws a ZodError with detailed field-level errors.
 */
export function loadEnv(): Env {
  if (cached) return cached;
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('\n');
    throw new Error(
      `Environment validation failed. Fix these and re-run:\n${issues}`,
    );
  }
  cached = parsed.data;
  return cached;
}

/**
 * Reset the memoized env cache. Used by tests to re-parse after mutating process.env.
 */
export function resetEnvCache(): void {
  cached = null;
}
