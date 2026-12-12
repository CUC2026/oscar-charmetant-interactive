// Packs the three landmarks for the night version of the site: geometry only (colours are set in code), simplified, compressed.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, unpartition, flatten, join } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import fs from 'node:fs';
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const [src, out, ratio, keep] = process.argv.slice(2);
const doc = await io.read(src), root = doc.getRoot();
if (keep) { const re = new RegExp(keep), ok = new Set();
  for (const n of root.listNodes()) if (re.test(n.getName())) { let p = n; while (p) { ok.add(p); p = p.getParentNode(); } n.traverse(c => ok.add(c)); }
  for (const n of root.listNodes()) if (!ok.has(n)) n.dispose(); }
for (const t of root.listTextures()) t.dispose();
const one = doc.createMaterial('stone');
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) { p.setMaterial(one); for (const s of p.listSemantics()) if (s !== 'POSITION') p.setAttribute(s, null); }
await doc.transform(unpartition(), flatten(), join(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: +ratio, error: 0.004 }), prune(), dedup());
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(out, doc);
let tri = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) tri += p.getIndices().getCount() / 3;
console.log(out.split('/').pop(), Math.round(fs.statSync(out).size / 1024) + ' KB', tri + ' triangles');
