export const PLAYER_STEP_SECONDS = 1 / 60;

// Interpolate completed physics positions for presentation. Look input and
// the authoritative player position stay available to gameplay immediately.
export class CameraMotion {
  previous = { x: 0, y: 0, z: 0 };
  current = { x: 0, y: 0, z: 0 };
  position = { x: 0, y: 0, z: 0 };

  begin(world, player) {
    this.world = world;
    this.player = player;
    this.previous.x = player.x;
    this.previous.y = player.y;
    this.previous.z = player.z;
  }

  finish(world, player) {
    if (world !== this.world || player !== this.player) {
      this.clear();
      return;
    }
    this.current.x = player.x;
    this.current.y = player.y;
    this.current.z = player.z;
    if (Math.hypot(
      player.x - this.previous.x,
      player.y - this.previous.y,
      player.z - this.previous.z,
    ) > 1.25) this.clear();
  }

  clear() {
    this.player = null;
  }

  sample(world, player, remainder) {
    const { previous, current, position } = this;
    if (this.world !== world || this.player !== player ||
        current.x !== player.x || current.y !== player.y || current.z !== player.z)
      return player;
    const alpha = Math.min(1, Math.max(0, remainder / PLAYER_STEP_SECONDS));
    position.x = previous.x + (current.x - previous.x) * alpha;
    position.y = previous.y + (current.y - previous.y) * alpha;
    position.z = previous.z + (current.z - previous.z) * alpha;
    return position;
  }
}
