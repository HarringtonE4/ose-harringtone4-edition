/**
 * @file Homebrew: Fear, and what causes it.
 *
 * It starts at 5 stacks and loses 1 each round, like the conditions. What the stacks do is in FEAR in rules.js: they
 * lower DEF, and 2 or more call for a morale check from monsters.
 * It also ends as soon as they can't see whoever frightened them. That's the token in the effect's "source" flag.
 */
import OseDice from "../helpers-dice";
import { fadesAway } from "./conditions";
import { FEAR, fearStacks, fearTier, hasTalent, hindrances, STATUS_FADES } from "./rules";
import { everyone, isPermanent, restartLevel, setLevel } from "./stacks";

const say = (key, data = {}) => game.i18n.format(`OSE.homebrew.fear.${key}`, data);
const safe = (text) => foundry.utils.escapeHTML(text);

/**
 * Frighten someone: they get 5 stacks of Fear, or go back up to 5.
 *
 * @param {Actor} actor - Whoever is frightened
 * @param {string} [source] - The uuid of the token that frightened them. Without one, Fear only ends with time
 */
export const giveFear = (actor, source) => restartLevel(actor, "fear", source ? { source } : {});

/** The token that sent a chat message, if there was one. */
const speakerToken = ({ speaker } = {}) =>
  speaker?.scene && speaker.token ? `Scene.${speaker.scene}.Token.${speaker.token}` : undefined;

const sourceOf = (effect) => effect.flags?.[game.system.id]?.source;
const fearWithSource = (actor) => actor.effects.find((e) => fearStacks([e]) && !isPermanent(e) && sourceOf(e));

// Moving fires several events at once, and each Fear should only end once
const ending = new WeakSet();
const endFear = async (actor, effect) => {
  if (ending.has(effect)) return;
  ending.add(effect);
  await setLevel(actor, "fear", 0);
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<p>${safe(say("outOfSight", { name: actor.token?.name ?? actor.name }))}</p>`,
  });
};

/**
 * Can one token see another, going by the walls? Seeing its middle or any of its corners is enough.
 * Light, darkness and invisibility don't matter.
 *
 * @param {TokenDocument} from - Who is looking
 * @param {TokenDocument} to - Who they're looking at
 * @returns {boolean}
 */
export const inSight = (from, to) => {
  // Foundry 14 can have several floors in a scene
  if (from.level !== to.level) return false;
  const level = from.parent.levels?.get(from.level);
  const eye = from.getCenterPoint();
  const middle = to.getCenterPoint();
  // Not quite the edge, so that touching a wall doesn't count
  const [w, h] = [to.width * canvas.grid.size * 0.4, to.height * canvas.grid.size * 0.4];
  const points = [
    [0, 0],
    [-w, -h],
    [w, -h],
    [-w, h],
    [w, h],
  ].map(([x, y]) => ({ ...middle, x: middle.x + x, y: middle.y + y }));
  const { sight } = CONFIG.Canvas.polygonBackends;
  return points.some((p) => !sight.testCollision(eye, p, { type: "sight", mode: "any", ...(level && { level }) }));
};

/**
 * End the Fear of everyone who can't see whoever frightened them any more. It looks at the scene the DM has open.
 * Only one GM's computer does it. (Foundry hooks "updateToken", "updateWall", "createWall" and "canvasReady")
 */
export const endUnseenFear = async () => {
  if (!game.users.activeGM?.isSelf || !canvas.ready) return;
  const tokens = canvas.scene.tokens.filter((t) => t.actor);
  for (const actor of new Set(tokens.map((t) => t.actor))) {
    const effect = fearWithSource(actor);
    const source = effect && fromUuidSync(sourceOf(effect));
    if (source?.parent !== canvas.scene) continue;
    if (!tokens.some((t) => t.actor === actor && inSight(t, source))) await endFear(actor, effect);
  }
};

/** When a token is removed, nobody is afraid of it any more. (Foundry hook "deleteToken") */
export const endFearOf = async (token) => {
  if (!game.users.activeGM?.isSelf) return;
  for (const actor of everyone()) {
    const effect = fearWithSource(actor);
    if (effect && sourceOf(effect) === token.uuid) await endFear(actor, effect);
  }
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
  // They're calming down, or no more frightened than they were
  const before = options.oseLevelBefore ?? 0;
  if (fearTier(before) >= fearTier(stacks)) return;

  const { def, morale } = FEAR[fearTier(stacks)];
  const { name } = actor;
  const lines = [say("gained", { name, n: stacks, def })];
  if (fadesAway(effect)) lines.push(game.i18n.localize("OSE.homebrew.condition.countsDown"));
  if (sourceOf(effect) && !isPermanent(effect)) lines.push(say("endsUnseen"));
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
 * @param {string} [source] - The uuid of their token
 */
export const resistFear = async (actor, dc, from, source) => {
  const bonus = actor.type === "character" ? actor.system.saveMods?.spell : -hindrances(actor.appliedEffects).saves;
  const title = say("willTitle", { name: from });
  const roll = await OseDice.Roll({
    parts: ["1d20", ...(bonus ? [bonus] : [])],
    data: { actor, roll: { type: "above", target: dc } },
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: title,
    title,
  });
  if (roll && roll.total < dc) await giveFear(actor, source);
};

/** Who a button on an attack card is for: the target of the attack, or else the selected tokens. */
export const cardTargets = (html) => {
  const uuid = html.querySelector(".chat-target")?.dataset.id;
  const actors = uuid ? [fromUuidSync(uuid)?.actor] : canvas.tokens.controlled.map((t) => t.actor);
  return actors.filter(Boolean);
};

/** Make the buttons on attack and Intimidate cards work. (Foundry hook "renderChatMessageHTML") */
export const activateFearButtons = (message, html) => {
  for (const button of html.querySelectorAll("[data-fear-action]")) {
    button.addEventListener("click", async (event) => {
      // Stop the system's usual chat button handling from also reacting
      event.preventDefault();
      event.stopPropagation();

      if (button.dataset.fearAction === "give") {
        if (!game.user.isGM) return ui.notifications.warn(say("onlyDm"));
        const actors = cardTargets(html);
        if (!actors.length) return ui.notifications.warn(say("noTarget"));
        for (const actor of actors) await giveFear(actor, speakerToken(message));
        return;
      }

      const { fearTarget, fearDc, fearFrom } = button.closest("[data-fear-target]").dataset;
      const actor = fromUuidSync(fearTarget)?.actor;
      if (!actor?.isOwner) return ui.notifications.warn(say("notYours"));
      await resistFear(actor, Number(fearDc), fearFrom, speakerToken(message));
    });
  }
};
