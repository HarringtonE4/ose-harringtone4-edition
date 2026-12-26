/**
 * @file Homebrew: which spells a character can cast, and where they come from.
 *
 * - Clerics know every spell their deity grants, up to the tier they've unlocked. The game adds and removes these.
 * - Arcane spells live in a spell book. On a character, each one is an item marked with the book it's written in,
 *   and the book keeps a copy of its pages, so the spells go wherever the book goes.
 * - Both unlock a new tier at every odd level. Classes with a spell table go by the table instead.
 * - Cantrips come with the class, so they aren't in any book.
 */
import { DEITIES, deityGrants, deityOf } from "./deities";
import { findFocus, isFocus, magicKinds } from "./focus";
import { findGold } from "./gold";

/** What it costs to write a spell into a spell book, for each tier. A tier 3 spell costs three times this. */
export const TRANSCRIBE = { gold: 100, days: 1 };

/** How a class gets its spells: from its table (""), all of them from a deity, or from a spell book. */
export const SPELL_ACCESS = { deity: "deity", book: "book" };

const ARCANE = /magic-user|spellblade|illusionist|arcane/i;

const scope = () => game.system.id;
const flag = (item, key) => item.flags?.[scope()]?.[key];

/** The id of the spell book a spell is written in, if any. */
export const bookOf = (spell) => flag(spell, "book") || "";

/** Every spell book a character has. */
export const spellBooks = (items) => [...(items ?? [])].filter((i) => isFocus(i, "arcane"));

/**
 * The highest tier unlocked at a level: a new one at every odd level.
 *
 * @param {number} level
 * @param {number} [max] - The highest tier the class ever gets
 * @returns {number}
 */
export const unlockedTier = (level, max = 6) => Math.min(max, Math.max(0, Math.ceil((Number(level) || 0) / 2)));

/** The level that unlocks a tier. */
export const levelForTier = (tier) => 2 * tier - 1;

/**
 * The highest tier a class can cast right now.
 *
 * @param {{ system: object }} cls - The class item
 * @returns {number}
 */
export const classTier = ({ system }) => {
  if (system.spellAccess) return unlockedTier(system.level, system.maxSpellLevel);
  const row = system.levels?.[Math.min(system.level, system.levels.length) - 1];
  return Math.max(
    0,
    ...Object.entries(row?.spellSlots ?? {})
      .filter(([, n]) => n > 0)
      .map(([tier]) => Number(tier)),
  );
};

/** Is this a spell that belongs in a spell book? */
export const isBookSpell = (spell) =>
  spell.type === "spell" && !spell.system.cantrip && (!spell.system.class || ARCANE.test(spell.system.class));

/** The highest arcane tier a character can write and cast. */
export const arcaneTier = (actor) =>
  Math.max(
    0,
    ...(actor.system.classes ?? [])
      .filter((c) => c.system.spellAccess !== SPELL_ACCESS.deity && ARCANE.test(`${c.name} ${c.system.spellList}`))
      .map(classTier),
  );

const readsArcane = (actor) => magicKinds(actor.items).includes("arcane");

/**
 * Why a character can't cast a spell that's written in a book, not counting mana.
 *
 * @param {Item} spell
 * @returns {{ key: string, data: object } | null} - Nothing if they can
 */
export const spellLock = (spell) => {
  const { actor } = spell;
  const id = bookOf(spell);
  if (actor?.type !== "character" || !id) return null;
  const say = (key, data = {}) => ({ key: `OSE.homebrew.spellbook.${key}`, data: { spell: spell.name, ...data } });
  if (!readsArcane(actor)) return say("cantRead");
  if (spell.system.lvl > arcaneTier(actor))
    return say("tierLocked", { tier: spell.system.lvl, level: levelForTier(spell.system.lvl) });
  const book = actor.items.get(id);
  return book?.system.equipped ? null : say("notHeld", { book: book?.name ?? "" });
};

/**
 * Warn the player if they can't cast a spell yet.
 *
 * @param {Item} spell
 * @returns {boolean} - Is it locked?
 */
export const stopWhenLocked = (spell) => {
  const lock = spellLock(spell);
  if (lock) ui.notifications.warn(game.i18n.format(lock.key, lock.data));
  return !!lock;
};

/* ---------- The pages of a spell book ---------- */

/** A copy of a spell that can be written in any book. */
export const toPage = (spell) => {
  const page = foundry.utils.deepClone(spell.toObject ? spell.toObject() : spell);
  for (const key of ["_id", "_key", "_stats", "folder", "sort", "ownership"]) delete page[key];
  page.flags = { ...page.flags };
  delete page.flags[scope()];
  return page;
};

/** Spells ready to be added to a character, written in one of their books. */
export const fromPages = (pages, bookId) =>
  pages.map((page) => {
    const spell = foundry.utils.deepClone(page);
    spell.flags = { ...spell.flags, [scope()]: { book: bookId } };
    return spell;
  });

/** The spells written in a character's book, lowest tier first. */
export const spellsIn = (items, bookId) =>
  [...items]
    .filter((i) => i.type === "spell" && bookOf(i) === bookId)
    .sort((a, b) => a.system.lvl - b.system.lvl || a.name.localeCompare(b.name));

/** Book data with its pages up to date, for giving the book to someone else. */
export const bookData = (book) => {
  const data = book.toObject();
  data.system.equipped = false;
  if (book.actor?.type === "character") data.system.pages = spellsIn(book.actor.items, book.id).map(toPage);
  return data;
};

/** Changes that make every book's copy of its pages match the character's spells. */
export const pageUpdates = (items) =>
  spellBooks(items)
    .map((book) => ({ _id: book.id, "system.pages": spellsIn(items, book.id).map(toPage), old: book.system.pages }))
    .filter((u) => JSON.stringify(u["system.pages"]) !== JSON.stringify(u.old ?? []))
    .map(({ old: _old, ...update }) => update);

/* ---------- Spells from a deity ---------- */

const isDeityClass = (c) => c.system.spellAccess === SPELL_ACCESS.deity;

/**
 * What to add and remove so a character has exactly the spells their deity grants.
 *
 * @param {{ classes: object[], deity: string, items: object[], spells: object[] }} params - `spells` is the compendium
 * @returns {{ add: object[], remove: string[] }}
 */
export const deityChanges = ({ classes, deity, items, spells }) => {
  const cls = classes.find(isDeityClass);
  const tier = cls ? classTier(cls) : 0;
  // The class hands out its own free copies of these
  const cantrips = new Set((cls?.system.abilities ?? []).map((a) => a.uuid.split(".").at(-1)));
  const owned = items.filter((i) => i.type === "spell" && !ARCANE.test(i.system.class ?? ""));
  const granted = spells.filter((s) => s.system.lvl <= tier && !cantrips.has(s._id) && deityGrants(deity, s));
  const names = new Set(granted.map((s) => s.name));
  const has = new Set(owned.filter((i) => !flag(i, "deity") || names.has(i.name)).map((i) => i.name));
  return {
    add: granted.filter((s) => !has.has(s.name)),
    remove: owned.filter((i) => flag(i, "deity") && !names.has(i.name)).map((i) => i.id),
  };
};

const syncDeity = async (actor) => {
  const flagged = actor.items.some((i) => i.type === "spell" && flag(i, "deity"));
  if (!flagged && !actor.system.classes.some(isDeityClass)) return;
  const pack = game.packs.get(`${scope()}.homebrew-spells`);
  if (!pack) return;
  const index = await pack.getIndex({ fields: ["system.lvl", "system.class"] });
  const deity = deityOf(actor.system);
  const { add, remove } = deityChanges({
    classes: actor.system.classes,
    deity,
    items: [...actor.items],
    spells: [...index],
  });
  if (remove.length) await actor.deleteEmbeddedDocuments("Item", remove);
  if (!add.length) return;
  const docs = await Promise.all(add.map(({ _id }) => pack.getDocument(_id)));
  await actor.createEmbeddedDocuments(
    "Item",
    docs.map((doc) => foundry.utils.mergeObject(game.items.fromCompendium(doc), { flags: { [scope()]: { deity } } })),
  );
  ui.notifications.info(
    game.i18n.format("OSE.homebrew.deity.granted", { deity: DEITIES[deity].name, n: add.length, name: actor.name }),
  );
};

/* ---------- Keeping it all up to date ---------- */

const waiting = new Map();
const running = new Map();

/** Changes often come in bunches, so wait a moment and then do each kind of update once, one at a time. */
const later = (actor, kind, work) => {
  const key = `${actor.uuid}.${kind}`;
  clearTimeout(waiting.get(key));
  waiting.set(
    key,
    setTimeout(() => {
      waiting.delete(key);
      const next = (running.get(key) ?? Promise.resolve())
        .then(() => work(actor))
        .catch((error) => console.error("Homebrew spells", error));
      running.set(key, next);
    }, 100),
  );
};

const syncPages = async (actor) => {
  const updates = pageUpdates(actor.items);
  if (updates.length) await actor.updateEmbeddedDocuments("Item", updates);
};

const mine = (item, userId) => userId === game.user.id && item.actor?.type === "character";

/** A book added to a character brings its spells with it. (Foundry hook "createItem") */
export const onCreateItem = async (item, _options, userId) => {
  if (!mine(item, userId)) return;
  if (item.type === "class") return later(item.actor, "deity", syncDeity);
  if (item.type === "spell" && bookOf(item)) return later(item.actor, "pages", syncPages);
  if (isFocus(item, "arcane") && item.system.pages?.length && !spellsIn(item.actor.items, item.id).length)
    await item.actor.createEmbeddedDocuments("Item", fromPages(item.system.pages, item.id));
};

/** Foundry hook "updateItem". */
export const onUpdateItem = (item, changed, _options, userId) => {
  if (!mine(item, userId)) return;
  if (item.type === "spell") return later(item.actor, "pages", syncPages);
  if (item.type !== "class" || changed.system?.level === undefined) return;
  later(item.actor, "deity", syncDeity);
  const { level, spellAccess, maxSpellLevel } = item.system;
  const tier = unlockedTier(level, maxSpellLevel);
  if (spellAccess === SPELL_ACCESS.book && levelForTier(tier) === level)
    ui.notifications.info(game.i18n.format("OSE.homebrew.spellbook.newTier", { name: item.actor.name, tier }));
};

/** Losing a book loses the spells in it. (Foundry hook "deleteItem") */
export const onDeleteItem = async (item, _options, userId) => {
  if (!mine(item, userId)) return;
  if (item.type === "class") return later(item.actor, "deity", syncDeity);
  if (item.type === "spell") return later(item.actor, "pages", syncPages);
  const lost = isFocus(item, "arcane") ? spellsIn(item.actor.items, item.id).map((s) => s.id) : [];
  if (lost.length) await item.actor.deleteEmbeddedDocuments("Item", lost);
};

/** Choosing another deity changes the spells. (Foundry hook "updateActor") */
export const onUpdateActor = (actor, changed, _options, userId) => {
  if (userId !== game.user.id || actor.type !== "character") return;
  if (changed.system?.details?.deity !== undefined) later(actor, "deity", syncDeity);
};

/** After an update, Clerics gain and lose spells to match the current lists. (Foundry hook "ready") */
export const syncAllDeities = () => {
  if (!game.user.isActiveGM) return;
  for (const actor of game.actors) if (actor.type === "character") later(actor, "deity", syncDeity);
};

/* ---------- Transcribing ---------- */

/** What it costs to write a spell into a book. */
export const transcribeCost = (tier) => ({ gold: TRANSCRIBE.gold * tier, days: TRANSCRIBE.days * tier });

/** Spells that go straight in a book when they're added by hand: the book being held, or else any. */
export const currentBook = (actor) => (readsArcane(actor) ? findFocus(actor.items, "arcane") : undefined);

/**
 * Write a spell into a spell book, asking whether to pay for it.
 *
 * @param {Actor} actor - The character
 * @param {object} data - The spell
 * @param {Item} [target] - The book. Left out, it's the one they're holding, or else any they have
 */
export const transcribe = async (actor, data, target) => {
  const book = target ?? currentBook(actor);
  const tier = Number(data.system.lvl) || 0;
  const warn = (key, more = {}) =>
    ui.notifications.warn(
      game.i18n.format(`OSE.homebrew.spellbook.${key}`, { spell: data.name, tier, book: book?.name ?? "", ...more }),
    );
  if (!book) return warn("noBook");
  if (tier > arcaneTier(actor)) return warn("cantWrite", { level: levelForTier(tier) });
  if (spellsIn(actor.items, book.id).some((s) => s.name === data.name)) return warn("already");

  const { gold, days } = transcribeCost(tier);
  const first = !actor.items.some((i) => bookOf(i));
  const coins = findGold(actor.items);
  const purse = coins?.system.quantity.value ?? 0;
  const esc = foundry.utils.escapeHTML;
  const names = { spell: esc(data.name), book: esc(book.name), gold, days, purse };
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n.localize("OSE.homebrew.spellbook.title") },
    position: { width: 440 },
    content: `<p>${game.i18n.format("OSE.homebrew.spellbook.ask", names)}</p>
      <p>${game.i18n.format(`OSE.homebrew.spellbook.${first ? "first" : "purse"}`, names)}</p>`,
    buttons: [
      { action: "pay", label: game.i18n.format("OSE.homebrew.spellbook.pay", { gold }), default: !first },
      { action: "free", label: game.i18n.localize("OSE.homebrew.spellbook.free"), default: first },
      { action: "cancel", label: game.i18n.localize("OSE.Cancel") },
    ],
    rejectClose: false,
  });
  if (choice !== "pay" && choice !== "free") return;
  if (choice === "pay") {
    if (purse < gold) return warn("tooPoor", { gold, purse });
    await coins.update({ "system.quantity.value": purse - gold });
  }
  const created = await actor.createEmbeddedDocuments("Item", fromPages([toPage(data)], book.id));
  if (choice === "pay")
    await ChatMessage.create({
      content: game.i18n.format("OSE.homebrew.spellbook.done", { ...names, name: esc(actor.name) }),
      speaker: ChatMessage.getSpeaker({ actor }),
    });
  return created;
};

/**
 * Handle a spell or spell book dropped on a character.
 *
 * @param {Actor} actor
 * @param {Item} item - What was dropped
 * @param {Item | undefined} target - What it was dropped on
 * @returns {Promise<unknown> | null} - Nothing if it isn't something for this file
 */
export const dropOnCharacter = (actor, item, target) => {
  if (actor.type !== "character") return null;
  const owned = actor.items.get(item.id);
  const book = target && isFocus(target, "arcane") ? target : undefined;
  if (item.type === "spell" && isBookSpell(item)) {
    if (owned) {
      if (!book || bookOf(owned) === book.id) return null;
      // A spell that isn't in any book yet, such as on an older character
      if (!bookOf(owned)) return owned.update({ [`flags.${scope()}.book`]: book.id });
    }
    return readsArcane(actor) ? transcribe(actor, item.toObject(), book) : null;
  }
  if (!owned && isFocus(item, "arcane")) return actor.createEmbeddedDocuments("Item", [bookData(item)]);
  return null;
};

/** Mark arcane spells added in bulk or by hand as written in the character's book, at no cost. */
export const intoBook = (actor, data) => {
  const book = actor.type === "character" ? currentBook(actor) : undefined;
  if (book && isBookSpell(data)) foundry.utils.setProperty(data, `flags.${scope()}.book`, book.id);
  return data;
};

/** What the Spells tab shows about books and the deity. */
export const spellTabView = (actor) => ({
  books: readsArcane(actor)
    ? spellBooks(actor.items).map((item) => {
        const n = spellsIn(actor.items, item.id).length;
        return {
          item,
          held: !!item.system.equipped,
          status: game.i18n.format(`OSE.homebrew.spellbook.${n === 1 ? "oneSpell" : "spells"}`, { n }),
          button: `OSE.homebrew.ready.arcane${item.system.equipped ? "Off" : "On"}`,
        };
      })
    : [],
  deity: (actor.system.classes ?? []).some(isDeityClass)
    ? {
        value: deityOf(actor.system),
        options: Object.fromEntries(Object.entries(DEITIES).map(([k, d]) => [k, `${d.name} (${d.alignment})`])),
      }
    : null,
  locks: Object.fromEntries(
    [...actor.items].flatMap((i) => {
      const lock = i.type === "spell" ? spellLock(i) : null;
      return lock ? [[i.id, game.i18n.format(lock.key, lock.data)]] : [];
    }),
  ),
});
