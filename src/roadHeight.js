// A cell holds triangle offsets, not a closure and bounds object per triangle.
// Preserve the double-precision survey and the actual bend-cap diagonals.
export function indexRibbon(pos, corners) {
  const cells = new Map(), step = 8;
  for (let i = 0; i < corners.length; i += 3) {
    const a = corners[i], j = corners[i+1], k = corners[i+2];
    const x = pos[a], z = pos[a+2], b = pos[j], d = pos[j+2], c = pos[k], e = pos[k+2];
    if (Math.abs((b-x)*(e-z)-(d-z)*(c-x)) < 1e-6) continue;
    for (let u = Math.floor(Math.min(x,b,c)/step); u <= Math.floor(Math.max(x,b,c)/step); u++)
      for (let v = Math.floor(Math.min(z,d,e)/step); v <= Math.floor(Math.max(z,d,e)/step); v++) {
        const key = u*100003+v;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(i);
      }
  }
  return (x,z,h) => {
    const list = cells.get(Math.floor(x/step)*100003+Math.floor(z/step));
    if (!list) return h;
    for (const i of list) {
      const a=corners[i], j=corners[i+1], k=corners[i+2];
      const ax=pos[a], ay=pos[a+1], az=pos[a+2];
      const dx=pos[j]-ax, dz=pos[j+2]-az, ex=pos[k]-ax, ez=pos[k+2]-az;
      const det=dx*ez-dz*ex;
      const u=((x-ax)*ez-(z-az)*ex)/det, v=((z-az)*dx-(x-ax)*dz)/det;
      if (u>=-1e-6 && v>=-1e-6 && u+v<=1.000001)
        h=Math.max(h,ay+(pos[j+1]-ay)*u+(pos[k+1]-ay)*v);
    }
    return h;
  };
}
