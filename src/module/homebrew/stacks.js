/**
 * @file Homebrew: statuses with levels: Fear, Exhaustion and Stunned.
 *
 * Each one has a single icon in the token's list of statuses: a left click adds a level, and a right click takes one off.
 * Someone only ever has one effect of each kind. It has two statuses: the kind ("fear"), which makes the icon light up,
 * and the level ("fear-2"), which the rules read with statusLevel in rules.js.
 */
import { EXHAUSTION, EXHAUSTION_KIND, FEAR, MOST_STUNNED, statusLevel } from "./rules";

/** The highest level of each kind. */
const MOST = { fear: FEAR.length - 1, [EXHAUSTION_KIND]: EXHAUSTION.death, stunned: MOST_STUNNED };

const picture = (name) => `${CONFIG.OSE.assetsPath}/status/${name}.png`;
const say = (kind, key, data = {}) => game.i18n.format(`OSE.homebrew.${kind}.${key}`, data);
const effectsOf = (actor, kind) => actor.effects.filter((e) => statusLevel([e], kind));
/** The level someone has now. */
export const levelOf = (actor, kind) =>
  statusLevel(
    actor.effects.filter((e) => !e.disabled),
    kind,
  );

/** Is this a status with levels? */
export const hasLevels = (statusId) => statusId in MOST;

/** Put a status in the token's list, in place of any with the same id. */
export const addStatus = (status) => {
  // Foundry 14 keeps statuses by their id. Older versions have a list
  if (Array.isArray(CONFIG.statusEffects))
    CONFIG.statusEffects = [...CONFIG.statusEffects.filter((s) => s.id !== status.id), status];
  else CONFIG.statusEffects[status.id] = status;
};

/** Take every status out of the token's list, except these. */
export const keepStatuses = (ids) => {
  if (Array.isArray(CONFIG.statusEffects))
    CONFIG.statusEffects = CONFIG.statusEffects.filter((s) => ids.includes(s.id));
  else for (const id of Object.keys(CONFIG.statusEffects)) if (!ids.includes(id)) delete CONFIG.statusEffects[id];
};

/** Put one icon for each kind in the token's list. Fear takes the place of Foundry's own, which has no rules. */
export const addLevelStatuses = () => {
  for (const kind of Object.keys(MOST)) addStatus({ id: kind, name: `OSE.homebrew.${kind}.name`, img: picture(kind) });
};

// Changes to someone's levels wait for each other, so that quick clicks all count
const waiting = new WeakMap();
const inTurn = (actor, change) => {
  const result = (waiting.get(actor) ?? Promise.resolve()).then(change);
  waiting.set(
    actor,
    result.catch(() => {}),
  );
  return result;
};

const replaceLevel = async (actor, kind, level, flags) => {
  const old = effectsOf(actor, kind);
  if (level) {
    const effect = {
      name: say(kind, level),
      img: picture(`${kind}-${level}`),
      statuses: [kind, `${kind}-${level}`],
      ...(flags && { flags }),
    };
    // What happens next depends on whether they got better or worse (see onFearAdded, onExhausted and onConditionAdded)
    await actor.createEmbeddedDocuments("ActiveEffect", [effect], { oseLevelBefore: levelOf(actor, kind) });
  }
  if (old.length)
    await actor.deleteEmbeddedDocuments(
      "ActiveEffect",
      old.map((e) => e.id),
    );
};

/**
 * Set someone's level. 0 removes the status.
 *
 * @param {Actor} actor - Whose level to change
 * @param {string} kind - "fear", "exhaustion" or "stunned"
 * @param {number} level - The new level
 * @param {object} [flags] - Kept with the effect
 */
export const setLevel = (actor, kind, level, flags) => inTurn(actor, () => replaceLevel(actor, kind, level, flags));

/** Add one level, up to the highest. */
export const raiseLevel = (actor, kind) =>
  inTurn(actor, () => {
    const level = levelOf(actor, kind) + 1;
    if (level > MOST[kind]) return ui.notifications.info(say(kind, "most", { name: actor.name }));
    return replaceLevel(actor, kind, level);
  });

/** Take one level off. */
export const lowerLevel = (actor, kind) =>
  inTurn(actor, () => {
    const [effect] = effectsOf(actor, kind);
    // The flags remember when it started, for a status that wears off
    if (effect) return replaceLevel(actor, kind, statusLevel([effect], kind) - 1, { ...effect.flags });
  });

/** Show the level on the icon, and what the clicks do when pointing at it. */
const showLevel = (icon, actor, kind) => {
  const level = levelOf(actor, kind);
  icon.classList.toggle("active", level > 0);
  icon.src = picture(level ? `${kind}-${level}` : kind);
  const text = `${say(kind, level || "name")}. ${game.i18n.localize("OSE.homebrew.levels.clicks")}`;
  delete icon.dataset.tooltipText;
  icon.dataset.tooltip = text;
  icon.setAttribute("aria-label", text);
};

/** Make the icons in a token's list of statuses add and remove levels. (Foundry hook "renderTokenHUD") */
export const activateLevelIcons = (app, html) => {
  const actor = app.actor ?? app.object?.actor;
  if (!actor) return;
  for (const kind of Object.keys(MOST)) {
    const icon = html.querySelector(`[data-status-id="${kind}"]`);
    if (!icon) continue;
    showLevel(icon, actor, kind);
    if (icon.dataset.oseLevels) continue;
    icon.dataset.oseLevels = "true";
    const onClick = (change) => async (event) => {
      // Foundry would switch the whole status on or off
      event.preventDefault();
      event.stopPropagation();
      await change(actor, kind);
      showLevel(icon, actor, kind);
    };
    icon.addEventListener("click", onClick(raiseLevel));
    icon.addEventListener("contextmenu", onClick(lowerLevel));
  }
};
