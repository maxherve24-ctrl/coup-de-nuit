// Petits outils mathématiques

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
export const rand = (rng, a, b) => a + rng() * (b - a);

export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Rayon 2D contre une boîte (méthode des "slabs"). Renvoie la distance ou Infinity.
export function rayAABB2D(ox, oz, dx, dz, maxT, c) {
  let tmin = 0, tmax = maxT;
  if (Math.abs(dx) < 1e-9) { if (ox < c.minX || ox > c.maxX) return Infinity; }
  else {
    let t1 = (c.minX - ox) / dx, t2 = (c.maxX - ox) / dx;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return Infinity;
  }
  if (Math.abs(dz) < 1e-9) { if (oz < c.minZ || oz > c.maxZ) return Infinity; }
  else {
    let t1 = (c.minZ - oz) / dz, t2 = (c.maxZ - oz) / dz;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return Infinity;
  }
  return tmin;
}

// Est-ce que la ligne A->B est bloquée par un mur (qui bloque la vue) ?
export function sightBlocked(colliders, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const len = Math.hypot(dx, dz);
  if (len < 0.01) return false;
  const ux = dx / len, uz = dz / len;
  const minX = Math.min(ax, bx), maxX = Math.max(ax, bx), minZ = Math.min(az, bz), maxZ = Math.max(az, bz);
  for (const c of colliders) {
    if (!c.active || !c.sight) continue;
    if (c.maxX < minX || c.minX > maxX || c.maxZ < minZ || c.minZ > maxZ) continue;
    const t = rayAABB2D(ax, az, ux, uz, len, c);
    if (t > 0.05 && t < len - 0.05) return true;
  }
  return false;
}

// Pousse un cercle hors des boîtes de collision
export function resolveCircle(pos, r, colliders, filter) {
  for (let pass = 0; pass < 2; pass++) {
    for (const c of colliders) {
      if (!c.active || !c.solid) continue;
      if (filter && !filter(c)) continue;
      if (pos.x + r < c.minX || pos.x - r > c.maxX || pos.z + r < c.minZ || pos.z - r > c.maxZ) continue;
      const cx = clamp(pos.x, c.minX, c.maxX), cz = clamp(pos.z, c.minZ, c.maxZ);
      const dx = pos.x - cx, dz = pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        pos.x += (dx / d) * (r - d); pos.z += (dz / d) * (r - d);
      } else {
        const l = pos.x - c.minX, rr = c.maxX - pos.x, t = pos.z - c.minZ, b = c.maxZ - pos.z;
        const m = Math.min(l, rr, t, b);
        if (m === l) pos.x = c.minX - r; else if (m === rr) pos.x = c.maxX + r;
        else if (m === t) pos.z = c.minZ - r; else pos.z = c.maxZ + r;
      }
    }
  }
}

export function makeCode(n = 5) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < n; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

export function money(n) {
  return Math.round(n).toLocaleString('fr-FR') + ' $';
}
