import { existsSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { statusLevel } from "../rules";
import { activateLevelIcons, addLevelStatuses, lowerLevel, raiseLevel } from "../stacks";

// biome-ignore-start lint/suspicious/noExplicitAny: small stand-ins for Foundry documents
type Any = any;

const info = vi.fn();
beforeEach(() => {
  vi.stubGlobal("ui", { notifications: { info } });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const slowly = () => new Promise((done) => setTimeout(done, 1));

/** Someone whose effects take a moment to change, like in Foundry. */
const creature = (...statuses: string[]): Any => {
  let effects: Any[] = statuses.map((s, i) => ({ id: `old${i}`, statuses: [s], flags: {} }));
  let made = 0;
  return {
    name: "Grik",
    get effects() {
      return effects;
    },
    createEmbeddedDocuments: async (_: string, [data]: Any[]) => {
      await slowly();
      made += 1;
      effects = [...effects, { flags: {}, ...data, id: `e${made}` }];
    },
    deleteEmbeddedDocuments: async (_: string, ids: string[]) => {
      await slowly();
      effects = effects.filter((e) => !ids.includes(e.id));
    },
  };
};

describe("the list of statuses", () => {
  it("has one icon each for Fear, Exhaustion and Stunned, in Foundry 14 and before", () => {
    vi.stubGlobal("CONFIG", { ...(globalThis as Any).CONFIG, statusEffects: { fear: {}, prone: { id: "prone" } } });
    addLevelStatuses();
    expect(Object.keys(CONFIG.statusEffects)).toEqual(["fear", "prone", "exhaustion", "stunned"]);
    (CONFIG as Any).statusEffects = [{ id: "fear" }, { id: "prone" }];
    addLevelStatuses();
    expect((CONFIG.statusEffects as Any[]).map((s) => s.id)).toEqual(["prone", "fear", "exhaustion", "stunned"]);
  });

  it("has a name and a picture for every level", () => {
    const lang = JSON.parse(readFileSync("src/lang/en.json", "utf8"));
    for (const [kind, most] of [
      ["fear", 3],
      ["exhaustion", 6],
      ["stunned", 6],
    ] as const) {
      expect(lang[`OSE.homebrew.${kind}.name`]).toBeTruthy();
      expect(existsSync(`assets/status/${kind}.png`)).toBe(true);
      for (let level = 1; level <= most; level++) {
        expect(lang[`OSE.homebrew.${kind}.${level}`]).toBeTruthy();
        expect(existsSync(`assets/status/${kind}-${level}.png`)).toBe(true);
      }
    }
  });
});

describe("the icon on a token", () => {
  const icons = (actor: Any) => {
    const icon = (statusId: string): Any => {
      const listeners: Any = {};
      return {
        dataset: { statusId },
        classList: { toggle: vi.fn() },
        setAttribute: vi.fn(),
        addEventListener: (type: string, fn: Any) => {
          expect(listeners[type]).toBeUndefined();
          listeners[type] = fn;
        },
        press: async (type: string) => {
          const event = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
          await listeners[type](event);
          expect(event.preventDefault).toHaveBeenCalled();
          expect(event.stopPropagation).toHaveBeenCalled();
        },
      };
    };
    const all: Any = { fear: icon("fear"), exhaustion: icon("exhaustion") };
    const html = { querySelector: (selector: string) => all[/"(.*)"/.exec(selector)?.[1] ?? ""] };
    activateLevelIcons({ actor }, html as Any);
    // Drawing the list again must not make a click count twice
    activateLevelIcons({ actor }, html as Any);
    return all;
  };

  it("adds a level with a left click, and takes one off with a right click", async () => {
    const goblin = creature();
    const { exhaustion } = icons(goblin);
    await exhaustion.press("contextmenu");
    expect(goblin.effects).toHaveLength(0);
    await exhaustion.press("click");
    await exhaustion.press("click");
    expect(goblin.effects.map((e: Any) => e.statuses)).toEqual([["exhaustion", "exhaustion-2"]]);
    expect(exhaustion.src).toContain("exhaustion-2.png");
    await exhaustion.press("contextmenu");
    expect(statusLevel(goblin.effects, "exhaustion")).toBe(1);
    await exhaustion.press("contextmenu");
    expect(goblin.effects).toHaveLength(0);
    expect(exhaustion.src).toContain("status/exhaustion.png");
  });

  it("counts every quick click, stops at the highest level, and keeps the two apart", async () => {
    const goblin = creature();
    const { fear, exhaustion } = icons(goblin);
    await Promise.all([fear.press("click"), fear.press("click"), exhaustion.press("click"), fear.press("click")]);
    expect([statusLevel(goblin.effects, "fear"), statusLevel(goblin.effects, "exhaustion")]).toEqual([3, 1]);
    await fear.press("click");
    expect(info).toHaveBeenCalledTimes(1);
    await Promise.all([fear.press("contextmenu"), fear.press("contextmenu")]);
    expect(statusLevel(goblin.effects, "fear")).toBe(1);
    expect(goblin.effects).toHaveLength(2);
  });

  it("works on levels given in version 0.16.0", async () => {
    const goblin = creature("exhaustion-3");
    await raiseLevel(goblin, "exhaustion");
    expect(goblin.effects.map((e: Any) => e.statuses)).toEqual([["exhaustion", "exhaustion-4"]]);
    await lowerLevel(goblin, "exhaustion");
    expect(statusLevel(goblin.effects, "exhaustion")).toBe(3);
  });
});

describe("switching the status on or off some other way, such as with a macro", () => {
  it("gives level 1, or removes every level", async () => {
    vi.stubGlobal("Actor", class {});
    vi.stubGlobal("Item", class {});
    const { default: OseActor } = await import("../../actor/entity");
    const goblin = creature();
    const toggle = (options?: Any) => OseActor.prototype.toggleStatusEffect.call(goblin, "fear", options);
    expect(await toggle()).toBe(true);
    expect(statusLevel(goblin.effects, "fear")).toBe(1);
    await raiseLevel(goblin, "fear");
    await toggle({ active: true });
    expect(statusLevel(goblin.effects, "fear")).toBe(2);
    expect(await toggle({ active: false })).toBe(false);
    expect(goblin.effects).toHaveLength(0);
  });
});
// biome-ignore-end lint/suspicious/noExplicitAny: small stand-ins for Foundry documents
