/**
 * @file Homebrew: a night's rest.
 *
 * A character only gets something back from sleeping if they ate first:
 *   - heal HP equal to their CON modifier (at least 1)
 *   - mana refills to full
 * No food means no healing and no mana.
 */
import { restHealing } from "./rules";

/**
 * Ask whether the character ate, then apply the rest and post it in chat.
 *
 * @param {Actor} actor - The character resting
 * @returns {Promise<void>}
 */
export async function restCharacter(actor) {
  if (actor?.type !== "character") return;

  const ate = await foundry.applications.api.DialogV2.confirm({
    window: { title: game.i18n.format("OSE.homebrew.rest.title", { name: actor.name }) },
    content: `<p>${game.i18n.format("OSE.homebrew.rest.question", { name: actor.name })}</p>
      <p>${game.i18n.localize("OSE.homebrew.rest.explain")}</p>`,
    yes: { label: game.i18n.localize("OSE.homebrew.rest.ate"), icon: "fas fa-drumstick-bite" },
    no: { label: game.i18n.localize("OSE.homebrew.rest.noFood"), icon: "fas fa-ban" },
    rejectClose: false,
  });

  // The window was closed without choosing
  if (ate === null || ate === undefined) return;

  let message;
  if (ate) {
    const { value, max } = actor.system.hp;
    const healed = Math.max(0, Math.min(max, value + restHealing(actor.system.scores.con.mod)) - value);
    const manaMax = actor.system.mana?.max ?? 0;
    await actor.update({ "system.hp.value": value + healed, "system.mana.value": manaMax });
    message = game.i18n.format("OSE.homebrew.rest.resultAte", {
      name: actor.name,
      healed: String(healed),
      hp: String(value + healed),
      max: String(max),
      mana: String(manaMax),
    });
  } else {
    message = game.i18n.format("OSE.homebrew.rest.resultNoFood", { name: actor.name });
  }

  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="ose chat-card"><div class="ose chat-block"><div class="card-content">
      <p><i class="fas fa-bed"></i> ${message}</p></div></div></div>`,
  });
}
