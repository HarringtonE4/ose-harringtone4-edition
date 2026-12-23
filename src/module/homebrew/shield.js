/**
 * @file Homebrew: the Raise Shield action.
 *
 * A shield gives +1 DEF just for being equipped. Raising it gives 2 more until the start of the character's next turn.
 */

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
