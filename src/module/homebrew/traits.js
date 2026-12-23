/**
 * @file Weapon traits, and what each one does.
 *
 * This is the one place to change a trait's wording. Every weapon with the trait shows the new text,
 * including weapons already on a character. The numbers are in the constants below.
 */

/** Taken off the attack roll when a weapon is used in the off hand. */
export const OFFHAND_PENALTY = 4;

/** How much each Light weapon, and the Dual Wield feat, makes that penalty smaller. */
export const OFFHAND_REDUCTION = 2;

/** DR ignored by Penetrate. */
export const PENETRATE_DR = 2;

export const WEAPON_TRAITS = {
  "Two-handed": "Requires both hands; the character cannot use a shield.",
  "Off-hand":
    "If used as an off-hand weapon, subtract 4 from attack rolls; on a hit, both weapons deal damage. On a Graze, both deal half damage.",
  Light: "Reduces the penalty for off-hand weapons by 2. This stacks, so two Light weapons have no penalty.",
  Versatile: "Does more damage when held in both hands.",
  Reload: "Takes an action to reload.",
  Disengage: "On a successful attack, instead of dealing damage, you can choose to push off and move backward 5 feet.",
  Flammable: "While lit, deals +1 fire damage (armor doesn't reduce it) and can ignite flammable objects.",
  Tall: "Small creatures can't use it.",
  Puncture: "If it hits, DR can't reduce its damage below 1.",
  Penetrate: "Ignores up to 2 points of the target's DR.",
  Reach: "Can hit enemies 10 feet away.",
  Chop: "+1 damage to targets with no DR, or +2 with a two-handed weapon.",
  Cleave: "After downing a creature, use the same attack roll against a second creature in range.",
  Crush: "A critical hit ignores the target's helmet.",
};

const MISSILE =
  "Thrown or fired weapon (greater than 5\u2019 distance). The distances for short (+1 to hit), medium, and long (\u20131 to hit) range are shown in parentheses.";

// An OSE label with no rule in this version
const HIDDEN = ["Blunt"];

/**
 * Does a weapon have a trait?
 *
 * @param {{ tags?: { value: string }[] }} weapon - The weapon's system data
 * @param {string} trait - e.g. "Light"
 * @returns {boolean}
 */
export const hasTrait = (weapon, trait) =>
  (weapon?.tags ?? []).some(({ value }) => value?.toLowerCase() === trait.toLowerCase());

/**
 * A weapon's traits, with their rules. Any weapon marked as a missile weapon gets the Missile trait by itself.
 *
 * @param {{ tags?: { title?: string, value: string }[], missile?: boolean, range?: object, damageTwo?: string }} weapon
 * @returns {{ name: string, text: string }[]}
 */
export const weaponTraits = (weapon) => {
  const traits = (weapon?.tags ?? [])
    .filter(({ value }) => value && !HIDDEN.includes(value) && value !== "Missile")
    .map(({ title, value }) => {
      const own = title && title !== value && !title.includes("trait rules coming later") ? title : "";
      return {
        name: value === "Versatile" && weapon.damageTwo ? `${value} (${weapon.damageTwo})` : value,
        text: own || WEAPON_TRAITS[value] || "",
      };
    });
  if (weapon?.missile) {
    const { short = 0, medium = 0, long = 0 } = weapon.range ?? {};
    traits.push({ name: `Missile (${short}-${medium}-${long})`, text: MISSILE });
  }
  return traits;
};

/**
 * The traits part of a weapon's description, one line for each trait.
 *
 * @param {object} weapon - The weapon's system data
 * @returns {string} - HTML, or nothing if it has no traits
 */
export const traitsHtml = (weapon) => {
  const traits = weaponTraits(weapon);
  if (!traits.length) return "";
  const safe = (text) => foundry.utils.escapeHTML(text);
  const rows = traits.map(
    ({ name, text }) => `<li><strong>${safe(name)}${text ? ":" : ""}</strong> ${safe(text)}</li>`,
  );
  return `<p><strong>${game.i18n.localize("OSE.homebrew.traits.label")}</strong></p><ul>${rows.join("")}</ul>`;
};
