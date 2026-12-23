/**
 * @file Homebrew: which hand a character holds each weapon in.
 *
 * "main", "off" or "two". A weapon that isn't equipped isn't held at all.
 */
import { hasTrait, OFFHAND_PENALTY, OFFHAND_REDUCTION } from "./traits";

/**
 * The ways a weapon can be held.
 *
 * @param {object} weapon - The weapon's system data
 * @returns {("main" | "off" | "two")[]}
 */
export const handOptions = (weapon) => {
  if (hasTrait(weapon, "Two-handed")) return ["two"];
  return ["main", hasTrait(weapon, "Off-hand") && "off", hasTrait(weapon, "Versatile") && "two"].filter(Boolean);
};

/**
 * How a weapon is held right now.
 *
 * @param {object} weapon - The weapon's system data
 * @returns {"" | "main" | "off" | "two"} - Empty if it's put away
 */
export const heldIn = (weapon) => {
  if (!weapon?.equipped) return "";
  const options = handOptions(weapon);
  return options.includes(weapon.held) ? weapon.held : options[0];
};

/**
 * The damage dice for how a weapon is held. Versatile weapons do more in two hands.
 *
 * @param {object} weapon - The weapon's system data
 * @returns {string}
 */
export const weaponDamage = (weapon) =>
  hasTrait(weapon, "Versatile") && weapon.damageTwo && heldIn(weapon) === "two" ? weapon.damageTwo : weapon.damage;

/**
 * The penalty for a dual-wield attack. Each Light weapon makes it 2 smaller.
 *
 * @param {object} off - The off-hand weapon's system data
 * @param {object} main - The main-hand weapon's system data
 * @returns {number} - Never below 0
 */
export const offhandPenalty = (off, main) => {
  const reductions = [hasTrait(off, "Light"), hasTrait(main, "Light")].filter(Boolean).length;
  return Math.max(0, OFFHAND_PENALTY - OFFHAND_REDUCTION * reductions);
};

/**
 * The weapons a character is holding.
 *
 * @param {Iterable<Item>} items - Everything the character has
 * @returns {{ main: Item | undefined, off: Item | undefined }} - A weapon in both hands is the main one
 */
export const heldWeapons = (items) => {
  const weapons = [...(items ?? [])].filter((i) => i.type === "weapon");
  const held = (...hands) => weapons.find((w) => hands.includes(heldIn(w.system)));
  return { main: held("main", "two"), off: held("off") };
};

/** Holding something one way means putting away whatever was in those hands. */
const CLASHES = { main: ["main", "two"], off: ["off", "two"], two: ["main", "off", "two"] };

/**
 * The changes needed to hold a weapon, or put it away if it's already held that way.
 *
 * @param {{ id: string, type: string, system: object }[]} items - Everything the character has
 * @param {string} id - The weapon to hold
 * @param {"main" | "off" | "two"} hand - How to hold it
 * @returns {Record<string, unknown>[]} - Item updates
 */
export const holdUpdates = (items, id, hand) => {
  const weapon = items.find((i) => i.id === id);
  if (heldIn(weapon.system) === hand) return [{ _id: id, "system.equipped": false, "system.held": "" }];
  const putAway = items.filter((i) => {
    if (i.id === id || !i.system.equipped) return false;
    if (i.type === "weapon") return CLASHES[hand].includes(heldIn(i.system));
    return i.type === "armor" && i.system.type === "shield" && hand !== "main";
  });
  return [
    { _id: id, "system.equipped": true, "system.held": hand },
    ...putAway.map((i) => ({ _id: i.id, "system.equipped": false, ...(i.type === "weapon" && { "system.held": "" }) })),
  ];
};

/**
 * The changes needed to put a shield on (it takes up the off hand) or take it off.
 *
 * @param {{ id: string, type: string, system: object }[]} items - Everything the character has
 * @param {string} id - The shield
 * @returns {Record<string, unknown>[]} - Item updates
 */
export const shieldUpdates = (items, id) => {
  const equip = !items.find((i) => i.id === id).system.equipped;
  const updates = [{ _id: id, "system.equipped": equip }];
  if (!equip) return updates;
  for (const i of items) {
    if (i.id === id || !i.system.equipped) continue;
    if (i.type === "weapon" && ["off", "two"].includes(heldIn(i.system)))
      updates.push({ _id: i.id, "system.equipped": false, "system.held": "" });
    if (i.type === "armor" && i.system.type === "shield") updates.push({ _id: i.id, "system.equipped": false });
  }
  return updates;
};

/**
 * Hold a weapon, or put it away.
 *
 * @param {Item} item - The weapon
 * @param {"main" | "off" | "two"} [hand] - How to hold it. Left out, it's put away or held in its usual way.
 */
export const holdWeapon = (item, hand) => {
  const how = hand ?? (heldIn(item.system) || handOptions(item.system)[0]);
  return item.actor.updateEmbeddedDocuments("Item", holdUpdates([...item.actor.items], item.id, how));
};

/** Put a shield on or take it off. */
export const toggleShieldEquipped = (item) =>
  item.actor.updateEmbeddedDocuments("Item", shieldUpdates([...item.actor.items], item.id));

/**
 * The buttons shown beside a weapon.
 *
 * @param {object} weapon - The weapon's system data
 * @returns {{ hand: string, label: string, hint: string, active: boolean }[]}
 */
export const handButtons = (weapon) =>
  handOptions(weapon).map((hand) => ({
    hand,
    label: `OSE.homebrew.hands.${hand}Short`,
    hint: `OSE.homebrew.hands.${hand}`,
    active: heldIn(weapon) === hand,
  }));
