// Draws many plain things in one go. A graphics card copes with thousands of shapes, but each
// separate object costs the processor time in every frame, twice over with its shadow. So what
// shares a material is gathered here and shown, hidden or moved inside its batch.
import * as THREE from 'three';

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const place = new THREE.Matrix4(), turn = new THREE.Quaternion(), at = new THREE.Vector3(), scale = new THREE.Vector3();

// Boxes that stand still: [{ position, size }]. `show(i, on)` hides or shows one of them.
// Any other `geometry` keeps its own size unless its items have one.
export function createBoxBatch(items, material, { geometry = unitBox.clone(), castShadow = true } = {}) {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length), shown = items.map(() => true);
  mesh.castShadow = castShadow; mesh.receiveShadow = true;
  const put = (i, on) => mesh.setMatrixAt(i, on ? place.compose(at.set(...items[i].position), turn.identity(), scale.set(...(items[i].size ?? [1, 1, 1]))) : place.makeScale(0, 0, 0));
  items.forEach((_, i) => put(i, true));
  mesh.computeBoundingSphere();   // while everything is shown, so hiding one never shrinks it
  return {
    mesh,
    show(i, on) { if (shown[i] === on) return; shown[i] = on; put(i, on); mesh.instanceMatrix.needsUpdate = true; },
  };
}

// Shapes that differ and move: `meshes` keep their place in the scene and say where things are,
// but are no longer drawn themselves. Each can have its own colour.
export function createShapeBatch(meshes, material) {
  const count = name => meshes.reduce((sum, { geometry }) => sum + (name === 'index' ? geometry.index : geometry.attributes.position).count, 0);
  const batch = new THREE.BatchedMesh(meshes.length, count('position'), count('index'), material);
  batch.castShadow = batch.receiveShadow = true; batch.frustumCulled = false; batch.sortObjects = false;   // it culls each shape itself
  const seen = meshes.map(mesh => {
    const id = batch.addInstance(batch.addGeometry(mesh.geometry));
    mesh.layers.disableAll(); batch.setColorAt(id, material.color.clone().setHex(0xffffff));
    return { id, matrix: new THREE.Matrix4().makeScale(0, 0, 0), visible: true, color: 0xffffff };
  });
  return {
    mesh: batch,
    // `mesh.matrixWorld` must be up to date.
    sync(i, visible, color = null) {
      const was = seen[i], { matrixWorld } = meshes[i];
      if (was.visible !== visible) { was.visible = visible; batch.setVisibleAt(was.id, visible); }
      if (!visible) return;
      if (!was.matrix.equals(matrixWorld)) { was.matrix.copy(matrixWorld); batch.setMatrixAt(was.id, matrixWorld); }
      if (color && was.color !== color.getHex()) { was.color = color.getHex(); batch.setColorAt(was.id, color); }
    },
  };
}
