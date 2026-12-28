/**
 * @file Homebrew: the conditions Eric picked for the game, such as Blinded and Prone. What each does is in CONDITIONS in rules.js.
 *
 * Here: the token's list of statuses, what happens when someone's turn starts and ends, and how conditions end.
 * Their stacks are kept by stacks.js. Encumbered isn't a status, because the weight rule does it.
 */
import { cardTargets } from "./fear";
import { ACTIONS, actionsThisTurn, CONDITIONS, conditionsOf, STATUS_FADES, statusLevel, stoppedBy } from "./rules";
import {
  addLevelStatuses,
  addStatus,
  everyone,
  hasLevels,
  isPermanent,
  keepStatuses,
  kindOf,
  levelOf,
  lowerLevel,
  raiseLevel,
  stackUnit,
} from "./stacks";
import { addDyingStatus } from "./zero-hp";

const say = (key, data = {}) => game.i18n.format(`OSE.homebrew.condition.${key}`, data);
const safe = (text) => foundry.utils.escapeHTML(text);
const nameOf = (actor) => actor.token?.name ?? actor.name;
const post = (actor, lines) =>
  ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: lines.map((line) => `<p>${safe(line)}</p>`).join(""),
  });

/** How many stacks of Stunned Shield Slam gives: a whole turn. */
const SLAM_STUN = ACTIONS;

/** Fill the token's list: Dead, Dying, Unconscious, and the ones that stack. Foundry's others have no rules here. */
export const addStatuses = () => {
  keepStatuses([CONFIG.specialStatusEffects.DEFEATED]);
  addDyingStatus();
  for (const id of Object.keys(CONDITIONS).filter((c) => !hasLevels(c)))
    addStatus({ id, name: `OSE.homebrew.condition.${id}.name`, img: `${CONFIG.OSE.assetsPath}/status/${id}.png` });
  addLevelStatuses();
};

/** Remove every stack of a condition, if they have it and it isn't permanent. */
const endCondition = async (actor, id) => {
  const ids = actor.effects.filter((e) => !e.disabled && !isPermanent(e) && conditionsOf([e]).has(id)).map((e) => e.id);
  if (ids.length) await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
  return ids.length > 0;
};

/**
 * Warn if a condition stops someone from attacking or acting.
 *
 * @param {Actor | null} actor - Whoever wants to
 * @param {"cantAttack" | "cantAct"} what - What they want to do
 * @returns {boolean} - Are they stopped?
 */
export const stopByCondition = (actor, what) => {
  const id = stoppedBy(actor?.appliedEffects, what);
  if (!id) return false;
  ui.notifications.warn(say(what, { name: nameOf(actor), condition: say(`${id}.name`) }));
  return true;
};

/** A blinded caster can still cast on themselves, so this only reminds. */
export const remindBlind = (actor) => {
  if (conditionsOf(actor.appliedEffects).has("blind"))
    ui.notifications.info(say("blindCaster", { name: nameOf(actor) }));
};

/** Attacking or casting a spell ends Invisible. */
export const endInvisible = async (actor) => {
  if (await endCondition(actor, "invisible"))
    await post(actor, [say("faded", { name: nameOf(actor), condition: say("invisible.name") })]);
};

/** Any healing stops the bleeding. */
export const stopBleeding = async (actor) => {
  if (await endCondition(actor, "bleeding")) await post(actor, [say("bleedingOver", { name: nameOf(actor) })]);
};

/** Does this effect set its own time? Foundry 13 and 14 write that down differently. */
const hasOwnTime = ({ duration }) =>
  [duration?.value, duration?.seconds, duration?.rounds, duration?.turns].some((n) => Number.isFinite(n) && n > 0);

/** Do this effect's stacks go down in a fight, as rounds or lost actions? Then it's also over after 10 minutes. */
export const fadesAway = (effect) =>
  ["rounds", "actions"].includes(stackUnit(kindOf(effect))) && !isPermanent(effect) && !hasOwnTime(effect);

/** What an effect that fades is called, without the number of stacks. */
const conditionName = (effect) => {
  const kind = kindOf(effect);
  return kind === "stunned" ? game.i18n.localize("OSE.homebrew.stunned.name") : say(`${kind}.name`);
};

/** Which turn of which fight, written the way it's kept with a condition. */
const turnId = (combat, { round, turn }) => `${combat.id}.${round}.${turn}`;

/** Remember when a condition started, and in which turn, so it can wear off. (Foundry hook "preCreateActiveEffect") */
export const startFading = (effect) => {
  if (!fadesAway(effect)) return;
  const missing = (key) => effect.getFlag(game.system.id, key) === undefined;
  const flags = {
    ...(missing("since") && { since: game.time.worldTime }),
    ...(missing("gained") && { gained: game.combat?.started ? turnId(game.combat, game.combat) : "" }),
  };
  if (Object.keys(flags).length) effect.updateSource({ flags: { [game.system.id]: flags } });
};

/** When game time passes, end the conditions that are 10 minutes old. (Foundry hook "updateWorldTime") */
export const fadeConditions = async (now) => {
  if (!game.users.activeGM?.isSelf) return;
  const lines = [];
  for (const actor of everyone()) {
    const over = actor.effects.filter(
      (e) => fadesAway(e) && now - (e.getFlag(game.system.id, "since") ?? now) >= STATUS_FADES,
    );
    if (!over.length) continue;
    await actor.deleteEmbeddedDocuments(
      "ActiveEffect",
      over.map((e) => e.id),
    );
    for (const effect of over) lines.push(say("faded", { name: nameOf(actor), condition: conditionName(effect) }));
  }
  if (lines.length) await ChatMessage.create({ content: lines.map((line) => `<p>${safe(line)}</p>`).join("") });
};

/** When someone gets a condition they didn't have, say what it does. (Foundry hook "createActiveEffect") */
export const onConditionAdded = async (effect, options, userId) => {
  const actor = effect.parent;
  if (userId !== game.user.id || actor?.documentName !== "Actor") return;
  // Only the number of stacks changed
  if (options.oseLevelBefore) return;
  // At 0 HP the Save vs Death card already explains it
  const { hp } = actor.system;
  if (hp?.max > 0 && hp.value <= 0) return;
  const name = nameOf(actor);
  const lines = [...conditionsOf([effect])].map((id) => {
    const text = say(`${id}.gained`, { name });
    return CONDITIONS[id].rounds && fadesAway(effect) ? `${text} ${say("countsDown")}` : text;
  });
  if (statusLevel([effect], "stunned")) lines.push(game.i18n.format("OSE.homebrew.stunned.gained", { name }));
  if (lines.length) await post(actor, lines);
};

/**
 * When a turn starts: Bleeding and On Fire hurt, Stunned takes its actions, and a chat message says what's left.
 *
 * @param {Combatant} combatant - Whose turn it is
 */
export const onTurnStart = async (combatant) => {
  const { actor } = combatant;
  if (!actor || combatant.isDefeated) return;

  const effects = [...(actor.appliedEffects ?? [])];
  const ids = conditionsOf(effects);
  const { actions, stunned } = actionsThisTurn(effects);
  // A permanent stun takes its actions every turn
  const stunLasts = effects.some((e) => kindOf(e) === "stunned" && isPermanent(e));
  const lines = [];

  if (actions === 0) lines.push(say("noActions"));
  else if (actions !== ACTIONS) lines.push(say(actions === 1 ? "oneAction" : "actions", { n: actions }));
  if (stunned) {
    const left = levelOf(actor, "stunned") - (stunLasts ? 0 : stunned);
    lines.push(left > 0 ? say("stunnedLeft", { n: left }) : say("stunnedOver"));
  }
  if (actions > 0)
    for (const id of ["prone", "grabbed", "sickened", "burning"]) if (ids.has(id)) lines.push(say(`${id}.turn`));

  // The dead and dying don't bleed or burn any further
  const alive = () => actor.system.hp.value > 0;
  const bleeds = ids.has("bleeding") && alive();
  const fire = ids.has("burning") && alive() ? (await new Roll("1d4").evaluate()).total : 0;
  if (bleeds) lines.push(say("bled"));
  if (fire) lines.push(say("burned", { n: fire }));

  // Say it first, so that a Save vs Death card comes after the reason for it
  if (lines.length) await post(actor, [say("turn", { name: combatant.name ?? nameOf(actor) }), ...lines]);
  if (stunned && !stunLasts) await lowerLevel(actor, "stunned", stunned);
  if (bleeds) await actor.update({ "system.hp.value": actor.system.hp.value - 1 });
  if (fire && alive()) await actor.applyDamage(fire, 1, { damageType: "fire" });
};

/**
 * When a turn ends, conditions that last for rounds go down by 1.
 * One they only got during this same turn waits, or a stack of Quickened would be over before it did anything.
 *
 * @param {Combatant} combatant - Whose turn it was
 * @param {{ round: number, turn: number }} context - Which turn it was
 */
export const onTurnEnd = async ({ actor, combat }, context) => {
  if (!actor) return;
  const over = [];
  for (const effect of [...actor.effects]) {
    const kind = kindOf(effect);
    if (effect.disabled || stackUnit(kind) !== "rounds" || !fadesAway(effect)) continue;
    if (effect.getFlag(game.system.id, "gained") === turnId(combat, context)) continue;
    if (statusLevel([effect], kind) === 1) over.push(conditionName(effect));
    await lowerLevel(actor, kind);
  }
  const name = nameOf(actor);
  const lines = over.map((condition) => say("faded", { name, condition }));
  if (lines.length) await post(actor, lines);
};

/** Make Shield Slam's Stunned button work. (Foundry hook "renderChatMessageHTML") */
export const activateStunButton = (_message, html) => {
  html.querySelector('[data-condition-action="stun"]')?.addEventListener("click", async (event) => {
    // Stop the system's usual chat button handling from also reacting
    event.preventDefault();
    event.stopPropagation();
    if (!game.user.isGM) return ui.notifications.warn(game.i18n.localize("OSE.homebrew.stunned.onlyDm"));
    const actors = cardTargets(html);
    if (!actors.length) return ui.notifications.warn(game.i18n.localize("OSE.homebrew.fear.noTarget"));
    for (const actor of actors) await raiseLevel(actor, "stunned", SLAM_STUN);
  });
};
