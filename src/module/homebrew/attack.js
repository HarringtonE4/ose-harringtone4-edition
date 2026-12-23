/**
 * @file Homebrew: what the attack window offers, and what each weapon does when it hits.
 */
import { heldIn, heldWeapons, offhandPenalty, weaponDamage } from "./hands";
import { BACKSTAB, DUAL_WIELD, hasTalent, rangeBonus, UNARMED_DAMAGE } from "./rules";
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
});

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
  };
};

/**
 * What a character's hands add to an attack: the off-hand weapon for a dual-wield attack,
 * or the choice between one and two hands for a versatile weapon.
 *
 * @param {Actor} actor - The attacker
 * @param {Item | undefined} item - The weapon being used
 * @param {string} type - "melee", "missile" or "attack"
 * @param {boolean} [ignoreBonus] - Is a weapon's own bonus left out of damage?
 * @returns {{ offhand: object | null, versatile: { one: string, two: string } | null }}
 */
export const attackHands = (actor, item, type, ignoreBonus = false) => {
  const none = { offhand: null, versatile: null };
  if (actor?.type !== "character" || !item) return none;
  const hand = heldIn(item.system);
  if (hand === "two" && hasTrait(item.system, "Versatile") && item.system.damageTwo)
    return { ...none, versatile: { one: item.system.damage, two: item.system.damageTwo } };
  const { off } = hand === "main" ? heldWeapons(actor.items) : {};
  // Both weapons attack the same target, so they're both swung or both thrown
  if (!off || off.id === item.id || !(type === "missile" ? off.system.missile : off.system.melee)) return none;
  const bonus = Number(off.system.bonus) || 0;
  const feat = hasTalent(actor.items, "dual-wield") ? DUAL_WIELD : { attack: 0, damage: 0 };
  const dmg = [weaponDamage(off.system), ignoreBonus ? 0 : bonus, feat.damage].filter(Boolean);
  // The attack roll uses the better of the two weapons' own bonuses. The main weapon's is already in it.
  const better = Math.max(0, bonus - (Number(item.system.bonus) || 0));
  return {
    ...none,
    offhand: {
      ...attackWeapon(off.name, off.system, dmg),
      id: off.id,
      attack: better + feat.attack - offhandPenalty(off.system, item.system),
    },
  };
};

/**
 * Which checkboxes the attack window shows.
 *
 * @param {Actor} actor - The attacker
 * @param {object | undefined} weapon - The weapon's system data
 * @param {string} type - "melee", "missile" or "attack"
 * @param {{ offhand: object | null, versatile: object | null }} hands - From attackHands
 * @returns {object}
 */
export const attackChoices = (actor, weapon, type, { offhand, versatile }) => ({
  range: type === "missile" || (type === "attack" && !!weapon?.missile),
  offhand: offhand && { name: offhand.name, attack: signed(offhand.attack) },
  versatile,
  lit: hasTrait(weapon, "Flammable") || !!offhand?.flammable,
  backstab: hasTalent(actor?.items, "back-stab"),
  assassination: hasTalent(actor?.items, "assassination"),
});

/**
 * Read the attack window's checkboxes. If the window was skipped, the attack uses both hands when it can.
 *
 * @param {HTMLFormElement | null} form - The window's form, if it was shown
 * @param {object | null} [offhand] - From attackHands
 * @returns {{ bonuses: number[], offhand: boolean, oneHand: boolean, lit: boolean, backstab: boolean, assassination: boolean }}
 */
export const readChoices = (form, offhand = null) => {
  const ticked = (name) => !!form?.[name]?.checked;
  const useOffhand = !!offhand && (!form || ticked("offhand"));
  const backstab = ticked("backstab");
  const assassination = ticked("assassination");
  return {
    bonuses: [
      rangeBonus(ticked("rangeClose"), ticked("rangeLong")),
      useOffhand ? offhand.attack : 0,
      backstab || assassination ? BACKSTAB.attack : 0,
    ].filter(Boolean),
    offhand: useOffhand,
    oneHand: !!form?.twoHands && !ticked("twoHands"),
    lit: ticked("lit"),
    backstab,
    assassination,
  };
};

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
  const unarmed = await foundry.applications.api.DialogV2.confirm({
    window: { title: game.i18n.localize("OSE.homebrew.unarmed.title") },
    content: `<p>${game.i18n.format("OSE.homebrew.unarmed.ask", { damage: String(UNARMED_DAMAGE) })}</p>`,
    rejectClose: false,
  });
  if (unarmed) return actor.targetAttack({ roll: { unarmed: true } }, "melee", options);
};
