import { describe, expect, it } from "vitest";
import OseDataModelCharacterEncumbranceDetailed from "../../actor/data-model-classes/data-model-character-encumbrance-detailed";
import OseDataModelCharacterMove from "../../actor/data-model-classes/data-model-character-move";
import {
  actorLevel,
  armorReduces,
  assassinationEffect,
  attackOutcome,
  baseRateFromEncounter,
  baseRateFromMove,
  CHARACTER_MOVE,
  characterMaxHp,
  characterMaxMana,
  DEATH_SAVE_TARGET,
  deathSaveOutcome,
  encounterRate,
  grazeDamage,
  hasTalent,
  monsterHitDiceCount,
  reduceDamage,
  restRecovery,
  saveModifier,
  spellManaCost,
  woundChartsFor,
} from "../rules";

describe("attackOutcome", () => {
  it("follows 2-6 miss, 7-12 graze, 13-19 hit, 20+ crit", () => {
    expect([2, 6, 7, 12, 13, 19, 20, 25].map((n) => attackOutcome(n))).toEqual([
      "miss",
      "miss",
      "graze",
      "graze",
      "hit",
      "hit",
      "crit",
      "crit",
    ]);
  });
});

describe("critical misses and Back-Stab", () => {
  it("is a critical miss on a natural 1 or a total of 1 or less", () => {
    expect(attackOutcome(9, 1)).toBe("critMiss");
    expect(attackOutcome(14, 20)).toBe("crit");
    expect(attackOutcome(20, 11)).toBe("crit");
    expect(attackOutcome(1, 3)).toBe("critMiss");
    expect(attackOutcome(-2, 2)).toBe("critMiss");
    expect(attackOutcome(2, 2)).toBe("miss");
  });

  it("finds the Back-Stab ability by its setting or its name", () => {
    expect(hasTalent([{ type: "ability", name: "Sneaky", system: { feat: "back-stab" } }], "back-stab")).toBe(true);
    expect(hasTalent([{ type: "ability", name: "Back-Stab", system: {} }], "back-stab")).toBe(true);
    expect(hasTalent([{ type: "ability", name: "Poison", system: {} }], "back-stab")).toBe(false);
    expect(hasTalent([], "back-stab")).toBe(false);
  });
});

describe("grazeDamage", () => {
  it("halves rounding down, minimum 1", () => {
    expect([1, 2, 7, 8].map(grazeDamage)).toEqual([1, 1, 3, 4]);
  });
});

describe("reduceDamage", () => {
  it("takes armor DR off physical damage", () => {
    expect(reduceDamage({ amount: 7, damageType: "slashing", dr: 3 })).toEqual({ final: 4, blocked: 3, added: 0 });
  });

  it("treats damage with no type as physical", () => {
    expect(reduceDamage({ amount: 5, dr: 2 }).final).toBe(3);
  });

  it("never goes below 0", () => {
    expect(reduceDamage({ amount: 2, damageType: "piercing", dr: 3 }).final).toBe(0);
  });

  it("lets magical damage through armor", () => {
    expect(reduceDamage({ amount: 6, damageType: "magic", dr: 3, critDr: 3 }).final).toBe(6);
  });

  it("takes helmet Critical DR off only the extra critical dice", () => {
    // 5 normal + 4 extra critical, plate (DR 3) and plate helmet (Crit DR 3): (5 + 1) - 3 = 3
    expect(reduceDamage({ amount: 9, critExtra: 4, damageType: "bludgeoning", dr: 3, critDr: 3 }).final).toBe(3);
    // Critical DR can't remove more than the extra dice rolled
    expect(reduceDamage({ amount: 9, critExtra: 1, damageType: "bludgeoning", dr: 0, critDr: 3 }).final).toBe(8);
  });
});

describe("armorReduces", () => {
  it("is true for physical and unknown damage, false for magical", () => {
    expect(["slashing", "slashingPiercing", "", "magic", "holy", "necrotic"].map(armorReduces)).toEqual([
      true,
      true,
      true,
      false,
      false,
      false,
    ]);
  });
});

describe("woundChartsFor", () => {
  it("maps damage types to wound charts", () => {
    expect(woundChartsFor("magic")).toEqual(["Corruption"]);
    expect(woundChartsFor("holy")).toEqual(["Madness"]);
    expect(woundChartsFor("necrotic")).toEqual(["Disease"]);
    expect(woundChartsFor("slashingPiercing")).toEqual(["Slashing", "Piercing"]);
    expect(woundChartsFor("")).toHaveLength(6);
  });
});

describe("characterMaxMana", () => {
  it("is level + INT modifier + any bonus, never below 0", () => {
    expect(characterMaxMana(3, 1)).toBe(4);
    expect(characterMaxMana(3, 1, 2)).toBe(6);
    expect(characterMaxMana(1, -2)).toBe(0);
    expect(characterMaxMana(undefined as never, undefined as never)).toBe(0);
  });
});

describe("spellManaCost", () => {
  it("costs the spell level, cantrips are free", () => {
    expect([0, 1, 3, null].map((lvl) => spellManaCost({ lvl }))).toEqual([0, 1, 3, 0]);
    expect(spellManaCost({ lvl: 1, cantrip: true })).toBe(0);
  });
});

describe("restRecovery", () => {
  it("gives 1 per level, plus the modifier when they ate and drank", () => {
    expect(restRecovery(3, 2, false)).toBe(3);
    expect(restRecovery(3, 2, true)).toBe(5);
  });

  it("never gets worse from eating, and always gives at least 1", () => {
    expect(restRecovery(3, -2, true)).toBe(3);
    expect(restRecovery(0, 0, false)).toBe(1);
  });
});

describe("characterMaxHp", () => {
  it("is CON score plus CON modifier, at least 1", () => {
    expect(characterMaxHp({ value: 16, mod: 2 })).toBe(18);
    expect(characterMaxHp({ value: 5, mod: -2 })).toBe(3);
    expect(characterMaxHp({ value: 10, mod: 0 })).toBe(10);
    expect(characterMaxHp({ value: 0, mod: -3 })).toBe(1);
  });
});

describe("saves", () => {
  const scores = {
    str: { mod: 1 },
    con: { mod: 2 },
    dex: { mod: -1 },
    wis: { mod: 0 },
    int: { mod: 3 },
    cha: { mod: -2 },
  };
  it("adds STR+CON to Fort, DEX+WIS to Reflex, INT+CHA to Will, nothing to Death", () => {
    expect(saveModifier(scores, "paralysis")).toBe(3);
    expect(saveModifier(scores, "breath")).toBe(-1);
    expect(saveModifier(scores, "spell")).toBe(1);
    expect(saveModifier(scores, "death")).toBe(0);
  });
  it("needs 10 or higher on Death", () => {
    expect(DEATH_SAVE_TARGET).toBe(10);
  });
});

describe("monsterHitDiceCount", () => {
  it("turns the HD field into a number of hit dice", () => {
    expect(["3d8", "3d8+1", "1d8 - 1", "4+1", "2", "", undefined].map((h) => monsterHitDiceCount(h as never))).toEqual([
      "3",
      "3+1",
      "1-1",
      "4+1",
      "2",
      "",
      "",
    ]);
  });
});

describe("the Movement box", () => {
  it("shows a third of the base rate", () => {
    expect([120, 90, 60, 100, 0].map(encounterRate)).toEqual([40, 30, 20, 33, 0]);
  });

  it("turns a typed number back into the base rate, and leaves an unchanged one alone", () => {
    expect(baseRateFromEncounter(30, 120)).toBe(90);
    expect(baseRateFromEncounter(33, 100)).toBe(100);
  });
});

describe("character movement", () => {
  const moveWith = (weight: number, speed = CHARACTER_MOVE) => {
    const items = [{ type: "armor", system: { weight } }] as never[];
    const load = new OseDataModelCharacterEncumbranceDetailed(1600, items);
    return encounterRate(new OseDataModelCharacterMove(load, true, baseRateFromMove(speed)).base);
  };

  it("starts at 40 and drops as the load gets heavier", () => {
    expect([0, 400, 401, 601, 801, 1601].map((w) => moveWith(w))).toEqual([40, 40, 30, 20, 10, 0]);
  });

  it("slows down from a changed base speed too", () => {
    expect([moveWith(0, 50), moveWith(601, 50)]).toEqual([50, 25]);
  });
});

describe("deathSaveOutcome", () => {
  it("knocks a character out on a success, and wakes them on a natural 20", () => {
    expect([
      deathSaveOutcome(20, 20),
      deathSaveOutcome(19, 21),
      deathSaveOutcome(10, 10),
      deathSaveOutcome(9, 9),
    ]).toEqual(["awake", "unconscious", "unconscious", "failed"]);
  });
});

describe("assassination", () => {
  const character = (level: number) => ({ type: "character", system: { details: { level } } }) as unknown as Actor;
  const monster = (hd: string) => ({ type: "monster", system: { hp: { hd } } }) as unknown as Actor;

  it("compares levels and Hit Dice", () => {
    expect([character(3), monster("4d8+1"), monster("2"), undefined].map((a) => actorLevel(a as Actor))).toEqual([
      3, 4, 2, 0,
    ]);
  });

  it("calls for a save up to your level, and doubles the damage above it", () => {
    expect(assassinationEffect(character(4), monster("4d8+1"))).toBe("save");
    expect(assassinationEffect(character(4), monster("5d8"))).toBe("double");
    expect(assassinationEffect(character(4), character(5))).toBe("double");
    expect(assassinationEffect(character(4), undefined)).toBe("unknown");
  });
});
