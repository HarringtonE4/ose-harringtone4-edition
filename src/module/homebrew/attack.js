/**
 * @file Homebrew: what the attack window offers, and what each weapon does when it hits.
 */
import { heldIn, offhandPenalty, weaponDamage } from "./hands";
import { BACKSTAB, hasTalent, rangeBonus } from "./rules";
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
  puncture: hasTrait(weapon, "Puncture"),
  penetrate: hasTrait(weapon, "Penetrate") ? PENETRATE_DR : 0,
  crush: hasTrait(weapon, "Crush"),
  chop: hasTrait(weapon, "Chop") ? (hasTrait(weapon, "Two-handed") ? 2 : 1) : 0,
  cleave: hasTrait(weapon, "Cleave"),
  disengage: hasTrait(weapon, "Disengage"),
  flammable: hasTrait(weapon, "Flammable"),
});

/**
 * The hands a character is attacking with: the penalty that always applies, and the off-hand weapon they could add.
 *
 * @param {Actor} actor - The attacker
 * @param {Item | undefined} item - The weapon that was clicked
 * @param {string} type - "melee", "missile" or "attack"
 * @returns {{ penalty: number, offhand: object | null }}
 */
export const attackHands = (actor, item, type) => {
  const none = { penalty: 0, offhand: null };
  if (actor?.type !== "character" || !item) return none;
  const weapons = [...(actor.items ?? [])].filter((i) => i.type === "weapon");
  const held = (hand) => weapons.find((w) => w.id !== item.id && heldIn(w.system) === hand);
  const dualWield = hasTalent(actor.items, "dual-wield");
  const hand = heldIn(item.system);
  if (hand === "off") return { ...none, penalty: offhandPenalty(item.system, held("main")?.system, dualWield) };
  const off = hand === "main" ? held("off") : null;
  if (!off || !(type === "missile" ? off.system.missile : off.system.melee)) return none;
  const bonus = Number(off.system.bonus) || 0;
  return {
    penalty: 0,
    offhand: {
      ...attackWeapon(off.name, off.system, [weaponDamage(off.system), bonus].filter(Boolean)),
      attackPenalty: offhandPenalty(off.system, item.system, dualWield),
    },
  };
};

/**
 * Which checkboxes the attack window shows.
 *
 * @param {Actor} actor - The attacker
 * @param {object | undefined} weapon - The weapon's system data
 * @param {string} type - "melee", "missile" or "attack"
 * @param {object | null} offhand - From attackHands
 * @returns {object}
 */
export const attackChoices = (actor, weapon, type, offhand) => ({
  range: type === "missile" || (type === "attack" && !!weapon?.missile),
  offhand,
  lit: hasTrait(weapon, "Flammable") || !!offhand?.flammable,
  backstab: hasTalent(actor?.items, "back-stab"),
  assassination: hasTalent(actor?.items, "assassination"),
});

/**
 * Read the attack window's checkboxes.
 *
 * @param {HTMLFormElement | null} form - The window's form, if it was shown
 * @param {object | null} offhand - From attackHands
 * @returns {{ bonuses: number[], offhand: boolean, lit: boolean, backstab: boolean, assassination: boolean }}
 */
export const readChoices = (form, offhand) => {
  const ticked = (name) => !!form?.[name]?.checked;
  const useOffhand = ticked("offhand") && !!offhand;
  const backstab = ticked("backstab");
  const assassination = ticked("assassination");
  return {
    bonuses: [
      rangeBonus(ticked("rangeClose"), ticked("rangeLong")),
      useOffhand ? -offhand.attackPenalty : 0,
      backstab || assassination ? BACKSTAB.attack : 0,
    ].filter(Boolean),
    offhand: useOffhand,
    lit: ticked("lit"),
    backstab,
    assassination,
  };
};
