/**
 * @file Homebrew: the deities Clerics worship, and the spells each one grants.
 *
 * To add a deity, copy the Saint Ygg block, give it a new short name (the part before the colon)
 * and change the details:
 *   - `spellList` is whose spells it starts from, as written in each spell's "Class" box.
 *   - `without` lists spells from there that it doesn't grant.
 *   - `extra` lists spells it grants from other classes' lists, by their name in the Homebrew Spells compendium.
 */
export const DEITIES = {
  saintYgg: {
    name: "Saint Ygg",
    alignment: "Lawful Good",
    spellList: "Cleric",
    // The reversed spells, which do harm
    without: [
      "Blight",
      "Cause Disease",
      "Cause Fear",
      "Cause Light Wounds",
      "Cause Serious Wounds",
      "Continual Darkness",
      "Curse",
      "Darkness",
      "Finger of Death",
    ],
    extra: [],
  },
};

export const DEFAULT_DEITY = "saintYgg";

/**
 * The deity a character worships. Anyone who hasn't chosen follows the first one.
 *
 * @param {object} system - The character's system data
 * @returns {string} - A key of DEITIES
 */
export const deityOf = (system) => (DEITIES[system?.details?.deity] ? system.details.deity : DEFAULT_DEITY);

/**
 * Does a deity grant this spell?
 *
 * @param {string} deity - A key of DEITIES
 * @param {{ name: string, system: { class?: string } }} spell
 * @returns {boolean}
 */
export const deityGrants = (deity, spell) => {
  const { spellList, without, extra } = DEITIES[deity];
  if (extra.includes(spell.name)) return true;
  return spell.system.class === spellList && !without.includes(spell.name);
};
