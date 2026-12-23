/**
 * @file Homebrew: the reminders at the bottom of an attack card, for rules the players carry out themselves.
 */

/**
 * @param {object} weapon - What was used (from attackWeapon or combineWeapons)
 * @param {object} choices - From readChoices
 * @param {object} result - The attack's result
 * @param {number} total - The attack roll before the target's DEF
 * @param {Actor} actor - The attacker
 * @returns {string[]}
 */
export const attackNotes = (weapon, choices, result, total, actor) => {
  if (!result.isSuccess) return [];
  const say = (key, data = {}) => game.i18n.format(`OSE.homebrew.note.${key}`, data);
  const notes = [];
  if (weapon.chop) notes.push(say("chop", { weapon: weapon.name, n: String(weapon.chop) }));
  if (weapon.cleave) notes.push(say("cleave", { total: String(total) }));
  if (weapon.disengage) notes.push(say("disengage"));
  if (weapon.flammable && choices.lit) notes.push(say("fire"));
  if (choices.assassination && ["hit", "crit"].includes(result.outcome)) {
    const change = Number(actor?.system?.tables?.skills?.as?.current) || 0;
    notes.push(say(change ? "assassinationChange" : "assassination", { change: String(change) }));
  }
  return notes;
};
