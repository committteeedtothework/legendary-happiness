import { isFarmGrowthCell } from "./farm.js";
import { B, BLOCKS, MIN_Y } from "./data.js";
import { aquaticCell } from "./aquatic.js";
import { prepareWorkerChunks } from "./terrain-worker-cache.js";
import { applyMeshSnapshot } from "./mesh-snapshot.js";
import { meshHorizon } from "./horizon.js";
import { World } from "./world.js";
import { meshChunk } from "./mesher.js";
let world, signature;
const contexts = new Map();
let stamps;
let horizonContext;

function applyJobEdits(world, edits) {
  world.edits = new Map(Object.entries(edits || {}));
  world.editChunks.clear();
  for (const [pos, id] of world.edits) {
    const [x, y, z] = pos.split(",").map(Number),
      key = `${Math.floor(x / 16)},${Math.floor(z / 16)}`;
    if (!world.editChunks.has(key)) world.editChunks.set(key, []);
    world.editChunks.get(key).push([x, y, z, id]);
  }
}

function postMesh(ticket, groups, worldVisuals = [], generated) {
  const buffers = groups.filter(Boolean).flatMap((g) => Object.values(g).map((a) => a.buffer));
  if (generated) buffers.push(generated.data.buffer);
  const cacheStats = { chunks: world?.chunks.size ?? 0, contexts: contexts.size };
  self.postMessage({ ticket, groups, worldVisuals, cacheStats, generated }, buffers);
}

self.onmessage = ({ data: job }) => {
  try {
    const next = [
      job.seed,
      job.dimension,
      job.era||"present",
      job.generationVersion,
      job.surfaceOnly,
      job.epoch ?? 0,
      JSON.stringify([job.portals, job.palm, job.relicClaimed,job.protectedAreas]),
    ].join(":");
    if (job.horizon) {
      // Horizon tiles never generate voxel neighborhoods. A distant job must
      // not evict the warm 3×3 cache used by the next nearby surface job.
      if (horizonContext?.signature !== next)
        horizonContext = {
          signature: next,
          world: new World(job.seed, {}, job.dimension, job.generationVersion, job.era || "present"),
        };
      const distant = horizonContext.world;
      distant.palm = job.palm || null;
      distant.protectedAreas = job.protectedAreas || [];
      distant.ruinedPortals = job.ruinedPortals || {};
      applyJobEdits(distant, job.edits);
      postMesh(job.ticket, meshHorizon(distant, job.cx, job.cz, {
        span: job.span || 1,
        step: job.span > 1 ? job.distantDetail || 4 : 2,
        biomeColors: job.biomeColors,
        texturePack: job.texturePack,
      }));
      return;
    }
    if (next !== signature) {
      let saved = contexts.get(next);
      if (!saved) {
        if (contexts.size >= 2) contexts.delete(contexts.keys().next().value);
        saved = {
          world: new World(job.seed, {}, job.dimension, job.generationVersion,job.era||"present"),
          stamps: new Map(),
        };
        const ensure = saved.world.ensure.bind(saved.world);
        saved.world.ensure = (cx, cz) => {
          const existing = saved.world.chunks.get(`${cx},${cz}`);
          if (existing) return existing;
          const c = ensure(cx, cz),
            meta = {
              lights: c.lightSources || [],
              registeredLights: [],
              plants: [],
              automation: c.automationCells || [],
              canes: [],
              aquatic: [],
              containers: [],
              ruinedPortals: {},
            };
          for (let i = 0; i < c.data.length; i++) {
            const id = c.data[i];
            if (
              id !== B.sugar_cane &&
              !isFarmGrowthCell(id) &&
              !aquaticCell(id)
            )
              continue;
            const pos = `${cx * 16 + (i % 16)},${MIN_Y + Math.floor(i / 256)},${cz * 16 + Math.floor((i % 256) / 16)}`;
            if (id === B.sugar_cane) meta.canes.push(pos);
            if (isFarmGrowthCell(id)) meta.plants.push(pos);
            if (aquaticCell(id)) meta.aquatic.push([pos, id]);
          }
          for (const [pos, value] of Object.entries(saved.world.containers)) {
            const [x, , z] = pos.split(",").map(Number);
            if (Math.floor(x / 16) === cx && Math.floor(z / 16) === cz)
              meta.containers.push([pos, value]);
          }
          const belongs = (pos) => {
            const [x, , z] = pos.split(",").map(Number);
            return Math.floor(x / 16) === cx && Math.floor(z / 16) === cz;
          };
          meta.registeredLights = [...saved.world.generatedLights].filter(
            belongs,
          );
          meta.canes = [...saved.world.caneRoots].filter(belongs);
          for(const[id,s]of Object.entries(saved.world.ruinedPortals||{}))if(Math.floor(s.x/16)===cx&&Math.floor(s.z/16)===cz)meta.ruinedPortals[id]=s;
          c.streamMeta = meta;
          return c;
        };
        contexts.set(next, saved);
      }
      world = saved.world;
      stamps = saved.stamps;
      world.surfaceOnly = job.surfaceOnly;
      signature = next;
    }
    // Only nearby chunks are retained in the worker; transfer buffers never detach game state.
    prepareWorkerChunks(world, job, stamps);
    world.revisions.clear();
    world.editionPlants?.clear();
    world.pending.length = 0;
    world.fluidQueue.clear();
    world.fluidBuckets.forEach((b) => (b.length = 0));
    world.dirty.clear();
    world.skyCache.clear();
    world.ruinedPortals={...(job.ruinedPortals||{})};
    world.protectedAreas=job.protectedAreas||[];
    world.containers = {};
    world.cropTicks = {};
    world.generatedLights.clear();
    world.caneRoots.clear();
    world.aquaticCells?.clear();
    applyJobEdits(world, job.edits);
    world.itemLightSources = job.itemLightSources || [];
    world.palm = job.palm || null;
    world.portals = job.portals || {};
    world.relicClaimed = !!job.relicClaimed;
    applyMeshSnapshot(world, job.chunks);
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) world.ensure(job.cx + dx, job.cz + dz);
    const c = world.ensure(job.cx, job.cz);
    const groups = meshChunk(world, c, {
      surfaceOnly: job.surfaceOnly,
      interactiveModels: true,
      ambientOcclusion: job.ambientOcclusion,
      biomeColors: job.biomeColors,
      biomeBlend: job.biomeBlend,
      texturePack: job.texturePack,
    });
    let generated;
    if (
      !job.surfaceOnly &&
      c.streamMeta &&
      !job.chunks?.some((snapshot) => snapshot.key === job.key)
    ) {
      generated = {
        full: true,
        era: world.era,
        cx: c.cx,
        cz: c.cz,
        maxY: c.maxY,
        data: c.data.slice(),
        meta: c.streamMeta,
        revision: job.revision || 0,
      };
    }
    postMesh(job.ticket, groups, c.worldVisuals || [], generated);
  } catch (error) {
    self.postMessage({ ticket: job.ticket, error: error.message });
  }
};
