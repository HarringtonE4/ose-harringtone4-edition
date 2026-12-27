/**
 * @file Homebrew: the conditions Eric picked for the game, such as Blinded and Prone. What each does is in CONDITIONS in rules.js.
 *
 * Here: the token's list of statuses, what happens at the start of someone's turn, and how conditions end.
 * Stunned is here too, but its levels are kept by stacks.js. Encumbered isn't a status, because the weight rule does it.
 */
import { cardTargets, everyone } from "./fear";
import { ACTIONS, actionsThisTurn, CONDITIONS, conditionsOf, STATUS_FADES, statusLevel, stoppedBy } from "./rules";
import { addLevelStatuses, addStatus, keepStatuses, levelOf, setLevel } from "./stacks";
import { addDyingStatus } from "./zero-hp";

const say = (key, data = {}) => game.i18n.format(`OSE.homebrew.condition.${key}`, data);
const safe = (text) => foundry.utils.escapeHTML(text);
const nameOf = (actor) => actor.token?.name ?? actor.name;
const post = (actor, lines) =>
  ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: lines.map((line) => `<p>${safe(line)}</p>`).join(""),
  });

/** What Shield Slam gives: a whole turn. */
const SLAM_STUN = ACTIONS;

/** Fill the token's list: Dead, Dying, the ones with levels, and the conditions. Foundry's others have no rules here. */
export const addStatuses = () => {
  keepStatuses([CONFIG.specialStatusEffects.DEFEATED]);
  addDyingStatus();
  addLevelStatuses();
  for (const id of Object.keys(CONDITIONS))
    addStatus({ id, name: `OSE.homebrew.condition.${id}.name`, img: `${CONFIG.OSE.assetsPath}/status/${id}.png` });
};

/** Remove a condition, if they have it. */
const endCondition = async (actor, id) => {
  const ids = actor.effects.filter((e) => !e.disabled && conditionsOf([e]).has(id)).map((e) => e.id);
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

/** The conditions of one effect that end after 10 minutes. */
const fading = (effect) => [
  ...[...conditionsOf([effect])].filter((id) => CONDITIONS[id].fades).map((id) => say(`${id}.name`)),
  ...(statusLevel([effect], "stunned") ? [game.i18n.localize("OSE.homebrew.stunned.name")] : []),
];

/** Does this effect set its own time? Foundry 13 and 14 write that down differently. */
const hasOwnTime = ({ duration }) =>
  [duration?.value, duration?.seconds, duration?.rounds, duration?.turns].some((n) => Number.isFinite(n) && n > 0);

/** Does this effect end after 10 minutes? */
export const fadesAway = (effect) => !hasOwnTime(effect) && fading(effect).length > 0;

/** Remember when a condition started, so it can wear off. (Foundry hook "preCreateActiveEffect") */
export const startFading = (effect) => {
  if (!fadesAway(effect) || effect.getFlag(game.system.id, "since") !== undefined) return;
  effect.updateSource({ flags: { [game.system.id]: { since: game.time.worldTime } } });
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
    for (const condition of over.flatMap(fading)) lines.push(say("faded", { name: nameOf(actor), condition }));
  }
  if (lines.length) await ChatMessage.create({ content: lines.map((line) => `<p>${safe(line)}</p>`).join("") });
};

/** When someone gets a condition, say what it does. (Foundry hook "createActiveEffect") */
export const onConditionAdded = async (effect, options, userId) => {
  const actor = effect.parent;
  if (userId !== game.user.id || actor?.documentName !== "Actor") return;
  // At 0 HP the Save vs Death card already explains it
  const { hp } = actor.system;
  if (hp?.max > 0 && hp.value <= 0) return;
  const name = nameOf(actor);
  const lines = [...conditionsOf([effect])].map((id) => say(`${id}.gained`, { name }));
  const stunned = statusLevel([effect], "stunned");
  if (stunned > (options.oseLevelBefore ?? 0))
    lines.push(game.i18n.format("OSE.homebrew.stunned.gained", { name, n: stunned }));
  if (lines.length) await post(actor, lines);
};

/**
 * When a turn starts: Bleeding and On Fire hurt, Stunned takes its actions, and a chat message says what's left.
 * Only one GM's computer does it, so it happens once. (Foundry hook "updateCombat")
 */
export const onTurnStart = async (combat, changed, options = {}) => {
  if (!game.users.activeGM?.isSelf || !("turn" in changed || "round" in changed)) return;
  // The DM went back a turn, or the order changed while someone was already taking theirs
  if (options.direction < 0 || options.turnEvents === false) return;
  const actor = combat.combatant?.actor;
  if (!actor || combat.combatant.isDefeated) return;

  const effects = [...(actor.appliedEffects ?? [])];
  const ids = conditionsOf(effects);
  const { actions, stunned } = actionsThisTurn(effects);
  const lines = [];

  if (actions === 0) lines.push(say("noActions"));
  else if (actions !== ACTIONS) lines.push(say(actions === 1 ? "oneAction" : "actions", { n: actions }));
  if (stunned) {
    const left = levelOf(actor, "stunned") - stunned;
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
  if (lines.length) await post(actor, [say("turn", { name: combat.combatant.name ?? nameOf(actor) }), ...lines]);
  if (stunned) await setLevel(actor, "stunned", Math.max(0, levelOf(actor, "stunned") - stunned));
  if (bleeds) await actor.update({ "system.hp.value": actor.system.hp.value - 1 });
  if (fire && alive()) await actor.applyDamage(fire, 1, { damageType: "fire" });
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
    for (const actor of actors) if (levelOf(actor, "stunned") < SLAM_STUN) await setLevel(actor, "stunned", SLAM_STUN);
  });
};
