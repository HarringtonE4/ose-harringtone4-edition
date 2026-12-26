import { afterEach, describe, expect, it, vi } from "vitest";
import { applyDeathSave, checkZeroHp } from "../zero-hp";

describe("turn order", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("gives every character their own roll, and all the monsters one", async () => {
    const core = vi.fn();
    class CoreCombat {
      async rollInitiative(...args: unknown[]) {
        core(...args);
      }
    }
    vi.stubGlobal("foundry", {
      ...foundry,
      utils: { ...foundry.utils, debounce: (f: unknown) => f },
      documents: { ...foundry.documents, Combat: CoreCombat },
      applications: {
        ...foundry.applications,
        api: { HandlebarsApplicationMixin: (c: unknown) => c, ApplicationV2: class {} },
      },
    });
    vi.stubGlobal("game", {
      system: { id: "ose-dev" },
      settings: { get: () => "individual" },
      i18n: { localize: String },
    });
    vi.stubGlobal(
      "Roll",
      class {
        total = 13;
        evaluate = async () => this;
        toMessage = vi.fn();
      },
    );
    const { OSECombat } = await import("../../combat/combat");
    const who = (id: string, type: string) => [id, { id, isOwner: true, actor: { type } }] as const;
    const combat = new OSECombat({} as never);
    const updates = vi.fn();
    Object.assign(combat, {
      combatants: new Map([who("eric", "character"), who("orc", "monster"), who("ogre", "monster")]),
      turns: [],
      updateEmbeddedDocuments: updates,
    });
    await combat.rollInitiative(["eric", "orc", "ogre"]);
    expect(core).toHaveBeenCalledWith(["eric"], {});
    expect(updates.mock.calls[0]?.[1]).toEqual([
      { _id: "orc", initiative: 13 },
      { _id: "ogre", initiative: 13 },
    ]);

    // The Start of Round entry never rolls, and goes first whatever anyone else rolled
    combat.combatants.set("start", { id: "start", isRoundStart: true } as never);
    await combat.rollInitiative(["start", "eric"]);
    expect(core).toHaveBeenLastCalledWith(["eric"], {});
    const order = [
      { name: "Eric", initiative: 25 },
      { name: "Start", isRoundStart: true, initiative: null },
    ];
    expect(order.sort((a, b) => combat._sortCombatants(a, b)).map((c) => c.name)).toEqual(["Start", "Eric"]);

    // One monster by itself gets its own roll
    await combat.rollInitiative("orc");
    expect(core).toHaveBeenLastCalledWith(["orc"], {});
  });
});

describe("after the Save vs Death", () => {
  afterEach(() => vi.unstubAllGlobals());
  const save = async (natural: number) => {
    vi.stubGlobal("game", { i18n: { format: (k: string) => k } });
    vi.stubGlobal("ChatMessage", { create: vi.fn(), getSpeaker: vi.fn() });
    vi.stubGlobal("foundry", { ...foundry, utils: { ...foundry.utils, escapeHTML: String } });
    const actor = {
      name: "Eric",
      system: { hp: { value: 0 } },
      update: vi.fn(),
      toggleStatusEffect: vi.fn(),
      statuses: new Set(["dying"]),
    };
    await applyDeathSave(actor as never, { total: natural, dice: [{ total: natural }] } as never);
    return [actor.toggleStatusEffect.mock.calls.map(([s]) => s), actor.update.mock.calls.length];
  };

  it("knocks them out, wakes them on a natural 20, or leaves a failure to the DM", async () => {
    expect(await save(12)).toEqual([["prone", "dying", "unconscious"], 0]);
    expect(await save(20)).toEqual([["prone"], 1]);
    expect(await save(5)).toEqual([[], 0]);
  });
});

describe("when HP reaches 0, and after healing", () => {
  afterEach(() => vi.unstubAllGlobals());
  const change = async (type: string, before: number, now: number, statuses: string[] = []) => {
    const card = vi.fn();
    vi.stubGlobal("game", { i18n: { format: (k: string) => k, localize: (k: string) => k } });
    vi.stubGlobal("CONFIG", { ...CONFIG, specialStatusEffects: { DEFEATED: "dead" } });
    vi.stubGlobal("ChatMessage", { create: card, getSpeaker: vi.fn() });
    const appliedEffects = statuses.map((s) => ({ statuses: new Set([s]) }));
    const actor = { type, name: "X", appliedEffects, statuses: new Set(statuses), toggleStatusEffect: vi.fn() };
    await checkZeroHp(actor as never, before, now);
    return [
      actor.toggleStatusEffect.mock.calls.map(([s, { active }]) => `${active ? "+" : "-"}${s}`),
      card.mock.calls.length,
    ];
  };

  it("marks a monster dead, with no card", async () => {
    expect(await change("monster", 4, 0)).toEqual([["+dead"], 0]);
    expect(await change("monster", 4, 1)).toEqual([[], 0]);
    expect(await change("monster", 0, 3, ["dead"])).toEqual([["-dead"], 0]);
    expect(await change("monster", 0, 3, ["dead", "exhaustion-6"])).toEqual([[], 0]);
  });

  it("marks a character dying and asks for the save, until they're healed", async () => {
    expect(await change("character", 4, 0)).toEqual([["+dying"], 1]);
    expect(await change("character", 0, 0, ["dying"])).toEqual([[], 0]);
    expect(await change("character", 0, 2, ["dying"])).toEqual([["-dying"], 0]);
    expect(await change("character", 0, 2, ["unconscious"])).toEqual([["-unconscious"], 0]);
  });
});
