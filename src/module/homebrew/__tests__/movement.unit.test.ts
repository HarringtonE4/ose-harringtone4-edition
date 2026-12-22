import { describe, expect, it } from "vitest";
import { encumbranceTier, encumbranceTiers, moveAtTier } from "../rules";

const carrying = (value: number) => ({
  variant: "detailed",
  max: 1600,
  steps: [25, 37.5, 50],
  value,
  encumbered: value > 1600,
  atFirstBreakpoint: value > 400,
  atSecondBreakpoint: value > 600,
  atThirdBreakpoint: value > 800,
});

describe("movement and encumbrance", () => {
  it("takes 10 away per tier, and stops anyone over their maximum", () => {
    expect([0, 1, 2, 3, 4].map((tier) => moveAtTier(40, tier))).toEqual([40, 30, 20, 10, 0]);
    expect([0, 1, 2, 3, 4].map((tier) => moveAtTier(50, tier))).toEqual([50, 40, 30, 20, 0]);
    expect([0, 1, 2, 3, 4].map((tier) => moveAtTier(20, tier))).toEqual([20, 10, 5, 5, 0]);
  });

  it("brings an elf's tiers 50 coins sooner each, adding up", () => {
    expect(encumbranceTiers(carrying(0), 0)).toEqual([400, 600, 800, 1600]);
    expect(encumbranceTiers(carrying(0), 50)).toEqual([350, 500, 650, 1400]);
    expect([350, 351, 501, 651, 1400, 1401].map((n) => encumbranceTier(carrying(n), 50))).toEqual([0, 1, 2, 3, 3, 4]);
    expect([400, 401, 601, 801, 1600, 1601].map((n) => encumbranceTier(carrying(n), 0))).toEqual([0, 1, 2, 3, 3, 4]);
  });
});
