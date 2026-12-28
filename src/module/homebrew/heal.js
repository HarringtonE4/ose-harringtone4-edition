/**
 * @file Homebrew: the button on a healing card that heals the targeted token.
 * The Cure Wounds spells heal what they roll. Lay on Hands heals up to the Paladin's Charisma score.
 */
import { hasTalent } from "./rules";

const say = (key, data = {}) => game.i18n.format(`OSE.homebrew.heal.${key}`, data);

/** Is this a spell that heals what it rolls? The reversed forms (Cause Wounds) aren't. */
export const healsByRoll = (item) =>
  item.type === "spell" && /^cure (light|serious|critical) wounds\b/i.test(item.name);

/** How much Lay on Hands can heal. 0 for anything else. */
export const layOnHandsAmount = (item) =>
  item.type === "ability" && hasTalent([item], "lay-on-hands")
    ? Number(item.actor?.system?.scores?.cha?.value) || 0
    : 0;

/** Make the button work. (Foundry hook "renderChatMessageHTML") */
export const activateHealButton = (_message, html) => {
  const button = html.querySelector("[data-heal]");
  button?.addEventListener("click", async (event) => {
    // Stop the system's usual chat button handling from also reacting
    event.preventDefault();
    event.stopPropagation();
    // The card writes the number on the button, because these chat messages don't keep their dice
    const amount = Number(button.dataset.heal);
    if (!(amount > 0)) return;
    // Targeted tokens, or else the selected ones
    const targets = [...game.user.targets];
    const actors = (targets.length ? targets : canvas.tokens.controlled).map((t) => t.actor).filter(Boolean);
    if (!actors.length) return ui.notifications.warn(say("noTarget"));
    for (const actor of actors) {
      if (!actor.isOwner) {
        ui.notifications.warn(say("notYours", { name: actor.name }));
        continue;
      }
      const before = actor.system.hp.value;
      await actor.applyDamage(amount, -1);
      const text = say("done", { name: actor.token?.name ?? actor.name, n: actor.system.hp.value - before });
      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<p>${foundry.utils.escapeHTML(text)}</p>`,
      });
    }
  });
};
