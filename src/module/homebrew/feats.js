/**
 * @file Homebrew: which levels give a feat or a better skill, and the windows for choosing them.
 *
 * - Fighters get a feat at every level.
 * - Clerics and Magic-Users get one at every level that doesn't unlock a new spell tier.
 * - Spellblades get theirs at the same levels as Magic-Users.
 * - Rangers get two, at levels 6 and 11.
 * - Thieves get a better skill (Skill Mastery) at odd levels and a feat at even ones.
 *
 * What's still to choose is worked out by counting: the feats a character's level gives, less the feats they have.
 */
import { buildEffectData } from "../classes/effects";
import { askDeadlyWeapon, chosenIn } from "./deadly-weapon";
import { ACUMEN, hasTalent, SKILL_MASTERY } from "./rules";
import { arcaneTier, currentBook, fromPages, isBookSpell, spellsIn, toPage } from "./spell-access";

/** The levels at which each class gets a feat of the player's choice. */
export const FEAT_LEVELS = {
  fighter: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
  cleric: [2, 4, 6, 8, 10, 11, 12, 13, 14],
  "magic-user": [2, 4, 6, 8, 10, 12, 13, 14],
  spellblade: [2, 4, 6, 8, 10, 12, 13, 14],
  ranger: [6, 11],
  thief: [2, 4, 6, 8, 10, 12, 14],
};

/** The levels at which each class gets Skill Mastery. */
export const SKILL_LEVELS = { thief: [3, 5, 7, 9, 11, 13] };

/** Feats that can be taken more than once. */
const REPEATABLE = ["Opportunity Attack", "Deadly Weapon", "Spell Study", "Mana Training", "Acumen", "Multilingual"];

const scope = () => game.system.id;
const say = (key, data = {}) => game.i18n.format(`OSE.homebrew.feats.${key}`, data);

/** The name without the choice in brackets: "Deadly Weapon (Axe)" is Deadly Weapon. Armor Specialization keeps its brackets. */
const plainName = (name) => (/^armor specialization/i.test(name) ? name : name.replace(/\s*\([^)]*\)\s*$/, ""));

/** Is this a feat? They all say so in their Requirements, such as "Weapon feat". */
export const isFeat = (item) => item.type === "ability" && /\bfeat\b/i.test(item.system.requirements ?? "");

/** Feats a class or race hands out for free, such as a Fighter's Opportunity Attack, don't use up a choice. */
const isChosen = (item) => !item.flags?.[scope()]?.grantedBy;

const dueBy = (classes, table) =>
  classes.reduce((sum, { system }) => sum + (table[system.key] ?? []).filter((l) => l <= system.level).length, 0);

/**
 * How many feats and skills a character still has to choose.
 *
 * @param {{ system: { key: string, level: number } }[]} classes - The character's classes
 * @param {Iterable<Item>} items - Everything the character has
 * @returns {{ feats: number, skills: number }}
 */
export const choicesLeft = (classes, items) => {
  const all = [...items];
  const feats = all.filter((i) => isFeat(i) && isChosen(i)).length;
  const skills = all.filter((i) => hasTalent([i], "skill-mastery")).length;
  return {
    feats: Math.max(0, dueBy(classes, FEAT_LEVELS) - feats),
    skills: Math.max(0, dueBy(classes, SKILL_LEVELS) - skills),
  };
};

/**
 * The feats a character can choose from: not the ones they have, unless those can be taken again.
 * Mana Training and Moving Cast are only for characters who have spells, or whose class gains them later (a Ranger).
 *
 * @param {object[]} feats - Every feat
 * @param {Iterable<Item>} items - Everything the character has
 * @param {boolean} arcane - Can they write in a spell book?
 * @returns {object[]}
 */
export const availableFeats = (feats, items, arcane) => {
  const caster = [...items].some((i) => i.type === "spell" || (i.type === "class" && i.system.maxSpellLevel > 0));
  const owned = new Set([...items].filter((i) => i.type === "ability").map((i) => plainName(i.name)));
  return feats
    .filter((f) => REPEATABLE.includes(f.name) || !owned.has(f.name))
    .filter((f) => arcane || !hasTalent([f], "spell-study"))
    .filter((f) => caster || !(hasTalent([f], "mana-training") || hasTalent([f], "moving-cast")))
    .filter((f) => !hasTalent([f], "acumen") || savesToImprove(items).length > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
};

/** The saves Acumen can still improve, as [save, name]. Each can be improved once. */
export const savesToImprove = (items) => {
  const done = [...items].filter((i) => hasTalent([i], "acumen")).map(chosenIn);
  return ["paralysis", "breath", "spell"]
    .map((save) => [save, game.i18n.localize(`OSE.saves.${save}.long`)])
    .filter(([, name]) => !done.includes(name));
};

/* ---------- Windows for choosing ---------- */

const pick = async (title, ask, options) => {
  const esc = foundry.utils.escapeHTML;
  const list = options.map(([value, label]) => `<option value="${esc(value)}">${esc(label)}</option>`).join("");
  return foundry.applications.api.DialogV2.prompt({
    window: { title },
    content: `<div class="form-group"><label>${esc(ask)}</label><select name="choice">${list}</select></div>`,
    ok: { callback: (_event, button) => button.form.elements.choice.value },
    rejectClose: false,
  });
};

const charactersPack = () => game.packs.get(`${scope()}.homebrew-characters`);

const addFromPack = async (actor, id) => {
  const doc = await charactersPack().getDocument(id);
  return actor.createEmbeddedDocuments("Item", [game.items.fromCompendium(doc)]);
};

const index = async () => [
  ...(await charactersPack().getIndex({ fields: ["system.requirements", "system.feat", "system.description"] })),
];

/** Show every feat the character can take, with what it does, and add the one that's picked. */
const chooseFeat = async (actor) => {
  const feats = availableFeats((await index()).filter(isFeat), actor.items, arcaneTier(actor) > 0);
  const esc = foundry.utils.escapeHTML;
  const rows = feats.map(
    (f, i) => `<label class="feat-choice"><input type="radio" name="choice" value="${f._id}"${i ? "" : " checked"} />
      <img src="${f.img}" alt="" /><div><strong>${esc(f.name)}</strong>${f.system.description}</div></label>`,
  );
  const id = await foundry.applications.api.DialogV2.prompt({
    window: { title: say("chooseTitle", { name: actor.name }) },
    position: { width: 520 },
    content: `<div class="feat-choices">${rows.join("")}</div>`,
    ok: { label: say("take"), callback: (_event, button) => button.form.elements.choice.value },
    rejectClose: false,
  });
  if (id) await addFromPack(actor, id);
};

const addSkillMastery = async (actor) => {
  const mastery = (await index()).find((i) => hasTalent([i], "skill-mastery"));
  if (mastery) await addFromPack(actor, mastery._id);
};

/** Spell Study: pick any arcane spell of an unlocked tier that isn't in the book yet, and write it in at no cost. */
const askSpell = async (feat) => {
  const { actor } = feat;
  const book = currentBook(actor);
  const tier = arcaneTier(actor);
  if (!book || !tier) return ui.notifications.warn(say("noBook"));
  const pack = game.packs.get(`${scope()}.homebrew-spells`);
  const known = new Set(spellsIn(actor.items, book.id).map((s) => s.name));
  const spells = [...(await pack.getIndex({ fields: ["system.lvl", "system.class", "system.cantrip"] }))]
    .filter((s) => /magic-user/i.test(s.system.class) && isBookSpell(s) && s.system.lvl <= tier && !known.has(s.name))
    .sort((a, b) => a.system.lvl - b.system.lvl || a.name.localeCompare(b.name));
  if (!spells.length) return ui.notifications.warn(say("noSpells"));
  const id = await pick(
    feat.name,
    say("askSpell", { book: book.name }),
    spells.map((s) => [s._id, say("spellOption", { spell: s.name, tier: s.system.lvl })]),
  );
  if (!id) return;
  const spell = await pack.getDocument(id);
  await actor.createEmbeddedDocuments("Item", fromPages([toPage(spell)], book.id));
  await feat.update({ name: `${feat.name} (${spell.name})` });
};

/** The class skills a character could still improve, as [table column, name]. Each can be improved once. */
export const skillsToImprove = (actor) => {
  const done = [...actor.items].filter((i) => hasTalent([i], "skill-mastery")).map((i) => chosenIn(i));
  const columns = actor.system.classes
    .flatMap((c) => c.system.tables ?? [])
    .filter((t) => t.key === "skills")
    .flatMap((t) => t.columns);
  return [...new Map(columns.map((c) => [c.key, c.name]))].filter(([, name]) => !done.includes(name));
};

/** Skill Mastery: pick a skill, and an effect on this ability makes it need less on the die. */
const askSkill = async (mastery) => {
  const skills = skillsToImprove(mastery.actor);
  if (!skills.length) return ui.notifications.warn(say("noSkills"));
  const key = await pick(mastery.name, say("askSkill"), skills);
  if (!key) return;
  const name = `${mastery.name} (${skills.find(([k]) => k === key)[1]})`;
  const change = { key: `system.tables.skills.${key}.current`, type: "add", value: -SKILL_MASTERY };
  await mastery.createEmbeddedDocuments("ActiveEffect", [
    buildEffectData(name, [change], game.release.generation, { transfer: true }),
  ]);
  await mastery.update({ name });
};

/** Acumen: pick a save, and an effect on this feat adds to it. */
const askSave = async (feat) => {
  const saves = savesToImprove(feat.actor.items);
  if (!saves.length) return ui.notifications.warn(say("noSaves"));
  const save = await pick(feat.name, say("askSave"), saves);
  if (!save) return;
  const name = `${feat.name} (${saves.find(([key]) => key === save)[1]})`;
  const change = { key: `system.saveBonus.${save}`, type: "add", value: ACUMEN };
  await feat.createEmbeddedDocuments("ActiveEffect", [
    buildEffectData(name, [change], game.release.generation, { transfer: true }),
  ]);
  await feat.update({ name });
};

/** The languages of an alignment can't be learned. */
const ALIGNMENTS = ["Lawful", "Neutral", "Chaotic"];

/** Multilingual: pick a language the character doesn't know, and add it to their list. */
const askLanguage = async (feat) => {
  const { actor } = feat;
  const known = [...(actor.system.languages?.value ?? []), ...ALIGNMENTS];
  const languages = CONFIG.OSE.languages.filter((l) => !known.includes(l));
  if (!languages.length) return ui.notifications.warn(say("noLanguages"));
  const language = await pick(
    feat.name,
    say("askLanguage"),
    languages.map((l) => [l, l]),
  );
  if (!language) return;
  await actor.addLanguages([language]);
  await feat.update({ name: `${feat.name} (${language})` });
};

const QUESTIONS = {
  "deadly-weapon": askDeadlyWeapon,
  "spell-study": askSpell,
  "skill-mastery": askSkill,
  acumen: askSave,
  multilingual: askLanguage,
};

/** The question a feat still needs answered, if any: which weapon, spell, skill, save or language it's for. */
const questionFor = (item) => {
  if (item.type !== "ability" || chosenIn(item)) return undefined;
  return Object.entries(QUESTIONS).find(([talent]) => hasTalent([item], talent))?.[1];
};

/** Ask as soon as a character gets the feat. (Foundry hook "createItem") */
export const onFeatAdded = async (item, _options, userId) => {
  if (userId !== game.user.id || item.actor?.type !== "character") return;
  await questionFor(item)?.(item);
};

/** The buttons at the top of the Abilities tab: feats and skills to choose, and feats whose question was closed. */
export const choiceButtons = (actor) => {
  const { feats, skills } = choicesLeft(actor.system.classes, actor.items);
  return [
    ...(feats ? [{ kind: "feat", label: say("feat", { n: feats }) }] : []),
    ...(skills ? [{ kind: "skill", label: say("skill", { n: skills }) }] : []),
    ...[...actor.items].filter(questionFor).map((i) => ({ kind: i.id, label: say("finish", { feat: i.name }) })),
  ];
};

/** Do what one of those buttons says. */
export const makeChoice = async (actor, kind) => {
  if (kind === "feat") return chooseFeat(actor);
  if (kind === "skill") return addSkillMastery(actor);
  const item = actor.items.get(kind);
  return item && questionFor(item)?.(item);
};

/** After gaining a level, go straight to choosing what it gives. */
export const offerChoices = async (actor, cls) => {
  const { key, level } = cls.system;
  const left = choicesLeft(actor.system.classes, actor.items);
  if (left.skills && SKILL_LEVELS[key]?.includes(level)) await addSkillMastery(actor);
  if (left.feats && FEAT_LEVELS[key]?.includes(level)) await chooseFeat(actor);
};
