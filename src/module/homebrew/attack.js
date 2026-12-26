/**
 * @file Homebrew: what the attack window offers, and what each weapon does when it hits.
 */
import { deadlyDice } from "./deadly-weapon";
import { gripPenalty, heldIn, heldShield, heldWeapons, offhandPenalty, weaponDamage } from "./hands";
import { BACKSTAB, DUAL_WIELD, extraDie, hasTalent, rangeBonus, SHIELD_SLAM, UNARMED_DAMAGE } from "./rules";
import { signed } from "./sheet-view";
import { hasTrait, PENETRATE_DR } from "./traits";

/**
 * A weapon used in an attack: its damage, and the traits that change how the damage is applied.
 *
 * @param {string} name - The weapon's name
 * @param {object} weapon - The weapon's system data
 * @param {(string | number)[]} dmg - The parts of its damage roll
 * @returns {Record<string, any>}
 */
export const attackWeapon = (name, weapon, dmg) => ({
  name,
  dmg,
  type: weapon?.damageType ?? "",
  types: [weapon?.damageType ?? ""],
  puncture: hasTrait(weapon, "Puncture"),
  penetrate: hasTrait(weapon, "Penetrate") ? PENETRATE_DR : 0,
  crush: hasTrait(weapon, "Crush"),
  chop: hasTrait(weapon, "Chop") ? (hasTrait(weapon, "Two-handed") ? 2 : 1) : 0,
  cleave: hasTrait(weapon, "Cleave"),
  disengage: hasTrait(weapon, "Disengage"),
  flammable: hasTrait(weapon, "Flammable"),
  slam: !!weapon?.slam,
});

/**
 * Shield Slam: the character's shield, used as a weapon.
 *
 * @param {Actor} actor - The character
 * @returns {object | null} - Something that attacks like a weapon, or nothing without the feat or a shield in hand
 */
export const slamWeapon = (actor) => {
  const shield = actor?.type === "character" && hasTalent(actor.items, "shield-slam") && heldShield(actor.items);
  if (!shield) return null;
  return {
    _id: shield.id,
    id: shield.id,
    name: game.i18n.localize("OSE.homebrew.shield.slam"),
    img: shield.img,
    system: {
      ...SHIELD_SLAM,
      slam: true,
      melee: true,
      missile: false,
      bonus: 0,
      tags: [],
      equipped: true,
      held: "off",
    },
  };
};

/**
 * Two weapons used as one: their damage is added up, and the attack has the traits of both.
 * Having the same trait twice doesn't make it stronger.
 *
 * @param {Record<string, any>} main - From attackWeapon
 * @param {Record<string, any>} off - From attackWeapon
 * @returns {Record<string, any>}
 */
export const combineWeapons = (main, off) => {
  const either = (trait) => main[trait] || off[trait];
  const most = (trait) => Math.max(main[trait] || 0, off[trait] || 0);
  return {
    name: `${main.name} + ${off.name}`,
    dmg: [...main.dmg, ...off.dmg],
    type: main.type || off.type,
    types: [main.type, off.type],
    puncture: either("puncture"),
    penetrate: most("penetrate"),
    crush: either("crush"),
    chop: most("chop"),
    cleave: either("cleave"),
    disengage: either("disengage"),
    flammable: either("flammable"),
    slam: either("slam"),
  };
};

/**
 * What a character's hands add to an attack: the off-hand weapon (or the shield, for a slam) for a dual-wield attack,
 * the choice between one and two hands for a versatile weapon, or the penalty for also holding a shield.
 *
 * @param {Actor} actor - The attacker
 * @param {Item | undefined} item - The weapon being used
 * @param {string} type - "melee", "missile" or "attack"
 * @param {boolean} [ignoreBonus] - Is a weapon's own bonus left out of damage?
 * @returns {{ offhand: object | null, versatile: { one: string, two: string } | null, grip: number }}
 */
export const attackHands = (actor, item, type, ignoreBonus = false) => {
  const none = { offhand: null, versatile: null, grip: 0 };
  if (actor?.type !== "character" || !item) return none;
  none.grip = gripPenalty(actor.items, item.system);
  const hand = heldIn(item.system);
  const deadly = (name, dice) => deadlyDice(actor.items, name, dice);
  if (hand === "two" && hasTrait(item.system, "Versatile") && item.system.damageTwo)
    return {
      ...none,
      versatile: { one: deadly(item.name, item.system.damage), two: deadly(item.name, item.system.damageTwo) },
    };
  const off = hand === "main" ? (heldWeapons(actor.items).off ?? slamWeapon(actor)) : undefined;
  // Both weapons attack the same target, so they're both swung or both thrown
  if (!off || off.id === item.id || !(type === "missile" ? off.system.missile : off.system.melee)) return none;
  const bonus = Number(off.system.bonus) || 0;
  const feat = hasTalent(actor.items, "dual-wield") ? DUAL_WIELD : { attack: 0, damage: 0 };
  const dmg = [deadly(off.name, weaponDamage(off.system)), ignoreBonus ? 0 : bonus, feat.damage].filter(Boolean);
  // The attack roll uses the better of the two weapons' own bonuses. The main weapon's is already in it.
  const better = Math.max(0, bonus - (Number(item.system.bonus) || 0));
  return {
    ...none,
    offhand: {
      ...attackWeapon(off.name, off.system, dmg),
      id: off.id,
      // Slamming with the shield as well is a choice, so it doesn't start ticked
      optional: !!off.system.slam,
      attack: better + feat.attack - offhandPenalty(off.system, item.system),
    },
  };
};

/** Feats that use both of a turn's actions for one melee attack. Only one can be used at a time. */
export const BOTH_ACTIONS = ["vicious-swing", "brutish-shove", "intimidating-strike"];

/**
 * The ones a monster can choose from in the attack window. Characters have buttons for them instead (see combat-buttons.js).
 * Vicious Swing needs a weapon with damage dice.
 */
const bothActionsChoices = (actor, weapon, type) =>
  type === "melee" && actor?.type !== "character"
    ? BOTH_ACTIONS.filter(
        (feat) => hasTalent(actor?.items, feat) && (feat !== "vicious-swing" || extraDie(weapon?.damage)),
      ).map((feat) => ({ value: feat, label: game.i18n.localize(`OSE.homebrew.choice.${feat}`) }))
    : [];

/**
 * Which checkboxes the attack window shows.
 *
 * @param {Actor} actor - The attacker
 * @param {object | undefined} weapon - The weapon's system data
 * @param {string} type - "melee", "missile" or "attack"
 * @param {{ offhand: object | null, versatile: object | null, grip: number }} hands - From attackHands
 * @returns {object}
 */
export const attackChoices = (actor, weapon, type, { offhand, versatile, grip }) => ({
  range: type === "missile" || (type === "attack" && !!weapon?.missile),
  offhand: offhand && { name: offhand.name, attack: signed(offhand.attack), ticked: !offhand.optional },
  grip: grip ? signed(-grip) : "",
  versatile,
  lit: hasTrait(weapon, "Flammable") || !!offhand?.flammable,
  backstab: hasTalent(actor?.items, "back-stab"),
  assassination: hasTalent(actor?.items, "assassination"),
  pointBlank: type === "missile" && hasTalent(actor?.items, "point-blank-shot"),
  bothActions: bothActionsChoices(actor, weapon, type),
});

/**
 * Read the attack window's checkboxes. If the window was skipped, the attack uses both hands when it can.
 *
 * @param {HTMLFormElement | null} form - The window's form, if it was shown
 * @param {object | null} [offhand] - From attackHands
 * @param {number} [grip] - From attackHands
 * @param {string} [feat] - The feat whose button started this attack
 * @returns {{ bonuses: number[], offhand: boolean, oneHand: boolean, lit: boolean, backstab: boolean, assassination: boolean, close: boolean, bothActions: string }}
 */
export const readChoices = (form, offhand = null, grip = 0, feat = "") => {
  const ticked = (name) => !!form?.[name]?.checked;
  const useOffhand = !!offhand && (form ? ticked("offhand") : !offhand.optional);
  const oneHand = !!form?.twoHands && !ticked("twoHands");
  const backstab = ticked("backstab");
  const assassination = ticked("assassination");
  return {
    bonuses: [
      rangeBonus(ticked("rangeClose"), ticked("rangeLong")),
      useOffhand ? offhand.attack : 0,
      oneHand ? 0 : -grip,
      backstab || assassination ? BACKSTAB.attack : 0,
    ].filter(Boolean),
    offhand: useOffhand,
    oneHand,
    lit: ticked("lit"),
    backstab,
    assassination,
    close: ticked("rangeClose"),
    // The feat that uses both actions, or nothing
    bothActions: feat || (form?.bothActions?.value ?? ""),
  };
};

/**
 * Shield Slam: attack with just the shield.
 *
 * @param {Actor} actor - The character
 * @param {{ skipDialog?: boolean }} [options]
 */
export const attackWithShield = (actor, options = {}) => {
  const item = slamWeapon(actor);
  if (item) return actor.targetAttack({ item, roll: { slam: true } }, "melee", options);
};

const askUnarmed = () =>
  foundry.applications.api.DialogV2.confirm({
    window: { title: game.i18n.localize("OSE.homebrew.unarmed.title") },
    content: `<p>${game.i18n.format("OSE.homebrew.unarmed.ask", { damage: String(UNARMED_DAMAGE) })}</p>`,
    rejectClose: false,
  });

/**
 * The Attack button: attack with whatever the character is holding, or offer an unarmed attack.
 *
 * @param {Actor} actor - The character
 * @param {{ skipDialog?: boolean }} [options]
 */
export const attackWithHeld = async (actor, options = {}) => {
  const { main, off } = heldWeapons(actor.items);
  const weapon = main ?? off;
  if (weapon) return weapon.rollWeapon(options);
  if (slamWeapon(actor)) return attackWithShield(actor, options);
  if (await askUnarmed()) return actor.targetAttack({ roll: { unarmed: true } }, "melee", options);
};

/**
 * A feat that uses both actions: one melee attack with whatever the character is holding.
 *
 * @param {Item} item - The feat, on a character
 * @param {string} feat - Which one of BOTH_ACTIONS it is
 * @param {{ skipDialog?: boolean }} [options]
 */
export const attackWithFeat = async ({ actor, name }, feat, options = {}) => {
  const { main, off } = heldWeapons(actor.items);
  const slam = main || off ? null : slamWeapon(actor);
  const weapon = main ?? off ?? slam;
  const problem =
    weapon && !weapon.system.melee
      ? "needsMelee"
      : feat === "vicious-swing" && !extraDie(weapon?.system.damage)
        ? "needsDice"
        : "";
  if (problem) return ui.notifications.warn(game.i18n.format(`OSE.homebrew.combatButton.${problem}`, { feat: name }));
  if (!weapon && !(await askUnarmed())) return;
  const roll = { bothActions: feat, save: weapon?.system.save, slam: !!slam, unarmed: !weapon };
  return actor.targetAttack({ item: slam ?? weapon?._source, roll }, "melee", options);
};
