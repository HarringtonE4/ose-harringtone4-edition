/**
 * @file Works out the numbers shown on the "bold ink" character and monster sheets.
 *
 * Nothing here changes an actor. It only prepares text for the sheet to show.
 */

import { weaponDamage } from "./hands";

const num = (n) => Number(n) || 0;

/**
 * Shows a number with its sign. Example: 2 becomes "+2", 0 becomes "+0".
 *
 * @param {number} n - The number
 * @returns {string}
 */
export const signed = (n) => (num(n) < 0 ? `${num(n)}` : `+${num(n)}`);

/**
 * How full a bar should be, from 0 to 100.
 *
 * @param {number} value - The current amount
 * @param {number} max - The amount that fills the bar
 * @returns {number}
 */
export const barPercent = (value, max) =>
  num(max) > 0 ? Math.min(100, Math.max(0, Math.round((100 * num(value)) / num(max)))) : 0;

/**
 * Longer text gets smaller letters, so it still fits its space.
 *
 * @param {string} text - The text to fit
 * @param {number} full - The most letters that fit at full size
 * @param {number} small - The most letters that fit at the smaller size
 * @returns {"" | "small" | "tiny"}
 */
export const sizeFor = (text, full, small) => {
  const { length } = String(text ?? "");
  if (length <= full) return "";
  return length <= small ? "small" : "tiny";
};

/** Joins damage and its bonuses. Example: "1d6" with 1 becomes "1d6 + 1". */
const damageText = (damage, bonus) => {
  if (!damage) return "";
  if (!bonus) return damage;
  return `${damage} ${bonus < 0 ? "-" : "+"} ${Math.abs(bonus)}`;
};

/**
 * The attack and damage shown beside a weapon. These match what `rollAttack` in actor/entity.js rolls.
 *
 * @param {object} actor - The actor's system data
 * @param {object} weapon - The weapon's system data
 * @param {object} [options]
 * @param {boolean} [options.monster] - Monsters don't have separate melee and missile bonuses
 * @param {boolean} [options.ascending] - Is the attack bonus (not THAC0) in use?
 * @param {{ melee?: object | null, missile?: object | null }} [options.offhand] - The off-hand weapon in each kind of attack (from attackHands)
 * @param {boolean} [options.ignoreBonus] - Is the weapon's own bonus left out of damage?
 * @param {number} [options.grip] - The penalty for also holding a shield (from attackHands)
 * @param {(dice: string) => string} [options.deadly] - Makes the damage dice bigger (Deadly Weapon)
 * @returns {{ attack: string, damage: string }} - A weapon used both ways shows melee, then missile
 */
export const weaponNumbers = (
  actor,
  weapon,
  { monster = false, ascending = true, ignoreBonus = false, offhand = {}, grip = 0, deadly = (dice) => dice } = {},
) => {
  const dice = deadly(weaponDamage(weapon));
  const base = (ascending ? num(actor.thac0?.bba) : 19 - num(actor.thac0?.value ?? 19)) - grip;
  const own = num(weapon.bonus);
  const kept = ignoreBonus ? 0 : own;
  if (monster) return { attack: signed(base + own), damage: damageText(dice, kept) };

  const ways = [];
  const add = (off, attack, damage) => {
    const [offDice, ...more] = off?.dmg ?? [];
    ways.push([
      signed(attack + num(off?.attack)),
      damageText(
        [dice, offDice].filter(Boolean).join(" + "),
        more.reduce((sum, n) => sum + num(n), damage),
      ),
    ]);
  };
  if (weapon.melee || !weapon.missile) {
    const bonus = num(actor.thac0?.mod?.melee);
    add(offhand.melee, base + own + bonus, kept + bonus + num(actor.damage?.mod?.melee));
  }
  if (weapon.missile) {
    add(offhand.missile, base + own + num(actor.thac0?.mod?.missile), kept + num(actor.damage?.mod?.missile));
  }
  const join = (i) => [...new Set(ways.map((w) => w[i]))].filter(Boolean).join(" / ");
  return { attack: join(0), damage: join(1) };
};

/**
 * Puts spells in casting order: lowest level first, with the free cantrips at the end.
 *
 * @param {{ name: string, system: { lvl: number } }[]} spells - The spells to sort
 * @returns {object[]}
 */
export const sortSpells = (spells) => {
  const rank = (s) => num(s.system.lvl) || Number.POSITIVE_INFINITY;
  return [...spells].sort((a, b) => {
    const [ra, rb] = [rank(a), rank(b)];
    return ra === rb ? a.name.localeCompare(b.name) : ra - rb;
  });
};
