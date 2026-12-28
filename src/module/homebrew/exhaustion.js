/**
 * @file Homebrew: Exhaustion, a status with 6 levels that add up. What each one does is in EXHAUSTION in rules.js.
 *
 * On a token's Exhaustion icon, a left click adds a level and a right click takes one off. A rest without food and water adds one, and a rest with both removes them all.
 * It doesn't wear off with time, unlike Fear.
 */
import { EXHAUSTION, EXHAUSTION_KIND, exhaustionLevel } from "./rules";
import { isPermanent, raiseLevel, setLevel } from "./stacks";

const say = (key, data = {}) => game.i18n.format(`OSE.homebrew.exhaustion.${key}`, data);

/** Add one level, up to the last. */
export const gainExhaustion = (actor) => raiseLevel(actor, EXHAUSTION_KIND);

/**
 * Remove every level.
 *
 * @returns {Promise<boolean>} - Were they exhausted?
 */
export const endExhaustion = async (actor) => {
  const tired = actor.effects.some((e) => exhaustionLevel([e]) && !isPermanent(e));
  if (tired) await setLevel(actor, EXHAUSTION_KIND, 0);
  return tired;
};

/**
 * When someone's level changes: say what it does, and carry out the parts that change the character.
 * (Foundry hook "createActiveEffect")
 */
export const onExhausted = async (effect, options, userId) => {
  const actor = effect.parent;
  const level = exhaustionLevel([effect]);
  if (!level || userId !== game.user.id || actor?.documentName !== "Actor") return;

  const { name } = actor;
  const dead = level >= EXHAUSTION.death;
  const lines = dead ? [say("dies", { name })] : [say("gained", { name, level })];
  if (!dead)
    for (let i = 1; i <= level; i++)
      if (i !== EXHAUSTION.halfSpeed || level < EXHAUSTION.noSpeed) lines.push(say(`does${i}`));
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<p>${foundry.utils.escapeHTML(lines.join(" "))}</p>`,
  });
  if (dead) await actor.toggleStatusEffect(CONFIG.specialStatusEffects.DEFEATED, { active: true, overlay: true });
  // The DM went one too far, or changed their mind. A monster at 0 HP is dead anyway
  else if (options.oseLevelBefore >= EXHAUSTION.death && !(actor.type === "monster" && actor.system.hp.value <= 0))
    await actor.toggleStatusEffect(CONFIG.specialStatusEffects.DEFEATED, { active: false });

  // Half of maximum HP can be less than what they have left
  const { hp } = actor.system;
  if (hp.max > 0 && hp.value > hp.max) await actor.update({ "system.hp.value": hp.max });
};
