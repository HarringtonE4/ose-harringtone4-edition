import { afterEach, describe, expect, it, vi } from "vitest";
import { addFocus, focusKinds, magicKinds, missingFocus } from "../focus";
import { holdUpdates, offhandGearUpdates } from "../hands";

type Thing = { id: string; name: string; type: string; system: Record<string, unknown> };
const thing = (name: string, type = "item", system: object = {}): Thing => ({
  id: name,
  name,
  type,
  system: { ...system },
});
const arcane = thing("Arcane Magic", "ability");
const divine = thing("Divine Magic", "ability", { feat: "divine-magic" });
const book = (equipped = true) => thing("Spell Book", "item", { equipped });
const symbol = (equipped = true) => thing("Gold Holy Symbol", "item", { equipped });
const uses = (item: Thing, items: Thing[], type = "character") =>
  missingFocus({ ...item, actor: { type, items } } as unknown as Item);
const spell = (cls = "") => thing("Sleep", "spell", { class: cls });

describe("spell books and holy symbols", () => {
  it("arcane casters need their spell book in hand", () => {
    expect(uses(spell(), [arcane])).toBe("arcane");
    expect(uses(spell(), [arcane, book(false)])).toBe("arcane");
    expect(uses(spell(), [arcane, book()])).toBe("");
  });

  it("divine casters need a holy symbol, for spells and for holy abilities", () => {
    expect(uses(spell(), [divine, book()])).toBe("divine");
    expect(uses(spell(), [divine, symbol()])).toBe("");
    expect(uses(thing("Smite Unholy", "ability"), [divine, symbol(false)])).toBe("divine");
    expect(uses(thing("Turn Undead", "ability"), [divine, symbol()])).toBe("");
    expect(uses(thing("Tracking", "ability"), [divine])).toBe("");
  });

  it("a Paladin's holy abilities need the symbol, without Divine Magic", () => {
    const paladin = [thing("Smite Unholy", "ability"), thing("Sense Unholy", "ability")];
    expect(magicKinds(paladin as unknown as Item[])).toEqual([]);
    expect(focusKinds(paladin as unknown as Item[])).toEqual(["divine"]);
    expect(focusKinds([arcane] as unknown as Item[])).toEqual(["arcane"]);
    expect(uses(paladin[1], paladin)).toBe("divine");
    expect(uses(paladin[1], [...paladin, symbol()])).toBe("");
  });

  it("goes by the spell's class when someone has both kinds of magic", () => {
    const both = [arcane, divine, symbol()];
    expect(magicKinds(both as unknown as Item[])).toEqual(["arcane", "divine"]);
    expect(uses(spell("Magic-User"), both)).toBe("arcane");
    expect(uses(spell("Cleric"), both)).toBe("");
    expect(uses(spell(), both)).toBe("");
  });

  it("leaves monsters and other casters alone", () => {
    expect(uses(spell(), [arcane], "monster")).toBe("");
    expect(uses(spell("Druid"), [thing("Nature Magic", "ability")])).toBe("");
  });

  it("the spell book takes up the off hand", () => {
    const weapon = (id: string, held: string, tag = "Off-hand") =>
      thing(id, "weapon", { equipped: true, held, tags: [{ value: tag }] });
    const axe = weapon("axe", "main");
    expect(offhandGearUpdates([axe, weapon("dagger", "off"), book(false)], "Spell Book").map((u) => u._id)).toEqual([
      "Spell Book",
      "dagger",
    ]);
    const maul = weapon("maul", "", "Two-handed");
    maul.system.equipped = false;
    expect(holdUpdates([book(), maul], "maul", "two").map((u) => u._id)).toEqual(["maul", "Spell Book"]);
  });
});

describe("addFocus", () => {
  afterEach(() => vi.unstubAllGlobals());
  const add = async (ability: string, items: Thing[] = []) => {
    vi.stubGlobal("fromUuid", async (uuid: string) => (uuid === "x" ? { name: ability } : null));
    vi.stubGlobal("game", { system: { id: "ose-dev" } });
    const createEmbeddedDocuments = vi.fn();
    const cls = { system: { abilities: [{ uuid: "x" }] } };
    await addFocus({ items, createEmbeddedDocuments } as unknown as Actor, cls as unknown as Item);
    return createEmbeddedDocuments.mock.calls[0]?.[1][0];
  };

  it("gives arcane classes a spell book and divine classes a holy symbol, but only one", async () => {
    expect(await add("Arcane Magic")).toMatchObject({ name: "Spell Book", system: { weight: 30 } });
    expect(await add("Arcane Magic", [book(false)])).toBeUndefined();
    expect(await add("Divine Magic")).toMatchObject({ name: "Holy Symbol", system: { weight: 5 } });
    expect(await add("Divine Magic", [symbol(false)])).toBeUndefined();
    expect(await add("Smite Unholy")).toMatchObject({ name: "Holy Symbol" });
    expect(await add("Nature Magic")).toBeUndefined();
  });
});
