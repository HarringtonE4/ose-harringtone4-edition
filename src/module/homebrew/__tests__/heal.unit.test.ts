import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { activateHealButton, healsByRoll } from "../heal";

// biome-ignore-start lint/suspicious/noExplicitAny: small stand-ins for Foundry documents
type Any = any;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("healing", () => {
  it("writes the rolled number on the card's button", () => {
    const card = readFileSync("src/templates/chat/roll-result.html", "utf8");
    expect(card).toContain('data-heal="{{result.total}}"');
  });

  it("is offered for the Cure Wounds spells, not their reversed forms", () => {
    const spell = (name: string) => healsByRoll({ type: "spell", name } as Any);
    expect(["Cure Light Wounds", "Cure Serious Wounds", "Cause Light Wounds", "Cure Disease"].map(spell)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });

  it("heals the targeted token by what was rolled", async () => {
    const actor: Any = { isOwner: true, name: "Mira", system: { hp: { value: 2 } } };
    actor.applyDamage = vi.fn(async (n: number, m: number) => {
      actor.system.hp.value -= n * m;
    });
    vi.stubGlobal("ui", { notifications: { warn: vi.fn() } });
    vi.stubGlobal("game", { user: { targets: new Set([{ actor }]) }, i18n: { format: (k: string) => k } });
    vi.stubGlobal("foundry", { utils: { escapeHTML: (s: string) => s } });
    vi.stubGlobal("ChatMessage", { create: vi.fn(), getSpeaker: () => ({}) });
    let click: Any;
    const button = { dataset: { heal: "5" }, addEventListener: (_: string, fn: Any) => (click = fn) };
    activateHealButton(null, { querySelector: () => button } as Any);
    await click({ preventDefault: () => {}, stopPropagation: () => {} });
    expect(actor.applyDamage).toHaveBeenCalledWith(5, -1);
    expect(actor.system.hp.value).toBe(7);
  });
});
// biome-ignore-end lint/suspicious/noExplicitAny: small stand-ins for Foundry documents
