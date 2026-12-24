import { readdirSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ALL_WOUND_CHARTS, woundChartName } from "../rules";
import { findWoundChart } from "../zero-hp";

const setGame = (world: string[], pack: string[]) =>
  vi.stubGlobal("game", {
    system: { id: "ose" },
    tables: { getName: (n: string) => (world.includes(n) ? { name: n, from: "world" } : undefined) },
    packs: new Map([
      [
        "ose.homebrew-wound-charts",
        {
          index: { getName: (n: string) => (pack.includes(n) ? { _id: n } : undefined) },
          getDocument: async (id: string) => ({ name: id, from: "pack" }),
        },
      ],
    ]),
  });

describe("findWoundChart", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses the DM's own table first, then the compendium", async () => {
    setGame(["A"], ["A", "B"]);
    expect(await findWoundChart("A")).toMatchObject({ from: "world" });
    expect(await findWoundChart("B")).toMatchObject({ from: "pack" });
    expect(await findWoundChart("C")).toBeNull();
  });

  it("has a chart in the compendium for every button", () => {
    const files = readdirSync("src/packs/_source/homebrew-wound-charts");
    for (const chart of ALL_WOUND_CHARTS) {
      const start = `${woundChartName(chart).replaceAll(" ", "_")}_`;
      expect(files.some((f) => f.startsWith(start))).toBe(true);
    }
  });
});
