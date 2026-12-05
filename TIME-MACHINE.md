# Time Machine

Craft a Time Machine at a crafting table:

| Iron ingot | Glass | Iron ingot |
|---|---|---|
| Copper ingot | Diamond | Copper ingot |
| Iron ingot | Redstone | Iron ingot |

Place it, use it, and insert **three Time Stones** to power it permanently. Each successful Giganto, Wyvern or Biolizard victory awards one stone when you return to the Overworld. Repeated exit requests do not duplicate rewards. If your inventory is full, the stone drops beside you. If the reward save fails, the inventory and reward record roll back together.

Creative → Tools & Travel includes **Powered Time Machine**, fully built and ready without stones. Both machine states are also searchable. Mining a powered machine drops a powered machine, preserving its charge.

Use a powered machine to choose **Past**, **Present** or **Future**. At your first departure, past and future branch from a snapshot of your current world. They are persistent, independent timelines: edits, chests, creatures, drops, beds and portal links save separately. Nether and End access is restricted to the present; old archived dimensions are retained. Past begins seven days earlier (clamped to Day 1) at dawn; future begins seven days ahead at night. Past and future generate distinct prehistoric and cyberpunk terrain content around your saved edits, using the same seed and elevations. See [TIME-ERAS.md](TIME-ERAS.md). This does not reconstruct unrecorded historical builds. Changes in one branch do not rewrite another.

Your inventory, health, XP, achievements and boss progress travel with you. Boss receipts and the global cooldown clock do not rewind. Return to a machine to switch timelines; arrival searches for safe clear ground without removing your builds. Trips save the source first and roll back if the destination cannot be saved. World backups include all timelines.

Time travel is available in the Overworld in singleplayer. Disconnect multiplayer before using a machine; existing multiplayer play and dimension travel are retained. Titan Time Stone rewards also work for authoritative guest victories.

Block IDs 0–2638, existing item IDs, recipe indices and Creative indices are retained. The machine states append at 2637–2638. Old saves load into the present with no timeline data required. Original supplied models/music, main and deployed mobile are unchanged.

# Placement audio

All blocks resolve to a physical material sound identity. Texture, color, shape, door orientation and similar state variants share their source material; different base materials have independent original sound profiles. The catalog currently resolves 203 identities, including internal states. Sounds use full-rate PCM, rounded transients, damped inharmonic contacts, clear texture and four non-repeating variants. There are no Mojang sound samples, bit-crushing or low-resolution sample playback. Placement routing now passes actual material and position for shaped blocks, doors and crops too.
