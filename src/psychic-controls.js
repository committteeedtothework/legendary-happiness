export const PSYCHIC_PAD_SLOTS = [
  "jump",
  "crouch",
  "attack",
  "inventory",
  "up",
  "left",
  "down",
  "right",
  "sprint",
  "target",
];

export function psychicNumberSlot(event) {
  if (!event.shiftKey || event.altKey || event.ctrlKey || event.metaKey)
    return -1;
  if (!/^Digit[0-9]$/.test(event.code)) return -1;
  return (Number(event.code.at(-1)) + 9) % 10;
}

export function psychicSlotNumber(index) {
  return (index + 1) % 10;
}
