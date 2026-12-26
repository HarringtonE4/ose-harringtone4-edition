/**
 * @file Homebrew: the small buttons under Attack on a character's Combat tab, for feats and abilities that take an action.
 * A button only shows when the character has the feat or ability.
 */
import { attackWithFeat, BOTH_ACTIONS } from "./attack";
import { hasTalent } from "./rules";

/** What gets a button, in the order they show. */
const BUTTONS = [...BOTH_ACTIONS, "intimidate", "turn-undead"];

const talentOf = (item) => BUTTONS.find((talent) => hasTalent([item], talent));

/**
 * @param {Iterable<Item>} items - Everything the character has
 * @returns {{ itemId: string, name: string, hint: string }[]} - One for each, even if they have it twice
 */
export const combatButtons = (items) => {
  const all = [...items];
  return BUTTONS.flatMap((talent) => {
    const item = all.find((i) => hasTalent([i], talent));
    return item ? [{ itemId: item.id, name: item.name, hint: `OSE.homebrew.combatButton.${talent}` }] : [];
  });
};

/**
 * Do what a button says.
 *
 * @param {Item} item - The feat or ability
 * @param {{ skipDialog?: boolean }} [options]
 */
export const useCombatButton = (item, options = {}) => {
  const talent = talentOf(item);
  if (BOTH_ACTIONS.includes(talent)) return attackWithFeat(item, talent, options);
  return item.roll(options);
};
