import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import OseDataModelMonster from "../../actor/data-model-monster";
import { gainExhaustion, onExhausted } from "../exhaustion";
import { restCharacter } from "../rest";
import { exhausted, exhaustionLevel, panicStacks } from "../rules";
import { lowerLevel } from "../stacks";

// biome-ignore-start lint/suspicious/noExplicitAny: small stand-ins for Foundry documents
type Any = any;

const say = vi.fn();
const confirm = vi.fn();
const originals = { game: (globalThis as Any).game, foundry: (globalThis as Any).foundry };

beforeEach(() => {
  vi.stubGlobal("game", { ...originals.game, user: { id: "me" } });
  vi.stubGlobal("foundry", {
    ...originals.foundry,
    utils: { escapeHTML: (s: string) => s },
    applications: { api: { DialogV2: { confirm } } },
  });
  vi.stubGlobal("CONFIG", { ...(globalThis as Any).CONFIG, specialStatusEffects: { DEFEATED: "dead" } });
  vi.stubGlobal("ui", { notifications: { info: vi.fn() } });
  vi.stubGlobal("ChatMessage", { create: say, getSpeaker: () => ({}) });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

/** A level 2 character with 16 maximum HP, halved from level 4 like the real one. */
const mira = (hp = 10): Any => {
  const effects: Any[] = [];
  let made = 0;
  const actor: Any = {
    documentName: "Actor",
    type: "character",
    name: "Mira",
    effects,
    toggleStatusEffect: vi.fn(),
    system: {
      hp: {
        value: hp,
        get max() {
          return exhausted(exhaustionLevel(effects)).hp(16);
        },
      },
      scores: { con: { mod: 1 }, int: { mod: 0 } },
      details: { level: 2 },
      spells: {},
    },
    update: async (changes: Any) => {
      actor.system.hp.value = changes["system.hp.value"] ?? actor.system.hp.value;
    },
    createEmbeddedDocuments: async (_: string, [data]: Any[], options = {}) => {
      made += 1;
      const effect: Any = { ...data, id: `e${made}`, parent: actor };
      effect.delete = async () => effects.splice(effects.indexOf(effect), 1);
      effects.push(effect);
      await onExhausted(effect, options, "me");
    },
    deleteEmbeddedDocuments: async (_: string, ids: string[]) => {
      for (const id of ids) await effects.find((e) => e.id === id).delete();
    },
  };
  return actor;
};
const exhaust = async (actor: Any, times: number) => {
  for (let i = 0; i < times; i++) await gainExhaustion(actor);
};

describe("Exhaustion", () => {
  it("adds up over its levels", () => {
    const at = (level: number) => {
      const { saves, def, attack, speed, hp } = exhausted(level);
      return [saves, def, attack, speed(50), hp(15)];
    };
    expect([0, 1, 2, 3, 4, 5].map(at)).toEqual([
      [0, 0, 0, 50, 15],
      [2, 0, 0, 50, 15],
      [2, 2, 2, 50, 15],
      [2, 2, 2, 25, 15],
      [2, 2, 2, 25, 7],
      [2, 2, 2, 0, 7],
    ]);
    // It isn't mistaken for Panic
    expect(panicStacks([{ statuses: ["exhaustion-3"] }])).toBe(0);
  });

  it("goes up one level at a time, lowers HP to the new maximum, and kills at level 6", async () => {
    const actor = mira();
    await exhaust(actor, 3);
    expect(actor.system.hp.value).toBe(10);
    await exhaust(actor, 1);
    expect(actor.effects).toHaveLength(1);
    expect(actor.system.hp.value).toBe(8);
    expect(say.mock.lastCall?.[0].content).toContain("Maximum HP is halved.");
    expect(actor.toggleStatusEffect).not.toHaveBeenCalled();
    await exhaust(actor, 3);
    expect(exhaustionLevel(actor.effects)).toBe(6);
    expect(actor.toggleStatusEffect).toHaveBeenCalledTimes(1);
    expect(actor.toggleStatusEffect).toHaveBeenCalledWith("dead", { active: true, overlay: true });
  });

  it("brings them back when the DM takes level 6 off again", async () => {
    const actor = mira();
    await exhaust(actor, 6);
    await lowerLevel(actor, "exhaustion");
    expect(exhaustionLevel(actor.effects)).toBe(5);
    expect(actor.toggleStatusEffect).toHaveBeenLastCalledWith("dead", { active: false });
    actor.toggleStatusEffect.mockClear();
    await lowerLevel(actor, "exhaustion");
    expect(actor.toggleStatusEffect).not.toHaveBeenCalled();
  });

  it("ends with one rest with food and water, and grows without them", async () => {
    const actor = mira(8);
    await exhaust(actor, 4);
    confirm.mockResolvedValue(true);
    await restCharacter(actor);
    expect(actor.effects).toHaveLength(0);
    // 2 for the level and 1 for CON, now that the maximum is back to 16
    expect(actor.system.hp.value).toBe(11);
    expect(say.mock.lastCall?.[0].content).toContain("rest.refreshed");
    confirm.mockResolvedValue(false);
    await restCharacter(actor);
    expect(exhaustionLevel(actor.effects)).toBe(1);
    confirm.mockResolvedValue(null);
    await restCharacter(actor);
    expect(exhaustionLevel(actor.effects)).toBe(1);
  });

  it("lowers a monster's numbers without changing the ones the DM typed in", () => {
    const parent = {
      items: [],
      appliedEffects: [{ statuses: ["exhaustion-4"] }],
      _source: { system: {} },
    };
    const model: Any = { parent, def: { value: 3 }, dr: { value: 0 }, hp: { value: 9, max: 9 } };
    // Only these parts are needed here, so stop at the next thing it looks at. Twice, because Foundry may repeat it
    for (let i = 0; i < 2; i++)
      try {
        OseDataModelMonster.prototype.prepareDerivedData.call(model);
      } catch {}
    expect(model.def).toEqual({ natural: 3, lost: 2, value: 1 });
    expect(model.hp).toEqual({ value: 9, natural: 9, max: 4 });
    expect(model.exhausted).toEqual({ hp: true, speed: true });
  });
});
// biome-ignore-end lint/suspicious/noExplicitAny: small stand-ins for Foundry documents
