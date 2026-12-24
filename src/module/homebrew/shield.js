/**
 * @file Homebrew: the Raise Shield action.
 *
 * A shield gives +1 DEF just for being equipped. Raising it gives 2 more until the start of the character's next turn.
 */
import { heldShield } from "./hands";
import { hasTalent } from "./rules";

/**
 * Shield Bash needs a shield in hand. Warn the player if there isn't one.
 *
 * @param {Item} item - The ability being used
 * @returns {boolean} - Is the shield missing?
 */
export const stopWithoutShield = (item) => {
  if (item.actor?.type !== "character" || !hasTalent([item], "shield-bash") || heldShield(item.actor.items))
    return false;
  ui.notifications.warn(game.i18n.format("OSE.homebrew.shield.needed", { item: item.name }));
  return true;
};

/**
 * Raise the shield, or lower it again.
 *
 * @param {Actor} actor - The character with the shield
 */
export const toggleShield = (actor) => {
  if (!actor?.system.def?.shield) return;
  return actor.update({ "system.shieldRaised": !actor.system.shieldRaised });
};

/**
 * When a turn starts, lower the shield of whoever's turn it is. (Foundry hook "updateCombat")
 * Only one GM's computer does it, so it happens once.
 */
export const lowerShieldOnTurn = (combat, changed) => {
  if (!game.users.activeGM?.isSelf || !("turn" in changed || "round" in changed)) return;
  const actor = combat.combatant?.actor;
  if (actor?.system.shieldRaised) return actor.update({ "system.shieldRaised": false });
};

/** When a fight ends, every raised shield comes down. (Foundry hook "deleteCombat") */
export const lowerAllShields = (combat) => {
  if (!game.users.activeGM?.isSelf) return;
  for (const { actor } of combat.combatants)
    if (actor?.system.shieldRaised) actor.update({ "system.shieldRaised": false });
};
