import * as THREE from 'three';

const ease = (o, k, v, a) => { o[k] += (v - o[k]) * a; };

// Foot targets in metres relative to the pelvis. The stance part of the
// cycle moves back exactly one metre per metre travelled. A cubic returns
// the foot for the next strike with matching velocity at both joins.
function footPath(foot, cycle, stride, duty, move, run, ankle) {
  const t = Math.max(0, (cycle - duty) / (1 - duty));
  const lift = Math.sin(t * Math.PI);
  const strike = -.16 * (1 - run*.75) * (1 - THREE.MathUtils.smoothstep(Math.min(cycle, 1-cycle), 0, .09));
  const toe = (.55 + run*.47) * THREE.MathUtils.smoothstep(cycle/duty, .65, 1)
    * (1 - THREE.MathUtils.smoothstep(t, .23, .75));
  const pitch = foot.pitch = (strike + toe) * move;
  const roll = Math.sin(pitch) * (pitch < 0 ? -.057 : .157);
  // Keep the ball of the shoe planted as the heel rises and the heel
  // planted as the toe settles. Release the pivot early in recovery.
  const pivot = (ankle-.009)*Math.sin(pitch) + (pitch < 0 ? -.057 : .157)*(1-Math.cos(pitch));
  const hold = pitch < 0 ? 1 : 1-THREE.MathUtils.smoothstep(t,0,.34);
  // Sprinting feet meet the ground closer under the body. The longer
  // trailing stroke is accommodated by the extended ankle at toe-off.
  foot.z = stride * (duty*(.5-.165*run) - cycle + t*t*(3-2*t)) * move + hold*pivot;
  foot.y = (ankle - .009) * Math.cos(pitch) + roll
    + move * lift * lift * (.106 + run * .274) * (1 + .48 * Math.cos(Math.PI*t));
}

// Account for the forward offset of the kneecap in the bind pose.
// All joints flex around local X. The foot counter-rotates so its sole
// is level during support, then rolls up onto the ball before toe-off.
function solveLeg(put, side, target, thigh, shin, hipY, twist, roll, move, sway) {
  const sg = side === 'L' ? -1 : 1;
  const drop = hipY + sg * roll * .109 - target.y;
  const goal = target.z + sg * twist * .109;
  // During recovery the leg arcs under the hip. Ease into the reach
  // limit instead of dragging the pelvis down to chase an airborne foot.
  const limit = Math.sqrt(Math.max(.0001,(thigh+shin-.004)**2 - drop*drop));
  const excess = Math.abs(goal) - limit;
  const z = Math.sign(goal) * (excess < -.038 ? Math.abs(goal)
    : limit - .038*Math.exp(-1-excess/.038));
  const d = Math.min(thigh + shin - .002, Math.hypot(z,drop));
  const angle = (a,b,c) => Math.acos(THREE.MathUtils.clamp((a*a+b*b-c*c)/(2*a*b),-1,1));
  const thighAngle = target.thighRest - Math.atan2(z,drop) - angle(thigh,d,shin);
  const kneeAngle = Math.PI - angle(thigh,shin,d) + target.shinRest - target.thighRest;
  put('leg'+side, thighAngle, -twist, sg * (.027 - move*.061) - roll + sway*.018);
  put('shin'+side, kneeAngle);
  put('foot'+side, target.pitch - thighAngle - kneeAngle, sg * .045);
}

const _palm = new THREE.Quaternion();
const _m = new THREE.Matrix4(), _t = new THREE.Vector3(), _q = new THREE.Quaternion(), _x = new THREE.Vector3(1, 0, 0), _d = new THREE.Vector3(0, -1, 0);
/** Two-bone reach: put a wrist at a point given in the body's own space, elbow hanging down and back. */
function reach(u, s, x, y, z) {
  u.hips.updateMatrix(); u.spine.updateMatrix(); _m.multiplyMatrices(u.hips.matrix, u.spine.matrix).invert(); _t.set(x, y, z).applyMatrix4(_m);
  const arm = u['arm' + s], fore = u['fore' + s], a = fore.position.length(), b = u['hand' + s].position.length(); _t.sub(arm.position);
  const d = Math.min(_t.length(), a + b - 0.002), cos = (p, q, r) => Math.acos(THREE.MathUtils.clamp((p * p + q * q - r * r) / (2 * p * q), -1, 1));
  arm.quaternion.setFromUnitVectors(_d, _t.normalize()).multiply(_q.setFromAxisAngle(_x, cos(a, d, b))); fore.rotation.set(cos(a, b, d) - Math.PI, 0, 0);
}

/** Drive walk/run/bike/scooter/web-swing animation. speed in m/s. */
export function animatePerson(p, speed, dt, airborne = false, world = null, distance = speed * dt) {
  const u = p.userData, pose = u.pose === 'walk' && u.riding ? 'bike' : u.pose || (u.riding ? 'bike' : 'walk');
  const blink = u.mesh?.material.userData.u.uBlink;
  if(blink) {
    // Small saccades between resting fixations. Eyes lead the slower
    // neck turn and look down when the character is checking a phone.
    const gaze=u.mesh.material.userData.u.uGaze;
    if (gaze) {
      const time=u.idle/(1.2+u.style*.73);
      const beat=Math.floor(time);
      const f=THREE.MathUtils.smoothstep(time-beat,0,.102);
      const focus=k=>Math.sin(beat*k+u.style*24)*(1-f)+Math.sin((beat+1)*k+u.style*24)*f;
      gaze.value.set(focus(1.91)*3.75,focus(2.68)*1.43+(u.phone?2.1:0));
    }
    const phase=u.idle%(3.12+1.77*u.style);
    blink.value=1-THREE.MathUtils.smoothstep(Math.abs(phase-.105),.018,.103);
  }
  const A = Math.min(1, dt * 14), clamp = THREE.MathUtils.clamp;
  const surface = pose === 'walk' && !airborne && world?.cox?.commons
    ? world.rotunda?.bodyHeight(p.position) ?? world.cox.commons.bodyHeight(p.position) : p.position.y;
  u.body.position.y = surface - p.position.y;
  const set = (T, yb = 0, zb = 0) => { for (const n in T) { const v = T[n], r = u[n].rotation; ease(r, 'x', v[0], A); ease(r, 'y', v[1] || 0, A); ease(r, 'z', v[2] || 0, A); } ease(u.hips.position, 'y', u.J.hips[1] + yb, A); ease(u.hips.position, 'z', u.J.hips[2] + zb, A); };
  if (pose !== 'walk' || airborne) {
    u.air = 0.18;
    ease(u.hips.position, 'x', 0, A);
  }

  if (pose === 'swing') { // hanging from the web by one hand, knees tucked
    const h = u.swingHand || 1, up = [-2.85, 0, h > 0 ? -0.12 : 0.12], back = [0.45, 0, h > 0 ? -0.5 : 0.5];
    set({ [h > 0 ? 'armR' : 'armL']: up, [h > 0 ? 'armL' : 'armR']: back, foreL: [-0.25], foreR: [-0.25], legL: [-1.15, 0, -0.08], legR: [-0.35, 0, 0.08], shinL: [1.55], shinR: [1.0], footL: [0.5], footR: [0.6], spine: [0.10], neck: [-0.1], head: [-0.15], hips: [0] });
    ease(u.body.rotation, 'x', clamp(0.18 + speed * 0.014, 0.18, 0.65), A); ease(u.body.rotation, 'z', clamp(-(u.steerLean || 0) * 0.45, -0.5, 0.5), A); return;
  }
  if (pose === 'air_acro') {
    u.phase += dt * 7; const s = Math.sin(u.phase) * 0.22;
    set({ armL: [-2.0 + s, 0, -0.55], armR: [-1.6 - s, 0, 0.55], foreL: [-0.4], foreR: [-0.55], legL: [-1.2, 0, -0.12], legR: [-0.35, 0, 0.12], shinL: [1.5], shinR: [0.9], footL: [0.5], footR: [0.6], spine: [0.12], neck: [-0.15], head: [-0.2], hips: [0] });
    ease(u.body.rotation, 'x', clamp(0.32 + speed * 0.012, 0.25, 0.72), A); ease(u.body.rotation, 'z', 0, A); return;
  }
  const k = u.body.scale.x;
  if (pose === 'scooter') { // standing on the deck, one foot ahead of the other, both hands on the bar
    set({ legL: [-0.30, 0, 0.09], shinL: [0.28], footL: [0.02], legR: [0.20, 0, -0.09], shinR: [0.16], footR: [-0.36], handL: [0.35], handR: [0.35], spine: [0.10], neck: [-0.04], head: [-0.05], hips: [0] }, 0.145 / k - 0.02, -0.06);
    ease(u.body.rotation, 'x', 0, A); u.body.rotation.z = -(u.steerLean || 0) * 0.22;
    for (const s of ['L', 'R']) reach(u, s, (s === 'L' ? -0.20 : 0.20) / k, 1.150 / k, 0.150 / k); return;
  }
  if (pose === 'sit' || pose === 'study' || pose === 'lounge' || pose === 'lawn') { // on a bench, or on the grass with knees up
    u.idle += dt; const T = u.idle, st = u.style ?? 0.5, look = Math.sin(T * 0.23 + st * 20) * Math.sin(T * 0.11 + st * 5), bench = pose !== 'lawn', low = pose==='study' ? .21 : u.phone ? 0.26 : 0, w = (st - 0.5) * 0.24;
    const hy = (pose==='study' ? .584 : pose==='lounge' ? .615 : bench ? .545 : .108) / k, J = u.J;
    // Students alternate typing, reading and looking up. Keep their
    // wrists in table space while their shoulders shift over the keyboard.
    const desk = pose === 'study';
    const pause = desk ? THREE.MathUtils.smoothstep(Math.sin(T*(.52+st*.29)+st*23),.04,.72) : 0;
    const side = st < .5 ? -1 : 1;
    const lean = desk ? .12 + st*.21 - pause*.23 : -.10 + low*.6;
    const turn = pause*side*(.31+.39*Math.cos(T*.47));
    set(bench ? { legL: [-1.47, 0, -0.06 - st * 0.08], legR: [-1.50, 0, 0.06 + st * 0.05], shinL: [1.36 + w], shinR: [1.52 - w], footL: [0.10 - w], footR: [-0.02 + w], spine: [lean + Math.sin(T * 1.5) * 0.012,turn*.28,desk ? w*.55 : 0],
      neck: [0.04 + low - (desk ? lean*.4 + pause*.15 : 0), look*.2 + turn*.25],
      head: [low - (desk ? lean*.4 + pause*.12 : 0), look*.35+turn*.55,desk ? w*.54 : 0], hips: [0] }
      : { legL: [-2.28, 0, -0.10], legR: [-2.10 - st * 0.2, 0, 0.12], shinL: [1.72], shinR: [1.42 + st * 0.3], footL: [0.5], footR: [0.62], spine: [st > 0.5 ? 0.24 : -0.26], neck: [st > 0.5 ? -0.1 : 0.12, look * 0.2], head: [0, look * 0.4], hips: [0], ...(st > 0.5 ? {} : { armL: [0.62, 0, -0.16], armR: [0.62, 0, 0.16], foreL: [-0.05], foreR: [-0.05], handL: [-0.9], handR: [-0.9] }) }, hy - J.hips[1], bench ? -0.06 : 0);
    ease(u.body.rotation, 'x', 0, A); ease(u.body.rotation, 'z', 0, A);
    if (bench) for (const s of ['L', 'R']) {
      const g = s === 'L' ? -1 : 1;
      if (desk) {
        const rest = g===side ? pause : 0;
        const key = T*(14+st*5)+g*1.34;
        const height = THREE.MathUtils.lerp(.824,.677,rest) + .008*(1-pause)*Math.sin(key)
          + .085*Math.sin(rest*Math.PI);
        reach(u,s,g*(.094+rest*.047)+.023*Math.cos(key*.24),height/k,(.425-rest*.239)/k);
        // Pronate the palms in torso space. Composing a fixed rotation
        // with the forearm bend would make the fingers point at the ceiling.
        const wrist=u['hand'+s].quaternion;
        _q.copy(u.hips.quaternion).multiply(u.spine.quaternion)
          .multiply(u['arm'+s].quaternion).multiply(u['fore'+s].quaternion).invert();
        const down=-Math.PI/2+.046+.025*Math.sin(key);
        _q.multiply(_palm.setFromAxisAngle(_x,down))
          .multiply(_palm.setFromAxisAngle(_d,g*1.43));
        wrist.slerp(_q,A);
      }
      else if (u.phone) reach(u, s, g * 0.055, hy + 0.30, 0.27);
      else reach(u, s, g * (0.10 + 0.05 * st), hy + 0.10, 0.27 + g * w * 0.3);
    }
    else if (st > 0.5) for (const s of ['L', 'R']) reach(u, s, s === 'L' ? -0.05 : 0.05, 0.36 / k, 0.36);
    return;
  }
  if (pose === 'bike') { // sat on the saddle, feet on the turning pedals, hands on the grips
    const J = u.J, hy = 1.0 / k, hz = -0.235 / k, th = J.legL[1] - J.shinL[1], sh = J.shinL[1] - J.footL[1];
    if (speed > 0.15) u.phase += dt * (0.8 + speed * 0.75);
    set({ handL: [0.35], handR: [0.35], spine: [0.42], neck: [-0.18], head: [-0.20], hips: [0] }, hy - J.legL[1], hz - J.legL[2]); u.hips.position.set(J.hips[0], J.hips[1] + hy - J.legL[1], J.hips[2] + hz - J.legL[2]);
    for (const s of ['L', 'R']) {
      const q = u.phase + (s === 'L' ? 0 : Math.PI), y = (0.285 + 0.165 * Math.cos(q) + 0.115) / k - hy, z = (-0.09 + 0.165 * Math.sin(q) - 0.095) / k - hz, d = Math.min(th + sh - 0.004, Math.hypot(y, z));
      const kn = Math.PI - Math.acos(clamp((th * th + sh * sh - d * d) / (2 * th * sh), -1, 1)), hp = Math.atan2(z, -y) + Math.acos(clamp((th * th + d * d - sh * sh) / (2 * th * d), -1, 1));
      u['leg' + s].rotation.set(-hp, 0, 0); u['shin' + s].rotation.x = kn; u['foot' + s].rotation.x = hp - kn + 0.08 - 0.10 * Math.sin(q);
      reach(u, s, (s === 'L' ? -0.285 : 0.285) / k, 1.030 / k, 0.100 / k);
    }
    ease(u.body.rotation, 'x', 0, A); ease(u.body.rotation, 'z', 0, A); return;
  }

  u.idle += dt;
  const mv = clamp(speed / 0.7, 0, 1), run = THREE.MathUtils.smoothstep(speed, 1.75, 3.65), st = u.style ?? 0.5;
  if (airborne) { // jump: legs split, arms up for balance
    set({ legL: [-0.75, 0, 0], shinL: [0.95], footL: [0.35], legR: [0.18, 0, 0], shinR: [0.65], footR: [0.5], armL: [-0.55, 0, -0.35], armR: [0.35, 0, 0.35], foreL: [-0.9], foreR: [-0.7], spine: [0.08], neck: [0], head: [0], hips: [0] });
    ease(u.body.rotation, 'x', 0.08 * run, A); ease(u.body.rotation, 'z', 0, A); return;
  }
  const J = u.J, size = J.legL[1]/.974, v = Math.min(speed/k, 7.6);
  const stride = size * (.58 + .56 * Math.min(v, 2.4) + .416 * Math.max(0,v-2.4));
  const duty = .548 - .066 * THREE.MathUtils.smoothstep(v,1.25,2.25)*(1-run) - run * (.254 + .075*THREE.MathUtils.smoothstep(v,3.7,7.4));
  const tau = Math.PI * 2;
  u.phase = (u.phase + tau * Math.min(distance/k, 8*dt) / stride) % tau;
  const q = u.phase, T = u.idle;
  const a = u.air > 0 ? A : mv < 1 ? Math.min(1, dt * 9) : 1; u.air = Math.max(0, (u.air || 0) - dt);
  const put = (n, x, y = 0, z = 0) => { const r = u[n].rotation; r.x += (x - r.x) * a; r.y += (y - r.y) * a; r.z += (z - r.z) * a; };
  const rest = 1 - mv, sway = Math.sin(T * 0.37 + st * 9) * rest, breathe = Math.sin(T * 1.5) * 0.012 * rest;
  const thigh = u.shinL.position.length(), shin = u.footL.position.length();
  // Reverse the arms as each shoe passes under the body. The flight
  // phase shortens support in a sprint, so the arm swing leads foot strike.
  const counter = q + Math.PI * (.5 - duty);
  const twist = Math.cos(counter) * mv * (.079 + .064*run);
  const roll = Math.sin(q) * mv * .031 + sway * .024;
  const contact = Math.cos(2*q - tau*duty);
  // During a walk the pelvis crests over the supporting foot. In a run
  // the knee compresses at midstance and the crest is in the flight phase.
  let hipY = J.legL[1] - .017 - mv * (.043 + run*.019 - (.027 - .066*run)*contact);
  const makeFoot = () => ({
    ground: 0,
    thighRest: Math.atan2(u.shinL.position.z, -u.shinL.position.y),
    shinRest: Math.atan2(u.footL.position.z, -u.footL.position.y)
  });
  const hallStair = world?.rotunda?.stairView(p.position);
  const stairs = world?.eastRooms?.stairView() || hallStair || world?.cox?.commons?.stairWeight(p.position) || 0;
  const feet = u.feet ||= [makeFoot(), makeFoot()];
  for (let i = 0; i < 2; i++) {
    const foot = feet[i], sg = i*2-1;
    footPath(foot, (q/tau + .5*i) % 1, stride, duty, mv, run, J.footL[1]);
    let height = 0;
    if (world) {
      const {x,z} = p.position, si = Math.sin(p.rotation.y), co = Math.cos(p.rotation.y);
      const across = sg * (.13 - .055*mv), forward = foot.z + .044;
      // At a riser the heel and toe can be on different steps. Target
      // the higher one and add clearance while the shoe swings through.
      const fx = x + k*(across*co + forward*si), fz = z + k*(forward*co - across*si);
      const stairZ=hallStair || world.lower?.stair(x,z);
      const toe = stairs * k * (.057 + Math.abs(si)*.069);
      const ground = world.eastRooms?.footHeight(fx,fz) ?? world.groundHeight(fx + (stairZ?0:toe), fz + (hallStair?world.rotunda.stairDirection(p.position)*toe:stairZ?toe:0), surface);
      height = clamp((ground-surface)/k,-.14,.17+.16*stairs);
      if (stairs) {
        const swing = Math.max(0, ((q/tau + .5*i) % 1 - duty)/(1-duty));
        foot.y += .104*stairs*mv*Math.sin(swing*Math.PI);
      }
    }
    ease(foot, 'ground', height, 1-Math.exp(-(29+stairs*18)*dt));
    foot.y += foot.ground;
    const flat = Math.min(Math.abs(foot.z + sg*twist*.109), size*(.356-.055*run));
    const reach = Math.sqrt(Math.max(0,(thigh+shin-.003)**2 - flat*flat));
    hipY = Math.min(hipY, reach + foot.y - sg * roll * .109);
  }
  solveLeg(put, 'L', feet[0], thigh, shin, hipY, twist, roll, mv, sway);
  solveLeg(put, 'R', feet[1], thigh, shin, hipY, twist, roll, mv, sway);
  for (const [s, o, sg] of [['L', 0, -1], ['R', Math.PI, 1]]) {
    const armPhase = counter + o - .11;
    const el = .16 + .10*st + mv*.16 + run*(.855 + .11*Math.sin(armPhase));
    const ar = Math.cos(armPhase) * (.365 + run*.48) * mv;
    if (u.phone && s === 'R' && run < 0.2) { put('armR', -0.42, 0, -0.02); put('foreR', -1.30, 0, -0.30); put('handR', -0.05, 1.05, 0); } else if (u.talk && rest > 0.9 && s === (st > 0.5 ? 'R' : 'L')) { // talking with one hand
      const g = THREE.MathUtils.smoothstep(Math.sin(T * 0.55 + st * 23), 0.0, 0.5); put('arm' + s, -0.06 - 0.34 * g + 0.05 * g * Math.sin(T * 3.1), 0, sg * (0.05 + 0.10 * g)); put('fore' + s, -0.30 - 1.05 * g + 0.20 * g * Math.sin(T * 4.3 + st), 0, 0); put('hand' + s, 0.1 * g, 0, 0);
    } else { put('arm' + s, ar + .02 + run * .27, 0, sg * (.064 + run * .145 + .055 * Math.max(0, ar))); put('fore' + s, -el - Math.max(0, -ar) * 0.55, 0, -sg * run * .215); put('hand' + s, -0.08); }
  }
  const tw = Math.cos(counter - .06) * mv, look = Math.sin(T * 0.23 + st * 20) * Math.sin(T * 0.11 + st * 5);
  if(u.teaching) {
    const point=THREE.MathUtils.smoothstep(Math.sin(T*.84),-.42,.58);
    put('armR',-.21-.27*point,.14,.28+point*1.59);
    put('foreR',-.73+point*.59);
    put('armL',-.23,-.13,-.21);
    put('foreL',-.78+.21*Math.sin(2*T));
  }
  put('hips', 0, twist, roll);
  const bank = -(u.steerLean || 0) * mv * (.075 + run*.18);
  put('spine', mv * .035 + run * .175 + breathe, -tw * (.194 + run * .186), bank - roll);
  put('neck', (u.phone ? 0.24 : 0) - breathe - run * 0.07, tw * .04 + look * 0.16 * (rest + 0.35) * (u.phone ? 0.1 : 1)); put('head', (u.phone ? 0.24 : 0) - run * 0.08, tw * .035 + look * 0.26 * (rest + 0.35) * (u.phone ? 0.1 : 1), sway * 0.03);
  ease(u.hips.position, 'y', J.hips[1] + hipY - J.legL[1], a);
  ease(u.hips.position, 'z', J.hips[2], A);
  u.hips.position.x = -Math.sin(q) * .018 * mv + sway * .022;
  ease(u.body.rotation, 'x', 0, A); ease(u.body.rotation, 'z', 0, A);
}

/** Wave both arms (celebration / tagging). */
export function cheer(p, t) {
  const u = p.userData, w = Math.sin(t * 9 + (u.style || 0) * 6);
  u.armL.rotation.set(-2.75 + w * 0.16, 0, -0.32); u.armR.rotation.set(-2.75 - w * 0.16, 0, 0.32);
  u.foreL.rotation.set(-0.45 - w * 0.3, 0, 0); u.foreR.rotation.set(-0.45 + w * 0.3, 0, 0);
}
