/**
 * Pure calculator logic: perk selection, class exclusives, compatibility,
 * the 21-point budget and the build code.
 */
import type { Battleframe, CalcState, Perk } from './types';

export const MAX_PERKS = 10;
export const MAX_POINTS = 21;
export const EMPTY_CODE = 0xff;

export const BATTLEFRAMES: Battleframe[] = [
  { num: 10, name: 'DREADNAUGHT', full: 'Accord Dreadnaught' },
  { num: 11, name: 'RHINO', full: 'Rhino' },
  { num: 12, name: 'MAMMOTH', full: 'Mammoth' },
  { num: 13, name: 'ARSENAL', full: 'Arsenal' },
  { num: 20, name: 'ASSAULT', full: 'Accord Assault' },
  { num: 21, name: 'TIGERCLAW', full: 'Tigerclaw' },
  { num: 22, name: 'FIRECAT', full: 'Firecat' },
  { num: 30, name: 'BIOTECH', full: 'Accord Biotech' },
  { num: 31, name: 'RECLUSE', full: 'Recluse' },
  { num: 32, name: 'DRAGONFLY', full: 'Dragonfly' },
  { num: 40, name: 'ENGINEER', full: 'Accord Engineer' },
  { num: 41, name: 'BASTION', full: 'Bastion' },
  { num: 42, name: 'ELECTRON', full: 'Electron' },
  { num: 50, name: 'RECON', full: 'Accord Recon' },
  { num: 51, name: 'NIGHTHAWK', full: 'Nighthawk' },
  { num: 52, name: 'RAPTOR', full: 'Raptor' },
];

const byNum = new Map(BATTLEFRAMES.map((b) => [b.num, b]));

/** Class picker layout (pcho in the SWF): rows of 4 + 3 + 3 + 3 + 3 icons */
export const BATTLEFRAME_ROWS: number[][] = [
  [10, 11, 12, 13],
  [20, 21, 22],
  [30, 31, 32],
  [40, 41, 42],
  [50, 51, 52],
];

export function battleframe(num: number): Battleframe | undefined {
  return byNum.get(num);
}

export function familyOf(num: number): number {
  return Math.floor(num / 10) * 10;
}

export function emptyState(): CalcState {
  return { slots: Array(MAX_PERKS).fill(null), locked: false, lockedClass: 0 };
}

export function perkCount(st: CalcState): number {
  return st.slots.filter((s) => s !== null).length;
}

export function usedPoints(st: CalcState, perks: Perk[]): number {
  return st.slots.reduce<number>((sum, id) => sum + (id === null ? 0 : perks[id].cost), 0);
}

export function leftPoints(st: CalcState, perks: Perk[]): number {
  return MAX_POINTS - usedPoints(st, perks);
}

/** Does the perk still fit into the remaining point budget? */
export function fitsPoints(perk: Perk, st: CalcState, perks: Perk[]): boolean {
  return usedPoints(st, perks) + perk.cost <= MAX_POINTS;
}

/** Class-exclusive group numbers of the selected perks */
function exclValues(st: CalcState, perks: Perk[]): number[] {
  return st.slots
    .filter((id): id is number => id !== null)
    .map((id) => perks[id].excl)
    .filter((e) => e > 0);
}

/**
 * Class "inherited" from the exclusive perks:
 * 0 — no exclusives, -1 — the build is inconsistent, otherwise 10..52.
 *
 * Rule: every exclusive in the build must belong to one class — either match
 * it exactly, or be the family-base perk (10/20/30/40/50) of that class.
 */
function deriveFromExcl(values: number[]): number {
  const uniq = [...new Set(values)];
  if (!uniq.length) return 0;
  const specific = uniq.filter((v) => v % 10 !== 0);
  if (specific.length > 1) return -1;
  if (specific.length === 1) {
    const c = specific[0];
    return uniq.every((v) => v === c || v === familyOf(c)) ? c : -1;
  }
  if (uniq.length > 1) return -1;
  return uniq[0];
}

/** Class implied by the selected perks (0 — none, -1 — conflict) */
export function derivedClass(st: CalcState, perks: Perk[]): number {
  return deriveFromExcl(exclValues(st, perks));
}

/** Active class: locked manually or derived from the selected perks */
export function activeClass(st: CalcState, perks: Perk[]): number {
  if (st.locked) return st.lockedClass;
  const d = derivedClass(st, perks);
  return d > 0 ? d : 0;
}

/** Classes the build fits ("Compatibility") */
export function compatClasses(st: CalcState, perks: Perk[]): number[] {
  const c = st.locked ? st.lockedClass : derivedClass(st, perks);
  if (c <= 0) return [];
  return c % 10 === 0 ? [c, c + 1, c + 2, c + 3] : [c];
}

/** Perk is blocked by the class restrictions */
export function isBlocked(perk: Perk, st: CalcState, perks: Perk[]): boolean {
  if (perk.excl === 0) return false;
  if (st.locked) {
    const c = st.lockedClass;
    return !(perk.excl === c || (c % 10 !== 0 && perk.excl === familyOf(c)));
  }
  const d = derivedClass(st, perks);
  if (d === 0) return false;
  return deriveFromExcl([...exclValues(st, perks), perk.excl]) <= 0;
}

/** Perk can be added to the build */
export function canSelect(perk: Perk, st: CalcState, perks: Perk[]): boolean {
  if (perkCount(st) >= MAX_PERKS) return false;
  if (st.slots.includes(perk.id)) return false;
  if (!fitsPoints(perk, st, perks)) return false;
  if (perk.excl === 0) return true;
  if (st.locked) {
    const c = st.lockedClass;
    return perk.excl === c || (c % 10 !== 0 && perk.excl === familyOf(c));
  }
  return deriveFromExcl([...exclValues(st, perks), perk.excl]) > 0;
}

/** Unselected perk is dimmed when it cannot be added right now */
export function isDimmed(perk: Perk, st: CalcState, perks: Perk[]): boolean {
  if (st.slots.includes(perk.id)) return false;
  if (isBlocked(perk, st, perks)) return true;
  if (!fitsPoints(perk, st, perks)) return true;
  return perkCount(st) >= MAX_PERKS;
}

/** Slot order after a change: by cost (desc), then by id */
function resort(slots: (number | null)[], perks: Perk[]): (number | null)[] {
  const chosen = slots.filter((s): s is number => s !== null);
  chosen.sort((a, b) => perks[b].cost - perks[a].cost || a - b);
  return Array.from({ length: MAX_PERKS }, (_, i) => (i < chosen.length ? chosen[i] : null));
}

/** Add a perk; returns the same state object when the perk cannot be added */
export function selectPerk(st: CalcState, perks: Perk[], id: number): CalcState {
  const perk = perks[id];
  if (!canSelect(perk, st, perks)) return st;
  const next: CalcState = { ...st, slots: [...st.slots] };
  next.slots[next.slots.indexOf(null)] = id;
  next.slots = resort(next.slots, perks);
  return next;
}

/** Remove a perk */
export function deselectPerk(st: CalcState, perks: Perk[], id: number): CalcState {
  if (!st.slots.includes(id)) return st;
  const slots = st.slots.map((s) => (s === id ? null : s));
  return { ...st, slots: resort(slots, perks) };
}

/** Reset: empty build, class not locked */
export function respec(): CalcState {
  return emptyState();
}

/** Toggle the class lock (padlock button) */
export function toggleLock(st: CalcState, perks: Perk[]): CalcState {
  if (st.locked) return { ...st, locked: false, lockedClass: 0 };
  const c = derivedClass(st, perks);
  if (c <= 0) return st;
  return { ...st, locked: true, lockedClass: c };
}

/** Pick a class in the pcho panel: the build is cleared, the class is locked */
export function chooseClass(num: number): CalcState {
  return { ...emptyState(), locked: true, lockedClass: num };
}

/** Build code: 20 hex chars, two per slot (FF — empty) */
export function genCode(st: CalcState, perks: Perk[]): string {
  return st.slots
    .map((id) => (id === null ? EMPTY_CODE : perks[id].num).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

/** Parse a build code; returns null when the code breaks the rules */
export function decodeCode(code: string, perks: Perk[]): CalcState | null {
  const numToPerk = new Map(perks.map((p) => [p.num, p]));
  const st = emptyState();
  const ids: (number | null)[] = [];

  for (let i = 0; i < MAX_PERKS; i++) {
    const pair = code.slice(i * 2, i * 2 + 2);
    if (pair.length < 2) {
      ids.push(null);
      continue;
    }
    const val = parseInt(pair, 16);
    const perk = Number.isNaN(val) ? undefined : numToPerk.get(val);
    ids.push(perk ? perk.id : null);
  }

  for (let i = 0; i < MAX_PERKS; i++) {
    const id = ids[i];
    if (id === null) continue;
    if (st.slots[i] !== null || st.slots.includes(id)) continue;
    const perk = perks[id];
    if (!canSelect(perk, st, perks)) return null;
    st.slots[i] = id;
  }
  st.slots = resort(st.slots, perks);
  return st;
}
