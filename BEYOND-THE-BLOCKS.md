# Beyond the Blocks · DCSMCRAFT 2.40.0

## Playing the update

- Trade with a farmer for pumpkin seeds, melon seeds, and cocoa beans in an existing village. Plant stems on farmland with a free neighboring soil block and attach cocoa to the side of jungle wood. Water within four blocks hydrates the soil. Rain also hydrates exposed soil. Bright block light supports indoor growing.
- Fill a composter with seeds, crops, leaves, or other compostable items. Wait briefly at level seven, then use it to collect bone meal. A hopper can feed a composter from above or extract bone meal from below. Sweet berries can be picked from a growing bush, which slows and hurts moving bodies after its first growth stage.
- Craft cake with milk, sugar, an egg and wheat. Its seven servings are eaten in place. Put raw food on one of a campfire's four cooking spots. Each cooks for 30 seconds and drops its own result. A shovel extinguishes the fire and flint and steel relights it. Hay underneath raises the smoke.
- Cast a rod toward water and reel in when the bobber dips. A restricted pool still yields fish and junk. Treasure requires a clear 5×5 area with two layers of water and two layers of air. Luck of the Sea favors treasure and Lure shortens the wait.
- Brew with nether wart and blaze powder. Awkward potions work with sugar, blaze powder, spider eyes, ghast tears, glistering melon, magma cream, pufferfish, golden carrots, rabbit’s feet, or a turtle shell. Redstone extends supported brews, glowstone strengthens them, and fermented spider eye opens the Weakness, Slowness, and Harming paths. Clerics sell ghast tears.
- Craft a hopper and point it into a chest, barrel, furnace, smoker, blast furnace, another hopper or the top of a composter. A powered hopper pauses. Feed a furnace from above, fuel it from the side, and pull its output from below. Use floor-mounted switches and flat dust wiring to power lamps or oak doors. Dust loses one level per horizontal block.
- Craft an Ender Chest with obsidian and an Eye of Ender. Any unblocked Ender Chest opens your own 27-slot storage. Breaking the chest or dying keeps its contents. Silk Touch retrieves the chest itself.

## Scope checked against the expansion list

| Area | Included in this update | Remaining work |
| --- | --- | --- |
| Agriculture | Moist soil, crop support and trampling, fruit stems, cocoa, bamboo growth, berry harvest and contact damage, composters | Detailed random-tick parity, natural distribution for the new produce, complete vegetation and automatic crop harvesting |
| Livestock | Sheep dye, visible shearing and inherited fleece color using the existing flock system | Remaining animals, leads, additional mounts and inventories, taming, bee production, species-specific AI |
| Food and aquatic | Cake servings, campfire cooking, timed eating, stew ingredients and effects, fishing loot categories and networked bobbers | Remaining food sources, complete food animation parity, fish-on-hook combat and detailed aquatic behavior |
| Building and storage | Concrete hardening, private Ender Chests and hopper inventories | Double chests, signs and text, frames and paintings, display stands, pattern and pot editing, additional workstations and waterlogging |
| Brewing and equipment | Thirteen drinkable potion families, compatible extended and strong batches, additional effects and food absorption | Splash, lingering and tipped ammunition, complete effects catalog, anvil, grindstone, books, random/table enchanting and trims |
| Engineering | Dust, levers, floor buttons and pressure plates, lamps and hoppers. Includes automatic doors and furnace feeding | Vertical dust routing, torches, repeaters, comparators, pistons, observers, dispensers, crafters and filter/sorting circuits |
| Villages | Five farmer offers, one cleric offer and correct usage counts for additional trades | Profession assignment and progression, beds, full schedules and prices, curing, roaming traders and population management |
| Exploration and mobility | Existing shipwrecks, buried treasure, ocean ruins, ruined portals, mineshafts, boats, swimming and Elytra remain available | Remaining structures and archaeology, minecart and rail systems, chest boats and full vehicle parity |
| Survival and progression | Food and potion effects plus six goals for the new systems | Remaining hostile species, full combat and weather parity, additional advancement trees and inventory features |

The audit retained the existing recipe book, Creative search and categories, stack transfers, offhand, tooltips and durability, slabs and stairs, fences, doors, trapdoors, panes and bars, dyed block families, barrels, stonecutting, smokers, blast furnaces, experience, existing enchantments, aquatic species and bucket capture. Crossover encounters, custom assets, world terrain generators and existing registries retain their previous behavior and IDs.

## Compatibility and performance

Existing worlds keep their saved generator and edits. New blocks, items and recipes append to the existing registries. Older clients cannot interpret the new block states. Use the 2.40.0 client and protocol-10 relay together for multiplayer. The standard host-authoritative inventory and action paths apply to the new workstations. Ender storage is kept in the player's save record and only included in their private inventory updates.

Plant simulation works from a loaded-cell index with a bounded growth budget. Dust uses a local update queue and a fixed per-tick work limit. Pressure plates check current actors and previously pressed plates. Campfires and hoppers use the existing active container pass. No additional full-world simulation loop is required.

Behavior references use the project's Java Edition 26.3 baseline. The implemented paths were checked against [Farmland](https://minecraft.wiki/w/Farmland), [Fishing](https://minecraft.wiki/w/Fishing), [Brewing](https://minecraft.wiki/w/Brewing), [Campfire](https://minecraft.wiki/w/Campfire), [Composter](https://minecraft.wiki/w/Composter) and [Concrete Powder](https://minecraft.wiki/w/Concrete_Powder). Artwork and models are original DCSMCRAFT renders.
