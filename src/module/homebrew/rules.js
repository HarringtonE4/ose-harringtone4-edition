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
 * A character's maximum mana is their level plus their INT modifier, plus any bonus
 * from items or effects. Never below 0.
 * Example: level 3 with INT 15 (+1) = 4 mana. With a +2 ring = 6 mana.
 *
 * @param {number} level - The character's level (the highest, if they have several classes)
 * @param {number} intMod - The character's INT modifier
 * @param {number} [bonus] - Extra mana from items or effects
 * @returns {number}
 */
export const characterMaxMana = (level, intMod, bonus = 0) =>
  Math.max(0, (Number(level) || 0) + (Number(intMod) || 0) + (Number(bonus) || 0));

/**
 * A spell costs mana equal to its level. Level 0 spells (cantrips) are free.
 *
 * @param {number | null | undefined} level - The spell's level
 * @returns {number}
 */
export const spellManaCost = (level) => Math.max(0, Number(level) || 0);

/**
 * What a rest gives back, in HP or in mana: 1 per character level.
 * Eating food and drinking water adds the ability modifier (CON for HP, INT for mana).
 * A negative modifier is ignored, so eating never makes a rest worse.
 * Example: level 3 with CON +2 heals 3 HP, or 5 HP with food and water.
 *
 * @param {number} level - The character's level
 * @param {number} mod - The CON modifier (for HP) or INT modifier (for mana)
 * @param {boolean} ate - Did they eat and drink during the rest?
 * @returns {number}
 */
export const restRecovery = (level, mod, ate) =>
  Math.max(1, Number(level) || 0) + (ate ? Math.max(0, Number(mod) || 0) : 0);

/**
 * A character's maximum HP is their CON score plus their CON modifier
 * (a negative modifier lowers it). Hit dice aren't used for characters.
 * Example: CON 16 (+2) = 18 HP. CON 5 (-2) = 3 HP. Never below 1.
 *
 * @param {{ value?: number, mod?: number }} con - The character's CON score
 * @returns {number}
 */
export const characterMaxHp = (con) => Math.max(1, (Number(con?.value) || 0) + (Number(con?.mod) || 0));

/** How far every character moves with one movement action, before encumbrance slows them down. */
export const CHARACTER_MOVE = 40;

/**
 * Turns a distance per movement action into the base (exploration) rate Foundry keeps, which is 3 times as much.
 *
 * @param {number} move - Distance per movement action
 * @returns {number}
 */
export const baseRateFromMove = (move) => Math.max(0, Number(move) || 0) * 3;

/** How much movement each encumbrance tier takes away. */
export const MOVE_LOST_PER_TIER = 10;

/**
 * Distance per movement action at an encumbrance tier.
 * Example: a base of 40 gives 40, 30, 20, 10, then 0 when carrying more than the maximum.
 * A slow character still moves at least 5 until they pass their maximum.
 *
 * @param {number} base - Distance per movement action with no load
 * @param {number} tier - 0 (not slowed) to 4 (over the maximum)
 * @returns {number}
 */
export const moveAtTier = (base, tier) => {
  const move = Math.max(0, Number(base) || 0);
  if (tier >= 4) return 0;
  return tier > 0 ? Math.max(Math.min(5, move), move - MOVE_LOST_PER_TIER * tier) : move;
};

/**
 * The weights a character must go over to reach each encumbrance tier. A race can reach every tier sooner,
 * and the difference adds up: with 50 sooner, 400 / 600 / 800 / 1600 becomes 350 / 500 / 650 / 1400.
 *
 * @param {object} encumbrance - The character's encumbrance
 * @param {number} sooner - Coins of weight sooner per tier (negative means later)
 * @returns {number[]}
 */
export const encumbranceTiers = ({ steps, max, variant }, sooner) => {
  // Slot-based encumbrance counts items instead of coins, so shrink the difference to match
  const each = (Number(sooner) || 0) * (variant === "itembased" ? max / 1600 : 1);
  return [...steps.map((step) => (step * max) / 100), max].map((limit, i) => Math.max(0, limit - each * (i + 1)));
};

/**
 * Which encumbrance tier a character is in, from 0 (not slowed) to 4 (over the maximum).
 *
 * @param {object} encumbrance - The character's encumbrance
 * @param {number} sooner - Coins of weight sooner per tier
 * @returns {number}
 */
export const encumbranceTier = (encumbrance, sooner) => {
  if (encumbrance.variant === "disabled") return 0;
  // "Basic" encumbrance goes by armor worn, so it has no weights to move
  if (sooner && encumbrance.steps.length === 3) {
    const spare = encumbrance.usingEquippedEncumbrance === false ? (encumbrance.weightMod ?? 0) : 0;
    return encumbranceTiers(encumbrance, sooner).filter((limit) => encumbrance.value - spare > limit).length;
  }
  if (encumbrance.encumbered) return 4;
  if (encumbrance.atThirdBreakpoint) return 3;
  if (encumbrance.atSecondBreakpoint) return 2;
  return encumbrance.atFirstBreakpoint ? 1 : 0;
};

/**
 * The Movement box shows the encounter rate, which is a third of the base (exploration) rate.
 * Example: 120 shows as 40.
 *
 * @param {number} base - The base movement rate
 * @returns {number}
 */
export const encounterRate = (base) => Math.round((Number(base) || 0) / 3);

/**
 * Turns the number in the Movement box back into a base rate.
 * If the box wasn't changed, the base stays exactly as it was (so 100 doesn't slowly become 99).
 *
 * @param {number} typed - The number in the Movement box
 * @param {number} base - The current base movement rate
 * @returns {number}
 */
export const baseRateFromEncounter = (typed, base) =>
  (Number(typed) || 0) === encounterRate(base) ? base : (Number(typed) || 0) * 3;

/**
 * Save vs Death: a plain d20 with no modifiers. This number or higher succeeds.
 * (The DM can call out a different number at the table.)
 */
export const DEATH_SAVE_TARGET = 10;

/**
 * Which two ability modifiers are added to each save.
 * The keys are the system's internal save names: paralysis = Fort, breath = Reflex, spell = Will.
 * Fort, Reflex and Will have no target number; the DM says what's needed.
 */
export const SAVE_MODIFIERS = {
  paralysis: ["str", "con"],
  breath: ["dex", "wis"],
  spell: ["int", "cha"],
};

/**
 * The bonus a character adds to a save (0 for Death).
 *
 * @param {Record<string, { mod?: number }>} scores - The character's ability scores
 * @param {string} save - "death", "paralysis", "breath" or "spell"
 * @returns {number}
 */
export const saveModifier = (scores, save) =>
  (SAVE_MODIFIERS[save] ?? []).reduce((sum, key) => sum + (Number(scores?.[key]?.mod) || 0), 0);

/**
 * Turns a monster's Hit Dice field into the number the "Generate Saves" window wants.
 * Examples: "3d8" becomes "3", "3d8+1" becomes "3+1", "4+1" and "2" stay as they are.
 *
 * @param {string} hd - The monster's Hit Dice field
 * @returns {string}
 */
export const monsterHitDiceCount = (hd) => {
  const text = String(hd ?? "").replace(/\s+/g, "");
  const dice = /^(\d+)d\d+([+-]\d+)?/i.exec(text);
  if (dice) return `${dice[1]}${dice[2] ?? ""}`;
  return text;
};
