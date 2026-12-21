# Files to Delete (round 2)

These are the last leftovers from the official project: test files that only run inside Foundry with a developer add-on (they test the official rules, not yours), and three pictures nothing uses.

**Before you start:** upload the new `src/ose.js` from the zip first. It stops the game from loading these tests, which also makes the game's main file half the size. Deleting the `src/e2e` folder before that upload would stop the game from building.

**How:** click a link, then:

- **For a folder:** click the **…** button at the top right of the page, choose **Delete directory**, then **Commit changes**.
- **For a single file:** click the **…** button at the top right of the file (or the trash can icon), choose **Delete file**, then **Commit changes**.

Other files in the same `__tests__` folders end in `.unit.test.ts`. Keep those: they're the automatic checks Claude runs after every change.

---

## 1. Folders (6)

- [src/e2e](https://github.com/HarringtonE4/ose-harringtone4-edition/tree/main/src/e2e)
- [src/module/__tests__](https://github.com/HarringtonE4/ose-harringtone4-edition/tree/main/src/module/__tests__)
- [src/module/actor/__tests__/sheet-actor](https://github.com/HarringtonE4/ose-harringtone4-edition/tree/main/src/module/actor/__tests__/sheet-actor)
- [src/module/combat/__tests__](https://github.com/HarringtonE4/ose-harringtone4-edition/tree/main/src/module/combat/__tests__)
- [src/module/dialog/__tests__](https://github.com/HarringtonE4/ose-harringtone4-edition/tree/main/src/module/dialog/__tests__)
- [src/module/party/__tests__](https://github.com/HarringtonE4/ose-harringtone4-edition/tree/main/src/module/party/__tests__)

## 2. Test files (22)

- [src/module/actor/__tests__/data-model-character.test.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/actor/__tests__/data-model-character.test.ts)
- [src/module/actor/__tests__/data-model-monster.test.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/actor/__tests__/data-model-monster.test.ts)
- [src/module/actor/__tests__/entity-actor.test.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/actor/__tests__/entity-actor.test.ts)
- [src/module/actor/__tests__/sheet-actor.test.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/actor/__tests__/sheet-actor.test.ts)
- [src/module/actor/__tests__/sheet-character.test.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/actor/__tests__/sheet-character.test.ts)
- [src/module/actor/__tests__/sheet-effects.test.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/actor/__tests__/sheet-effects.test.ts)
- [src/module/actor/__tests__/sheet-monster.test.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/actor/__tests__/sheet-monster.test.ts)
- [src/module/actor/__tests__/trackable-attributes.test.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/actor/__tests__/trackable-attributes.test.ts)
- [src/module/actor/data-model-classes/__tests__/data-model-character-ac.test.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/actor/data-model-classes/__tests__/data-model-character-ac.test.ts)
- [src/module/actor/data-model-classes/__tests__/data-model-character-encumbrance.test.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/actor/data-model-classes/__tests__/data-model-character-encumbrance.test.ts)
- [src/module/actor/data-model-classes/__tests__/data-model-character-move.test.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/actor/data-model-classes/__tests__/data-model-character-move.test.ts)
- [src/module/actor/data-model-classes/__tests__/data-model-character-scores.test.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/actor/data-model-classes/__tests__/data-model-character-scores.test.ts)
- [src/module/actor/data-model-classes/__tests__/data-model-character-spells.test.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/actor/data-model-classes/__tests__/data-model-character-spells.test.ts)
- [src/module/effects/__tests__/effect-coverage.test.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/effects/__tests__/effect-coverage.test.ts)
- [src/module/item/__tests__/data-model-item-ability.test.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/item/__tests__/data-model-item-ability.test.ts)
- [src/module/item/__tests__/data-model-item-armor.test.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/item/__tests__/data-model-item-armor.test.ts)
- [src/module/item/__tests__/data-model-item-container.test.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/item/__tests__/data-model-item-container.test.ts)
- [src/module/item/__tests__/data-model-item-misc.test.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/item/__tests__/data-model-item-misc.test.ts)
- [src/module/item/__tests__/data-model-item-spell.test.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/item/__tests__/data-model-item-spell.test.ts)
- [src/module/item/__tests__/data-model-item-weapon.test.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/item/__tests__/data-model-item-weapon.test.ts)
- [src/module/item/__tests__/entity-item.test.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/item/__tests__/entity-item.test.ts)
- [src/module/item/__tests__/sheet-item.test.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/item/__tests__/sheet-item.test.ts)

## 3. Unused pictures (3)

- [assets/dragon.png](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/assets/dragon.png)
- [assets/rings/ose-dynamic-ring.png](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/assets/rings/ose-dynamic-ring.png)
- [assets/rings/ose-dynamic-ring.psd](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/assets/rings/ose-dynamic-ring.psd)

## 4. Leftover scratch files in the compendium (2)

Empty notes the compendium's database left behind. Delete only these two; the other files in that folder hold your weapons and armor.

- [src/packs/homebrew-gear/LOCK](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/packs/homebrew-gear/LOCK)
- [src/packs/homebrew-gear/LOG](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/packs/homebrew-gear/LOG)

## 5. Last of all

- [FILES-TO-DELETE.md](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/FILES-TO-DELETE.md) (this checklist)
