// Cache a shortest-path tree pointing toward the current destination. Moving
// off route only requires snapping back to the nearest footpath node.
export class Directions {
  constructor(world) {
    this.world = world;
  }

  plan(end) {
    const { nodes, adj } = this.world.graph;
    const dist = new Float64Array(nodes.length).fill(Infinity);
    const next = new Int32Array(nodes.length).fill(-1);
    const queue = [[end, 0]];
    dist[end] = 0;
    while (queue.length) {
      const [u, cost] = queue.pop();
      if (cost !== dist[u]) continue;
      const [x, z] = nodes[u];
      for (const v of adj[u]) {
        const d = cost + Math.hypot(x - nodes[v][0], z - nodes[v][1]);
        if (d >= dist[v]) continue;
        dist[v] = d;
        next[v] = u;
        // Descending queue so the cheapest frontier node is popped first.
        let lo = 0, hi = queue.length;
        while (lo < hi) {
          const m = (lo + hi) >> 1;
          if (queue[m][1] > d) lo = m + 1;
          else hi = m;
        }
        queue.splice(lo, 0, [v, d]);
      }
    }
    this.next = next;
    this.dist = dist;
    this.end = end;
  }

  route(p, goal) {
    if (!goal || !this.world.graphIds.length) return null;
    const { nodes } = this.world.graph;
    const { x, z } = goal;
    const direct = Math.hypot(x - p.x, z - p.z);
    if (direct < 9) return null;
    if (x !== this.x || z !== this.z || Math.hypot(p.x-this.px, p.z-this.pz) > 3) {
      this.x = x; this.z = z;
      this.px = p.x; this.pz = p.z;
      const end = this.world.nearestNode(x, z);
      const start = this.world.nearestNode(p.x, p.z);
      this.path = null;
      // Keep the direction pin alone outside the mapped pedestrian network.
      if (start === end || Math.hypot(x-nodes[end][0], z-nodes[end][1]) > 55 ||
          Math.hypot(p.x-nodes[start][0], p.z-nodes[start][1]) > 45) return null;
      if (end !== this.end) this.plan(end);
      if (this.dist[start] > direct * 3 + 20) return null;
      const path = [];
      for (let i = start; i !== -1; i = this.next[i]) path.push(nodes[i]);
      this.path = path;
    }
    return this.path;
  }
}

// Draw in metres on the minimap and CSS pixels on the full-screen map.
// Dotted leads distinguish the uncharted last few metres at each end.
export function drawDirections(g, path, player, goal, project, unit) {
  if (!path) return;
  g.save();
  g.lineJoin = g.lineCap = 'round';
  g.beginPath();
  path.forEach(([x,z],i) => {
    const [a,b] = project(x,z);
    if (i) g.lineTo(a,b);
    else g.moveTo(a,b);
  });
  g.strokeStyle = '#332616cc'; g.lineWidth = 6*unit; g.stroke();
  g.strokeStyle = '#ffbe35'; g.lineWidth = 3.5*unit; g.stroke();
  g.setLineDash([unit, 5*unit]);
  g.beginPath();
  g.moveTo(...project(player.x,player.z)); g.lineTo(...project(...path[0]));
  g.moveTo(...project(...path[path.length-1])); g.lineTo(...project(goal.x,goal.z));
  g.stroke();
  g.restore();
}
