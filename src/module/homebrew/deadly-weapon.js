/**
 * @file Homebrew: the Deadly Weapon feat. Attacks with one kind of weapon use a bigger die, up to a d12.
 *
 * The kind of weapon is in the feat's name, such as "Deadly Weapon (Axe)", so renaming the feat changes the choice.
 */
import { hasTalent } from "./rules";

const WEAPON_TYPES = [
  "Axe",
  "Battle Axe",
  "Crossbow",
  "Dagger",
  "Great Sword",
  "Long Bow",
  "Long Sword",
  "Mace",
  "Maul",
  "Short Bow",
  "Short Sword",
  "Spear",
  "Staff",
  "Torch",
];

/**
 * What kind of weapon is this? "Axe +1" is an Axe, but a "Battle Axe" isn't. A weapon of no known kind is its own kind.
 *
 * @param {string} name - The weapon's name
 * @returns {string}
 */
export const weaponKind = (name) => {
  const known = WEAPON_TYPES.filter((type) => new RegExp(`\\b${type}\\b`, "i").test(name));
  return known.sort((a, b) => b.length - a.length)[0] ?? name;
};

/**
 * Make every damage die one size bigger, up to a d12. Example: "1d6" becomes "1d8".
 *
 * @param {string} dice - The weapon's damage
 * @returns {string}
 */
export const biggerDice = (dice) =>
  String(dice ?? "").replace(/(\d*)d(4|6|8|10)\b/gi, (_all, count, size) => `${count}d${Number(size) + 2}`);

/** The weapon named in a Deadly Weapon feat, or nothing if none was picked. */
const chosenWeapon = (feat) => /\(([^)]+)\)/.exec(feat.name)?.[1].trim() ?? "";

/**
 * A weapon's damage dice, made bigger if the character has Deadly Weapon for it.
 *
 * @param {Iterable<Item>} items - Everything the character has
 * @param {string} name - The weapon's name
 * @param {string} dice - The weapon's damage
 * @returns {string}
 */
export const deadlyDice = (items, name, dice) => {
  const kind = weaponKind(name ?? "").toLowerCase();
  const picked = [...(items ?? [])].some(
    (i) => hasTalent([i], "deadly-weapon") && chosenWeapon(i) && weaponKind(chosenWeapon(i)).toLowerCase() === kind,
  );
  return picked ? biggerDice(dice) : dice;
};

/**
 * When a character gets the feat, ask which weapon it's for. (Foundry hook "createItem")
 */
export const askDeadlyWeapon = async (item, _options, userId) => {
  if (userId !== game.user.id || item.actor?.type !== "character") return;
  if (!hasTalent([item], "deadly-weapon") || chosenWeapon(item)) return;
  const own = item.actor.items.filter((i) => i.type === "weapon").map((i) => weaponKind(i.name));
  const kinds = [...new Set([...WEAPON_TYPES, ...own])].sort((a, b) => a.localeCompare(b));
  const options = kinds.map((kind) => {
    const safe = foundry.utils.escapeHTML(kind);
    return `<option value="${safe}">${safe}</option>`;
  });
  const kind = await foundry.applications.api.DialogV2.prompt({
    window: { title: item.name },
    content: `<div class="form-group"><label>${game.i18n.localize("OSE.homebrew.deadlyWeapon.ask")}</label>
      <select name="kind">${options.join("")}</select></div>`,
    ok: { callback: (_event, button) => button.form.elements.kind.value },
    rejectClose: false,
  });
  if (kind) await item.update({ name: `${item.name} (${kind})` });
};
