/**
 * Mentoria Hub · Telegram Bot — inline keyboard builders
 *
 * Every callback_data value MUST be < 64 bytes (Telegram hard limit).
 * All "Open in Hub" buttons go through `.webApp(url)` — never `.url()` —
 * because the design.md spec says the catalog must open as a Mini App,
 * not as a regular browser tab.
 */
import { InlineKeyboard } from 'grammy';

// ---------- Hard byte limit from Telegram ----------

const CALLBACK_DATA_LIMIT = 64;

/**
 * Assert a callback_data value is within Telegram's 64-byte limit.
 * Throws early during development — a button that fails the byte cap
 * silently does not work in production.
 */
export function assertCallbackFits(data: string): void {
  if (Buffer.byteLength(data, 'utf8') > CALLBACK_DATA_LIMIT) {
    throw new Error(
      `callback_data too long: ${Buffer.byteLength(data, 'utf8')} bytes (max ${CALLBACK_DATA_LIMIT}): "${data}"`,
    );
  }
}

// ---------- Locale / grade / interests / format pickers ----------

export function localeKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text('English', 'locale:en')
    .text('Русский', 'locale:ru')
    .row()
    .text('Қазақша', 'locale:kz');
}

export function gradeKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text('8', 'grade:8')
    .text('9', 'grade:9')
    .text('10', 'grade:10')
    .row()
    .text('11', 'grade:11')
    .text('12', 'grade:12');
}

export function interestsKeyboard(selected: string[] = []): InlineKeyboard {
  const selectedSet = new Set(selected);
  const labelFor = (key: string, label: string) =>
    selectedSet.has(key) ? `\u2713 ${label}` : label;
  return new InlineKeyboard()
    .text(labelFor('stem', 'STEM'), 'int:stem')
    .text(labelFor('business', 'Business'), 'int:business')
    .text(labelFor('cs', 'CS'), 'int:cs')
    .row()
    .text(labelFor('social', 'Social'), 'int:social')
    .text(labelFor('science', 'Science'), 'int:science')
    .text(labelFor('arts', 'Arts'), 'int:arts')
    .row()
    .text('Done \u2192', 'int:done');
}

export function formatKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text('Online', 'fmt:online')
    .text('Offline', 'fmt:offline')
    .row()
    .text('Hybrid', 'fmt:hybrid');
}

// ---------- Opportunity / action keyboards ----------

/**
 * Keyboard for a single opportunity. Three actions:
 * - "Open in Hub" — webApp button to the Mini App
 * - "Save"        — add to favorites + schedule 3 reminders
 * - "Hide"        — soft-dismiss; UI-only, no DB write
 */
export function opportunityKeyboard(
  oppId: string,
  webAppUrl: string,
): InlineKeyboard {
  // The Mini App URL is passed in so each environment can point at a
  // different deployment (preview, prod). The callback_data ids are
  // short (UUIDs compress fine — Telegram accepts up to 64 bytes).
  assertCallbackFits(`save:${oppId}`);
  assertCallbackFits(`hide:${oppId}`);
  return new InlineKeyboard()
    .webApp('Open in Hub', webAppUrl)
    .row()
    .text('Save', `save:${oppId}`)
    .text('Hide', `hide:${oppId}`);
}

/**
 * Inline filter buttons for /deadlines. Three filters, mutually exclusive.
 */
export function deadlineFilterKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text('Next 7 days', 'deadline_filter:7')
    .text('Next 30 days', 'deadline_filter:30')
    .row()
    .text('All', 'deadline_filter:all');
}

/**
 * Settings submenu — three quick toggles. Locale / Timezone / Reminder cadence.
 */
export function settingsKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text('Locale', 'settings:locale')
    .text('Timezone', 'settings:timezone')
    .row()
    .text('Reminders', 'settings:reminders');
}

/**
 * Reminder cadence preset picker. Defaults match the schema default
 * `{7, 3, 1}`. Each option overrides the array; we don't allow per-day
 * editing in v1.
 */
export function reminderOffsetsKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text('7 \u00b7 3 \u00b7 1 (default)', 'rem:{7,3,1}')
    .row()
    .text('14 \u00b7 7 \u00b7 1', 'rem:{14,7,1}')
    .row()
    .text('3 \u00b7 1', 'rem:{3,1}');
}
