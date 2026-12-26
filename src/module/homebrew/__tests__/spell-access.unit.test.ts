import { readdirSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEITIES } from "../deities";
import * as access from "../spell-access";

// biome-ignore-start lint/suspicious/noExplicitAny: small stand-ins for Foundry documents
type Any = any;

const SPELLS = "src/packs/_source/homebrew-spells";
const field = (text: string, name: string) =>
  new RegExp(`^ *${name}: (.*)$`, "m").exec(text)?.[1]?.replace(/^'(.*)'$/, "$1") ?? "";
const compendium = readdirSync(SPELLS)
  .filter((f) => !f.startsWith("_"))
  .map((f) => readFileSync(`${SPELLS}/${f}`, "utf8"))
  .map((t) => ({
    _id: field(t, "_id"),
    name: field(t, "name"),
    type: "spell",
    system: { lvl: Number(field(t, "lvl")), class: field(t, "class"), cantrip: field(t, "cantrip") === "true" },
  }));
const classFile = (name: string) => readFileSync(`src/packs/_source/homebrew-characters/${name}.yml`, "utf8");

let nextId = 1;

/** A character that calls the same hooks Foundry does. */
class FakeActor {
  type: string;
  name = "Mira";
  uuid = `Actor.${Math.random()}`;
  items: Any;
  system: Any;

  constructor(type = "character") {
    this.type = type;
    const list: Any[] = [];
    this.items = Object.assign(list, { get: (id: string) => list.find((i) => i.id === id) });
    const self = this;
    this.system = {
      details: {},
      get classes() {
        return self.items.filter((i: Any) => i.type === "class");
      },
    };
  }

  async createEmbeddedDocuments(_kind: string, data: Any[]) {
    const made = data.map((d) => {
      const item: Any = { flags: {}, ...structuredClone(d), id: `i${nextId++}`, actor: this };
      item._id = item.id;
      item.toObject = () => {
        const { actor: _a, toObject: _t, update: _u, id: _i, ...rest } = item;
        return structuredClone(rest);
      };
      item.update = (change: Any) => this.updateEmbeddedDocuments("Item", [{ _id: item.id, ...change }]);
      this.items.push(item);
      return item;
    });
    for (const item of made) await access.onCreateItem(item, {}, "me");
    return made;
  }

  async updateEmbeddedDocuments(_kind: string, updates: Any[]) {
    for (const { _id, ...change } of updates) {
      const item = this.items.get(_id);
      const changed: Any = {};
      for (const [path, value] of Object.entries(change)) {
        for (const root of [item, changed]) {
          const keys = path.split(".");
          const last = keys.pop() as string;
          let at = root;
          for (const k of keys) at = at[k] ??= {};
          at[last] = value;
        }
      }
      access.onUpdateItem(item, changed, {}, "me");
    }
  }

  async deleteEmbeddedDocuments(_kind: string, ids: string[]) {
    for (const id of ids) {
      const at = this.items.findIndex((i: Any) => i.id === id);
      if (at < 0) continue;
      const [item] = this.items.splice(at, 1);
      await access.onDeleteItem(item, {}, "me");
    }
  }
}

const warn = vi.fn();
const wait = vi.fn();
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("ui", { notifications: { warn, info: vi.fn() } });
  vi.stubGlobal("ChatMessage", { create: vi.fn(), getSpeaker: vi.fn() });
  const pack = {
    getIndex: async () => compendium,
    getDocument: async (id: string) => compendium.find((s) => s._id === id),
  };
  vi.stubGlobal("game", {
    ...(globalThis as Any).game,
    system: { id: "ose" },
    user: { id: "me" },
    packs: { get: () => pack },
    items: { fromCompendium: (doc: Any) => structuredClone(doc) },
  });
  Object.assign((globalThis as Any).foundry, {
    utils: {
      deepClone: structuredClone,
      escapeHTML: (s: string) => s,
      mergeObject: (a: Any, b: Any) => ({ ...a, ...b }),
      setProperty: (o: Any, path: string, v: unknown) => {
        const [a, b, c] = path.split(".") as [string, string, string];
        o[a] ??= {};
        o[a][b] ??= {};
        o[a][b][c] = v;
      },
    },
    applications: { api: { DialogV2: { wait } } },
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
const settle = () => vi.advanceTimersByTimeAsync(1000);

const spell = (name: string) =>
  structuredClone(compendium.find((s) => s.name === name && s.system.class === "Magic-User")) as Any;
const cls = (name: string, spellAccess: string, level = 1, more = {}) => ({
  name,
  type: "class",
  system: { spellAccess, level, maxSpellLevel: 6, spellList: "", levels: [], abilities: [], ...more },
});
const arcane = { name: "Arcane Magic", type: "ability", system: { feat: "arcane-magic" } };
const book = (name = "Spell Book", equipped = true) => ({
  name,
  type: "item",
  system: { equipped, pages: [], quantity: { value: 1 } },
});
const gold = (value: number) => ({ name: "Gold Coins", type: "item", system: { treasure: true, quantity: { value } } });
const wizard = async (level = 1, money = 1000) => {
  const actor = new FakeActor();
  await actor.createEmbeddedDocuments("Item", [cls("Magic-User", "book", level), arcane, book(), gold(money)]);
  await settle();
  const get = (name: string) => actor.items.find((i: Any) => i.name === name);
  return { actor: actor as Any, get };
};
const drop = (actor: Any, item: Any, target?: Any) =>
  access.dropOnCharacter(actor, { id: "elsewhere", toObject: () => structuredClone(item), ...item }, target);

describe("tiers", () => {
  it("unlocks a tier at every odd level", () => {
    expect([1, 2, 3, 4, 5, 7, 9, 11, 14].map((l) => access.unlockedTier(l))).toEqual([1, 1, 2, 2, 3, 4, 5, 6, 6]);
    expect(access.unlockedTier(11, 5)).toBe(5);
    expect([1, 2, 3, 6].map(access.levelForTier)).toEqual([1, 3, 5, 11]);
  });

  it("classes with a table still go by it", () => {
    const levels = [{ spellSlots: { 1: 1 } }, { spellSlots: { 1: 2 } }, { spellSlots: { 1: 2, 2: 1 } }];
    expect([1, 2, 3].map((level) => access.classTier(cls("Spellblade", "", level, { levels }) as Any))).toEqual([
      1, 1, 2,
    ]);
  });

  it("the class files say where their spells come from", () => {
    expect(field(classFile("cleric"), "spellAccess")).toBe("deity");
    expect(field(classFile("magic-user"), "spellAccess")).toBe("book");
    expect(field(classFile("spellblade"), "spellAccess")).toBe("book");
    expect(classFile("cleric") + classFile("magic-user")).not.toMatch(/spellSlots:\n/);
  });
});

describe("Saint Ygg", () => {
  it("only names spells that exist", () => {
    for (const { without, extra, spellList } of Object.values(DEITIES)) {
      const list = compendium.filter((s) => s.system.class === spellList).map((s) => s.name);
      for (const name of without) expect(list).toContain(name);
      for (const name of extra) expect(compendium.map((s) => s.name)).toContain(name);
    }
  });

  const abilities = [...classFile("cleric").matchAll(/uuid: (\S+)/g)].map(([, uuid]) => ({ uuid }));
  it("takes away spells that are no longer on the list when the world opens", async () => {
    const actor = new FakeActor() as Any;
    await actor.createEmbeddedDocuments("Item", [cls("Cleric", "deity", 3, { abilities, maxSpellLevel: 5 })]);
    await settle();
    const old = (name: string, flags = {}) => ({ name, type: "spell", system: { lvl: 2, class: "Cleric" }, flags });
    await actor.createEmbeddedDocuments("Item", [old("Snake Charm", { ose: { deity: "saintYgg" } }), old("My Own")]);
    (game as Any).user.isActiveGM = true;
    (game as Any).actors = [actor];
    access.syncAllDeities();
    await settle();
    const names = actor.items.map((i: Any) => i.name);
    expect(names).not.toContain("Snake Charm");
    expect(names).toEqual(expect.arrayContaining(["My Own", "Bless", "Cure Light Wounds"]));
  });

  it("gives a Cleric each tier as it unlocks, and takes it back", async () => {
    const actor = new FakeActor();
    const [cleric] = await actor.createEmbeddedDocuments("Item", [
      cls("Cleric", "deity", 1, { abilities, maxSpellLevel: 5 }),
    ]);
    await settle();
    const names = () => actor.items.filter((i: Any) => i.type === "spell").map((i: Any) => i.name);
    // 7 tier 1 spells, of which 3 are the free cantrips the class hands out
    expect(names()).toHaveLength(4);
    expect(names()).toContain("Cure Light Wounds");
    expect(names()).not.toContain("Cause Light Wounds");
    await cleric.update({ "system.level": 2 });
    await settle();
    expect(names()).toHaveLength(4);
    await cleric.update({ "system.level": 14 });
    await settle();
    expect(names()).toHaveLength(21);
    expect(new Set(names()).size).toBe(21);
    await cleric.update({ "system.level": 1 });
    await settle();
    expect(names()).toHaveLength(4);
    await actor.deleteEmbeddedDocuments("Item", [cleric.id]);
    await settle();
    expect(names()).toHaveLength(0);
  });
});

describe("spell books", () => {
  it("transcribing costs gold for each tier, and the spell lands in the book", async () => {
    const { actor, get } = await wizard(3);
    wait.mockResolvedValue("pay");
    await drop(actor, spell("Mirror Image"));
    await settle();
    expect(get("Gold Coins").system.quantity.value).toBe(800);
    expect(access.bookOf(get("Mirror Image"))).toBe(get("Spell Book").id);
    expect(get("Spell Book").system.pages.map((p: Any) => p.name)).toEqual(["Mirror Image"]);
    expect(access.spellLock(get("Mirror Image"))).toBeNull();
  });

  it("can be free, or cancelled, and needs enough gold", async () => {
    const { actor, get } = await wizard(1, 50);
    wait.mockResolvedValueOnce("cancel");
    await drop(actor, spell("Sleep"));
    expect(get("Sleep")).toBeUndefined();
    wait.mockResolvedValueOnce("pay");
    await drop(actor, spell("Sleep"));
    expect(get("Sleep")).toBeUndefined();
    wait.mockResolvedValueOnce("free");
    await drop(actor, spell("Sleep"));
    expect(get("Sleep")).toBeDefined();
    expect(get("Gold Coins").system.quantity.value).toBe(50);
    await drop(actor, spell("Sleep"));
    expect(actor.items.filter((i: Any) => i.name === "Sleep")).toHaveLength(1);
  });

  it("won't write a tier that isn't unlocked", async () => {
    const { actor, get } = await wizard(2);
    await drop(actor, spell("Fire Ball"));
    expect(wait).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledOnce();
    expect(get("Fire Ball")).toBeUndefined();
  });

  it("takes its spells to whoever gets it, and loses them with it", async () => {
    const { actor, get } = await wizard(5);
    wait.mockResolvedValue("free");
    await drop(actor, spell("Fire Ball"));
    await drop(actor, spell("Sleep"));
    await settle();
    const other = await wizard(1);
    const old = get("Spell Book");
    old.name = "Rival's Spell Book";
    await access.dropOnCharacter(other.actor, old, undefined);
    await settle();
    const theirs = other.get("Rival's Spell Book");
    expect(theirs.system.equipped).toBe(false);
    expect(access.spellsIn(other.actor.items, theirs.id).map((s: Any) => s.name)).toEqual(["Sleep", "Fire Ball"]);
    // Not held yet, and then only the unlocked tier works
    expect(access.spellLock(other.get("Sleep"))?.key).toMatch(/notHeld$/);
    await theirs.update({ "system.equipped": true });
    expect(access.spellLock(other.get("Sleep"))).toBeNull();
    expect(access.spellLock(other.get("Fire Ball"))).toMatchObject({ data: { level: 5 } });
    await other.actor.deleteEmbeddedDocuments("Item", [theirs.id]);
    await settle();
    expect(other.get("Sleep")).toBeUndefined();
    expect(other.get("Spell Book")).toBeDefined();
  });

  it("removing a spell removes the page", async () => {
    const { actor, get } = await wizard();
    wait.mockResolvedValue("free");
    await drop(actor, spell("Sleep"));
    await drop(actor, spell("Shield"));
    await settle();
    await actor.deleteEmbeddedDocuments("Item", [get("Sleep").id]);
    await settle();
    expect(get("Spell Book").system.pages.map((p: Any) => p.name)).toEqual(["Shield"]);
  });

  it("only arcane casters can read one, and other spells and characters are left alone", async () => {
    const fighter = new FakeActor() as Any;
    await fighter.createEmbeddedDocuments("Item", [
      { ...book(), system: { ...book().system, pages: [spell("Sleep")] } },
    ]);
    await settle();
    expect(access.spellLock(fighter.items.find((i: Any) => i.name === "Sleep"))?.key).toMatch(/cantRead$/);
    const { actor } = await wizard();
    const druid = compendium.find((s) => s.system.class === "Druid");
    expect(drop(actor, druid)).toBeNull();
    expect(drop(new FakeActor("monster"), spell("Sleep"))).toBeNull();
  });

  it("an older character's loose spell can be put in the book for free", async () => {
    const { actor, get } = await wizard();
    await actor.createEmbeddedDocuments("Item", [spell("Sleep")]);
    expect(access.spellLock(get("Sleep"))).toBeNull();
    await access.dropOnCharacter(actor, get("Sleep"), get("Spell Book"));
    await settle();
    expect(wait).not.toHaveBeenCalled();
    expect(get("Spell Book").system.pages).toHaveLength(1);
  });
});
// biome-ignore-end lint/suspicious/noExplicitAny: small stand-ins for Foundry documents
