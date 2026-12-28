/**
 * @file Homebrew: a night's rest.
 *
 * Every rest gives back 1 HP and 1 mana per character level.
 * Eating food and drinking water also gives back the CON modifier in HP and the INT modifier in mana.
 * Nothing goes above the character's maximum. A rest also ends Fear, and every condition that lasts for rounds.
 * Food and water end Exhaustion too. Going without them adds a level.
 */
import { fadesAway } from "./conditions";
import { endExhaustion, gainExhaustion } from "./exhaustion";
import { fearStacks, restRecovery } from "./rules";
import { isPermanent } from "./stacks";

/**
 * Ask whether the character ate and drank, then apply the rest and post it in chat.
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

  // First, because Exhaustion can halve maximum HP
  const refreshed = ate && (await endExhaustion(actor));

  const { hp, mana, scores, details, spells } = actor.system;
  const healed = Math.max(0, Math.min(hp.max - hp.value, restRecovery(details.level, scores.con.mod, ate)));
  const newHp = hp.value + healed;
  const changes = { "system.hp.value": newHp };

  // Only spellcasters have mana to regain
  const manaMax = spells?.enabled ? (mana?.max ?? 0) : 0;
  const manaNow = Math.min(mana?.value ?? 0, manaMax);
  const gained = Math.min(manaMax - manaNow, restRecovery(details.level, scores.int.mod, ate));
  if (manaMax > 0) changes["system.mana.value"] = manaNow + gained;
  await actor.update(changes);
  for (const effect of actor.effects.filter((e) => (fearStacks([e]) && !isPermanent(e)) || fadesAway(e)))
    await effect.delete();

  const key = `OSE.homebrew.rest.result${ate ? "Ate" : "NoFood"}${manaMax > 0 ? "" : "NoMana"}`;
  const message = game.i18n.format(key, {
    name: actor.name,
    healed: String(healed),
    hp: String(newHp),
    max: String(hp.max),
    gained: String(gained),
    mana: String(manaNow + gained),
    manaMax: String(manaMax),
  });

  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="ose chat-card"><div class="ose chat-block"><div class="card-content">
      <p><i class="fas fa-bed"></i> ${message}${refreshed ? ` ${game.i18n.localize("OSE.homebrew.rest.refreshed")}` : ""}</p></div></div></div>`,
  });
  if (!ate) await gainExhaustion(actor);
}
