// Keep server/lib/positions.js in sync.
export const POSITIONS = ['Chipper', 'Host', 'Waiter', 'Head Waiter', 'Manager', 'Bartender'];

// Positions to list in a dropdown. A record saved with a position that is no
// longer offered still shows it, so editing doesn't make it look blank.
export function positionOptions(current) {
  return current && !POSITIONS.includes(current) ? [...POSITIONS, current] : POSITIONS;
}
