/**
 * @file Homebrew: what happens when a character drops to 0 HP.
 *
 * A chat card appears asking for a Save vs Death. If the save succeeds, the
 * character rolls on a wound chart that depends on the type of damage
 * (Slashing, Piercing, Bludgeoning, or Corruption/Madness/Disease for
 * magic/holy/necrotic damage).
 *
 * The wound charts are ordinary Foundry Roll Tables. Name them exactly like
 * "Slashing Wound Chart" and the buttons on the card will find them.
 */
import { DAMAGE_TYPES, woundChartName, woundChartsFor } from "./rules";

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
 * (Foundry hook "updateActor")
 */
export const checkZeroHp = async (actor, changes, options, userId) => {
  if (userId !== game.user.id || actor.type !== "character") return;
  const newHp = foundry.utils.getProperty(changes, "system.hp.value");
  if (newHp === undefined || newHp > 0 || !(options.osePreviousHp > 0)) return;
  await postDeathSaveCard(actor, options.oseDamageType ?? "");
};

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
          <p>${i18n.format("OSE.homebrew.death.save", { target: String(actor.system.saves.death.value ?? "?") })}</p>
          <p>${i18n.format("OSE.homebrew.death.ifSuccess", { charts: chartList })}</p>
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
        await actor.rollSave("death", { event });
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
