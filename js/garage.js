// Refit the ship you are looking at.
export function gearShip(F){ const p = F.ship.position.clone(), r = F.ship.rotation.clone(); F.buildShip(); F.ship.position.copy(p); F.ship.rotation.copy(r); }
