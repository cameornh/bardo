// Frame an existing resident at its real scale. The camera never moves an animal,
// changes its visibility, or follows it once the observer has taken control.
export function wildlifeView(agents, land, fallback, underwater = false, school = false) {
 let subject, best = Infinity;
 const [tx, , tz] = fallback.target;
 for (const a of agents) {
  if (a.alive === false || a.emerged === false || (a.visibility ?? 1) < .55 || !a.len) continue;
  const seaLevel = land.climate?.seaLevelOffset ?? 0;
  if (underwater ? a.y >= seaLevel : a.y < seaLevel) continue;
  if (!underwater && a.guild !== 'shorebirds' && a.guild !== 'seabirds' && a.guild !== 'ghostCrabs') continue;
  if (underwater && !a.fishSpine && !a.rayRig) continue;
  if (school && a.speciesId !== 'baitfish') continue;
  const distance = Math.hypot(a.x - tx, a.z - tz);
  const score = distance + 4 / Math.max(.03, a.len * (a.sizeScale ?? 1)) + (a.airborne ? 7 : 0);
  if (score < best) { best = score; subject = a; }
 }
 if (!subject) return fallback;
 const {x, y, z, yaw, len} = subject;
 const scale = len * (subject.sizeScale ?? 1);
 const reach = Math.max(school ? 1.65 : .55, scale * (subject.airborne ? 3.8 : 2.9));
 const angle = yaw + 1.15;
 const ex = x + reach * Math.cos(angle), ez = z + reach * Math.sin(angle);
 // Clear the actual relief on the sight line, including little ridges very near the animal.
 let eyeY = y + reach * (underwater ? .12 : .29);
 for (let i = 1; i <= 6; i++) {
  const t = i / 6;
  const floor = land.height(x+(ex-x)*t, z+(ez-z)*t);
  eyeY = Math.max(eyeY, y + (floor + Math.min(.10, t*.12) - y)/t);
 }
 return {...fallback, target:[x,y,z], position:[ex,eyeY,ez]};
}
