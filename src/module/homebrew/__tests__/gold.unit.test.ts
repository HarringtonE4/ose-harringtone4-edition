import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encumbranceVariant } from "../../config";
import { addGold, findGold } from "../gold";

const coins = (name: string, value: number) => {
  const item = {
    name,
    type: "item",
    system: { treasure: true, quantity: { value } },
    update: vi.fn(async (change: Record<string, number>) => {
      item.system.quantity.value = change["system.quantity.value"];
    }),
  };
  return item;
};
const actor = (...items: ReturnType<typeof coins>[]) => ({ items, createEmbeddedDocuments: vi.fn() });

describe("gold", () => {
  let saved = "complete";
  beforeEach(() => {
    vi.stubGlobal("game", {
      system: { id: "ose" },
      settings: { get: () => saved },
      i18n: { localize: () => "GP" },
    });
    vi.stubGlobal("fromUuid", async (uuid: string) => ({
      toObject: () => ({
        _id: uuid,
        folder: "f",
        name: "Gold Coins",
        system: { weight: 1, quantity: { value: 1, max: 0 } },
      }),
    }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it("gives a new character Gold Coins from the compendium", async () => {
    const eric = actor();
    await addGold(eric, 110);
    expect(eric.createEmbeddedDocuments).toHaveBeenCalledWith("Item", [
      { name: "Gold Coins", system: { weight: 1, quantity: { value: 110, max: 0 } } },
    ]);
  });

  it("adds to coins they already have", async () => {
    const eric = actor(coins("Gold Coins", 5));
    await addGold(eric, 20);
    expect(eric.items[0].system.quantity.value).toBe(25);
    expect(eric.createEmbeddedDocuments).not.toHaveBeenCalled();
  });

  it("pays with Gold Coins first, and older GP otherwise", () => {
    expect(findGold([coins("GP", 1), coins("Gold Coins", 1)])?.name).toBe("Gold Coins");
    expect(findGold([coins("GP", 1)])?.name).toBe("GP");
  });

  it("counts every item's weight, even in worlds that saved an old choice", () => {
    const variant = (choice: string) => {
      saved = choice;
      return encumbranceVariant();
    };
    expect(["detailed", "basic", "complete", "itembased", "disabled"].map(variant)).toEqual([
      "complete",
      "complete",
      "complete",
      "itembased",
      "disabled",
    ]);
  });
});
