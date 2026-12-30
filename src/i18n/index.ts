/**
 * Tiny i18n layer: one JSON file per language for the UI strings
 * (src/i18n/locales/<lang>.json) and one for the perk texts
 * (src/i18n/perks/<lang>.json). Adding a language = adding two files and
 * registering the code in LANGS / PACKS below.
 *
 * Missing keys fall back to English.
 */
import dePerks from './perks/de.json';
import enPerks from './perks/en.json';
import esPerks from './perks/es.json';
import itPerks from './perks/it.json';
import ruPerks from './perks/ru.json';
import ukPerks from './perks/uk.json';
import deUi from './locales/de.json';
import enUi from './locales/en.json';
import esUi from './locales/es.json';
import itUi from './locales/it.json';
import ruUi from './locales/ru.json';
import ukUi from './locales/uk.json';
import type { PerkText } from '../types';

interface LangPack {
  ui: Record<string, string>;
  perks: Record<string, PerkText>;
}

export type Lang = 'en' | 'uk' | 'de' | 'es' | 'it' | 'ru';

const ui = (m: unknown) => m as Record<string, string>;
const perks = (m: unknown) => m as Record<string, PerkText>;

const PACKS: Record<Lang, LangPack> = {
  en: { ui: ui(enUi), perks: perks(enPerks) },
  uk: { ui: ui(ukUi), perks: perks(ukPerks) },
  de: { ui: ui(deUi), perks: perks(dePerks) },
  es: { ui: ui(esUi), perks: perks(esPerks) },
  it: { ui: ui(itUi), perks: perks(itPerks) },
  ru: { ui: ui(ruUi), perks: perks(ruPerks) },
};

/** Languages offered by the switcher, in display order */
export const LANGS: Lang[] = ['en', 'uk', 'de', 'es', 'it', 'ru'];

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
  return PACKS[code]?.ui['langName'] ?? code.toUpperCase();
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
  const raw = PACKS[current]?.ui[key] ?? PACKS.en.ui[key] ?? key;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

/** Localized texts of a perk by slot id */
export function perkText(id: number): PerkText {
  const key = String(id);
  return PACKS[current]?.perks[key] ?? PACKS.en.perks[key];
}
