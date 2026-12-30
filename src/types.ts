export type Section = 'basic' | 'inter' | 'adv' | 'master' | 'ach';

/** Structural perk record (src/data/perks.json); texts live in src/i18n/perks */
export interface Perk {
  /** Grid slot index (0..104) — also the value stored in the build code */
  id: number;
  num: number;
  symbol: string;
  /** Icon centre in the tree content coordinates (px) */
  x: number;
  y: number;
  section: Section;
  cost: number;
  /** 0 — starting/passive/achievement perk, otherwise 10/20/30/40 */
  level: number;
  /** Achievement perk */
  ach: boolean;
  /** Required battleframe (in-game English name), null — no requirement */
  frame: string | null;
  /** Class-exclusive group number (10..52), 0 — not exclusive */
  excl: number;
}

/** Localized perk texts */
export interface PerkText {
  title: string;
  desc: string;
}

export interface Battleframe {
  num: number;
  /** Badge label (uppercase, as in the original) */
  name: string;
  /** Full in-game name (used in requirements) */
  full: string;
}

export interface CalcState {
  /** 10 build slots: perk id or null */
  slots: (number | null)[];
  /** Locked to the chosen class */
  locked: boolean;
  /** Class chosen manually (10..52), 0 — none */
  lockedClass: number;
}
