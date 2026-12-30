/**
 * Tiny i18n layer: one JSON file per language for the UI strings
 * (src/i18n/locales/<lang>.json) and one for the perk texts
 * (src/i18n/perks/<lang>.json). Adding a language = adding two files and
 * registering the code in LANGS / UI / PERKS below.
 *
 * Missing keys fall back to English.
 */
import enUi from './locales/en.json';
import ukUi from './locales/uk.json';
import ruUi from './locales/ru.json';
import enPerks from './perks/en.json';
import ukPerks from './perks/uk.json';
import ruPerks from './perks/ru.json';
import type { PerkText } from '../types';

export type Lang = 'en' | 'uk' | 'ru';

/** Languages offered by the switcher, in display order */
export const LANGS: Lang[] = ['en', 'uk', 'ru'];

const UI: Record<Lang, Record<string, string>> = {
  en: enUi as Record<string, string>,
  uk: ukUi as Record<string, string>,
  ru: ruUi as Record<string, string>,
};

const PERKS: Record<Lang, Record<string, PerkText>> = {
  en: enPerks as Record<string, PerkText>,
  uk: ukPerks as Record<string, PerkText>,
  ru: ruPerks as Record<string, PerkText>,
};

const STORAGE_KEY = 'perktree.lang';
export const DEFAULT_LANG: Lang = 'en';

let current: Lang = DEFAULT_LANG;

function isLang(value: unknown): value is Lang {
  return typeof value === 'string' && (LANGS as string[]).includes(value);
}

export function getLang(): Lang {
  return current;
}

/** Native language name (e.g. "Українська") from the locale file itself */
export function langLabel(code: Lang): string {
  return UI[code]['langName'] ?? code.toUpperCase();
}

/** Restore the language from the URL (?lang=) or localStorage */
export function initLang(): void {
  const fromUrl = new URLSearchParams(window.location.search).get('lang');
  let saved: string | null = null;
  try {
    saved = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    /* private mode */
  }
  if (isLang(fromUrl)) {
    // remember the URL choice so it survives the ?code rewrite of the address
    setLang(fromUrl);
  } else if (isLang(saved)) {
    current = saved;
  }
  document.documentElement.lang = current;
}

export function setLang(next: Lang): void {
  current = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* ignore */
  }
  document.documentElement.lang = next;
}

/** Translate a UI key; `{name}` placeholders are replaced from `vars` */
export function t(key: string, vars?: Record<string, string | number>): string {
  const raw = UI[current][key] ?? UI.en[key] ?? key;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

/** Localized texts of a perk by slot id */
export function perkText(id: number): PerkText {
  const key = String(id);
  return PERKS[current][key] ?? PERKS.en[key];
}
