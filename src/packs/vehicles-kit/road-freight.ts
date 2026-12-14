// Catalogue-compatible loader entry for the Vehicles subject's highway equipment.
import { Mesh } from 'three';
import { col, defineAsset, mergeColored, sel } from './_shared/modeling';
import { createRoadFreight, type FreightKind } from './_shared/road-freight';

export const { info, create } = defineAsset({
  id: 'road-freight',
  title: 'Articulated road freight',
  summary: 'Highway tractor with a fifth wheel, a box semitrailer and a stake-pocket flatbed.',
  tags: ['truck', 'road', 'trailer', 'cargo'],
  parameters: {
    lod: sel('Detail', 'near', ['near', 'mid', 'far']),
    kind: sel('Equipment', 'tractor', ['tractor', 'box', 'flatbed']),
    paintColor: col('Body paint', '#a94231'),
    trimColor: col('Trim', '#f2e8cc'),
  },
  defaults(values, _changed, touched) {
    if (!touched.has('paintColor')) values.paintColor = values.kind === 'tractor' ? '#a94231' : '#286573';
  },
  build(assembly, values) {
    const unit = createRoadFreight(
      values.kind as FreightKind,
      String(values.paintColor),
      String(values.trimColor),
    );
    if (values.lod !== 'near') {
      // The street submits one fixed and one recolourable mesh per equipment type.
      // Bake articulated pivots at rest in the same ground frame as their live sockets.
      unit.object.updateMatrixWorld(true);
      const surfaces = new Map<string, Mesh[]>();
      unit.object.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        const group = surfaces.get(node.name) ?? [];
        group.push(node);
        surfaces.set(node.name, group);
      });
      for (const [name, pieces] of surfaces) {
        const owned = pieces.map((mesh) => mesh.geometry.clone().applyMatrix4(mesh.matrixWorld));
        const geometry = assembly.own(mergeColored(owned));
        const batch = new Mesh(geometry, pieces[0].material);
        batch.name = name;
        batch.castShadow = batch.receiveShadow = true;
        for (const mesh of pieces) mesh.removeFromParent();
        for (const item of owned) item.dispose();
        unit.object.add(batch);
      }
    }
    assembly.root.add(unit.object);
    Object.assign(assembly.parts, unit.parts);
    Object.assign(assembly.sockets, unit.sockets);
    assembly.own(unit);
  },
});
