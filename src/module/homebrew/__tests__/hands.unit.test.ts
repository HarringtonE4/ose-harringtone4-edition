import { describe, expect, it } from "vitest";
import { attackWeapon, readChoices } from "../attack";
import { handOptions, heldIn, holdUpdates, offhandPenalty, shieldUpdates, weaponDamage } from "../hands";
import { rangeBonus, reduceDamage } from "../rules";
import { weaponTraits } from "../traits";

const gear = (id: string, tags: string[], extra: object = {}, type = "weapon") => ({
  id,
  type,
  system: { tags: tags.map((value) => ({ value })), equipped: false, held: "", damage: "1d6", ...extra },
});
const dagger = (id: string, extra = {}) => gear(id, ["Off-hand", "Light", "Puncture"], extra);
const axe = (id: string, extra = {}) => gear(id, ["Off-hand", "Chop"], extra);
const sword = (extra = {}) => gear("sword", ["Versatile"], { damageTwo: "1d8", ...extra });
const maul = (extra = {}) => gear("maul", ["Two-handed", "Crush"], extra);
const shield = (extra = {}) => gear("shield", [], { type: "shield", ...extra }, "armor");

/** Applies item updates, then lists what is held where. */
const applied = (items: ReturnType<typeof gear>[], updates: Record<string, unknown>[]) => {
  for (const { _id, ...changes } of updates) {
    const item = items.find((i) => i.id === _id);
    for (const [key, value] of Object.entries(changes)) Object.assign(item?.system ?? {}, { [key.slice(7)]: value });
  }
  return items
    .filter((i) => i.system.equipped)
    .map((i) => `${i.id}:${i.type === "weapon" ? heldIn(i.system) : "worn"}`);
};

describe("holding weapons", () => {
  it("offers only the hands a weapon can use", () => {
    expect(handOptions(dagger("d").system)).toEqual(["main", "off"]);
    expect(handOptions(sword().system)).toEqual(["main", "two"]);
    expect(handOptions(maul().system)).toEqual(["two"]);
    expect(handOptions(gear("spear", ["Reach"]).system)).toEqual(["main"]);
  });

  it("puts away whatever was in the same hands", () => {
    const held = { equipped: true };
    const items = [
      axe("axe", { ...held, held: "main" }),
      dagger("dagger", { ...held, held: "off" }),
      sword(),
      maul(),
      shield(),
    ];
    expect(applied(items, holdUpdates(items, "sword", "main"))).toEqual(["dagger:off", "sword:main"]);
    expect(applied(items, holdUpdates(items, "sword", "two"))).toEqual(["sword:two"]);
    expect(applied(items, shieldUpdates(items, "shield"))).toEqual(["shield:worn"]);
    expect(applied(items, holdUpdates(items, "axe", "main"))).toEqual(["axe:main", "shield:worn"]);
    expect(applied(items, holdUpdates(items, "dagger", "off"))).toEqual(["axe:main", "dagger:off"]);
    expect(applied(items, holdUpdates(items, "maul", "two"))).toEqual(["maul:two"]);
    expect(applied(items, holdUpdates(items, "maul", "two"))).toEqual([]);
  });

  it("gives versatile weapons more damage in two hands", () => {
    expect(weaponDamage(sword({ equipped: true, held: "main" }).system)).toBe("1d6");
    expect(weaponDamage(sword({ equipped: true, held: "two" }).system)).toBe("1d8");
    expect(weaponDamage(sword().system)).toBe("1d6");
  });

  it("makes the off-hand penalty smaller for each Light weapon and for Dual Wield", () => {
    const [a, d] = [axe("a").system, dagger("d").system];
    expect(offhandPenalty(a, a, false)).toBe(4);
    expect(offhandPenalty(d, a, false)).toBe(2);
    expect(offhandPenalty(a, d, false)).toBe(2);
    expect(offhandPenalty(d, d, false)).toBe(0);
    expect(offhandPenalty(a, null, true)).toBe(2);
    expect(offhandPenalty(d, d, true)).toBe(0);
  });
});

describe("weapon traits", () => {
  it("shows ranges and two-handed damage in the names", () => {
    const thrown = { ...axe("a").system, missile: true, range: { short: 10, medium: 20, long: 30 } };
    expect(weaponTraits(thrown).map((t) => t.name)).toEqual(["Off-hand", "Chop", "Missile (10-20-30)"]);
    expect(weaponTraits(sword().system)[0]?.name).toBe("Versatile (1d8)");
  });

  it("Puncture always does at least 1, and Penetrate ignores up to 2 DR", () => {
    expect(reduceDamage({ amount: 2, dr: 3, puncture: true }).final).toBe(1);
    expect(reduceDamage({ amount: 5, dr: 3, penetrate: 2 }).final).toBe(4);
    expect(reduceDamage({ amount: 5, dr: 1, penetrate: 2 }).final).toBe(5);
  });

  it("Crush ignores the helmet", () => {
    expect(reduceDamage({ amount: 10, critExtra: 4, dr: 1, critDr: 3 }).final).toBe(6);
    expect(reduceDamage({ amount: 10, critExtra: 4, dr: 1, critDr: 3, crush: true }).final).toBe(9);
  });

  it("Chop adds 1, or 2 when two-handed, only without DR", () => {
    expect(attackWeapon("Axe", axe("a").system, []).chop).toBe(1);
    expect(attackWeapon("Battle Axe", gear("b", ["Two-handed", "Chop"]).system, []).chop).toBe(2);
    expect(reduceDamage({ amount: 4, dr: 0, chop: 2 })).toEqual({ final: 6, blocked: 0, added: 2 });
    expect(reduceDamage({ amount: 4, dr: 1, chop: 2 })).toEqual({ final: 3, blocked: 1, added: 0 });
  });

  it("armor doesn't stop fire", () => {
    expect(reduceDamage({ amount: 1, damageType: "fire", dr: 3 }).final).toBe(1);
  });
});

describe("the attack window", () => {
  it("turns ticks into bonuses", () => {
    expect([
      rangeBonus(false, false),
      rangeBonus(true, false),
      rangeBonus(false, true),
      rangeBonus(true, true),
    ]).toEqual([0, 1, -1, 0]);
    const form = { rangeClose: { checked: true }, offhand: { checked: true }, assassination: { checked: true } };
    const read = readChoices(form as unknown as HTMLFormElement, { attackPenalty: 4 });
    expect(read.bonuses).toEqual([1, -4, 4]);
    expect(readChoices(null, null).bonuses).toEqual([]);
  });
});
