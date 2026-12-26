/**
 * @file Homebrew: Fear, a status with 1, 2 or 3 stacks, and what causes it.
 *
 * Each number of stacks is its own status ("fear-1", "fear-2", "fear-3"), so the DM can click it on a token.
 * Someone only ever has one of them. What each does is in FEAR in rules.js: it lowers DEF, and 2 or more stacks
 * call for a morale check. It stays until the DM takes it off.
 */
import OseDice from "../helpers-dice";
import { FEAR, fearStacks, hasTalent } from "./rules";

const say = (key, data = {}) => game.i18n.format(`OSE.homebrew.fear.${key}`, data);
const safe = (text) => foundry.utils.escapeHTML(text);
const MOST = FEAR.length - 1;

const fearStatus = (stacks) => ({
  id: `fear-${stacks}`,
  name: `OSE.homebrew.fear.${stacks}`,
  img: `${CONFIG.OSE.assetsPath}/status/fear-${stacks}.png`,
});

/** Put the three Fear statuses in the token's list, in place of Foundry's own Fear, which has no rules. */
export const addFearStatuses = () => {
  const statuses = Array.from({ length: MOST }, (_, i) => fearStatus(i + 1));
  // Foundry 14 keeps statuses by their id. Older versions have a list
  if (Array.isArray(CONFIG.statusEffects))
    CONFIG.statusEffects = [...CONFIG.statusEffects.filter((s) => s.id !== "fear"), ...statuses];
  else {
    delete CONFIG.statusEffects.fear;
    for (const status of statuses) CONFIG.statusEffects[status.id] = status;
  }
};

/**
 * Add one stack of Fear, up to three.
 *
 * @param {Actor} actor - Whoever is frightened
 */
export const giveFear = async (actor) => {
  const stacks = fearStacks(actor.effects.filter((e) => !e.disabled)) + 1;
  if (stacks > MOST) return ui.notifications.info(say("most", { name: actor.name }));
  const { id, name, img } = fearStatus(stacks);
  await actor.createEmbeddedDocuments("ActiveEffect", [{ name: game.i18n.localize(name), img, statuses: [id] }]);
};

/**
 * When Fear is added, from a button or by clicking it on a token: take off the old number of stacks,
 * say what it does, and make the morale check. (Foundry hook "createActiveEffect")
 */
export const onFearAdded = async (effect, _options, userId) => {
  const actor = effect.parent;
  const stacks = fearStacks([effect]);
  if (!stacks || userId !== game.user.id || actor?.documentName !== "Actor") return;
  const old = actor.effects.filter((e) => e.id !== effect.id && fearStacks([e]));
  const before = fearStacks(old);
  if (old.length)
    await actor.deleteEmbeddedDocuments(
      "ActiveEffect",
      old.map((e) => e.id),
    );
  // The DM is calming them down, so there's nothing to check
  if (before > stacks) return;

  const { def, morale } = FEAR[stacks];
  const { name } = actor;
  const lines = [say("gained", { name, n: stacks, def })];
  const check = morale !== undefined;
  if (check) lines.push(morale ? say("moralePenalty", { penalty: morale }) : say("morale"));
  if (check && actor.type !== "monster") lines.push(say("dmDecides", { name }));
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<p>${safe(lines.join(" "))}</p>`,
  });
  if (check && actor.type === "monster") await actor.rollMorale({ bonus: morale });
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
    <div class="ose chat-card" data-fear-target="${token.document.uuid}" data-fear-dc="${dc}" data-fear-from="${name}">
      <div class="ose chat-block">
        <div class="flexrow chat-header">
          <img class="chat-item-img" src="${item.img}" alt="" />
          <div class="chat-title"><h2>${say("intimidate", { name, target })}</h2></div>
        </div>
        <div class="card-content"><p>${say("intimidateText", { target, dc })}</p></div>
        <div class="card-buttons">
          <button type="button" data-fear-action="will">${say("rollWill")}</button>
        </div>
      </div>
    </div>`,
  });
  return true;
};

/**
 * Roll a Will save against a number, and give Fear if it fails.
 * Characters add their Will bonus. Monsters roll a plain d20, because their saves are a number to reach, not a bonus.
 *
 * @param {Actor} actor - Whoever is being intimidated
 * @param {number} dc - The number to reach
 * @param {string} from - Who is intimidating them
 */
export const resistFear = async (actor, dc, from) => {
  const bonus = actor.type === "character" ? actor.system.saveMods?.spell : 0;
  const title = say("willTitle", { name: from });
  const roll = await OseDice.Roll({
    parts: ["1d20", ...(bonus ? [bonus] : [])],
    data: { actor, roll: { type: "above", target: dc } },
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: title,
    title,
  });
  if (roll && roll.total < dc) await giveFear(actor);
};

/** Make the buttons on attack and Intimidate cards work. (Foundry hook "renderChatMessageHTML") */
export const activateFearButtons = (_message, html) => {
  for (const button of html.querySelectorAll("[data-fear-action]")) {
    button.addEventListener("click", async (event) => {
      // Stop the system's usual chat button handling from also reacting
      event.preventDefault();
      event.stopPropagation();

      if (button.dataset.fearAction === "give") {
        if (!game.user.isGM) return ui.notifications.warn(say("onlyDm"));
        const uuid = html.querySelector(".chat-target")?.dataset.id;
        const actors = uuid ? [fromUuidSync(uuid)?.actor] : canvas.tokens.controlled.map((t) => t.actor);
        if (!actors.some(Boolean)) return ui.notifications.warn(say("noTarget"));
        for (const actor of actors.filter(Boolean)) await giveFear(actor);
        return;
      }

      const { fearTarget, fearDc, fearFrom } = button.closest("[data-fear-target]").dataset;
      const actor = fromUuidSync(fearTarget)?.actor;
      if (!actor?.isOwner) return ui.notifications.warn(say("notYours"));
      await resistFear(actor, Number(fearDc), fearFrom);
    });
  }
};
