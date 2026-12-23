/**
 * @file The data model for Items of type Weapon
 */
import type { Save } from "../config";
import { traitHint, traitImage } from "../homebrew/traits";
import type { DisplayTag, ItemTag, WeaponItemData } from "./item-types";

// fvtt-types cannot resolve this system's data models, so a precise Parent forces
// casts here and full Item stubs in tests. Revisit if they are ever registered.
// biome-ignore lint/suspicious/noExplicitAny: see above
export default class OseDataModelWeapon extends foundry.abstract.TypeDataModel<any, any> implements WeaponItemData {
  declare damage: string;
  declare save: Save | "";
  declare range: { short: number; medium: number; long: number };
  declare bonus: number | null;
  declare pattern: string;
  declare missile: boolean;
  declare melee: boolean;
  declare slow: boolean;
  declare counter: { value: number; max: number };
  declare damageType: string;
  declare damageTwo: string;
  declare held: string;
  declare description: string;
  declare tags: ItemTag[];
  declare equipped: boolean;
  declare cost: number;
  declare containerId: string;
  declare quantity: { value: number | null; max: number | null };
  declare weight: number | null;
  declare itemslots: number;

  // Homebrew: the traits used to be typed into the description. Now they're listed under it.
  static migrateData(source: Record<string, unknown>) {
    if (typeof source.description === "string")
      source.description = source.description
        .replace(/ Traits: [\w ,-]+\.(?=<\/p>)/, "")
        .replace("<p>Two-handed. Damage", "<p>Damage")
        .replace(
          /<p>(Versatile: 1d6 in one hand|Range copied from the OSE|Damage type set to Slashing;)[^<]*<\/p>/,
          "",
        );
    // Long Swords made before versatile weapons had a second damage
    const tags = Array.isArray(source.tags) ? (source.tags as ItemTag[]) : [];
    if (source.damageTwo === undefined && source.damage === "1d6" && tags.some((t) => t.value === "Versatile"))
      source.damageTwo = "1d8";
    return source;
  }

  static defineSchema() {
    const { SchemaField, StringField, NumberField, BooleanField, ArrayField, ObjectField } = foundry.data.fields;
    return {
      damage: new StringField(),
      // Homebrew: slashing, piercing, bludgeoning... decides armor and wound charts
      damageType: new StringField({ initial: "" }),
      // Homebrew: a versatile weapon's damage in two hands, and how it's held ("main", "off" or "two")
      damageTwo: new StringField(),
      held: new StringField(),
      description: new StringField(),
      tags: new ArrayField(new ObjectField()),
      equipped: new BooleanField(),
      save: new StringField(),
      range: new SchemaField({
        short: new NumberField({ integer: true, min: 0, initial: 0 }),
        medium: new NumberField({ integer: true, min: 0, initial: 0 }),
        long: new NumberField({ integer: true, min: 0, initial: 0 }),
      }),
      bonus: new NumberField({}),
      pattern: new StringField(),
      missile: new BooleanField(),
      melee: new BooleanField({ initial: true }),
      slow: new BooleanField(),
      counter: new SchemaField({
        value: new NumberField({ integer: true, min: 0, initial: 0 }),
        max: new NumberField({ integer: true, min: 0, initial: 0 }),
      }),
      cost: new NumberField({ min: 0, initial: 0 }),
      containerId: new StringField(),
      quantity: new SchemaField({
        value: new NumberField({ min: 0 }),
        max: new NumberField({ min: 0 }),
      }),
      weight: new NumberField({ min: 0, initial: 0 }),
      itemslots: new NumberField({ min: 0, initial: 1 }),
    };
  }

  get #missileTag(): DisplayTag[] | null {
    if (!this.missile) return null;
    return [
      CONFIG.OSE.auto_tags.missile,
      {
        label: `${this.range.short}/${this.range.medium}/${this.range.long}`,
        icon: "fa-bullseye",
      },
    ];
  }

  get #meleeTag(): DisplayTag | null {
    if (!this.melee) return null;
    return CONFIG.OSE.auto_tags.melee;
  }

  get #slowTag(): DisplayTag | null {
    if (!this.slow) return null;
    return CONFIG.OSE.auto_tags.slow;
  }

  get #saveTag(): DisplayTag | null {
    if (!this.save) return null;

    return {
      label: CONFIG.OSE.saves_long[this.save],
      icon: "fa-skull",
    };
  }

  get manualTags(): ItemTag[] | null {
    if (!this.tags) return null;

    const tagNames = new Set<string>(Object.values(CONFIG.OSE.auto_tags).map(({ label }) => label));
    return this.tags.filter(({ value }) => !tagNames.has(value));
  }

  /**
   * Icons that display in the inventory grid's weapon row, under "Qualities"
   *
   * @returns {Array} - An array of qualities that display in the "Qualities" column on an Actor's Inventory sheet
   */
  get qualities(): DisplayTag[] {
    return [
      ...this.autoTags
        .filter((t) => !!t.image)
        .map((t) => ({
          ...t,
          title: traitHint(t.label ?? ""),
        })),
      // Homebrew: each weapon trait has a picture too
      ...(this.manualTags ?? []).map((t) =>
        traitImage(t.value) ? { ...t, title: traitHint(t.value), image: traitImage(t.value) } : t,
      ),
    ] as DisplayTag[];
  }

  /** Tags without a picture, which the inventory shows as words */
  get wordTags(): ItemTag[] {
    return (this.manualTags ?? []).filter(({ value }) => !traitImage(value));
  }

  get autoTags(): DisplayTag[] {
    const tagNames = Object.values(CONFIG.OSE.auto_tags);

    const autoTags = this.tags.map(({ value }) => tagNames.find(({ label }) => value === label));

    return [
      { label: this.damage ?? "", icon: "fa-tint" },
      this.damageType && CONFIG.OSE.damage_types?.[this.damageType]
        ? { label: game.i18n.localize(CONFIG.OSE.damage_types[this.damageType] ?? ""), icon: "fa-burst" }
        : null,
      this.#meleeTag,
      this.#missileTag,
      this.#slowTag,
      ...autoTags,
      this.#saveTag,
    ]
      .flat()
      .filter((t) => !!t);
  }
}
