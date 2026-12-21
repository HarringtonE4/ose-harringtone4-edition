import { describe, expect, it } from "vitest";
import {
  armorReduces,
  attackOutcome,
  grazeDamage,
  manaFromSlots,
  reduceDamage,
  restHealing,
  spellManaCost,
  woundChartsFor,
} from "../rules";

describe("attackOutcome", () => {
  it("follows 1-6 miss, 7-12 graze, 13-19 hit, 20+ crit", () => {
    expect([1, 6, 7, 12, 13, 19, 20, 25].map(attackOutcome)).toEqual([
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

describe("grazeDamage", () => {
  it("halves rounding down, minimum 1", () => {
    expect([1, 2, 7, 8].map(grazeDamage)).toEqual([1, 1, 3, 4]);
  });
});

describe("reduceDamage", () => {
  it("takes armor DR off physical damage", () => {
    expect(reduceDamage({ amount: 7, damageType: "slashing", dr: 3 })).toEqual({ final: 4, blocked: 3 });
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

describe("manaFromSlots", () => {
  it("adds up the level of every slot", () => {
    expect(manaFromSlots({ 0: { max: 4 }, 1: { max: 2 }, 2: { max: 1 } })).toBe(4);
    expect(manaFromSlots({ 1: { max: 4 }, 2: { max: 3 }, 3: { max: 2 } })).toBe(16);
    expect(manaFromSlots(undefined as never)).toBe(0);
  });
});

describe("spellManaCost", () => {
  it("costs the spell level, cantrips are free", () => {
    expect([0, 1, 3, null].map(spellManaCost)).toEqual([0, 1, 3, 0]);
  });
});

describe("restHealing", () => {
  it("heals the CON modifier, at least 1", () => {
    expect([-2, 0, 1, 3].map(restHealing)).toEqual([1, 1, 1, 3]);
  });
});
