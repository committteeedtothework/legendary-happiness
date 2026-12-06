# DCSMCRAFT pixel art standard

All future items and creature additions follow the original Minecraft-inspired pixel direction selected for the game. This is the default asset pipeline, not a separate texture pack. Preserve supplied original model/music files; an explicitly requested supplied-model encounter may keep its own renderer.

- Ordinary item source art uses an integer 16×16 grid. Tall weapons and special models may use up to 32×32. Use an intentional opaque palette, stepped silhouettes and transparent cutouts. Avoid gradients, antialiased paths, vector curves, photographic details and arbitrary scaled sprites.
- Inventory, crafting, held and dropped sprites share the same source. `pixel-style.js` provides the final grid, binary-alpha and 32-color output contract for legacy/future icon generators. `textures.js` applies it to every inventory item; model-derived icons use a 32-pixel render with antialiasing disabled.
- New item art belongs in a pixel-grid module. The era resources in `pixel-era-items.js`, utility chains in `pixel-utility-items.js`, and existing refined food/weapon art are examples. A nonempty fallback is required for every registry entry.
- Creatures use articulated cuboids, stepped horns/plates/membranes, readable eyes and deliberate pixel patterns. Use `pixelCreatureMaterial` for nearest-filtered 16px skin, fur and robot panels; use `pixelCreatureBox` to keep texel density stable. Avoid smooth cones, glossy untextured PBR shells, and filtered/mipmapped creature skins.
- Keep gameplay dimensions, stats, item IDs, drops and saves separate from art changes. Preserve each joint and animation attachment when replacing visual parts.

Before publishing, run `node --test tests/pixel-style-contract.test.js` and `node tests/desktop/pixel-art.mjs` against the test Vite server on port 5180, the whole item registry browser audit and the staged creature galleries. Check finite model transforms, exact nearest sampling, no empty icons, no antialiased alpha and no oversized palettes. Future content must pass the same checks.
