import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DAMAGE_TYPES } from "../rules";

const SOURCE = "src/packs/_source";
const files = (pack: string) =>
  readdirSync(`${SOURCE}/${pack}`)
    .filter((f) => !f.startsWith("_"))
    .map((f) => readFileSync(`${SOURCE}/${pack}/${f}`, "utf8"));
const field = (text: string, name: string) =>
  new RegExp(`^ *${name}: (.*)$`, "m").exec(text)?.[1]?.replace(/^'(.*)'$/, "$1") ?? "";
const spells = files("homebrew-spells");

describe("the spells compendium", () => {
  it("has the rulebook spells Eric kept, their attacking reversed forms, and two of his own", () => {
    const count = (name: string) => spells.filter((s) => field(s, "class") === name).length;
    expect([count("Cleric"), count("Magic-User"), count("Druid")]).toEqual([32, 73, 24]);
  });

  it("leaves out the ones Eric removed, for that class only", () => {
    const names = (cls: string) => spells.filter((s) => field(s, "class") === cls).map((s) => field(s, "name"));
    for (const name of ["Detect Magic", "Locate Object", "Finger of Death"])
      expect(names("Cleric")).not.toContain(name);
    expect(names("Magic-User").filter((name) => /^(Detect|Protection from) Evil/.test(name))).toEqual([]);
    expect(names("Magic-User")).toEqual(expect.arrayContaining(["Detect Magic", "Locate Object"]));
    expect(names("Cleric")).toEqual(expect.arrayContaining(["Protection from Evil", "Detect Evil", "Raise Dead"]));
  });

  it("only uses saves and damage types the game knows", () => {
    for (const spell of spells) {
      expect(["", "death", "paralysis", "breath", "spell"]).toContain(field(spell, "save"));
      expect(["", ...Object.keys(DAMAGE_TYPES)]).toContain(field(spell, "damageType"));
    }
  });

  it("has rolls that work at every level", () => {
    const dice = (roll: string, casterLevel: number) =>
      Function(
        "floor",
        "max",
        `return [${roll
          .replaceAll("@casterLevel", String(casterLevel))
          .replaceAll(/\)d(\d+)/g, ")*$1")
          .replaceAll(/(\d+)d(\d+)/g, "$1*$2")}][0]`,
      )(Math.floor, Math.max);
    for (const roll of new Set(spells.map((s) => field(s, "roll")).filter(Boolean)))
      for (const level of [1, 6, 14]) expect(dice(roll, level)).toBeGreaterThan(0);
    const missile = field(spells.find((s) => field(s, "name") === "Magic Missile") ?? "", "roll");
    // The most 1, 3 or 5 darts of 1d6+1 can do
    expect([1, 5, 6, 10, 11].map((level) => dice(missile, level))).toEqual([7, 7, 21, 21, 35]);
  });

  it("every ability and spell a class or race gives is in a compendium", () => {
    const ids = new Set([...files("homebrew-characters"), ...spells].map((s) => field(s, "_id")));
    const links = files("homebrew-characters").flatMap((s) => [...s.matchAll(/uuid: \S+\.Item\.(\w+)/g)]);
    expect(links.length).toBeGreaterThan(20);
    for (const [, id] of links) expect(ids).toContain(id);
  });
});
