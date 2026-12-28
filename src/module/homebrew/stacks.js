/**
 * @file Homebrew: statuses that stack: the ones that last for rounds, and Exhaustion. The others are simply on or off.
 *
 * Each one has a single icon in the token's list of statuses: a left click adds a stack, and a right click takes one off.
 * The + and - buttons on the Effects tab do the same.
 * Someone only ever has one effect of each kind. It has two statuses: the kind ("fear"), which makes the icon light up,
 * and the level ("fear-2"), which the rules read with statusLevel in rules.js.
 *
 * A stack is a round, except for Exhaustion, where it's a level.
 */
import { CONDITIONS, EXHAUSTION, EXHAUSTION_KIND, MOST_STACKS, PANIC, statusLevel } from "./rules";

/** The most stacks of each kind. */
const MOST = {
  panic: PANIC.length - 1,
  [EXHAUSTION_KIND]: EXHAUSTION.death,
  ...Object.fromEntries(
    Object.entries(CONDITIONS)
      .filter(([, { stacks }]) => stacks !== false)
      .map(([id]) => [id, MOST_STACKS]),
  ),
};

/** How many stacks someone gets at first, if it isn't 1. */
export const startLevel = (kind) => CONDITIONS[kind]?.start ?? 1;

/** CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS. Without it, Foundry 14 leaves an effect without a set time off the token. */
export const ALWAYS_SHOW = 2;

const picture = (name) => `${CONFIG.OSE.assetsPath}/status/${name}.png`;
const say = (key, data = {}) => game.i18n.format(`OSE.homebrew.${key}`, data);

/** What a kind of status is called. */
export const statusName = (kind) => say(nameKey(kind));

/** Where a kind's name is in en.json. */
const nameKey = (kind) => (kind in CONDITIONS ? `condition.${kind}.name` : `${kind}.name`);

/** A reminder of what a status does, for the few that have one. It's on the effect, and on the Effects tab. */
export const statusNote = (kind) => {
  const key = nameKey(kind).replace(/name$/, "note");
  return game.i18n.has(`OSE.homebrew.${key}`) ? say(key) : "";
};

/** What an effect is called, such as "Exhaustion (level 2)" or "Blinded (3)". */
const title = (kind, level) =>
  kind === EXHAUSTION_KIND ? say(`${kind}.${level}`) : say("levels.name", { status: say(nameKey(kind)), n: level });

const effectsOf = (actor, kind) => actor.effects.filter((e) => statusLevel([e], kind));

/** The level someone has now. */
export const levelOf = (actor, kind) =>
  statusLevel(
    actor.effects.filter((e) => !e.disabled),
    kind,
  );

/** Is this a status that stacks? */
export const hasLevels = (statusId) => Object.hasOwn(MOST, statusId);

/** The kind of stacking status an effect is, if it's one. */
export const kindOf = (effect) => Object.keys(MOST).find((kind) => statusLevel([effect], kind));

/** Was this effect made permanent on the Effects tab? Then it never goes away on its own. */
export const isPermanent = (effect) => !!effect.flags?.[game.system.id]?.permanent;

/**
 * What a stack of this kind is, if it goes away on its own.
 *
 * @param {string | undefined} kind - From kindOf
 * @returns {"rounds" | null}
 */
export const stackUnit = (kind) => (kind === "panic" || CONDITIONS[kind]?.rounds ? "rounds" : null);

/** How long an effect's stacks last, for the Effects tab. Empty if it doesn't stack. */
export const stackText = (effect) => {
  const kind = kindOf(effect);
  if (!kind) return "";
  const n = statusLevel([effect], kind);
  const unit = isPermanent(effect) ? null : stackUnit(kind);
  return say(`levels.${unit ?? "stacks"}`, { n });
};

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

/** Put one icon for each kind in the token's list. They take the place of Foundry's own, which have no rules. */
export const addLevelStatuses = () => {
  for (const kind of Object.keys(MOST))
    addStatus({ id: kind, name: `OSE.homebrew.${nameKey(kind)}`, img: picture(kind) });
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
      name: title(kind, level),
      img: picture(`${kind}-${level}`),
      statuses: [kind, `${kind}-${level}`],
      description: statusNote(kind),
      showIcon: ALWAYS_SHOW,
      ...(flags && { flags }),
    };
    // What happens next depends on whether they got better or worse (see onPanicAdded, onExhausted and onConditionAdded)
    await actor.createEmbeddedDocuments("ActiveEffect", [effect], { oseLevelBefore: levelOf(actor, kind) });
  }
  if (old.length)
    await actor.deleteEmbeddedDocuments(
      "ActiveEffect",
      old.map((e) => e.id),
    );
};

/** The flags to keep when stacks are added: everything but when it started, so its time begins again. */
const flagsWhenRaised = (effect) => {
  if (!effect?.flags) return undefined;
  const { since: _since, ...own } = effect.flags[game.system.id] ?? {};
  return { ...effect.flags, [game.system.id]: own };
};

/**
 * Set someone's level. 0 removes the status.
 *
 * @param {Actor} actor - Whose level to change
 * @param {string} kind - Such as "fear", "exhaustion" or "bleeding"
 * @param {number} level - The new level
 * @param {object} [flags] - Kept with the effect
 */
export const setLevel = (actor, kind, level, flags) => inTurn(actor, () => replaceLevel(actor, kind, level, flags));

/**
 * Add stacks, up to the most there can be.
 *
 * @param {Actor} actor - Who gets them
 * @param {string} kind - Such as "fear", "exhaustion" or "bleeding"
 * @param {number} [by] - How many
 */
export const raiseLevel = (actor, kind, by = 1) =>
  inTurn(actor, () => {
    const now = levelOf(actor, kind);
    const level = Math.min(now ? now + by : Math.max(by, startLevel(kind)), MOST[kind]);
    if (level > now) return replaceLevel(actor, kind, level, flagsWhenRaised(effectsOf(actor, kind)[0]));
    const own = kind === EXHAUSTION_KIND;
    ui.notifications.info(
      say(own ? `${kind}.most` : "levels.most", { name: actor.name, n: MOST[kind], status: say(nameKey(kind)) }),
    );
  });

/**
 * Give a status once, the way an ability does: 1 more stack. One that starts with several goes back up to that many.
 *
 * @param {Actor} actor - Who gets it
 * @param {string} kind - Such as "fear" or "stunned"
 */
export const giveStatus = (actor, kind) => {
  if (startLevel(kind) === 1) return raiseLevel(actor, kind);
  return inTurn(actor, () => {
    const [old] = effectsOf(actor, kind);
    const flags = old && isPermanent(old) ? { [game.system.id]: { permanent: true } } : undefined;
    return replaceLevel(actor, kind, Math.max(levelOf(actor, kind), startLevel(kind)), flags);
  });
};

/** Take stacks off. */
export const lowerLevel = (actor, kind, by = 1) =>
  inTurn(actor, () => {
    const [effect] = effectsOf(actor, kind);
    // The flags remember when it started, for a status that wears off
    if (effect) return replaceLevel(actor, kind, Math.max(0, statusLevel([effect], kind) - by), { ...effect.flags });
  });

/** Show the level on the icon, and what the clicks do when pointing at it. */
const showLevel = (icon, actor, kind) => {
  const level = levelOf(actor, kind);
  icon.classList.toggle("active", level > 0);
  icon.src = picture(level ? `${kind}-${level}` : kind);
  const text = [`${level ? title(kind, level) : statusName(kind)}.`, statusNote(kind), say("levels.clicks")]
    .filter(Boolean)
    .join(" ");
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

/** Everyone who could have a status: the actors in the list, and tokens that are copies of their own. */
export const everyone = () => [
  ...game.actors,
  ...game.scenes.contents.flatMap((scene) => scene.tokens.filter((t) => !t.actorLink && t.actor).map((t) => t.actor)),
];

/** Fear, Exhaustion and Stunned from before version 0.17.0 didn't show on tokens in Foundry 14. Show them. */
export const showOldStatuses = async () => {
  if (!game.users.activeGM?.isSelf) return;
  for (const actor of everyone()) {
    // Foundry 13 doesn't have showIcon, and shows every status
    const hidden = actor.effects.filter((e) => kindOf(e) && e.showIcon !== undefined && e.showIcon !== ALWAYS_SHOW);
    if (hidden.length)
      await actor.updateEmbeddedDocuments(
        "ActiveEffect",
        hidden.map((e) => ({ _id: e.id, showIcon: ALWAYS_SHOW })),
      );
  }
};
