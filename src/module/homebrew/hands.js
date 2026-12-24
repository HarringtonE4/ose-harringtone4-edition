/**
 * @file Homebrew: which hand a character holds each weapon in.
 *
 * "main", "off" or "two". A weapon that isn't equipped isn't held at all.
 */
import { isFocus } from "./focus";
import { hasTalent, SHIELD_GRIP_PENALTY } from "./rules";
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

const isShield = (i) => i.type === "armor" && i.system.type === "shield";

/** The shield a character is holding, if any. */
export const heldShield = (items) => [...(items ?? [])].find((i) => isShield(i) && i.system.equipped);

/**
 * Shield Grip: the penalty for attacking with a weapon in both hands while one of them also holds a shield.
 *
 * @param {Iterable<Item>} items - Everything the character has
 * @param {object} weapon - The weapon's system data
 * @returns {number}
 */
export const gripPenalty = (items, weapon) => (heldIn(weapon) === "two" && heldShield(items) ? SHIELD_GRIP_PENALTY : 0);

/**
 * The weapons a character can attack with. (With Shield Grip, a weapon in the shield hand is only being carried.)
 *
 * @param {Iterable<Item>} items - Everything the character has
 * @returns {{ main: Item | undefined, off: Item | undefined }} - A weapon in both hands is the main one
 */
export const heldWeapons = (items) => {
  const weapons = [...(items ?? [])].filter((i) => i.type === "weapon");
  const held = (...hands) => weapons.find((w) => hands.includes(heldIn(w.system)));
  return { main: held("main", "two"), off: heldShield(items) ? undefined : held("off") };
};

/** Things that aren't weapons, but are held in the off hand: shields and spell books. */
const isOffhandGear = (i) => isShield(i) || isFocus(i, "arcane");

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
  // Shield Grip: the shield stays on when its hand is needed for something else
  const grip = hasTalent(items, "shield-grip");
  if (heldIn(weapon.system) === hand) return [{ _id: id, "system.equipped": false, "system.held": "" }];
  const putAway = items.filter((i) => {
    if (i.id === id || !i.system.equipped) return false;
    if (i.type === "weapon") return CLASHES[hand].includes(heldIn(i.system));
    return isOffhandGear(i) && hand !== "main" && !(grip && isShield(i));
  });
  return [
    { _id: id, "system.equipped": true, "system.held": hand },
    ...putAway.map((i) => ({ _id: i.id, "system.equipped": false, ...(i.type === "weapon" && { "system.held": "" }) })),
  ];
};

/**
 * The changes needed to hold a shield or a spell book (they take up the off hand), or put it away.
 *
 * @param {{ id: string, type: string, system: object }[]} items - Everything the character has
 * @param {string} id - The shield or spell book
 * @returns {Record<string, unknown>[]} - Item updates
 */
export const offhandGearUpdates = (items, id) => {
  const item = items.find((i) => i.id === id);
  const equip = !item.system.equipped;
  const grip = hasTalent(items, "shield-grip");
  const updates = [{ _id: id, "system.equipped": equip }];
  if (!equip) return updates;
  for (const i of items) {
    if (i.id === id || !i.system.equipped) continue;
    // Shield Grip: a shield shares its hand with one other thing
    if (grip && isShield(i) !== isShield(item)) continue;
    if (i.type === "weapon" && ["off", "two"].includes(heldIn(i.system)))
      updates.push({ _id: i.id, "system.equipped": false, "system.held": "" });
    if (isOffhandGear(i)) updates.push({ _id: i.id, "system.equipped": false });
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

/** Hold a shield or a spell book, or put it away. */
export const toggleOffhandGear = (item) =>
  item.actor.updateEmbeddedDocuments("Item", offhandGearUpdates([...item.actor.items], item.id));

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
