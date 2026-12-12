// Opening a gameplay overlay can suspend input without pausing the soundtrack.
const pauseScreens = new Set([
  "pause",
  "settings",
  "sound",
  "video",
  "controller-settings",
  "touch-settings",
  "mobile-app",
  "cycle",
  "guide",
  "loading",
  "death",
  "title",
  "create",
  "worlds",
  "error",
]);

export function canPlayWorldMusic(game) {
  const screen = game.ui?.screen;
  return (
    game.active &&
    game.player?.health !== 0 &&
    !game.verity?.active &&
    !game.giganto?.active &&
    !game.biolizard?.active &&
    (!screen || screen === "play" ? game.running : !pauseScreens.has(screen))
  );
}

export const OFFICE_MUSIC_PATH = "/audio/psychic/reigen-theme.mp3";
