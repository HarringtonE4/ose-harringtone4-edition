import { describe, expect, it } from "vitest";
import { ARCHETYPES, archetypeOptions, archetypeScores } from "../archetypes";

describe("monster archetypes", () => {
  it("fills in all six scores, using 10 for the ones not listed", () => {
    expect(archetypeScores("soldier")).toEqual({
      str: { value: 15 },
      int: { value: 8 },
      wis: { value: 10 },
      dex: { value: 8 },
      con: { value: 15 },
      cha: { value: 10 },
    });
    expect(archetypeScores("")).toBeNull();
  });

  it("lists every archetype in the menu", () => {
    expect(Object.keys(archetypeOptions())).toEqual(Object.keys(ARCHETYPES));
    expect(archetypeOptions().caster).toBe("Caster (INT 16, CHA 14, CON 8, STR 8)");
  });
});
