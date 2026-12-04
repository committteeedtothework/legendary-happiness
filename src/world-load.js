// Repeated clicks share one load; asynchronous reads must not restore
// different worlds over each other or resume a partially restored session.
export function loadWorldOnce(game, id, restore) {
  if (game.loadingWorld) return game.loadingWorld;
  const pending = Promise.resolve().then(() => restore(id));
  game.loadingWorld = pending;
  const clear = () => {
    if (game.loadingWorld === pending) game.loadingWorld = null;
  };
  pending.then(clear, clear);
  return pending;
}
