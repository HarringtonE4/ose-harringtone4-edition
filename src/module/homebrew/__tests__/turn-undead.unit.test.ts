import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { turnResult, turnUndeadNote } from "../turn-undead";

describe("turnResult", () => {
  it("compares the undead's Hit Dice with the Cleric's level", () => {
    expect([9, 10].map((roll) => turnResult(3, 3, roll))).toEqual(["no", "turned"]);
    expect([14, 15].map((roll) => turnResult(3, 4, roll))).toEqual(["no", "turned"]);
    expect([19, 20].map((roll) => turnResult(3, 5, roll))).toEqual(["no", "turned"]);
    expect(turnResult(3, 6, 20)).toBe("no");
  });

  it("always turns weaker undead, and destroys the ones 4 or more below", () => {
    expect(turnResult(5, 2, 1)).toBe("turned");
    expect(turnResult(5, 1, 1)).toBe("destroyed");
  });
});

describe("turnUndeadNote", () => {
  afterEach(() => vi.unstubAllGlobals());
  const lang = JSON.parse(readFileSync("src/lang/en.json", "utf8"));
  const note = (level: number, more = {}) => {
    vi.stubGlobal("game", {
      i18n: {
        format: (key: string, data: Record<string, unknown>) =>
          lang[key].replace(/\{(\w+)\}/g, (_: string, k: string) => String(data[k])),
      },
    });
    const classes = [{ system: { key: "cleric", level } }];
    const item = { name: "Turn Undead", type: "ability", system: { roll: "1d20" }, actor: { system: { classes } } };
    return turnUndeadNote({ ...item, ...more } as unknown as Item);
  };

  it("works the numbers out for the Cleric's level", () => {
    expect(note(5)).toContain("1 Hit Dice or less: destroyed");
    expect(note(5)).toContain("Less than 5 Hit Dice: turned");
    expect(note(5)).toContain("10 or higher: also turns 5 Hit Dice");
    expect(note(5)).toContain("20: also turns 7 Hit Dice");
    expect(note(1)).not.toContain("destroyed");
    expect(note(1)).toContain("line of sight");
    expect(note(1)).toContain('data-give-condition="fear"');
  });

  it("leaves other abilities and old copies alone", () => {
    expect(note(5, { name: "Hear Noise" })).toBe("");
    expect(note(5, { system: { roll: "2d6" } })).toBe("");
  });
});
