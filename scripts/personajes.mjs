// Junta los conjuntos de Quaternius (CC0) en un archivo por cuerpo, con un solo esqueleto, los
// vértices soldados y solo los movimientos que usa el juego.
// Uso: node scripts/personajes.mjs <carpeta con Male_*.glb y Female_*.glb> <carpeta de salida>
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [, , from, to] = process.argv;
const CLIPS = ['Idle_Neutral', 'Walk', 'Run'];
const SLOTS = { Head: 'head', Body: 'top', Legs: 'legs', Pants: 'legs', Feet: 'feet' };
const ARRAYS = { 5126: Float32Array, 5123: Uint16Array, 5121: Uint8Array, 5125: Uint32Array };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function read(file) {
  const bytes = readFileSync(file);
  const length = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.toString('utf8', 20, 20 + length));
  const bin = bytes.subarray(28 + length);
  const accessor = (i) => {
    const { bufferView, byteOffset = 0, componentType, count, type } = json.accessors[i];
    const { byteOffset: start = 0, byteStride } = json.bufferViews[bufferView];
    const Kind = ARRAYS[componentType];
    const size = WIDTH[type] * Kind.BYTES_PER_ELEMENT;
    if (byteStride && byteStride !== size) throw new Error(`${file}: datos entrelazados`);
    const at = bin.byteOffset + start + byteOffset;
    return new Kind(bin.buffer.slice(at, at + size * count));
  };
  return { json, accessor };
}

for (const [prefix, name] of [
  ['Male_', 'hombre'],
  ['Female_', 'mujer'],
]) {
  const files = readdirSync(from).filter(
    (file) => file.startsWith(prefix) && file.endsWith('.glb'),
  );
  const chunks = [];
  let size = 0;
  const out = { asset: { version: '2.0', generator: 'scripts/personajes.mjs' }, scene: 0 };
  Object.assign(out, {
    nodes: [],
    meshes: [],
    materials: [],
    accessors: [],
    bufferViews: [],
    animations: [],
  });
  const put = (array, type, extra = {}, target) => {
    const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
    const pad = (4 - (bytes.length % 4)) % 4;
    out.bufferViews.push({
      buffer: 0,
      byteOffset: size,
      byteLength: bytes.length,
      ...(target && { target }),
    });
    chunks.push(bytes, Buffer.alloc(pad));
    size += bytes.length + pad;
    const componentType = Number(Object.keys(ARRAYS).find((key) => array instanceof ARRAYS[key]));
    const count = array.length / WIDTH[type];
    out.accessors.push({
      bufferView: out.bufferViews.length - 1,
      componentType,
      count,
      type,
      ...extra,
    });
    return out.accessors.length - 1;
  };
  const materials = new Map();
  files.forEach((file, i) => {
    const { json, accessor } = read(join(from, file));
    if (i === 0) {
      // El esqueleto y los movimientos, del primero: son iguales en todos.
      const skin = json.skins[0];
      const kept = json.nodes
        .map((node, old) => ({ node, old }))
        .filter(({ node }) => node.mesh === undefined);
      const place = new Map(kept.map(({ old }, now) => [old, now]));
      out.nodes = kept.map(({ node: { children, ...node } }) => {
        const own = children?.filter((child) => place.has(child)).map((child) => place.get(child));
        return { ...node, ...(own?.length && { children: own }) };
      });
      out.scenes = [{ nodes: json.scenes[0].nodes.map((node) => place.get(node)) }];
      out.skins = [
        {
          joints: skin.joints.map((joint) => place.get(joint)),
          inverseBindMatrices: put(accessor(skin.inverseBindMatrices), 'MAT4'),
        },
      ];
      for (const clip of json.animations.filter(({ name: title }) => CLIPS.includes(title))) {
        const samplers = clip.samplers.map(({ input, output, interpolation }) => {
          const times = accessor(input);
          const { type } = json.accessors[output];
          const range = { min: [times[0]], max: [times.at(-1)] };
          return {
            input: put(times, 'SCALAR', range),
            output: put(accessor(output), type),
            interpolation,
          };
        });
        const channels = clip.channels.map(({ sampler, target }) => ({
          sampler,
          target: { ...target, node: place.get(target.node) },
        }));
        out.animations.push({ name: clip.name, samplers, channels });
      }
    }
    const outfit = file.slice(prefix.length, -4).replace('_', '');
    for (const node of json.nodes) {
      const slot = SLOTS[node.name.split('_').at(-1)];
      if (node.mesh === undefined || node.skin === undefined || !slot) continue;
      const primitives = json.meshes[node.mesh].primitives.map(
        ({ attributes, indices, material }) => {
          const [points, joints, weights] = ['POSITION', 'JOINTS_0', 'WEIGHTS_0'].map((key) =>
            accessor(attributes[key]),
          );
          const share =
            weights instanceof Float32Array
              ? 255
              : weights instanceof Uint16Array
                ? 255 / 65535
                : 1;
          const known = new Map();
          const welded = { points: [], joints: [], weights: [] };
          const index = accessor(indices).map((old) => {
            const [point, joint, weight] = [
              points.slice(old * 3, old * 3 + 3),
              joints.slice(old * 4, old * 4 + 4),
              weights.slice(old * 4, old * 4 + 4),
            ];
            const key = [...point].map((n) => n.toFixed(5)).join();
            if (!known.has(key)) {
              known.set(key, known.size);
              welded.points.push(...point);
              welded.joints.push(...joint);
              const round = [...weight].map((n) => Math.round(n * share));
              round[0] += 255 - round.reduce((sum, n) => sum + n, 0);
              welded.weights.push(...round);
            }
            return known.get(key);
          });
          const { name: title, pbrMetallicRoughness } = json.materials[material];
          if (!materials.has(title)) {
            materials.set(title, out.materials.length);
            const [r, g, b] = pbrMetallicRoughness.baseColorFactor ?? [1, 1, 1];
            const metal = title === 'Gold' || title === 'Earrings' || title === 'Metal' ? 0.6 : 0;
            out.materials.push({
              name: title,
              pbrMetallicRoughness: {
                baseColorFactor: [r, g, b, 1],
                metallicFactor: metal,
                roughnessFactor: metal ? 0.4 : 0.8,
              },
            });
          }
          const flat = new Float32Array(welded.points);
          const axis = (pick, a) =>
            pick(...welded.points.filter((_, k) => k % 3 === a).map(Math.fround));
          const range = {
            min: [0, 1, 2].map((a) => axis(Math.min, a)),
            max: [0, 1, 2].map((a) => axis(Math.max, a)),
          };
          return {
            attributes: {
              POSITION: put(flat, 'VEC3', range, 34962),
              JOINTS_0: put(new Uint8Array(welded.joints), 'VEC4', {}, 34962),
              WEIGHTS_0: put(new Uint8Array(welded.weights), 'VEC4', { normalized: true }, 34962),
            },
            indices: put(new Uint16Array(index), 'SCALAR', {}, 34963),
            material: materials.get(title),
          };
        },
      );
      out.meshes.push({ name: `${slot}_${outfit}`, primitives });
      out.nodes.push({ name: `${slot}_${outfit}`, mesh: out.meshes.length - 1, skin: 0 });
      out.scenes[0].nodes.push(out.nodes.length - 1);
    }
  });
  out.buffers = [{ byteLength: size }];
  let json = Buffer.from(JSON.stringify(out));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, ' ')]);
  const head = (length, kind) => {
    const bytes = Buffer.alloc(8);
    bytes.writeUInt32LE(length, 0);
    bytes.write(kind, 4, 'latin1');
    return bytes;
  };
  const start = Buffer.alloc(12);
  start.write('glTF', 0, 'latin1');
  start.writeUInt32LE(2, 4);
  start.writeUInt32LE(28 + json.length + size, 8);
  writeFileSync(
    join(to, `${name}.glb`),
    Buffer.concat([start, head(json.length, 'JSON'), json, head(size, 'BIN\0'), ...chunks]),
  );
  console.log(name, files.length, 'conjuntos,', Math.round((28 + json.length + size) / 1024), 'KB');
}
