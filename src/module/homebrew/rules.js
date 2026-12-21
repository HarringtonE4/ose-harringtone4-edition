/**
 * @file Eric's homebrew rules, kept in one place.
 *
 * If you want to tweak a number (like where a Graze starts, or how much
 * a night's rest heals), this is the file to change.
 */

/**
 * Attack results on the d20 (after adding bonuses).
 * A total at or above each number gives that result:
 *   1-6 Miss, 7-12 Graze (half damage), 13-19 Hit, 20+ Critical.
 */
export const ATTACK_RESULTS = { graze: 7, hit: 13, crit: 20 };

/**
 * Turns an attack roll total into "miss", "graze", "hit" or "crit".
 *
 * @param {number} total - The attack roll total, bonuses included
 * @returns {"miss" | "graze" | "hit" | "crit"}
 */
export const attackOutcome = (total) => {
  if (total >= ATTACK_RESULTS.crit) return "crit";
  if (total >= ATTACK_RESULTS.hit) return "hit";
  if (total >= ATTACK_RESULTS.graze) return "graze";
  return "miss";
};

/**
 * A Graze does half damage, rounded down, but always at least 1.
 *
 * @param {number} rolled - The damage that was rolled
 * @returns {number}
 */
export const grazeDamage = (rolled) => Math.max(1, Math.floor(rolled / 2));

/**
 * The types of damage, and which wound chart(s) each one uses at 0 HP.
 * "physical" types are reduced by armor. The magical ones go straight through.
 */
export const DAMAGE_TYPES = {
  slashing: { label: "OSE.homebrew.damage.slashing", physical: true, charts: ["Slashing"] },
  piercing: { label: "OSE.homebrew.damage.piercing", physical: true, charts: ["Piercing"] },
  bludgeoning: { label: "OSE.homebrew.damage.bludgeoning", physical: true, charts: ["Bludgeoning"] },
  slashingPiercing: {
    label: "OSE.homebrew.damage.slashingPiercing",
    physical: true,
    charts: ["Slashing", "Piercing"],
  },
  magic: { label: "OSE.homebrew.damage.magic", physical: false, charts: ["Corruption"] },
  holy: { label: "OSE.homebrew.damage.holy", physical: false, charts: ["Madness"] },
  necrotic: { label: "OSE.homebrew.damage.necrotic", physical: false, charts: ["Disease"] },
};

/** Every wound chart, used when we don't know what kind of damage it was. */
export const ALL_WOUND_CHARTS = ["Slashing", "Piercing", "Bludgeoning", "Corruption", "Madness", "Disease"];

/**
 * The name a Roll Table needs in Foundry for the system to find it.
 * Example: "Slashing" becomes "Slashing Wound Chart".
 *
 * @param {string} chart - The chart's short name
 * @returns {string}
 */
export const woundChartName = (chart) => `${chart} Wound Chart`;

/**
 * Which wound charts apply to a damage type.
 *
 * @param {string} damageType - A key from DAMAGE_TYPES, or "" if unknown
 * @returns {string[]}
 */
export const woundChartsFor = (damageType) => DAMAGE_TYPES[damageType]?.charts ?? ALL_WOUND_CHARTS;

/**
 * Does armor reduce this kind of damage? Damage with no type counts as physical.
 *
 * @param {string} damageType - A key from DAMAGE_TYPES, or ""
 * @returns {boolean}
 */
export const armorReduces = (damageType) => DAMAGE_TYPES[damageType]?.physical !== false;

/**
 * Works out how much damage gets through armor.
 * Armor DR comes off the whole hit. On a critical, the helmet's Critical DR
 * comes off only the extra critical dice.
 *
 * @param {object} params
 * @param {number} params.amount - Total damage rolled (critical extra included)
 * @param {number} [params.critExtra] - How much of the total came from the extra critical dice
 * @param {string} [params.damageType] - A key from DAMAGE_TYPES, or ""
 * @param {number} [params.dr] - The target's armor Damage Reduction
 * @param {number} [params.critDr] - The target's helmet Critical Damage Reduction
 * @returns {{ final: number, blocked: number }} - Damage taken, and how much armor stopped
 */
export const reduceDamage = ({ amount, critExtra = 0, damageType = "", dr = 0, critDr = 0 }) => {
  const total = Math.max(0, Number(amount) || 0);
  if (!armorReduces(damageType)) return { final: total, blocked: 0 };
  const extra = Math.min(Math.max(0, Number(critExtra) || 0), total);
  const keptExtra = Math.max(0, extra - (Number(critDr) || 0));
  const final = Math.max(0, total - extra + keptExtra - (Number(dr) || 0));
  return { final, blocked: total - final };
};

/**
 * Mana is the total of every spell slot's level.
 * Example: two 1st-level slots and one 2nd-level slot = 1 + 1 + 2 = 4 mana.
 *
 * @param {Record<string, { max?: number }>} slots - Spell slots by level
 * @returns {number}
 */
export const manaFromSlots = (slots) =>
  Object.entries(slots ?? {}).reduce((sum, [lvl, slot]) => sum + (Number(lvl) || 0) * (Number(slot?.max) || 0), 0);

/**
 * A spell costs mana equal to its level. Level 0 spells (cantrips) are free.
 *
 * @param {number | null | undefined} level - The spell's level
 * @returns {number}
 */
export const spellManaCost = (level) => Math.max(0, Number(level) || 0);

/**
 * A night's rest after eating heals the CON modifier, but always at least 1.
 *
 * @param {number} conMod - The character's CON modifier
 * @returns {number}
 */
export const restHealing = (conMod) => Math.max(1, Number(conMod) || 0);
