/**
 * @file Homebrew: what happens at 0 HP. A monster is marked dead.
 *
 * A character is marked dying, and a chat card appears asking for a Save vs Death. If the save succeeds, the
 * character rolls on a wound chart that depends on the type of damage
 * (Slashing, Piercing, Bludgeoning, or Corruption/Madness/Disease for
 * magic/holy/necrotic damage).
 *
 * They are then unconscious until healed. On a natural 20 they are at 1 HP instead, with no wound, but still prone.
 *
 * The wound charts are ordinary Foundry Roll Tables, kept in the "Homebrew Wound Charts" compendium.
 * A table with the same name in the world's Rollable Tables tab is used instead, so a DM can make their own version.
 */
import {
  DAMAGE_TYPES,
  DEATH_SAVE_TARGET,
  deathSaveOutcome,
  EXHAUSTION,
  exhaustionLevel,
  woundChartName,
  woundChartsFor,
} from "./rules";
import { addStatus } from "./stacks";

/** The status of a character at 0 HP who hasn't made their Save vs Death yet. */
export const DYING = "dying";

/** Add Dying to the token's list of statuses. */
export const addDyingStatus = () =>
  addStatus({ id: DYING, name: "OSE.homebrew.death.dying", img: `${CONFIG.OSE.assetsPath}/status/dying.png` });

const setStatus = async (actor, status, active) => {
  if (actor.statuses.has(status) !== active) await actor.toggleStatusEffect(status, { active, overlay: active });
};

/**
 * After someone's HP changed: at 0, a monster is dead, and a character is dying and gets the card.
 * If they were at 0 and got healed, that ends and they wake up.
 *
 * @param {Actor} actor - Whose HP changed
 * @param {number} before - Their HP before
 * @param {number} now - Their HP now
 * @param {string} [damageType] - What kind of damage it was ("" if unknown)
 */
export const checkZeroHp = async (actor, before, now, damageType = "") => {
  const falls = before > 0 && now <= 0;
  const healed = before <= 0 && now > 0;
  if (!falls && !healed) return;
  if (actor.type === "monster") {
    // Healing doesn't help against level 6 of Exhaustion
    if (falls || exhaustionLevel(actor.appliedEffects) < EXHAUSTION.death)
      await setStatus(actor, CONFIG.specialStatusEffects.DEFEATED, falls);
    return;
  }
  if (actor.type !== "character") return;
  await setStatus(actor, DYING, falls);
  if (healed) await setStatus(actor, "unconscious", false);
  else await postDeathSaveCard(actor, damageType);
};

/**
 * After the Save vs Death: knock the character out, or bring them back to 1 HP on a natural 20.
 * A failed save changes nothing here, so they are still marked dying, because the DM may have called a different number.
 *
 * @param {Actor} actor - The character at 0 HP
 * @param {Roll} roll - The save they rolled
 */
export async function applyDeathSave(actor, roll) {
  const outcome = deathSaveOutcome(roll.dice?.[0]?.total, roll.total);
  if (outcome === "failed" || actor.system.hp.value > 0) return;
  await actor.toggleStatusEffect("prone", { active: true });
  if (outcome === "awake") await actor.update({ "system.hp.value": 1 });
  else {
    await setStatus(actor, DYING, false);
    await actor.toggleStatusEffect("unconscious", { active: true });
  }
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
 * Find a wound chart by name: first in the world, then in the compendium.
 *
 * @param {string} name - Such as "Slashing Wound Chart"
 * @returns {Promise<RollTable|null>}
 */
export async function findWoundChart(name) {
  const own = game.tables.getName(name);
  if (own) return own;
  const pack = game.packs.get(`${game.system.id}.homebrew-wound-charts`);
  const entry = pack?.index.getName(name);
  return entry ? await pack.getDocument(entry._id) : null;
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
        const table = await findWoundChart(button.dataset.chart);
        if (!table) {
          ui.notifications.warn(game.i18n.format("OSE.homebrew.death.noTable", { name: button.dataset.chart }));
          return;
        }
        await table.draw();
      }
    });
  }
};
