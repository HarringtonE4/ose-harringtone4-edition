/**
 * @file Homebrew: turning undead with a d20, instead of the rulebook's table.
 *
 * Compare the undead's Hit Dice with the Cleric's level:
 * - Weaker than the Cleric: it always works. Much weaker ones are destroyed.
 * - As strong as the Cleric, or a little stronger: it takes a good roll.
 * - Any stronger: it can't work.
 */

import { hasTalent } from "./rules";

/** What the d20 needs for undead with as many Hit Dice as the Cleric's level, then 1 more, then 2 more. */
export const TURN_TARGETS = [10, 15, 20];

/** Undead this many Hit Dice below the Cleric's level are destroyed. */
export const DESTROY_BELOW = 4;

/** How many Hit Dice of undead are affected, weakest first. */
export const TURNED_HIT_DICE = "1d12";

/**
 * Does this d20 roll turn undead of this strength?
 *
 * @param {number} level - The Cleric's level
 * @param {number} hitDice - The undead's Hit Dice
 * @param {number} roll - The d20
 * @returns {"no" | "turned" | "destroyed"}
 */
export const turnResult = (level, hitDice, roll) => {
  const above = hitDice - level;
  if (above <= -DESTROY_BELOW) return "destroyed";
  return above < 0 || roll >= (TURN_TARGETS[above] ?? Number.POSITIVE_INFINITY) ? "turned" : "no";
};

/**
 * What to look for on the die, worked out for this Cleric's level. Shown on the chat card.
 * It has a button for the DM, which gives Fear to the selected tokens (see activateGiveButton).
 * Empty for anything that isn't Turn Undead, and for copies from before this rule (they roll 2d6).
 *
 * @param {Item} item - The ability being rolled
 * @returns {string}
 */
export const turnUndeadNote = (item) => {
  const { actor, system } = item;
  if (!hasTalent([item], "turn-undead") || system.roll !== "1d20") return "";
  const cleric = actor?.system?.classes?.find((c) => c.system.key === "cleric");
  const level = Number(cleric?.system.level ?? actor?.system?.details?.level) || 1;
  const say = (key, data) => game.i18n.format(`OSE.homebrew.turn.${key}`, data);
  const lines = [
    ...(level > DESTROY_BELOW ? [say("destroyed", { hd: level - DESTROY_BELOW })] : []),
    say("always", { hd: level }),
    ...TURN_TARGETS.map((target, i) => say(target === 20 ? "exactly" : "target", { target, hd: level + i })),
  ];
  return `<ul>${lines.map((line) => `<li>${line}</li>`).join("")}</ul><p>${say("howMany", { dice: TURNED_HIT_DICE })}</p><p>${say("sight")}</p><div class="card-buttons"><button type="button" data-give-condition="fear">${say("give")}</button></div>`;
};
