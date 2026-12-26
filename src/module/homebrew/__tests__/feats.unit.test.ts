import { existsSync, readdirSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  availableFeats,
  choiceButtons,
  choicesLeft,
  FEAT_LEVELS,
  makeChoice,
  onFeatAdded,
  SKILL_LEVELS,
} from "../feats";
import { characterMaxHp, countTalent, LOYALTY_TARGET, PHYSICAL_TRAINING } from "../rules";
import { unlockedTier } from "../spell-access";

// biome-ignore-start lint/suspicious/noExplicitAny: small stand-ins for Foundry documents
type Any = any;

const read = (folder: string) =>
  readdirSync(`src/packs/_source/${folder}`)
    .filter((f) => !f.startsWith("_"))
    .map((f) => readFileSync(`src/packs/_source/${folder}/${f}`, "utf8"))
    .map((t) => {
      const get = (name: string) => new RegExp(`^ *${name}: (.*)$`, "m").exec(t)?.[1]?.replace(/^'(.*)'$/, "$1") ?? "";
      return {
        _id: get("_id"),
        name: get("name"),
        type: get("type"),
        img: get("img"),
        system: {
          feat: get("feat"),
          requirements: get("requirements"),
          description: get("description"),
          lvl: Number(get("lvl")),
          class: get("class"),
          cantrip: get("cantrip") === "true",
        },
      };
    }) as Any[];
const characters = read("homebrew-characters");
const spells = read("homebrew-spells");
const feats = characters.filter((i) => i.type === "ability" && /feat$/.test(i.system.requirements));

const cls = (key: string, level: number, more = {}) => ({
  id: key,
  name: key === "magic-user" ? "Magic-User" : key,
  type: "class",
  system: { key, level, tables: [], ...more },
});
const feat = (name: string, flags = {}) => ({ ...structuredClone(feats.find((f) => f.name === name)), flags });

const prompt = vi.fn();
const warn = vi.fn();
beforeEach(() => {
  const pack = (docs: Any[]) => ({
    getIndex: async () => docs,
    getDocument: async (id: string) => docs.find((d) => d._id === id),
  });
  vi.stubGlobal("ui", { notifications: { warn } });
  vi.stubGlobal("game", {
    ...(globalThis as Any).game,
    system: { id: "ose" },
    release: { generation: 14 },
    user: { id: "me" },
    i18n: { format: (key: string, data: Any) => `${key} ${JSON.stringify(data)}`, localize: (key: string) => key },
    packs: { get: (id: string) => pack(id.endsWith("spells") ? spells : characters) },
    items: { fromCompendium: (doc: Any) => structuredClone(doc) },
  });
  Object.assign((globalThis as Any).foundry, {
    utils: { deepClone: structuredClone, escapeHTML: (s: string) => s },
    applications: { api: { DialogV2: { prompt } } },
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

/** A character that asks a feat's question when it's added, like Foundry does. */
const character = async (...items: Any[]) => {
  const list: Any[] = [];
  const actor: Any = {
    type: "character",
    name: "Mira",
    items: Object.assign(list, { get: (id: string) => list.find((i) => i.id === id) }),
    system: {
      get classes() {
        return list.filter((i) => i.type === "class");
      },
    },
    createEmbeddedDocuments: async (_kind: string, data: Any[]) => {
      for (const d of data) {
        const item: Any = { flags: {}, id: `i${list.length}`, ...structuredClone(d), actor, effects: [] };
        item.update = async (change: Any) => Object.assign(item, change);
        item.createEmbeddedDocuments = async (_k: string, effects: Any[]) => item.effects.push(...effects);
        list.push(item);
        await onFeatAdded(item, {}, "me");
      }
    },
  };
  await actor.createEmbeddedDocuments("Item", items);
  return actor;
};
const idOf = (list: Any[], name: string) => list.find((i) => i.name === name)._id;

describe("which levels give feats", () => {
  it("casters get one at every level without a new tier", () => {
    const quiet = (max: number) =>
      Array.from({ length: 14 }, (_, i) => i + 1).filter((l) => unlockedTier(l, max) === unlockedTier(l - 1, max));
    expect(FEAT_LEVELS.cleric).toEqual(quiet(5));
    expect(FEAT_LEVELS["magic-user"]).toEqual(quiet(6));
    expect(FEAT_LEVELS.spellblade).toEqual(FEAT_LEVELS["magic-user"]);
  });

  it("Fighters get one every level, and Thieves take turns between skills and feats", () => {
    expect(choicesLeft([cls("fighter", 14)], []).feats).toBe(14);
    expect(choicesLeft([cls("thief", 1)], [])).toEqual({ feats: 0, skills: 0 });
    expect(choicesLeft([cls("thief", 5)], [])).toEqual({ feats: 2, skills: 2 });
    expect([...FEAT_LEVELS.thief, ...SKILL_LEVELS.thief].sort((a, b) => a - b)).toEqual(
      Array.from({ length: 13 }, (_, i) => i + 2),
    );
  });

  it("counts the feats a character has, but not the free Opportunity Attack", () => {
    const free = feat("Opportunity Attack", { ose: { grantedBy: { type: "class", key: "fighter" } } });
    expect(choicesLeft([cls("fighter", 3)], [free, feat("Dual Wield")] as Any).feats).toBe(2);
    expect(choicesLeft([cls("fighter", 1)], [feat("Dual Wield"), feat("Keen Weapon")] as Any).feats).toBe(0);
    expect(choicesLeft([cls("ranger", 5)], []).feats).toBe(0);
    expect(choicesLeft([cls("ranger", 11)], []).feats).toBe(2);
    expect(choicesLeft([cls("paladin", 14)], []).feats).toBe(0);
  });
});

describe("choosing a feat", () => {
  it("offers feats the character doesn't have, or can take again", () => {
    const names = (items: Any[], arcane: boolean) => availableFeats(feats, items, arcane).map((f: Any) => f.name);
    expect(names([], true)).toHaveLength(29);
    const owned = [
      feat("Dual Wield"),
      { ...feat("Deadly Weapon"), name: "Deadly Weapon (Axe)" },
      feat("Armor Specialization (Plate)"),
    ];
    const left = names(owned, false);
    expect(left).toEqual(expect.arrayContaining(["Deadly Weapon", "Armor Specialization (Chain)"]));
    for (const gone of ["Dual Wield", "Armor Specialization (Plate)", "Spell Study"]) expect(left).not.toContain(gone);
  });

  it("adds the one that's picked", async () => {
    const actor = await character(cls("fighter", 1));
    prompt.mockResolvedValueOnce(idOf(feats, "Physical Training"));
    await makeChoice(actor, "feat");
    expect(actor.items.at(-1).name).toBe("Physical Training");
    expect(choiceButtons(actor)).toEqual([]);
  });

  it("has a picture for every feat, and no id used twice", () => {
    for (const { img } of feats) expect(existsSync(img.replace("systems/ose-harringtone4/", ""))).toBe(true);
    expect(new Set(characters.map((i) => i._id)).size).toBe(characters.length);
  });
});

describe("Physical Training", () => {
  it("adds 2 to maximum HP", () => {
    expect(characterMaxHp({ value: 16, mod: 2 }, PHYSICAL_TRAINING)).toBe(20);
    expect(characterMaxHp({ value: 16, mod: 2 })).toBe(18);
  });
});

describe("Mana Training", () => {
  it("is offered to anyone with spells, again and again, and counts each time", () => {
    const taken = [feat("Mana Training"), feat("Mana Training")] as Any[];
    const names = (items: Any[]) => availableFeats(feats, items, false).map((f: Any) => f.name);
    expect(names([])).not.toContain("Mana Training");
    expect(names([spells[0], ...taken])).toContain("Mana Training");
    expect(names([cls("ranger", 6, { maxSpellLevel: 3 })])).toContain("Mana Training");
    expect(names([cls("fighter", 6)])).not.toContain("Mana Training");
    expect(countTalent(taken, "mana-training")).toBe(2);
  });
});

describe("Spell Study", () => {
  const book = { name: "Spell Book", type: "item", system: { equipped: true, pages: [] } };
  const arcane = { name: "Arcane Magic", type: "ability", system: { feat: "arcane-magic" } };
  const wizard = (level: number) => character(cls("magic-user", level, { spellAccess: "book" }), arcane, book);

  it("writes a spell of an unlocked tier in the book at no cost", async () => {
    const actor = await wizard(2);
    const sleep = idOf(spells, "Sleep");
    prompt.mockResolvedValueOnce(sleep);
    await actor.createEmbeddedDocuments("Item", [feat("Spell Study")]);
    const { content } = prompt.mock.calls[0]?.[0] as Any;
    expect(content).toContain(sleep);
    expect(content).not.toContain(idOf(spells, "Fire Ball"));
    const written = actor.items.find((i: Any) => i.name === "Sleep");
    expect(written.flags.ose.book).toBe(actor.items.find((i: Any) => i.name === "Spell Book").id);
    expect(actor.items.some((i: Any) => i.name === "Spell Study (Sleep)")).toBe(true);
  });

  it("can be finished later if the window was closed", async () => {
    const actor = await wizard(2);
    await actor.createEmbeddedDocuments("Item", [feat("Spell Study")]);
    const [button] = choiceButtons(actor);
    prompt.mockResolvedValueOnce(idOf(spells, "Sleep"));
    await makeChoice(actor, button?.kind as string);
    expect(choiceButtons(actor)).toEqual([]);
  });

  it("warns someone without a spell book", async () => {
    await character(cls("fighter", 1), feat("Spell Study"));
    expect(warn).toHaveBeenCalled();
  });
});

describe("Acumen", () => {
  it("adds 2 to a save, and is offered until every save has it", async () => {
    const actor = await character(cls("fighter", 5));
    for (const save of ["spell", "breath", "paralysis"]) {
      expect(availableFeats(feats, actor.items, false).map((f: Any) => f.name)).toContain("Acumen");
      prompt.mockResolvedValueOnce(save);
      await actor.createEmbeddedDocuments("Item", [feat("Acumen")]);
      expect(actor.items.at(-1).effects[0].system.changes).toEqual([
        { key: `system.saveBonus.${save}`, type: "add", value: 2 },
      ]);
    }
    expect((prompt.mock.calls[1]?.[0] as Any).content).not.toContain('value="spell"');
    expect(availableFeats(feats, actor.items, false).map((f: Any) => f.name)).not.toContain("Acumen");
  });
});

describe("Multilingual", () => {
  it("teaches a language the character doesn't know", async () => {
    const actor = await character(cls("fighter", 1));
    actor.system.languages = { value: ["Common"] };
    actor.addLanguages = vi.fn();
    prompt.mockResolvedValueOnce("Elvish");
    await actor.createEmbeddedDocuments("Item", [feat("Multilingual")]);
    const { content } = prompt.mock.calls[0]?.[0] as Any;
    for (const no of ["Common", "Lawful"]) expect(content).not.toContain(`value="${no}"`);
    expect(actor.addLanguages).toHaveBeenCalledWith(["Elvish"]);
    expect(actor.items.at(-1).name).toBe("Multilingual (Elvish)");
  });
});

describe("Moving Cast", () => {
  it("is only offered to someone with spells", () => {
    const names = (items: Any[]) => availableFeats(feats, items, false).map((f: Any) => f.name);
    expect(names([spells[0]])).toContain("Moving Cast");
    expect(names([])).not.toContain("Moving Cast");
  });
});

describe("Skill Mastery", () => {
  const columns = [
    { key: "hs", name: "Hide in shadows" },
    { key: "ms", name: "Move silently" },
  ];
  it("makes one skill need 2 less, once", async () => {
    const actor = await character(cls("thief", 5, { tables: [{ key: "skills", columns, rows: [] }] }));
    prompt.mockResolvedValue("hs");
    await makeChoice(actor, "skill");
    const mastery = actor.items.at(-1);
    expect(mastery.name).toBe("Skill Mastery (Hide in shadows)");
    expect(mastery.effects[0]).toMatchObject({
      transfer: true,
      system: { changes: [{ key: "system.tables.skills.hs.current", type: "add", value: -2 }] },
    });
    prompt.mockResolvedValue("ms");
    await makeChoice(actor, "skill");
    expect((prompt.mock.calls[1]?.[0] as Any).content).not.toContain("Hide in shadows");
    expect(choicesLeft(actor.system.classes, actor.items).skills).toBe(0);
  });
});

describe("loyalty", () => {
  it("rolls high with the same chances as the rulebook", () => {
    const rolls = [1, 2, 3, 4, 5, 6].flatMap((a) => [1, 2, 3, 4, 5, 6].map((b) => a + b));
    for (let morale = 2; morale <= 12; morale++)
      expect(rolls.filter((r) => r + morale >= LOYALTY_TARGET)).toHaveLength(rolls.filter((r) => r <= morale).length);
  });
});
// biome-ignore-end lint/suspicious/noExplicitAny: small stand-ins for Foundry documents
