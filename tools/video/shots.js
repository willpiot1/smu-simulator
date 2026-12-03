// Shot list for the SMU Simulator promo (portrait 1080x1920, ~60 s). Used with rig.js:
//   const rig = await import('http://127.0.0.1:5191/rig.js'); const { makeShots } = await import('http://127.0.0.1:5191/shots.js');
//   rig.install(); await rig.record(makeShots(window.__smu, rig));

export function makeShots(S, rig) {
  const { spline, lerp, ease, easeInOut } = rig;
  const gh = (x, z) => S.world.groundHeight(x, z);
  const P = S.player;
  const hide = () => { P.model.visible = false; };
  const show = () => { P.model.visible = true; };
  // put the player (and with it NPCs, traffic and the sun's shadow box) at a spot, out of view
  const park = (x, z, yaw = 0) => { P.iron.forceOff(P); P.leftIron?.(S.camera); if (P.riding) P.dismount(); P.teleport(x, z, yaw); P.bike.visible = false; hide(); };
  const setCam = (c, pos, look, fov = 55) => {
    c.position.set(pos[0], pos[1], pos[2]);
    c.up.set(0, 1, 0);
    c.lookAt(look[0], look[1], look[2]);
    if (c.fov !== fov) { c.fov = fov; c.updateProjectionMatrix(); }
  };
  // a fly-through: positions and look targets given as [x, height above ground, z]
  const path = (pts, looks, fov = 55, curve = easeInOut) => (c, t, dur) => {
    const u = curve(t / dur);
    const p = spline(pts, u), l = spline(looks, u);
    setCam(c, [p[0], p[1] + gh(p[0], p[2]), p[2]], [l[0], l[1] + gh(l[0], l[2]), l[2]], fov);
    hide();
  };
  const orbit = (cx, cz, cy, r, h, a0, a1, lookY, fov = 50) => (c, t, dur) => {
    const a = lerp(a0, a1, easeInOut(t / dur));
    const g0 = gh(cx, cz);
    setCam(c, [cx + Math.sin(a) * r, g0 + h, cz + Math.cos(a) * r], [cx, g0 + lookY, cz + cy], fov);
    hide();
  };
  // cycle the X-key outfits until the wanted one is on
  const setSuit = (ctx, want) => { for (let k = 0; k < 3 && (P.look?.suit || 'student') !== want; k++) { ctx.rig.tap('KeyX'); ctx.rig.step(1 / 30); } };
  const resetFov = () => { S.camera.fov = 60; S.camera.updateProjectionMatrix(); P.fovSmooth = 60; };
  const shot = (o) => ({ ...o, cam: o.cam ? (c, t) => o.cam(c, t, o.dur) : undefined });
  // a smoothed chase camera in the player's frame: side (+ = player's right), up, back (+ = behind), aimed a little ahead
  const follow = ({ side = 0, up = 1.6, back = 5, ahead = 4, lookUp = 1.2, fov = 55, lag = 6, swing = 0 }) => {
    let cp = null, lp = null, lastT = -1;
    return (c, t) => {
      const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), rx = -fz, rz = fx;
      const sd = side + Math.sin(t * 0.7) * swing;
      const want = [P.pos.x + rx * sd - fx * back, P.pos.y + up, P.pos.z + rz * sd - fz * back];
      const look = [P.pos.x + fx * ahead, P.pos.y + lookUp, P.pos.z + fz * ahead];
      const k = t <= lastT || !cp ? 1 : 1 - Math.exp(-lag * (t - lastT));
      lastT = t;
      cp = cp && k < 1 ? cp.map((v, i) => v + (want[i] - v) * k) : want;
      const kl = t <= 0 ? 1 : 1 - Math.exp(-lag * 4 * (1 / 30));
      lp = lp && t > 0 ? lp.map((v, i) => v + (look[i] - v) * kl) : look;
      cp[1] = Math.max(cp[1], gh(cp[0], cp[2]) + 0.4);
      setCam(c, cp, lp, fov);
      show();
    };
  };
  // orbit around the player (for the suit-up)
  const orbitPlayer = (r, h, a0, a1, lookUp = 1.1, fov = 50) => (c, t, dur) => {
    const a = P.yaw + lerp(a0, a1, easeInOut(t / dur));
    setCam(c, [P.pos.x + Math.sin(a) * r, P.pos.y + h, P.pos.z + Math.cos(a) * r], [P.pos.x, P.pos.y + lookUp, P.pos.z], fov);
    show();
  };

  return [
    // 1 — hook: low over the flagpole plaza, rising up the Main Quad toward Dallas Hall
    shot({
      name: 'hook', dur: 4.5, fadeIn: 0.35,
      setup: () => park(-16, 150, Math.PI),
      cam: path([[-21, 5, 300], [-19, 16, 240], [-17, 30, 190], [-16, 40, 165]], [[-18, 8, 200], [-16, 10, 120], [-15, 14, 60], [-14, 16, 40]]),
      captions: [{ t0: 0.25, t1: 4.4, kicker: 'SMU Simulator', title: "I rebuilt SMU's\ncampus in 3D", sub: 'Every building, road and tree' }],
    }),
    // 2 — Dallas Hall
    shot({
      name: 'dallas', dur: 4,
      setup: () => park(-14, 70, Math.PI),
      cam: orbit(-14, 25, 0, 88, 24, -0.75, 0.45, 13, 48),
      captions: [{ t0: 0.2, t1: 3.9, kicker: 'Dallas Hall · 1915', title: 'Built from real\nmap data', sub: 'OpenStreetMap footprints +\nUSGS aerial lidar heights' }],
    }),
    // 3 — high sweep across campus
    shot({
      name: 'aerial', dur: 4,
      setup: () => park(60, 180, 0),
      cam: path([[-300, 170, 460], [-170, 165, 400], [-40, 160, 380]], [[20, 0, 200], [90, 0, 170], [150, 0, 150]], 55, (u) => u),
      captions: [{ t0: 0.2, t1: 3.9, title: '3,000+ buildings', sub: 'Heights measured from\naerial lidar · real terrain' }],
    }),
    // 4 — Ford Stadium
    shot({
      name: 'stadium', dur: 3.5,
      setup: () => park(190, 760, 0),
      cam: orbit(191, 852, 0, 175, 70, 2.5, 3.2, 5, 50),
      captions: [{ t0: 0.2, t1: 3.4, kicker: 'Gerald J. Ford Stadium', title: 'The whole\nHilltop', sub: 'Stadium, Boulevard, Bush Center' }],
    }),
    // 4b — Washburne Stadium, the track & soccer venue next to Moody
    shot({
      name: 'washburne', dur: 4.5,
      setup: () => park(300, 640, 0),
      cam: path([[330, 70, 520], [300, 55, 590], [285, 42, 660]], [[215, -2, 650], [205, -2, 645], [195, 0, 640]], 52),
      captions: [{ t0: 0.2, t1: 4.4, kicker: 'Washburne Stadium', title: 'Down to the\ntrack lanes', sub: 'Traced from aerial photos' }],
    }),
    // 5 — traffic at Hillcrest & McFarlin
    shot({
      name: 'traffic', dur: 3.5, warm: 8,
      setup: () => park(-196, 196, 0),
      cam: path([[-205, 2.4, 196], [-207, 2.6, 190]], [[-216, 1.0, 168], [-217, 1.0, 166]], 50, (u) => u),
      captions: [{ t0: 0.2, t1: 3.4, title: 'Even the traffic\nis real', sub: 'Cars simulated from\nTxDOT traffic counts' }],
    }),
    // 6 — walking up the Main Quad toward Dallas Hall
    shot({
      name: 'walk', dur: 5,
      setup: (ctx) => { park(-26, 150, Math.PI); show(); resetFov(); setSuit(ctx, 'student'); },
      frame: (ctx) => { show(); ctx.rig.hold(['KeyW']); },
      cam: follow({ side: 1.6, up: 1.7, back: 6.2, ahead: 7, lookUp: 1.4, fov: 52, swing: 0.5 }),
      captions: [{ t0: 0.2, t1: 4.9, kicker: 'Play', title: 'Walk the whole\ncampus', sub: 'as your own character' }],
      log: () => [P.pos.x.toFixed(1), P.pos.z.toFixed(1)],
    }),
    // 7 — e-scooter down the Washburne home straight, the grandstand behind
    shot({
      name: 'scooter', dur: 5,
      setup: (ctx) => { park(180.5, 712, Math.PI); show(); resetFov(); setSuit(ctx, 'student'); ctx.rig.tap('KeyR'); },
      frame: (ctx) => { show(); ctx.rig.hold(['KeyW']); },
      cam: follow({ side: 5.5, up: 1.7, back: -5.5, ahead: 1, lookUp: 1.1, fov: 52, lag: 12 }),
      captions: [{ t0: 0.2, t1: 4.9, title: 'Grab an\ne-scooter' }],
      log: () => [P.pos.x.toFixed(1), P.pos.z.toFixed(1), P.vehicle],
    }),
    // 8 — web-swinging: zip up, then swing and launch from building to building
    shot({
      name: 'web', dur: 6.5,
      setup: (ctx) => { park(-40, 45, 0); show(); resetFov(); setSuit(ctx, 'spidey'); },
      prewarm: (ctx, t) => { if (t === 0) { P.pos.y += 16; P.vel3.set(0, 2, 15); P.vy = 2; P.grounded = false; } },
      warm: 0.2,
      frame: (ctx, t) => {
        show();
        const keys = ['KeyW'];
        const ph = t % 1.8;
        if (ph < 0.05) keys.push('KeyG');
        if (ph > 0.55 && ph < 1.5) keys.push('KeyF');
        if (ph > 1.42 && ph < 1.5) keys.push('Space');
        ctx.rig.hold(keys);
      },
      cam: follow({ side: -2.5, up: 1.2, back: 6, ahead: 10, lookUp: -1, fov: 62, lag: 6 }),
      captions: [{ t0: 0.2, t1: 6.4, title: 'Web-swing across\nthe Hilltop', sub: 'Spider-Mustang suit' }],
      log: () => [P.pos.x.toFixed(1), P.pos.y.toFixed(1), P.pos.z.toFixed(1)],
    }),
    // 9 — the full Iron Man suit-up, in slow motion
    shot({
      name: 'suitup', dur: 8, warm: 1,
      setup: (ctx) => { park(-16, 84, 0.41); show(); resetFov(); setSuit(ctx, 'student'); P.camYaw = 0.41; P.camPitch = 0.1; P.camDist = 5; },
      frame: (ctx, t) => { show(); if (t === 0) ctx.rig.tap('KeyI'); },
      speed: (t) => (t < 0.6 ? 1 : 0.45),
      cam: orbitPlayer(5.8, 1.4, -0.8, 0.6, 1.1, 50),
      captions: [
        { t0: 0.3, t1: 3.6, kicker: 'Iron Man mode', title: 'Suit up.' },
        { t0: 3.9, t1: 7.9, title: 'Piece by piece', sub: 'The armor flies in\nand locks on' },
      ],
    }),
    // 10 — take off
    shot({
      name: 'takeoff', dur: 5, warm: 0,
      frame: (ctx, t) => {
        if (t === 0) ctx.rig.tap('Space');
        ctx.rig.hold(t > 0.3 && t < 2.6 ? ['Space'] : t >= 2.6 ? ['KeyW', 'Space'] : []);
      },
      captions: [{ t0: 0.5, t1: 4.9, title: 'And fly.', big: true }],
    }),
    // 11 — afterburner run over campus
    shot({
      name: 'flight', dur: 7, warm: 0,
      frame: (ctx, t) => { ctx.rig.hold(t < 1 ? ['KeyW'] : t < 4.6 ? ['KeyW', 'ShiftLeft'] : ['KeyW']); },
      captions: [{ t0: 1.2, t1: 6.8, title: 'Afterburners', sub: 'Sonic boom included' }],
    }),
    // 12 — three-point landing
    shot({
      name: 'landing', dur: 4.5, warm: 0,
      frame: (ctx, t) => { if (t === 0) ctx.rig.tap('KeyI'); ctx.rig.hold([]); },
      captions: [{ t0: 1.6, t1: 4.4, title: 'Superhero\nlanding' }],
    }),
    // 13 — end card
    shot({
      name: 'end', dur: 4.5, fadeOut: 0.9,
      setup: () => park(-16, 120, Math.PI),
      cam: path([[-16, 30, 150], [-16, 60, 190], [-16, 95, 240]], [[-14, 14, 40], [-14, 10, 50], [-14, 6, 60]], 50, (u) => u),
      captions: [{ t0: 0.3, t1: 4.5, kicker: 'Pony up', title: 'SMU\nSIMULATOR', big: true, sub: 'Fan-made · not affiliated with SMU', y: 700 }],
    }),
  ];
}
