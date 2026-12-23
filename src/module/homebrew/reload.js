/**
 * @file Homebrew: weapons with the Reload trait keep count of the shots left in them.
 *
 * "counter.max" is how many shots a weapon holds, and "counter.value" how many are left.
 */
import { hasTrait } from "./traits";

/**
 * The shots in a weapon.
 *
 * @param {object} weapon - The weapon's system data
 * @returns {{ left: number, max: number } | null} - Nothing if it doesn't need reloading
 */
export const shots = (weapon) => {
  if (!hasTrait(weapon, "Reload")) return null;
  const max = Number(weapon.counter?.max) || 0;
  // A copy made before shots were counted: it holds one, and it's loaded
  if (!max) return { left: 1, max: 1 };
  return { left: Math.min(max, Math.max(0, Number(weapon.counter.value) || 0)), max };
};

const setShots = (item, left, max) => item.update({ "system.counter.value": left, "system.counter.max": max });

/** Use up one shot, if the weapon needs reloading. */
export const spendShot = async (item) => {
  const { left, max } = shots(item?.system) ?? {};
  if (max) await setShots(item, Math.max(0, left - 1), max);
};

/** Fill the weapon up again, and say so in the chat, since it takes an action. */
export const reloadWeapon = async (item) => {
  const { left, max } = shots(item?.system) ?? {};
  if (!max || left === max) return;
  await setShots(item, max, max);
  const text = game.i18n.format("OSE.homebrew.reload.done", { name: item.actor.name, weapon: item.name });
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: item.actor }),
    content: `<p>${foundry.utils.escapeHTML(text)}</p>`,
  });
};

/**
 * Before an attack: if one of the weapons is empty, remind the player to reload it.
 *
 * @param {Item[]} weapons - The weapons in the attack
 * @returns {Promise<boolean>} - Was something empty? Then the attack doesn't happen.
 */
export const stopIfEmpty = async (weapons) => {
  const empty = weapons.filter((w) => shots(w?.system)?.left === 0);
  if (!empty.length) return false;
  const names = empty.map((w) => foundry.utils.escapeHTML(w.name)).join(" + ");
  const reload = await foundry.applications.api.DialogV2.confirm({
    window: { title: game.i18n.localize("OSE.homebrew.reload.title") },
    content: `<p>${game.i18n.format("OSE.homebrew.reload.ask", { weapon: names })}</p>`,
    yes: { label: game.i18n.localize("OSE.homebrew.reload.button") },
    no: { label: game.i18n.localize("OSE.Cancel") },
    rejectClose: false,
  });
  if (reload) for (const weapon of empty) await reloadWeapon(weapon);
  return true;
};
