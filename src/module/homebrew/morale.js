/**
 * @file Homebrew: morale. Monsters make a Will save, and the ones that fail lose their nerve.
 *
 * From the second round on, the DM is asked at the start of each round whether a check is needed:
 * when the leader of a group is killed, and when half of the group is down.
 * Players' characters never make morale checks.
 */
import { getRollMode } from "../helpers-message-mode";
import { halfDown } from "./rules";

const say = (key, data = {}) => game.i18n.format(`OSE.homebrew.morale.${key}`, data);
const safe = (text) => foundry.utils.escapeHTML(text);
const WINDOW_ID = "ose-morale-check";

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
    const roll = await new Roll(bonus ? `1d20 + ${bonus}` : "1d20").evaluate();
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
 * At the start of each round after the first, ask the DM whether the monsters need to check morale.
 * Only one GM's computer asks, so it happens once. (Foundry hook "updateCombat")
 */
export const askMorale = async (combat, changed, options) => {
  if (!game.users.activeGM?.isSelf || !(changed.round > 1) || options?.direction === -1) return;
  const monsters = combat.combatants.filter(
    (c) =>
      c.actor?.type === "monster" && !c.hasPlayerOwner && c.token?.disposition !== CONST.TOKEN_DISPOSITIONS.FRIENDLY,
  );
  const standing = monsters.filter((c) => !isDown(c));
  if (!standing.length) return;

  const down = monsters.length - standing.length;
  const half = halfDown(down, monsters.length);
  const halfChecked = combat.getFlag(game.system.id, "halfChecked");
  const lines = [say("down", { down, all: monsters.length })];
  if (half) lines.push(halfChecked ? say("halfDone") : `<strong>${say("half")}</strong>`);
  lines.push(say("leader"));

  // Last round's question may still be open
  await foundry.applications.instances.get(WINDOW_ID)?.close();
  const picked = await foundry.applications.api.DialogV2.wait({
    id: WINDOW_ID,
    window: { title: say("ask") },
    content: `<p>${say("question")}</p>${lines.map((line) => `<p>${line}</p>`).join("")}
      ${standing
        .map(
          (c) =>
            `<label class="checkbox"><input type="checkbox" name="who" value="${c.id}" checked /> ${safe(c.name)}</label>`,
        )
        .join("<br />")}`,
    buttons: [
      {
        action: "roll",
        label: say("rollButton"),
        icon: "fas fa-dice-d20",
        callback: (_event, button) =>
          [...button.form.querySelectorAll("input[name=who]:checked")].map((box) => box.value),
      },
      { action: "no", label: say("noButton"), icon: "fas fa-ban", default: true, callback: () => [] },
    ],
    rejectClose: false,
  });
  if (!picked?.length) return;
  await checkMorale(standing.filter((c) => picked.includes(c.id)));
  if (half && !halfChecked && game.combats.has(combat.id)) await combat.setFlag(game.system.id, "halfChecked", true);
};
