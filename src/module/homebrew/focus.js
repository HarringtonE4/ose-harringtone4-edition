/**
 * @file Homebrew: what a character needs before they can use magic.
 *
 * - Arcane casters read their spells from a spell book, held in the off hand.
 * - Clerics and Paladins need a holy symbol equipped, for divine spells and for holy abilities. It's worn, so it doesn't use a hand.
 *
 * Any item with "Spell Book" or "Holy Symbol" in its name counts, so "Gold Holy Symbol" works too.
 * Monsters don't need either.
 */

/** The item each kind of class starts with, and where in the Homebrew Items compendium it's copied from. */
const STARTER = {
  arcane: { id: "Cg4L43NcnXqsu28K", name: "Spell Book", weight: 30 },
  divine: { id: "RJEtf5uUFk9KCX8J", name: "Holy Symbol", weight: 5 },
};

const FOCUS = { arcane: /\bspell ?book\b/i, divine: /\bholy symbol\b/i };

/** The abilities that make someone a caster: their setting, and their name for copies made before the setting existed. */
const MAGIC = { arcane: ["arcane-magic", /^arcane magic\b/i], divine: ["divine-magic", /^divine magic\b/i] };

/** Abilities that only work with a holy symbol. */
const HOLY_ABILITIES = /^(turn undead|smite unholy|sense unholy|lay on hands|disease immunity)\b/i;

/** Which class's spells a spell belongs to, for characters with both kinds of magic. */
const SPELL_CLASSES = { arcane: /magic-user|spellblade|illusionist|arcane/i, divine: /cleric|paladin|divine/i };

/**
 * Is this item a spell book ("arcane") or a holy symbol ("divine")?
 *
 * @param {Item} item
 * @param {"arcane" | "divine"} kind
 * @returns {boolean}
 */
export const isFocus = (item, kind) => item.type === "item" && FOCUS[kind].test(item.name ?? "");

/** A character's spell book or holy symbol: the equipped one, or else any they have. */
export const findFocus = (items, kind) => {
  const all = [...(items ?? [])].filter((i) => isFocus(i, kind));
  return all.find((i) => i.system.equipped) ?? all[0];
};

/**
 * The kinds of magic a character uses.
 *
 * @param {Iterable<Item>} items - Everything the character has
 * @returns {("arcane" | "divine")[]}
 */
export const magicKinds = (items) =>
  Object.entries(MAGIC)
    .filter(([, [feat, name]]) =>
      [...(items ?? [])].some((i) => i.type === "ability" && (i.system?.feat === feat || name.test(i.name ?? ""))),
    )
    .map(([kind]) => /** @type {"arcane" | "divine"} */ (kind));

/**
 * The things a character needs for their magic: a spell book ("arcane"), a holy symbol ("divine"), or both.
 * A Paladin has no magic, but their holy abilities need the symbol.
 *
 * @param {Iterable<Item>} items - Everything the character has
 * @returns {("arcane" | "divine")[]}
 */
export const focusKinds = (items) => {
  const kinds = magicKinds(items);
  const holy = [...(items ?? [])].some((i) => i.type === "ability" && HOLY_ABILITIES.test(i.name ?? ""));
  return holy && !kinds.includes("divine") ? [...kinds, "divine"] : kinds;
};

/**
 * What's missing before a character can cast a spell or use an ability.
 *
 * @param {Item} item - The spell or ability
 * @returns {"" | "arcane" | "divine"} - Empty if nothing is missing
 */
export const missingFocus = (item) => {
  const { actor } = item;
  if (actor?.type !== "character") return "";
  const ready = (kind) => !!findFocus(actor.items, kind)?.system.equipped;
  if (item.type === "ability") return HOLY_ABILITIES.test(item.name ?? "") && !ready("divine") ? "divine" : "";
  const kinds = magicKinds(actor.items);
  // With both kinds of magic, go by the spell's class. If it doesn't say, either one will do.
  const own = kinds.length > 1 ? kinds.filter((kind) => SPELL_CLASSES[kind].test(item.system.class ?? "")) : kinds;
  const needed = own.length ? own : kinds;
  return needed.length && !needed.some(ready) ? needed[0] : "";
};

/**
 * Warn the player if something is missing.
 *
 * @param {Item} item - The spell or ability
 * @returns {boolean} - Is something missing?
 */
export const stopWithoutFocus = (item) => {
  const missing = missingFocus(item);
  if (missing) ui.notifications.warn(game.i18n.format(`OSE.homebrew.focus.${missing}Needed`, { item: item.name }));
  return !!missing;
};

/**
 * Arcane classes come with a spell book, and Clerics and Paladins with a holy symbol. They aren't equipped yet.
 *
 * @param {Actor} actor - The character
 * @param {Item} cls - The class that was just added
 */
export const addFocus = async (actor, cls) => {
  const names = await Promise.all(
    (cls.system.abilities ?? []).map(async ({ uuid }) => (await fromUuid(uuid).catch(() => null))?.name ?? ""),
  );
  const needed = focusKinds(names.map((name) => ({ type: "ability", name })));
  for (const [kind, { id, name, weight }] of Object.entries(STARTER)) {
    if (findFocus(actor.items, kind) || !needed.includes(kind)) continue;
    const source = await fromUuid(`Compendium.${game.system.id}.homebrew-gear.Item.${id}`).catch(() => null);
    const item = source?.toObject() ?? { name, type: "item", system: { weight } };
    delete item._id;
    delete item.folder;
    await actor.createEmbeddedDocuments("Item", [item]);
  }
};
