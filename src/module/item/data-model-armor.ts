/**
 * @file The data model for Items of type Armor
 */
import { ARMOR_TYPES, type ArmorItemData, type ArmorType, type DisplayTag, type ItemTag } from "./item-types";

// fvtt-types cannot resolve this system's data models, so a precise Parent forces
// casts here and full Item stubs in tests. Revisit if they are ever registered.
// biome-ignore lint/suspicious/noExplicitAny: see above
export default class OseDataModelArmor extends foundry.abstract.TypeDataModel<any, any> implements ArmorItemData {
  static ArmorTypes = ARMOR_TYPES;
  declare type: ArmorType;
  declare ac: { value: number };
  declare aac: { value: number };
  declare dr: number;
  declare critDr: number;
  declare noSneak: boolean;
  declare noDodge: boolean;
  declare description: string;
  declare tags: ItemTag[];
  declare equipped: boolean;
  declare cost: number;
  declare containerId: string;
  declare quantity: { value: number | null; max: number | null };
  declare weight: number | null;
  declare itemslots: number;

  // Homebrew: the wording on armor given out before version 0.8.1
  static migrateData(source: Record<string, unknown>) {
    if (typeof source.description === "string")
      source.description = source.description
        .replace("Can't sneak while wearing it.", "Can't sneak or move silently while wearing it.")
        .replace("Can't sneak or dodge while wearing it.", "Can't sneak, move silently or dodge while wearing it.");
    return source;
  }

  static defineSchema() {
    const { SchemaField, StringField, NumberField, BooleanField, ArrayField, ObjectField } = foundry.data.fields;
    return {
      type: new StringField({
        initial: "light",
        choices: Object.keys(OseDataModelArmor.ArmorTypes),
      }),
      ac: new SchemaField({
        value: new NumberField({
          initial: 9,
        }),
      }),
      aac: new SchemaField({
        value: new NumberField({
          initial: 10,
        }),
      }),
      // Homebrew: armor reduces damage instead of making you harder to hit
      dr: new NumberField({ integer: true, min: 0, initial: 0 }),
      critDr: new NumberField({ integer: true, min: 0, initial: 0 }),
      noSneak: new BooleanField(),
      noDodge: new BooleanField(),
      description: new StringField(),
      tags: new ArrayField(new ObjectField()),
      equipped: new BooleanField(),
      cost: new NumberField({ min: 0, initial: 0 }),
      containerId: new StringField(),
      quantity: new SchemaField({
        value: new NumberField({ min: 0, initial: 0 }),
        max: new NumberField({ min: 0, initial: 0 }),
      }),
      weight: new NumberField({ min: 0, initial: 0 }),
      itemslots: new NumberField({ min: 0, initial: 1 }),
    };
  }

  get manualTags(): ItemTag[] | null {
    if (!this.tags) return null;

    const tagNames = new Set<string>(Object.values(CONFIG.OSE.auto_tags).map(({ label }) => label));
    return this.tags
      .filter(({ value }) => !tagNames.has(value))
      .map(({ title, value }) => ({ title, value, label: value }));
  }

  get autoTags(): DisplayTag[] {
    const tagNames = Object.values(CONFIG.OSE.auto_tags);

    const autoTags = this.tags.map(({ value }) => tagNames.find(({ label }) => value === label));

    const i18n = (key: string, data?: Record<string, string>) =>
      data ? game.i18n.format(key, data) : game.i18n.localize(key);
    return [
      { label: OseDataModelArmor.ArmorTypes[this.type], icon: "fa-tshirt" },
      this.dr ? { label: i18n("OSE.homebrew.armor.drTag", { dr: String(this.dr) }), icon: "fa-shield-alt" } : null,
      this.critDr
        ? { label: i18n("OSE.homebrew.armor.critDrTag", { dr: String(this.critDr) }), icon: "fa-hard-hat" }
        : null,
      this.noSneak ? { label: i18n("OSE.homebrew.armor.noSneak"), icon: "fa-shoe-prints" } : null,
      this.noDodge ? { label: i18n("OSE.homebrew.armor.noDodge"), icon: "fa-running" } : null,
      ...autoTags,
      ...(this.manualTags ?? []),
    ]
      .flat()
      .filter((t) => !!t);
  }
}
