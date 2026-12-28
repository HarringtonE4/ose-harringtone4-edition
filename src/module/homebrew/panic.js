/**
 * @file Homebrew: Panic, and the feats that cause it: Intimidate and Intimidating Strike.
 *
 * What each stack does is in PANIC in rules.js: it lowers DEF, and the last one calls for a morale check from monsters.
 * Reaching the last stack also forces a Will save, and a failure gives Fear.
 * It loses 1 stack each round, like the conditions. Fear is something else, and is one of the conditions.
 */
import OseDice from "../helpers-dice";
import { fadesAway } from "./conditions";
import { hasTalent, hindrances, PANIC, panicStacks } from "./rules";
import { giveStatus, isPermanent, kindOf, setLevel } from "./stacks";

const say = (key, data = {}) => game.i18n.format(`OSE.homebrew.panic.${key}`, data);
const safe = (text) => foundry.utils.escapeHTML(text);

/**
 * When Panic is added, from a button or by clicking it on a token: say what it does, and make a monster's morale check. (Foundry hook "createActiveEffect")
 */
export const onPanicAdded = async (effect, options, userId) => {
  const actor = effect.parent;
  const stacks = panicStacks([effect]);
  if (!stacks || userId !== game.user.id || actor?.documentName !== "Actor") return;
  // They're calming down, so there's nothing to check
  if (options.oseLevelBefore > stacks) return;

  const { def, morale } = PANIC[stacks];
  const { name } = actor;
  const lines = [say("gained", { name, n: stacks, def })];
  if (fadesAway(effect)) lines.push(game.i18n.localize("OSE.homebrew.condition.countsDown"));
  // Players' characters never check morale
  const check = morale !== undefined && actor.type === "monster";
  if (check) lines.push(morale ? say("moralePenalty", { penalty: morale }) : say("morale"));
  // Panicking as badly as they can also means a Will save against Fear
  const mayFrighten = stacks === PANIC.length - 1 && (options.oseLevelBefore ?? 0) < stacks;
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<p>${safe(lines.join(" "))}</p>`,
  });
  if (check) await actor.rollMorale({ bonus: morale });
  // Not awaited: Fear waits its turn until this change of Panic is finished
  if (mayFrighten) saveAgainstFear(actor);
};

/**
 * The Will save against Fear: a card with a button to roll it, and one for the DM to give the Fear if it fails.
 *
 * @param {Actor} actor - Whoever reached the last stack of Panic
 */
export const saveAgainstFear = async (actor) => {
  const name = actor.token?.name ?? actor.name;
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
    <div class="ose chat-card" data-panic-target="${actor.uuid}">
      <div class="ose chat-block">
        <div class="card-content"><p>${safe(say("fearSave", { name }))}</p></div>
        <div class="card-buttons">
          <button type="button" data-panic-action="save">${say("rollWill")}</button>
          <button type="button" data-panic-action="fail">${say("giveFear")}</button>
        </div>
      </div>
    </div>`,
  });
};

/**
 * The Intimidate feat: clicking it posts a card asking the target for a Will save against the character's STR score.
 *
 * @param {Item} item - The ability being used
 * @returns {boolean} - Is it Intimidate? Then there's nothing else to show.
 */
export const stopForIntimidate = (item) => {
  const { actor } = item;
  if (actor?.type !== "character" || !hasTalent([item], "intimidate")) return false;
  const [token] = game.user.targets;
  if (!token?.actor) {
    ui.notifications.warn(say("pickTarget"));
    return true;
  }
  const dc = actor.system.scores.str.value;
  const target = safe(token.name);
  const name = safe(actor.name);
  ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
    <div class="ose chat-card" data-panic-target="${token.document.uuid}" data-panic-dc="${dc}" data-panic-from="${name}">
      <div class="ose chat-block">
        <div class="flexrow chat-header">
          <img class="chat-item-img" src="${item.img}" alt="" />
          <div class="chat-title"><h2>${say("intimidate", { name, target })}</h2></div>
        </div>
        <div class="card-content"><p>${say("intimidateText", { target, dc })}</p></div>
        <div class="card-buttons">
          <button type="button" data-panic-action="will">${say("rollWill")}</button>
        </div>
      </div>
    </div>`,
  });
  return true;
};

/**
 * Roll a Will save against a number, and give Panic if it fails.
 * Characters add their Will bonus. Monsters roll a plain d20 (less 2 when exhausted or sickened), because their saves are a number to reach, not a bonus.
 *
 * @param {Actor} actor - Whoever is being intimidated
 * @param {number} dc - The number to reach
 * @param {string} from - Who is intimidating them
 */
export const resistPanic = async (actor, dc, from) => {
  const bonus = actor.type === "character" ? actor.system.saveMods?.spell : -hindrances(actor.appliedEffects).saves;
  const title = say("willTitle", { name: from });
  const roll = await OseDice.Roll({
    parts: ["1d20", ...(bonus ? [bonus] : [])],
    data: { actor, roll: { type: "above", target: dc } },
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: title,
    title,
  });
  if (roll && roll.total < dc) await giveStatus(actor, "panic");
};

/** Who a button on an attack card is for: the target of the attack, or else the selected tokens. */
export const cardTargets = (html) => {
  const uuid = html.querySelector(".chat-target")?.dataset.id;
  const actors = uuid ? [fromUuidSync(uuid)?.actor] : canvas.tokens.controlled.map((t) => t.actor);
  return actors.filter(Boolean);
};

/** Make the buttons on attack and Intimidate cards work. (Foundry hook "renderChatMessageHTML") */
export const activatePanicButtons = (_message, html) => {
  for (const button of html.querySelectorAll("[data-panic-action]")) {
    button.addEventListener("click", async (event) => {
      // Stop the system's usual chat button handling from also reacting
      event.preventDefault();
      event.stopPropagation();

      if (button.dataset.panicAction === "give") {
        if (!game.user.isGM) return ui.notifications.warn(say("onlyDm"));
        const actors = cardTargets(html);
        if (!actors.length) return ui.notifications.warn(game.i18n.localize("OSE.homebrew.condition.noTarget"));
        for (const actor of actors) await giveStatus(actor, "panic");
        return;
      }

      const { panicTarget, panicDc, panicFrom } = button.closest("[data-panic-target]").dataset;
      // The card names a token, or the actor itself
      const found = fromUuidSync(panicTarget);
      const actor = found?.documentName === "Actor" ? found : found?.actor;

      if (button.dataset.panicAction === "fail") {
        if (!game.user.isGM) return ui.notifications.warn(say("onlyDmFear"));
        if (!actor) return;
        await giveStatus(actor, "fear");
        // The Panic has turned into Fear, so it's over (unless the DM made it permanent)
        if (!actor.effects.some((e) => kindOf(e) === "panic" && isPermanent(e))) await setLevel(actor, "panic", 0);
        return;
      }

      if (!actor?.isOwner) return ui.notifications.warn(say("notYours"));
      if (button.dataset.panicAction === "save") return actor.rollSave("spell");
      await resistPanic(actor, Number(panicDc), panicFrom);
    });
  }
};
