/**
 * @file Homebrew: the reminders at the bottom of an attack card, for rules the players carry out themselves.
 */
import { heldShield } from "./hands";
import { hasTalent, SHOVE } from "./rules";

/**
 * Reactive Shield: the target can raise their shield against this attack, if that would change the result.
 *
 * @param {object} result - The attack's result
 * @returns {string[]}
 */
const raiseShieldNote = ({ outcome, outcomeIfRaised, victim }) => {
  const { items, system } = victim.actor;
  if (!outcomeIfRaised || outcomeIfRaised === outcome) return [];
  if (!hasTalent(items, "reactive-shield") || !system?.def?.shield || system.shieldRaised) return [];
  return [
    game.i18n.format("OSE.homebrew.note.reactiveShield", {
      name: victim.name ?? victim.actor.name,
      result: game.i18n.localize(`OSE.homebrew.attack.${outcomeIfRaised}`),
    }),
  ];
};

/**
 * What the target's feats let them do about an attack: raise a shield in time, or answer a critical miss.
 *
 * @param {object} result - The attack's result
 * @param {boolean} ranged - Was it a ranged attack?
 * @param {string} [damage] - What the attack would have done, such as "5 Piercing", for a deflected missile
 * @returns {string[]}
 */
export const reactionNotes = (result, ranged, damage = "") => {
  const target = result.victim?.actor;
  if (!target) return [];
  if (result.outcome !== "critMiss") return raiseShieldNote(result);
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
 * Shield Slam: what the target gets if its save fails.
 *
 * @returns {"slowed" | "stunned" | ""}
 */
export const slamGives = (weapon, { outcome }) => (weapon.slam && { hit: "slowed", crit: "stunned" }[outcome]) || "";

/** Shield Slam: a Critical gives this without any save. */
export const slamAlwaysGives = (weapon, { outcome }) => (weapon.slam && outcome === "crit" ? "slowed" : "");

/** Intimidating Strike: a Hit or a Critical frightens the target. */
export const givesPanic = (choices, result) =>
  choices.bothActions === "intimidating-strike" && ["hit", "crit"].includes(result.outcome);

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
  const slam = slamGives(weapon, result);
  if (slam) notes.push(say(`slam.${slam}`));
  if (choices.bothActions === "vicious-swing") notes.push(say("viciousSwing"));
  if (choices.bothActions === "brutish-shove" && SHOVE[result.outcome])
    notes.push(say("shove", { feet: String(SHOVE[result.outcome]) }));
  if (givesPanic(choices, result)) notes.push(say("panic"));
  if (choices.assassination) notes.push(say(`assassination.${choices.assassination}`));
  return notes;
};
