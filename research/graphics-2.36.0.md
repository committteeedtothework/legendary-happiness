# Minecraft visual research · 6 December 2026

The visual target is the base game's readable block construction, not a photoreal shader pack. The main-game pack is original DCSMCRAFT artwork. Per the user's later explicit correction, none of these changes applies to arenas or existing custom models/weapons. That boundary supersedes the initial broader proposal.

Sources actually read:

- [Minecraft's official game overview](https://www.minecraft.net/en-us/about-minecraft), including its Build Almost Anything and Multiple Biomes screenshots. The biome screenshot was downloaded and visually inspected: clear blue sky, flat broad clouds, strong cubic terrain steps, sharp pixel material grain, cutout leaves, quiet side-face shading and dark contact corners. These inform daylight, material readability and texture sampling. Reference images remain outside the distributed assets.
- [Minecraft Wiki: Textures](https://minecraft.wiki/w/Texture), block and item sections: default block and item art is generally 16×16, with separate animation frames for water, lava, fire and portals. The new source uses integer pixels and restrained material clusters; existing fluid animation remains intact.
- [Minecraft Wiki: Model](https://minecraft.wiki/w/Model), element/from/to/face/rotation/UV and ambient-occlusion fields. Standard models use cuboids, simple stepped silhouettes, deliberate per-face mapping and narrow item profiles rather than glossy sculpted surfaces. Existing gameplay dimensions and animated joints are retained.
- [Minecraft Wiki: Light](https://minecraft.wiki/w/Light), smooth-lighting section: interpolate light across block faces and darken corners with AO. This informs the existing main-game AO and the new clearer daylight balance; arena lighting is preserved.
- [Minecraft Wiki: Resource pack](https://minecraft.wiki/w/Resource_pack), texture/model/animation and colormap sections: a visual pack includes appearance beyond one atlas. The built-in selector therefore restores both standard main-game models and textures; its implementation is DCSMCRAFT-specific.

DCSMCRAFT keeps its original brand colors and world rules. Custom characters, creatures, avatars, weapons and encounters retain their existing identity and visuals. No Minecraft marketing artwork, model files or newly downloaded game textures are copied into the new default pack. The existing user-supplied texture option retains its earlier attribution.

The guessed official `/en-us/article/minecrafts-art-style` URL returned 404 and was not used as evidence.
