/**
 * @file Homebrew: statuses with levels, such as Fear and Exhaustion.
 *
 * Each level is its own status ("fear-1", "fear-2" and so on), so the DM can click it on a token.
 * Someone only ever has one level of each.
 */
import { statusLevel } from "./rules";

/** The status for one level, as Foundry keeps it. Its name is "OSE.homebrew.<kind>.<level>" in the language file. */
const statusFor = (kind, level) => ({
  id: `${kind}-${level}`,
  name: `OSE.homebrew.${kind}.${level}`,
  img: `${CONFIG.OSE.assetsPath}/status/${kind}-${level}.png`,
});

/** The effect to add to someone for a level of a status. */
export const levelEffect = (kind, level, more = {}) => {
  const { id, name, img } = statusFor(kind, level);
  return { name: game.i18n.localize(name), img, statuses: [id], ...more };
};

/** Put every level of a status in the token's list, in place of Foundry's own status of the same name. */
export const addLevelStatuses = (kind, most) => {
  const statuses = Array.from({ length: most }, (_, i) => statusFor(kind, i + 1));
  // Foundry 14 keeps statuses by their id. Older versions have a list
  if (Array.isArray(CONFIG.statusEffects))
    CONFIG.statusEffects = [...CONFIG.statusEffects.filter((s) => s.id !== kind), ...statuses];
  else {
    delete CONFIG.statusEffects[kind];
    for (const status of statuses) CONFIG.statusEffects[status.id] = status;
  }
};

/**
 * Take off the other levels of a status when a new one is added.
 *
 * @param {ActiveEffect} effect - The new level
 * @param {string} kind - "fear" or "exhaustion"
 * @returns {Promise<number>} - The level they had before
 */
export const replaceLevel = async (effect, kind) => {
  const actor = effect.parent;
  const old = actor.effects.filter((e) => e.id !== effect.id && statusLevel([e], kind));
  if (old.length)
    await actor.deleteEmbeddedDocuments(
      "ActiveEffect",
      old.map((e) => e.id),
    );
  return statusLevel(old, kind);
};
