import { existsSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CONDITIONS, MOST_STACKS, statusLevel } from "../rules";
import {
  activateLevelIcons,
  addLevelStatuses,
  lowerLevel,
  raiseLevel,
  setLevel,
  showOldStatuses,
  stackText,
} from "../stacks";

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
  const stacking = ["panic", "exhaustion", ...Object.keys(CONDITIONS).filter((id) => CONDITIONS[id].stacks !== false)];

  it("has one icon for each that stacks, in Foundry 14 and before", () => {
    vi.stubGlobal("CONFIG", { ...(globalThis as Any).CONFIG, statusEffects: { dead: {}, panic: {} } });
    addLevelStatuses();
    expect(Object.keys(CONFIG.statusEffects)).toEqual(["dead", ...stacking]);
    (CONFIG as Any).statusEffects = [{ id: "panic" }, { id: "dead" }];
    addLevelStatuses();
    expect((CONFIG.statusEffects as Any[]).map((s) => s.id)).toEqual(["dead", ...stacking]);
  });

  it("has a name and a picture for every number of stacks", () => {
    const lang = JSON.parse(readFileSync("src/lang/en.json", "utf8"));
    for (const status of (CONFIG.statusEffects as Any[]) ?? []) if (status.name) expect(lang[status.name]).toBeTruthy();
    for (const kind of stacking) {
      expect(existsSync(`assets/status/${kind}.png`), kind).toBe(true);
      const most = { panic: 3, exhaustion: 6 }[kind] ?? MOST_STACKS;
      for (let level = 1; level <= most; level++) {
        if (kind === "exhaustion") expect(lang[`OSE.homebrew.${kind}.${level}`]).toBeTruthy();
        expect(existsSync(`assets/status/${kind}-${level}.png`), `${kind} ${level}`).toBe(true);
      }
    }
  });
});

describe("stacks on an effect", () => {
  beforeEach(() => {
    const words: Any = { "OSE.homebrew.condition.bleeding.name": "Bleeding" };
    const format = (key: string, data: Any = {}) =>
      words[key] ?? `${key.split(".").at(-1)} ${data.status ?? ""}${data.n ?? ""}`;
    vi.stubGlobal("game", {
      ...(globalThis as Any).game,
      system: { id: "ose" },
      i18n: { format, localize: format, has: () => false },
    });
  });

  it("always shows on the token, with its number", async () => {
    const goblin = creature();
    await raiseLevel(goblin, "bleeding", 3);
    expect(goblin.effects[0]).toMatchObject({ showIcon: 2, statuses: ["bleeding", "bleeding-3"] });
    expect(goblin.effects[0].img).toContain("bleeding-3.png");
    await raiseLevel(goblin, "bleeding", 99);
    expect(statusLevel(goblin.effects, "bleeding")).toBe(MOST_STACKS);
    await lowerLevel(goblin, "bleeding", 99);
    expect(goblin.effects).toHaveLength(0);
  });

  it("counts one without a number as 1 stack", async () => {
    const goblin = creature("blind");
    await raiseLevel(goblin, "blind");
    expect(goblin.effects.map((e: Any) => e.statuses)).toEqual([["blind", "blind-2"]]);
  });

  it("keeps permanent when stacks are added, but starts the time again", async () => {
    const goblin = creature();
    await setLevel(goblin, "fear", 1, { ose: { permanent: true, since: 5 } });
    await raiseLevel(goblin, "fear");
    expect(goblin.effects[0].flags).toEqual({ ose: { permanent: true } });
  });

  it("says how long it lasts", () => {
    const text = (statuses: string[], flags = {}) => stackText({ statuses, flags } as Any);
    expect(text(["blind", "blind-3"])).toBe("rounds 3");
    expect(text(["stunned", "stunned-2"])).toBe("rounds 2");
    expect(text(["fear", "fear-2"])).toBe("rounds 2");
    expect(text(["prone"])).toBe("");
    expect(text(["blind"], { ose: { permanent: true } })).toBe("stacks 1");
    expect(text(["dead"])).toBe("");
  });

  it("fixes statuses that Foundry 14 left off the token", async () => {
    const actor = (...effects: Any[]) => ({ effects, updateEmbeddedDocuments: vi.fn() });
    const old = actor({ id: "a", statuses: ["fear-1"], showIcon: 1 }, { id: "b", statuses: ["dead"], showIcon: 1 });
    const fine = actor({ id: "c", statuses: ["prone"], showIcon: 2 }, { id: "d", statuses: ["prone"] });
    Object.assign(game, { users: { activeGM: { isSelf: true } }, actors: [old, fine], scenes: { contents: [] } });
    await showOldStatuses();
    expect(old.updateEmbeddedDocuments).toHaveBeenCalledWith("ActiveEffect", [{ _id: "a", showIcon: 2 }]);
    expect(fine.updateEmbeddedDocuments).not.toHaveBeenCalled();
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
    expect([statusLevel(goblin.effects, "fear"), statusLevel(goblin.effects, "exhaustion")]).toEqual([7, 1]);
    await raiseLevel(goblin, "fear", 99);
    expect(statusLevel(goblin.effects, "fear")).toBe(MOST_STACKS);
    await fear.press("click");
    expect(info).toHaveBeenCalledTimes(1);
    await Promise.all([fear.press("contextmenu"), fear.press("contextmenu")]);
    expect(statusLevel(goblin.effects, "fear")).toBe(MOST_STACKS - 2);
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
  it("gives the first stacks, or removes every level", async () => {
    vi.stubGlobal("Actor", class {});
    vi.stubGlobal("Item", class {});
    const { default: OseActor } = await import("../../actor/entity");
    const goblin = creature();
    const toggle = (options?: Any) => OseActor.prototype.toggleStatusEffect.call(goblin, "fear", options);
    expect(await toggle()).toBe(true);
    expect(statusLevel(goblin.effects, "fear")).toBe(5);
    await raiseLevel(goblin, "fear");
    await toggle({ active: true });
    expect(statusLevel(goblin.effects, "fear")).toBe(6);
    expect(await toggle({ active: false })).toBe(false);
    expect(goblin.effects).toHaveLength(0);
  });
});
// biome-ignore-end lint/suspicious/noExplicitAny: small stand-ins for Foundry documents
