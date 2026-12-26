/**
 * @file Homebrew: Exhaustion, a status with 6 levels that add up. What each one does is in EXHAUSTION in rules.js.
 *
 * The DM clicks a level on a token. A rest without food and water adds one, and a rest with both removes them all.
 * It doesn't wear off with time, unlike Fear.
 */
import { EXHAUSTION, EXHAUSTION_KIND, exhaustionLevel } from "./rules";
import { addLevelStatuses, levelEffect, replaceLevel } from "./stacks";

const say = (key, data = {}) => game.i18n.format(`OSE.homebrew.exhaustion.${key}`, data);

/** Put the six Exhaustion statuses in the token's list. */
export const addExhaustionStatuses = () => addLevelStatuses(EXHAUSTION_KIND, EXHAUSTION.death);

/** Add one level, up to the last. */
export const gainExhaustion = async (actor) => {
  const level = exhaustionLevel(actor.effects.filter((e) => !e.disabled)) + 1;
  if (level <= EXHAUSTION.death)
    await actor.createEmbeddedDocuments("ActiveEffect", [levelEffect(EXHAUSTION_KIND, level)]);
};

/**
 * Remove every level.
 *
 * @returns {Promise<boolean>} - Were they exhausted?
 */
export const endExhaustion = async (actor) => {
  const effects = actor.effects.filter((e) => exhaustionLevel([e]));
  for (const effect of effects) await effect.delete();
  return effects.length > 0;
};

/**
 * When a level is added: take off the old one, say what it does, and carry out the parts that change the character.
 * (Foundry hook "createActiveEffect")
 */
export const onExhausted = async (effect, _options, userId) => {
  const actor = effect.parent;
  const level = exhaustionLevel([effect]);
  if (!level || userId !== game.user.id || actor?.documentName !== "Actor") return;
  await replaceLevel(effect, EXHAUSTION_KIND);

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

  // Half of maximum HP can be less than what they have left
  const { hp } = actor.system;
  if (hp.max > 0 && hp.value > hp.max) await actor.update({ "system.hp.value": hp.max });
};
