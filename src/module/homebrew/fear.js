/**
 * @file Homebrew: Fear, a status with 1, 2 or 3 stacks, and what causes it.
 *
 * On a token's Fear icon, a left click adds a stack and a right click takes one off (see stacks.js).
 * What each does is in FEAR in rules.js: it lowers DEF, and 2 or more stacks
 * call for a morale check from monsters. It drops by 1 every 10 minutes of game time, and a rest ends it.
 */
import OseDice from "../helpers-dice";
import { FEAR, fade, fearStacks, hasTalent, hindrances, STATUS_FADES } from "./rules";
import { raiseLevel, setLevel } from "./stacks";

const say = (key, data = {}) => game.i18n.format(`OSE.homebrew.fear.${key}`, data);
const safe = (text) => foundry.utils.escapeHTML(text);

/**
 * Add one stack of Fear, up to three.
 *
 * @param {Actor} actor - Whoever is frightened
 */
export const giveFear = (actor) => raiseLevel(actor, "fear");

/** Remember when Fear started, so it can wear off. (Foundry hook "preCreateActiveEffect") */
export const startFear = (effect) => {
  if (!fearStacks([effect]) || effect.getFlag(game.system.id, "since") !== undefined) return;
  effect.updateSource({ flags: { [game.system.id]: { since: game.time.worldTime } } });
};

/** Everyone who could have a status: the actors in the list, and tokens that are copies of their own. */
export const everyone = () => [
  ...game.actors,
  ...game.scenes.contents.flatMap((scene) => scene.tokens.filter((t) => !t.actorLink && t.actor).map((t) => t.actor)),
];

/**
 * When game time passes, Fear drops by 1 stack for every 10 minutes. (Foundry hook "updateWorldTime")
 * Only one GM's computer does it, so it happens once.
 */
export const fadeFear = async (now) => {
  if (!game.users.activeGM?.isSelf) return;
  const lines = [];
  for (const actor of everyone()) {
    const effect = actor.effects.find((e) => fearStacks([e]));
    if (!effect) continue;
    const since = effect.getFlag(game.system.id, "since") ?? now;
    const stacks = fearStacks([effect]);
    const { left, spent } = fade(stacks, now - since);
    if (left === stacks) continue;
    await setLevel(actor, "fear", left, { [game.system.id]: { since: since + spent } });
    lines.push(say(left ? "faded" : "gone", { name: actor.token?.name ?? actor.name, n: left }));
  }
  if (lines.length) await ChatMessage.create({ content: lines.map((line) => `<p>${safe(line)}</p>`).join("") });
};

/** A button for the DM beside the map, in the token tools: 10 minutes pass. (Foundry hook "getSceneControlButtons") */
export const addTimeButton = (controls) => {
  const tools = controls.tokens?.tools;
  if (!tools) return;
  tools.tenMinutes = {
    name: "tenMinutes",
    title: "OSE.homebrew.fear.tenMinutes",
    icon: "fa-solid fa-hourglass-half",
    order: Object.keys(tools).length,
    button: true,
    visible: game.user.isGM,
    onChange: async () => {
      await game.time.advance(STATUS_FADES);
      ui.notifications.info(say("timePassed"));
    },
  };
};

/**
 * When Fear is added, from a button or by clicking it on a token: say what it does, and make a monster's morale check. (Foundry hook "createActiveEffect")
 */
export const onFearAdded = async (effect, options, userId) => {
  const actor = effect.parent;
  const stacks = fearStacks([effect]);
  if (!stacks || userId !== game.user.id || actor?.documentName !== "Actor") return;
  // They're calming down, so there's nothing to check
  if (options.oseLevelBefore > stacks) return;

  const { def, morale } = FEAR[stacks];
  const { name } = actor;
  const lines = [say("gained", { name, n: stacks, def })];
  // Players' characters never check morale
  const check = morale !== undefined && actor.type === "monster";
  if (check) lines.push(morale ? say("moralePenalty", { penalty: morale }) : say("morale"));
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<p>${safe(lines.join(" "))}</p>`,
  });
  if (check) await actor.rollMorale({ bonus: morale });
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
 * Characters add their Will bonus. Monsters roll a plain d20 (less 2 when exhausted or sickened), because their saves are a number to reach, not a bonus.
 *
 * @param {Actor} actor - Whoever is being intimidated
 * @param {number} dc - The number to reach
 * @param {string} from - Who is intimidating them
 */
export const resistFear = async (actor, dc, from) => {
  const bonus = actor.type === "character" ? actor.system.saveMods?.spell : -hindrances(actor.appliedEffects).saves;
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

/** Who a button on an attack card is for: the target of the attack, or else the selected tokens. */
export const cardTargets = (html) => {
  const uuid = html.querySelector(".chat-target")?.dataset.id;
  const actors = uuid ? [fromUuidSync(uuid)?.actor] : canvas.tokens.controlled.map((t) => t.actor);
  return actors.filter(Boolean);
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
        const actors = cardTargets(html);
        if (!actors.length) return ui.notifications.warn(say("noTarget"));
        for (const actor of actors) await giveFear(actor);
        return;
      }

      const { fearTarget, fearDc, fearFrom } = button.closest("[data-fear-target]").dataset;
      const actor = fromUuidSync(fearTarget)?.actor;
      if (!actor?.isOwner) return ui.notifications.warn(say("notYours"));
      await resistFear(actor, Number(fearDc), fearFrom);
    });
  }
};
