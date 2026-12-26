/**
 * @file Homebrew: morale. Monsters make a Will save, and the ones that fail lose their nerve.
 *
 * From the second round on, the Start of Round window (round-start.js) asks the DM whether a check is needed:
 * when the leader of a group is killed, and when half of the group is down.
 * Players' characters never make morale checks.
 */
import { getRollMode } from "../helpers-message-mode";
import { exhausted, exhaustionLevel, halfDown } from "./rules";

const say = (key, data = {}) => game.i18n.format(`OSE.homebrew.morale.${key}`, data);
const safe = (text) => foundry.utils.escapeHTML(text);

/**
 * Roll a Will save for each monster, and post them all on one chat card.
 *
 * @param {{ name: string, actor: Actor }[]} monsters - Who has to check
 * @param {number} [bonus] - Added to every roll. Three stacks of Fear make it -5
 */
export const checkMorale = async (monsters, bonus = 0) => {
  const rolls = [];
  const rows = [];
  for (const { name, actor } of monsters) {
    const target = Number(actor.system.saves?.spell?.value) || 0;
    // Exhaustion makes every save harder
    const total = bonus - exhausted(exhaustionLevel(actor.appliedEffects)).saves;
    const roll = await new Roll(total ? `1d20 + ${total}` : "1d20").evaluate();
    rolls.push(roll);
    // Without a Will number there's nothing to compare with
    const result = target ? (roll.total >= target ? "holds" : "flees") : "noSave";
    rows.push(`<li>${say(result, { name: safe(name), total: `<strong>${roll.total}</strong>`, target })}</li>`);
  }
  if (!rows.length) return;

  const mode = getRollMode();
  await ChatMessage.create({
    speaker: { alias: say("title") },
    content: `<div class="ose chat-card"><div class="ose chat-block"><div class="card-content">
      <p>${bonus ? say("rollPenalty", { bonus }) : say("roll")}</p><ul>${rows.join("")}</ul></div></div></div>`,
    rolls,
    sound: CONFIG.sounds.dice,
    ...(["gmroll", "blindroll"].includes(mode) && { whisper: ChatMessage.getWhisperRecipients("GM") }),
    ...(mode === "selfroll" && { whisper: [game.user.id] }),
  });
};

/** Is this combatant out of the fight? */
const isDown = ({ isDefeated, actor }) => isDefeated || (actor.system.hp.max > 0 && actor.system.hp.value <= 0);

/**
 * The part of the Start of Round window that asks about morale.
 *
 * @param {Combat} combat - The fight
 * @returns {{ content: string, standing: Combatant[], half: boolean } | null} - Nothing if no monsters are left
 */
export const moraleQuestion = (combat) => {
  const monsters = combat.combatants.filter(
    (c) =>
      c.actor?.type === "monster" && !c.hasPlayerOwner && c.token?.disposition !== CONST.TOKEN_DISPOSITIONS.FRIENDLY,
  );
  const standing = monsters.filter((c) => !isDown(c));
  if (!standing.length) return null;

  const down = monsters.length - standing.length;
  const half = halfDown(down, monsters.length);
  const lines = [say("down", { down, all: monsters.length })];
  if (half)
    lines.push(combat.getFlag(game.system.id, "halfChecked") ? say("halfDone") : `<strong>${say("half")}</strong>`);
  lines.push(say("leader"));
  const boxes = standing.map(
    (c) =>
      `<label class="checkbox"><input type="checkbox" name="who" value="${c.id}" checked /> ${safe(c.name)}</label>`,
  );
  const content = `<h3>${say("question")}</h3><p>${lines.join(" ")}</p>${boxes.join("<br />")}`;
  return { content, standing, half };
};

/**
 * Roll for the monsters that were ticked, and remember when the check for half of them being down is done.
 *
 * @param {Combat} combat - The fight
 * @param {{ standing: Combatant[], half: boolean }} question - From moraleQuestion
 * @param {string[]} who - The ids of the monsters that were ticked
 */
export const rollGroupMorale = async (combat, { standing, half }, who) => {
  if (!who.length) return;
  await checkMorale(standing.filter((c) => who.includes(c.id)));
  if (half && !combat.getFlag(game.system.id, "halfChecked")) await combat.setFlag(game.system.id, "halfChecked", true);
};
