/**
 * @file Homebrew: a character's money is the "Gold Coins" item from the Homebrew Items compendium.
 */

/** Gold Coins in the Homebrew Items compendium. */
const GOLD_COINS = { id: "NinrqTjQ1CU2XgnC", name: "Gold Coins" };

/**
 * The gold a character is carrying. Older characters may still have the "GP" item instead.
 *
 * @param {Iterable<Item>} items - The character's items
 * @returns {Item | undefined}
 */
export const findGold = (items) => {
  const treasure = [...items].filter((item) => item.type === "item" && item.system.treasure);
  const named = (...names) => treasure.find((item) => names.includes(item.name));
  return named(GOLD_COINS.name) ?? named("GP", game.i18n.localize("OSE.items.gp.short"));
};

/**
 * Give a character Gold Coins, on top of any they already have.
 *
 * @param {Actor} actor - The character
 * @param {number} amount - How many coins
 */
export const addGold = async (actor, amount) => {
  if (!(amount > 0)) return;
  const owned = [...actor.items].find((item) => item.name === GOLD_COINS.name && item.system.treasure);
  if (owned) {
    await owned.update({ "system.quantity.value": (owned.system.quantity.value ?? 0) + amount });
    return;
  }
  const source = await fromUuid(`Compendium.${game.system.id}.homebrew-gear.Item.${GOLD_COINS.id}`).catch(() => null);
  const coins = source?.toObject() ?? {
    name: GOLD_COINS.name,
    type: "item",
    img: `${CONFIG.OSE.assetsPath}/icons/coins.png`,
    system: { treasure: true, cost: 1, weight: 1 },
  };
  delete coins._id;
  delete coins.folder;
  coins.system.quantity = { ...coins.system.quantity, value: amount };
  await actor.createEmbeddedDocuments("Item", [coins]);
};
