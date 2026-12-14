// Keep a bright centre in a lens that the traffic grid reduced to a single flat colour.
import { bakeFace, type Buffers, type Point } from "./baker";

const bands = {width:3, height:1, keys:new Uint16Array([0,1,0])};
export function lensCore(shape: Buffers, roof: boolean) {
  const { positions, colors, normals } = shape;
  if (!positions.length) return;
  const groups = new Map<number, number[]>();
  for (let i = 0; i < positions.length; i += 9) {
    const side = positions[i]+positions[i+3]+positions[i+6] > 0;
    const front = positions[i+2]+positions[i+5]+positions[i+8] > 0;
    const group = Number(!roof && side) + 2*Number(front);
    let triangles = groups.get(group);
    if (!triangles) groups.set(group, triangles = []);
    triangles.push(i);
  }
  for (const triangles of groups.values()) {
    const gain = colors[triangles[0]];
    if (triangles.some(i => colors[i] !== gain)) continue;
    const lo = [Infinity,Infinity,Infinity], hi = [-Infinity,-Infinity,-Infinity];
    for (const i of triangles) for (let v = i; v < i+9; v += 3) for (let a = 0; a < 3; a++) {
      lo[a] = Math.min(lo[a], positions[v+a]);
      hi[a] = Math.max(hi[a], positions[v+a]);
    }
    const span = hi.map((v,a) => v-lo[a]);
    const axis = span.indexOf(Math.max(...span));
    const u = (v: number) => 3*(positions[v+axis]-lo[axis])/span[axis];
    const centre = triangles.filter(i => {
      const middle = (u(i)+u(i+3)+u(i+6))/3;
      return middle > 1 && middle < 2;
    });
    // Disconnected lens islands can leave the middle third completely empty.
    if (!centre.length && triangles.length > 1 && triangles.every(i =>
      Math.max(u(i),u(i+3),u(i+6)) <= 1 || Math.min(u(i),u(i+3),u(i+6)) >= 2)) {
      const distance = (i: number) => Math.abs((u(i)+u(i+3)+u(i+6))/3-1.5);
      centre.push(triangles.reduce((best,i) => distance(i)<distance(best) ? i : best));
    }
    const rim = Math.min(.7, gain), hot = 1;
    if (centre.length && centre.length < triangles.length) {
      for (const i of triangles) colors.fill(rim,i,i+9);
      for (const i of centre) colors.fill(hot,i,i+9);
      continue;
    }
    // A single texel may already cover a whole lens. Cut across that face at its own pitch.
    for (const i of triangles) {
      const vertices = [i,i+3,i+6];
      const points = vertices.map(v => positions.slice(v,v+3) as Point);
      const out: Buffers = {positions:[],normals:[],colors:[]};
      bakeFace(points, vertices.map(v => [Math.min(2.999999,u(v)),0]), normals.slice(i,i+3) as Point, bands, key => {
        const shade = key ? hot : rim;
        return {buffer:out, color:[shade,shade,shade]};
      });
      for (const attr of ["positions","normals","colors"] as const) {
        for (let k = 0; k < 9; k++) shape[attr][i+k] = out[attr][k];
        shape[attr].push(...out[attr].slice(9));
      }
    }
  }
}
