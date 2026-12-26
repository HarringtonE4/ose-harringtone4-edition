import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { combatButtons, useCombatButton } from "../combat-buttons";
import { monsterIcon, NOBODY, replaceOldIcon, TINTS, tintMonster } from "../monster-icon";

// biome-ignore-start lint/suspicious/noExplicitAny: small stand-ins for Foundry documents
type Any = any;
const warn = vi.fn();
const confirm = vi.fn();

beforeEach(() => {
  vi.stubGlobal("ui", { notifications: { warn } });
  vi.stubGlobal("foundry", { ...foundry, applications: { api: { DialogV2: { confirm } } } });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const ability = (name: string): Any => ({ id: name, type: "ability", name, system: {}, roll: vi.fn() });
const weapon = (system: Any): Any => {
  const item = { id: "w", type: "weapon", name: "W", system: { equipped: true, held: "main", tags: [], ...system } };
  return { ...item, _source: item };
};

describe("the small buttons under Attack", () => {
  it("only show what the character has, once each, and all have a hint", () => {
    const lang = JSON.parse(readFileSync("src/lang/en.json", "utf8"));
    const names = ["Turn Undead", "Intimidating Strike", "Dodge", "Intimidate", "Vicious Swing", "Vicious Swing"];
    const buttons = combatButtons([...names, "Brutish Shove"].map(ability));
    expect(buttons.map((b) => b.name)).toEqual([
      "Vicious Swing",
      "Brutish Shove",
      "Intimidating Strike",
      "Intimidate",
      "Turn Undead",
    ]);
    for (const { hint } of buttons) expect(lang[hint]).toBeTruthy();
    expect(combatButtons([ability("Dodge")])).toEqual([]);
  });

  const press = async (name: string, ...items: Any[]) => {
    const actor = { type: "character", items, targetAttack: vi.fn() };
    const item = { ...ability(name), actor };
    await useCombatButton(item as Any);
    return { item, attack: actor.targetAttack.mock.calls[0] };
  };

  it("use Intimidate and Turn Undead", async () => {
    for (const name of ["Intimidate", "Turn Undead"]) expect((await press(name)).item.roll).toHaveBeenCalled();
  });

  it("make a melee attack with the held weapon and the feat", async () => {
    const axe = weapon({ melee: true, missile: true, damage: "1d8" });
    const [data, type] = (await press("Vicious Swing", axe)).attack as Any;
    expect([data.item.id, data.roll.bothActions, type]).toEqual(["w", "vicious-swing", "melee"]);
  });

  it("explain when the weapon can't do it", async () => {
    expect((await press("Brutish Shove", weapon({ missile: true, damage: "1d6" }))).attack).toBeUndefined();
    expect((await press("Vicious Swing")).attack).toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(2);
    confirm.mockResolvedValue(true);
    expect(((await press("Brutish Shove")).attack as Any)[0].roll).toMatchObject({ unarmed: true });
  });
});

describe("a monster's picture and colour", () => {
  const place = (
    options: Any,
    { type = "monster", src = monsterIcon(), tint = "#ffffff", there = [] as Any[] } = {},
  ) => {
    const token: Any = {
      actor: { type },
      texture: { src },
      _source: { texture: { tint } },
      parent: { tokens: there },
      updateSource: (changes: Any) => {
        token._source.texture.tint = changes["texture.tint"];
      },
    };
    tintMonster(token, {}, options);
    return token;
  };
  const tint = (token: Any) => token._source.texture.tint;

  it("is different for every monster until the colours run out", () => {
    const options = {};
    expect(new Set(TINTS.map(() => tint(place(options)))).size).toBe(TINTS.length);
    expect(TINTS).toContain(tint(place(options)));
    const [first = "", ...rest] = TINTS;
    const there = rest.map((t) => ({ _source: { texture: { tint: t } } }));
    expect(tint(place({}, { there }))).toBe(first);
    // A copy of a token that's already there
    expect(tint(place({}, { there, tint: rest[0] }))).toBe(first);
  });

  it("leaves characters, other pictures and the DM's own colours alone", () => {
    expect(tint(place({}, { type: "character" }))).toBe("#ffffff");
    expect(tint(place({}, { src: "goblin.png" }))).toBe("#ffffff");
    expect(tint(place({}, { tint: "#123456" }))).toBe("#123456");
  });

  it("replaces Foundry's picture on monsters made earlier", () => {
    const old = (type: string): Any => ({ type, img: NOBODY, prototypeToken: { texture: { src: NOBODY } } });
    const monster = old("monster");
    replaceOldIcon(monster);
    expect([monster.img, monster.prototypeToken.texture.src]).toEqual([monsterIcon(), monsterIcon()]);
    const character = old("character");
    replaceOldIcon(character);
    expect(character.img).toBe(NOBODY);
    const own = { type: "monster", img: "goblin.png" };
    replaceOldIcon(own);
    expect(own.img).toBe("goblin.png");
  });
});
// biome-ignore-end lint/suspicious/noExplicitAny: small stand-ins for Foundry documents
