// src/lib/telegram/mini-app/theme-params.ts
//
// Map Telegram.WebApp.themeParams to CSS custom properties.
//
// Strategy:
//   1. Read whatever Telegram passes in via themeParams.
//   2. Apply it as CSS variables on :root.
//   3. THEN override with the brand palette so we never depend on the user's
//      Telegram theme. Brand wins, Telegram informs.
//
// The CSS variable names match the rest of the design system:
//   --bg, --surface, --fg, --fg-mid, --fg-dim, --divider, --accent,
//   --glyph-off, --glyph-mid
//
// Color dots in the UI are SVG rects, not emoji, per the AI manifesto.

export interface TelegramThemeParams {
  bg_color?: string;
  secondary_bg_color?: string;
  text_color?: string;
  hint_color?: string;
  link_color?: string;
  button_color?: string;
  button_text_color?: string;
  header_bg_color?: string;
  accent_text_color?: string;
  section_bg_color?: string;
  section_header_text_color?: string;
  subtitle_text_color?: string;
  destructive_text_color?: string;
}

export const BRAND_PALETTE = {
  bg: '#0A0A0B',
  surface: '#161618',
  fg: '#EAEAEA',
  'fg-mid': '#8A8A8E',
  'fg-dim': '#4A4A4E',
  divider: '#1A1A1D',
  accent: '#FF6B35',
  'glyph-off': '#2A2A2E',
  'glyph-mid': '#6B6B6E',
  'glyph-on': '#FF6B35',
} as const;

export interface AppliedTheme {
  /** Telegram-derived vars (for debugging / fallback surfaces). */
  telegram: Record<string, string>;
  /** Brand palette always wins on the root document. */
  brand: typeof BRAND_PALETTE;
}

/**
 * Apply theme params + brand palette to the given element (defaults to
 * document.documentElement). Safe to call on the server too — it just sets
 * styles on whatever element you hand it.
 */
export function applyTheme(
  params: TelegramThemeParams | null | undefined,
  target: HTMLElement = document.documentElement,
): AppliedTheme {
  const telegram: Record<string, string> = {};
  if (params) {
    if (params.bg_color) telegram['--tg-bg'] = params.bg_color;
    if (params.secondary_bg_color) telegram['--tg-secondary-bg'] = params.secondary_bg_color;
    if (params.text_color) telegram['--tg-fg'] = params.text_color;
    if (params.hint_color) telegram['--tg-hint'] = params.hint_color;
    if (params.link_color) telegram['--tg-link'] = params.link_color;
    if (params.button_color) telegram['--tg-button'] = params.button_color;
    if (params.button_text_color) telegram['--tg-button-text'] = params.button_text_color;
    if (params.header_bg_color) telegram['--tg-header-bg'] = params.header_bg_color;
    if (params.section_bg_color) telegram['--tg-section-bg'] = params.section_bg_color;
  }

  for (const [prop, value] of Object.entries(telegram)) {
    target.style.setProperty(prop, value);
  }

  // Brand wins. Force dark monochrome so the user can't poison it via
  // their Telegram theme.
  for (const [prop, value] of Object.entries(BRAND_PALETTE)) {
    target.style.setProperty(`--${prop}`, value);
  }

  target.style.setProperty('color-scheme', 'dark');
  return { telegram, brand: BRAND_PALETTE };
}
