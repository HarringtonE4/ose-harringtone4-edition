/**
 * @file Homebrew: what happens when a character drops to 0 HP.
 *
 * A chat card appears asking for a Save vs Death. If the save succeeds, the
 * character rolls on a wound chart that depends on the type of damage
 * (Slashing, Piercing, Bludgeoning, or Corruption/Madness/Disease for
 * magic/holy/necrotic damage).
 *
 * They are then unconscious until healed. On a natural 20 they are at 1 HP instead, with no wound, but still prone.
 *
 * The wound charts are ordinary Foundry Roll Tables. Name them exactly like
 * "Slashing Wound Chart" and the buttons on the card will find them.
 */
import { DAMAGE_TYPES, DEATH_SAVE_TARGET, deathSaveOutcome, woundChartName, woundChartsFor } from "./rules";

/**
 * Before an update: remember the HP so we can tell when it crosses 0.
 * (Foundry hook "preUpdateActor")
 */
export const rememberHp = (actor, changes, options) => {
  if (actor.type !== "character") return;
  if (foundry.utils.getProperty(changes, "system.hp.value") === undefined) return;
  options.osePreviousHp = actor.system.hp.value;
};

/**
 * After an update: if a character just went from above 0 HP to 0 or less, post the card.
 * If they were at 0 and got healed, they wake up.
 * (Foundry hook "updateActor")
 */
export const checkZeroHp = async (actor, changes, options, userId) => {
  if (userId !== game.user.id || actor.type !== "character") return;
  const newHp = foundry.utils.getProperty(changes, "system.hp.value");
  if (newHp > 0 && options.osePreviousHp <= 0 && actor.statuses?.has("unconscious"))
    await actor.toggleStatusEffect("unconscious", { active: false });
  if (newHp === undefined || newHp > 0 || !(options.osePreviousHp > 0)) return;
  await postDeathSaveCard(actor, options.oseDamageType ?? "");
};

/**
 * After the Save vs Death: knock the character out, or bring them back to 1 HP on a natural 20.
 * A failed save changes nothing here, because the DM may have called a different number.
 *
 * @param {Actor} actor - The character at 0 HP
 * @param {Roll} roll - The save they rolled
 */
export async function applyDeathSave(actor, roll) {
  const outcome = deathSaveOutcome(roll.dice?.[0]?.total, roll.total);
  if (outcome === "failed" || actor.system.hp.value > 0) return;
  await actor.toggleStatusEffect("prone", { active: true });
  if (outcome === "awake") await actor.update({ "system.hp.value": 1 });
  else await actor.toggleStatusEffect("unconscious", { active: true });
  const text = game.i18n.format(`OSE.homebrew.death.${outcome}`, { name: actor.name });
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<p>${foundry.utils.escapeHTML(text)}</p>`,
  });
}

/**
 * Post the "Save vs Death" chat card.
 *
 * @param {Actor} actor - The character at 0 HP
 * @param {string} damageType - What kind of damage dropped them ("" if unknown)
 */
export async function postDeathSaveCard(actor, damageType = "") {
  const i18n = game.i18n;
  const charts = woundChartsFor(damageType);
  const typeLabel = DAMAGE_TYPES[damageType] ? i18n.localize(DAMAGE_TYPES[damageType].label) : "";
  const chartList = charts.map((c) => `<b>${woundChartName(c)}</b>`).join(i18n.localize("OSE.homebrew.death.or"));

  const chartButtons = charts
    .map(
      (c) => `<button type="button" data-homebrew-action="woundChart" data-chart="${woundChartName(c)}">
        <i class="fas fa-dice"></i> ${woundChartName(c)}</button>`,
    )
    .join("");

  const content = `
    <div class="ose chat-card ose-death-save" data-actor-uuid="${actor.uuid}">
      <div class="ose chat-block">
        <div class="flexrow chat-header">
          <div class="chat-title"><h2>${i18n.format("OSE.homebrew.death.title", { name: actor.name })}</h2></div>
          ${actor.img ? `<div class="chat-img" style="background-image:url('${actor.img}')"></div>` : ""}
        </div>
        <div class="card-content">
          ${typeLabel ? `<p>${i18n.format("OSE.homebrew.death.cause", { type: typeLabel })}</p>` : ""}
          <p>${i18n.format("OSE.homebrew.death.save", { target: String(DEATH_SAVE_TARGET) })}</p>
          <p>${i18n.format("OSE.homebrew.death.ifSuccess", { charts: chartList })}</p>
          <p>${i18n.localize("OSE.homebrew.death.after")}</p>
        </div>
        <div class="card-buttons ose-homebrew-buttons">
          <button type="button" data-homebrew-action="deathSave">
            <i class="fas fa-skull"></i> ${i18n.localize("OSE.homebrew.death.rollSave")}</button>
          ${chartButtons}
        </div>
      </div>
    </div>`;

  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content });
}

/**
 * Make the buttons on the card work. (Foundry hook "renderChatMessageHTML")
 */
export const activateDeathSaveButtons = (_message, html) => {
  for (const button of html.querySelectorAll("[data-homebrew-action]")) {
    button.addEventListener("click", async (event) => {
      // Stop the system's usual chat button handling from also reacting
      event.preventDefault();
      event.stopPropagation();
      const card = button.closest(".ose-death-save");
      const actor = card ? fromUuidSync(card.dataset.actorUuid) : null;

      if (button.dataset.homebrewAction === "deathSave") {
        if (!actor?.isOwner) {
          ui.notifications.warn(game.i18n.localize("OSE.homebrew.death.notYours"));
          return;
        }
        const roll = await actor.rollSave("death", { event });
        if (roll) await applyDeathSave(actor, roll);
      }

      if (button.dataset.homebrewAction === "woundChart") {
        const table = game.tables.getName(button.dataset.chart);
        if (!table) {
          ui.notifications.warn(game.i18n.format("OSE.homebrew.death.noTable", { name: button.dataset.chart }));
          return;
        }
        await table.draw();
      }
    });
  }
};
