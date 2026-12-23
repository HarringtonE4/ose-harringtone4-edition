import { describe, expect, it } from "vitest";
import { raceAllowsClass } from "../../classes/warnings";
import { armorWeightSaved, criticalDice, isRangedAttack, loadedSpeed, shieldDefense, slowMarks } from "../rules";

const speeds = (speed: number, from: number, weights: number[]) =>
  weights.map((w) => loadedSpeed(speed, w, slowMarks(speed, from)));

describe("movement and encumbrance", () => {
  it("slows humans from 800 coins", () => {
    expect(slowMarks(40, 800)).toEqual([800, 1000, 1200, 1400]);
    expect(speeds(40, 800, [0, 799, 800, 999, 1000, 1200, 1400, 2000])).toEqual([40, 40, 30, 30, 20, 10, 0, 0]);
  });

  it("slows elves from 400, dwarves from 1200, and halflings like humans", () => {
    expect(speeds(50, 400, [399, 400, 600, 800, 1000, 1200])).toEqual([50, 40, 30, 20, 10, 0]);
    expect(speeds(30, 1200, [1199, 1200, 1400, 1600])).toEqual([30, 20, 10, 0]);
    expect(speeds(30, 800, [799, 800, 1000, 1200])).toEqual([30, 20, 10, 0]);
  });

  it("moves the marks when a character's maximum is changed", () => {
    expect(slowMarks(40, 800, { variant: "detailed", max: 1800 })[0]).toBe(1000);
    expect(slowMarks(40, 800, { variant: "itembased", max: 16 })).toEqual([8, 10, 12, 14]);
  });
});

describe("shields, feats and race-only classes", () => {
  it("gives +1 DEF for a shield and 2 more when raised", () => {
    expect([shieldDefense(false, true), shieldDefense(true, false), shieldDefense(true, true)]).toEqual([0, 1, 3]);
  });

  it("knows which attacks are ranged", () => {
    expect(isRangedAttack("missile", {})).toBe(true);
    expect(isRangedAttack("melee", { missile: true })).toBe(false);
    expect(isRangedAttack("attack", { missile: true })).toBe(true);
    expect(isRangedAttack("attack", { missile: true, melee: true })).toBe(false);
  });

  it("lightens the armor a character specializes in", () => {
    const worn = [
      { category: "plate", weight: 500 },
      { category: "shield", weight: 100 },
    ];
    expect(armorWeightSaved(worn, ["armor-plate"])).toBe(125);
    expect(armorWeightSaved(worn, ["armor-chain"])).toBe(0);
  });

  it("rolls twice as many extra dice with Deadly Critical", () => {
    expect(criticalDice([{ number: 1, faces: 8 }], false)).toBe("1d8");
    expect(criticalDice([{ number: 1, faces: 8 }], true)).toBe("2d8");
  });

  it("keeps race-only classes to their race", () => {
    expect(raceAllowsClass([], null)).toBe(true);
    expect(raceAllowsClass(["Elf"], null)).toBe(false);
    expect(raceAllowsClass(["Elf"], { name: "Human" })).toBe(false);
    expect(raceAllowsClass(["Elf"], { name: "Elf" })).toBe(true);
  });
});
