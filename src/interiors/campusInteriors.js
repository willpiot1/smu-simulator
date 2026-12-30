// Door coordinates follow the portico centre lines in landmarks.js, just outside
// the collision polygon. Local +Z points back to the exit in every hall.
function hall(name, cx, cz, door, lobby, room, load, depth = 16, arrival = 1) {
  return { name, cx, cz, door, lobby, room, load, depth, arrival };
}

export const interiors = [
  hall('Fondren Library',114.4,101.1,[65.15,135.52,-1.6],'Grand Atrium','Centennial Reading Room',()=>import('./fondrenLibrary.js'),21,5),
  hall('Perkins Chapel',-128.1,631.1,[-123.57,622,3.12],'Narthex','Sanctuary',()=>import('./perkinsChapel.js'),16,7),
  hall('Hughes-Trigg Student Center',138,204.8,[135.05,234.9,-.03],'Student Commons','Commons & Varsity',()=>import('./hughesTrigg.js'),16,3),
  hall('Meadows Museum',35.1,777.5,[11.66,786.78,-1.595],'Grand Lobby','Spanish Galleries',()=>import('./meadowsMuseum.js'),18,2),
  hall('Moody Coliseum',380.5,548.2,[328.9,558.69,-1.577],'Concourse','David B. Miller Court',()=>import('./moodyColiseum.js'),32,7),
  hall('McFarlin Memorial Auditorium',-112.6,135,[-102.92,135.24,1.537],'Marble Foyer','Main Theater',()=>import('./mcfarlinAuditorium.js'),21,11),
];

export function campusInteriors({ world, player, games, input }, scene, ui, renderer, camera) {
  let pending;
  function leave() {
    pending = null;
    const old = world.interior;
    if (!old) return;
    world.interior = null;
    player.scene = scene;
    scene.add(player.model);
    old.dispose();
    player.teleport(...old.site.door);
    document.body.classList.remove('inHall');
    ui.prompt(null);
  }

  async function enter(site, direct = false) {
    const ticket = pending = {};
    let next;
    try {
      const module = await site.load();
      if (ticket !== pending) return;
      next = module.build(site);
      await renderer.compileAsync(next.scene, camera);
      if (ticket !== pending || games.current || player.flying || player.iron.active) {
        next.dispose();
        return;
      }
      leave();
      player.dismount();
      world.interior = next;
      player.scene = next.scene;
      next.scene.add(player.model);
      player.teleport(site.cx, site.cz + (direct ? site.arrival : site.depth - 4), Math.PI);
      player.camPitch = -.045;
      if (direct && site.depth===32) player.camPitch = -.21;
      document.body.classList.add('inHall');
      ui.hideOffer();
      ui.areaTitle(site.name, direct ? site.room : site.lobby);
    } catch (error) {
      if (world.interior === next && next) leave();
      else next?.dispose();
      console.error(error);
      ui.banner('Could not open ' + site.name, 'Check your connection and try again');
    } finally {
      if (ticket === pending) pending = null;
    }
  }

  function update() {
    const active = world.interior;
    const {x,z,y} = player.pos;
    let door;
    if (active) {
      if (Math.abs(x-active.exit.x)<2 && z>active.exit.z-2.5) door = active.site;
    } else if (!games.current && !player.riding && !player.flying && !player.iron.active) {
      for (const site of interiors) {
        const [a,b] = site.door;
        if (Math.abs(x-a)<4 && (x-a)**2+(z-b)**2<16 && Math.abs(y-world.groundHeight(a,b))<2) door = site;
      }
    }
    if (door && input.hit('KeyE')) {
      input.pressed.delete('KeyE');
      if (!pending) active ? leave() : enter(door);
      ui.prompt(null);
      return true;
    }
    if (door || active || (pending && !games.current)) {
      ui.prompt(pending || !door ? null : 'E', active ? 'Exit to campus' : 'Enter ' + door?.name);
      return true;
    }
    return false;
  }
  return { enter, leave, update };
}
