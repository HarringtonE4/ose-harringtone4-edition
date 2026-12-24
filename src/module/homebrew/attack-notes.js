/**
 * @file Homebrew: the reminders at the bottom of an attack card, for rules the players carry out themselves.
 */
import { heldShield } from "./hands";
import { hasTalent } from "./rules";

/**
 * After a critical miss: what the target's feats let them do about it.
 *
 * @param {object} result - The attack's result
 * @param {boolean} ranged - Was it a ranged attack?
 * @param {string} [damage] - What the attack would have done, such as "5 Piercing", for a deflected missile
 * @returns {string[]}
 */
export const reactionNotes = (result, ranged, damage = "") => {
  const target = result.victim?.actor;
  if (result.outcome !== "critMiss" || !target) return [];
  const shield = !!heldShield(target.items);
  return [
    ["counter-attack", "counterAttack", true],
    ["shield-bash", "shieldBash", shield && !ranged],
    ["shield-deflect", "shieldDeflect", shield && ranged],
  ]
    .filter(([talent, , possible]) => possible && hasTalent(target.items, talent))
    .map(([, key]) =>
      game.i18n.format(`OSE.homebrew.note.${key}`, { name: result.victim.name ?? target.name, damage }),
    );
};

/**
 * @param {object} weapon - What was used (from attackWeapon or combineWeapons)
 * @param {object} choices - From readChoices, with assassination as what assassinationEffect returned
 * @param {object} result - The attack's result
 * @param {number} total - The attack roll before the target's DEF
 * @returns {string[]}
 */
export const attackNotes = (weapon, choices, result, total) => {
  if (!result.isSuccess) return [];
  const say = (key, data = {}) => game.i18n.format(`OSE.homebrew.note.${key}`, data);
  const notes = [];
  if (weapon.chop) notes.push(say("chop", { weapon: weapon.name, n: String(weapon.chop) }));
  if (weapon.cleave) notes.push(say("cleave", { total: String(total) }));
  if (weapon.disengage) notes.push(say("disengage"));
  if (weapon.flammable && choices.lit) notes.push(say("fire"));
  if (weapon.slam && ["hit", "crit"].includes(result.outcome)) notes.push(say("slam"));
  if (choices.assassination) notes.push(say(`assassination.${choices.assassination}`));
  return notes;
};
