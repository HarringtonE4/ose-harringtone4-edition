import { describe, expect, it } from "vitest";
import { barPercent, signed, sizeFor, sortSpells, weaponNumbers } from "../sheet-view";

const elf = {
  thac0: { bba: 0, value: 19, mod: { melee: 0, missile: 0 } },
  scores: { str: { mod: 1 }, dex: { mod: 2 } },
  damage: { mod: { melee: 0, missile: 0 } },
};

describe("signed and barPercent", () => {
  it("always shows a sign", () => {
    expect([2, 0, -1, undefined].map((n) => signed(n as number))).toEqual(["+2", "+0", "-1", "+0"]);
  });

  it("stays between 0 and 100", () => {
    expect([barPercent(9450, 16000), barPercent(20, 10), barPercent(5, 0), barPercent(-5, 10)]).toEqual([
      59, 100, 0, 0,
    ]);
  });
});

describe("weaponNumbers", () => {
  it("adds STR to melee attack and damage, but DEX only to missile attacks", () => {
    expect(weaponNumbers(elf, { damage: "1d6", melee: true })).toEqual({ attack: "+1", damage: "1d6 + 1" });
    expect(weaponNumbers(elf, { damage: "1d6", missile: true })).toEqual({ attack: "+2", damage: "1d6" });
  });

  it("shows both ways for a weapon that can be thrown", () => {
    const thrown = { damage: "1d4", melee: true, missile: true, bonus: 1 };
    expect(weaponNumbers(elf, thrown)).toEqual({ attack: "+2 / +3", damage: "1d4 + 2 / 1d4 + 1" });
  });

  it("uses only the attack bonus and weapon bonus for monsters", () => {
    const ogre = { thac0: { bba: 4, value: 15 } };
    expect(weaponNumbers(ogre, { damage: "1d10", bonus: 1 }, { monster: true })).toEqual({
      attack: "+5",
      damage: "1d10 + 1",
    });
    expect(weaponNumbers(ogre, { damage: "1d10" }, { monster: true, ascending: false }).attack).toBe("+4");
    expect(weaponNumbers(ogre, { damage: "1d10", bonus: 1 }, { monster: true, ignoreBonus: true }).damage).toBe("1d10");
  });
});

describe("sizeFor", () => {
  it("shrinks longer text", () => {
    expect(["4d8", "4d8+1", "10d10+5", undefined].map((t) => sizeFor(t as string, 3, 5))).toEqual([
      "",
      "small",
      "tiny",
      "",
    ]);
  });
});

describe("sortSpells", () => {
  it("puts cantrips last", () => {
    const spell = (name: string, lvl: number) => ({ name, system: { lvl } });
    const list = [spell("Light", 0), spell("Mirror Image", 2), spell("Sleep", 1), spell("Magic Missile", 1)];
    expect((sortSpells(list) as { name: string }[]).map((s) => s.name)).toEqual([
      "Magic Missile",
      "Sleep",
      "Mirror Image",
      "Light",
    ]);
  });
});
