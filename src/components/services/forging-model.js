import * as THREE from 'three'

const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
const colors = {
  steel: '#536E63', rib: '#789184', joint: '#D78638', active: '#F2A34F',
  concrete: '#B7CBBE', activeSlab: '#E8B77E', ground: '#D8E6DA', line: '#8EAB96',
}

// Illustrative geometry. The estimator calculates quantities independently of this model.
export function createForgingModel() {
  const root = new THREE.Group()
  const geometry = {
    box: new THREE.BoxGeometry(1, 1, 1),
    rod: new THREE.CylinderGeometry(1, 1, 1, 12),
    taperLeft: new THREE.CylinderGeometry(1, 0.75, 1, 20),
    taperRight: new THREE.CylinderGeometry(1, 0.75, 1, 20),
    ring: new THREE.TorusGeometry(1, 0.12, 6, 20).rotateX(Math.PI / 2),
  }
  const materials = Object.fromEntries(Object.entries(colors).map(([name, color]) => [name,
    new THREE.MeshStandardMaterial({ color, roughness: name === 'concrete' ? 0.86 : 0.54,
      metalness: ['steel', 'rib'].includes(name) ? 0.48 : 0.08,
      ...(name === 'concrete' ? { transparent: true, opacity: 0.65, depthWrite: false } : {}),
      ...(['joint', 'active'].includes(name) ? { emissive: '#6A3109', emissiveIntensity: name === 'active' ? 0.22 : 0.08 } : {}),
    }),
  ]))
  let batches = new Map()
  let view = { targetY: 3, height: 13, width: 9, depth: 7 }
  let visibleParts = 0
  const matrix = new THREE.Matrix4()
  const position = new THREE.Vector3()
  const scale = new THREE.Vector3()
  const rotation = new THREE.Quaternion()
  const euler = new THREE.Euler()

  function add(shape, material, x, y, z, sx, sy, sz, angles = [0, 0, 0], level = 0) {
    const key = shape + ':' + material
    if (!batches.has(key)) batches.set(key, { shape, material, matrices: [], levels: [] })
    const batch = batches.get(key)
    position.set(x, y, z)
    scale.set(sx, sy, sz)
    rotation.setFromEuler(euler.set(...angles))
    batch.matrices.push(matrix.compose(position, rotation, scale).clone())
    batch.levels.push(level)
  }
  function box(material, x, y, z, sx, sy, sz, level = 0) {
    add('box', material, x, y, z, sx, sy, sz, [0, 0, 0], level)
  }
  function clear() {
    root.traverse((object) => { if (object.isInstancedMesh) object.dispose() })
    root.clear()
    batches = new Map()
  }
  function finish() {
    for (const batch of batches.values()) {
      const mesh = new THREE.InstancedMesh(geometry[batch.shape], materials[batch.material], batch.matrices.length)
      batch.matrices.forEach((value, i) => mesh.setMatrixAt(i, value))
      mesh.instanceMatrix.needsUpdate = true
      mesh.castShadow = !['ground', 'concrete', 'line'].includes(batch.material)
      mesh.receiveShadow = true
      mesh.userData.levels = batch.levels
      root.add(mesh)
    }
    visibleParts = root.children.length
  }
  function collar(x, y, z, size, material, level) {
    const thickness = 0.065
    for (const side of [-1, 1]) {
      box(material, x + side * size / 2, y, z, thickness, 0.13, size + thickness, level)
      box(material, x, y, z + side * size / 2, size, 0.13, thickness, level)
    }
  }
  function building(state) {
    const floors = clamp(Math.round(state.floors || 5), 1, 10)
    const levels = clamp(Math.round(state.levels || 0), 0, 11)
    const groups = (state.groups || []).filter((group) => group.members > 0 && group.bars > 0)
    const members = groups.reduce((sum, group) => sum + group.members, 0)
    const shown = Math.min(members, 16)
    const cols = Math.max(1, Math.ceil(Math.sqrt(shown * 4 / 3)))
    const rows = Math.max(1, Math.ceil(shown / cols))
    const width = Math.max(4, (cols - 1) * 2.1 + 2.2)
    const depth = Math.max(3, (rows - 1) * 2.1 + 2.2)
    const height = floors * 2.45
    const displayLevels = Math.min(levels, floors + 1)
    const selected = clamp(state.selectedLevel || 1, 1, Math.max(1, state.levels || 1))
    const selectedMark = Math.min(displayLevels, Math.floor((selected - 0.5) / Math.max(1, state.levels || 1) * displayLevels) + 1)
    const selectedSlab = clamp(Math.round(floors * selectedMark / (displayLevels + 1)), 0, floors)
    box('ground', 0, -0.65, 0, width + 1.7, 0.3, depth + 1.7)
    for (let x = -width / 2; x <= width / 2; x += 1) box('line', x, -0.49, 0, 0.012, 0.008, depth + 1.5)
    for (let z = -depth / 2; z <= depth / 2; z += 1) box('line', 0, -0.49, z, width + 1.5, 0.008, 0.012)
    for (let floor = 0; floor <= floors; floor++) {
      const mark = clamp(Math.round(floor * (displayLevels + 1) / floors), 1, Math.max(1, displayLevels))
      const level = Math.max(1, Math.round(mark / Math.max(1, displayLevels) * (state.levels || 1)))
      box(floor === selectedSlab && displayLevels ? 'activeSlab' : 'concrete',
        0, floor * 2.45 - 0.08, 0, width, 0.15, depth, level)
      if (floor) {
        for (let row = 0; row < rows; row++) box('concrete', 0, floor * 2.45 - 0.24,
          (row - (rows - 1) / 2) * 2.1, width - 0.3, 0.25, 0.22, level)
        for (let col = 0; col < cols; col++) box('concrete', (col - (cols - 1) / 2) * 2.1,
          floor * 2.45 - 0.24, 0, 0.22, 0.25, depth - 0.3, level)
      }
    }
    for (let member = 0; member < shown; member++) {
      const x = (member % cols - (cols - 1) / 2) * 2.1
      const z = (Math.floor(member / cols) - (rows - 1) / 2) * 2.1
      let offset = member * members / shown
      const group = groups.find((item) => { offset -= item.members; return offset < 0 }) || groups[0]
      if (!group) continue
      box('concrete', x, -0.37, z, 1.15, 0.22, 1.15)
      const count = clamp(Math.round(group.bars), 1, 12)
      const radius = 0.032 * clamp((group.diameter || 20) / 20, 0.8, 1.6)
      for (let bar = 0; bar < count; bar++) {
        const angle = bar * Math.PI * 2 / count + Math.PI / 4
        add('rod', 'steel', x + Math.cos(angle) * 0.32, height / 2, z + Math.sin(angle) * 0.32,
          radius, height + 0.16, radius)
      }
      for (let floor = 0; floor < floors; floor++) collar(x, floor * 2.45 + 0.35, z, 0.75, 'rib', 0)
      for (let mark = 1; mark <= displayLevels; mark++) {
        const y = height * mark / (displayLevels + 1)
        const level = Math.max(1, Math.round(mark / displayLevels * (state.levels || 1)))
        collar(x, y, z, 0.81, mark === selectedMark ? 'active' : 'joint', level)
      }
    }
    view = { targetY: height / 2 - 0.2, height: height + 1.5, width: width + 1.7, depth: depth + 1.7 }
  }
  function detail(state) {
    const diameter = clamp(state.diameter || 20, 18, 32)
    const otherDiameter = clamp(state.otherDiameter || diameter, 18, 32)
    const radii = [0.35 * diameter / 20, 0.35 * otherDiameter / 20]
    const jointRadius = Math.max(...radii) * 1.2
    geometry.taperLeft.dispose()
    geometry.taperRight.dispose()
    geometry.taperLeft = new THREE.CylinderGeometry(jointRadius, radii[0], 1, 20)
    geometry.taperRight = new THREE.CylinderGeometry(radii[1], jointRadius, 1, 20)
    const length = 8.6
    const tilt = -0.77
    const c = Math.cos(tilt), s = Math.sin(tilt)
    function part(shape, material, y, sx, sy, sz, angle = 0) {
      add(shape, material, -s * y, 1.1 + c * y, 0, sx, sy, sz, [0, 0, tilt + angle])
    }
    for (const side of [-1, 1]) {
      const radius = radii[side < 0 ? 0 : 1]
      part('rod', 'steel', side * (length / 4 + 0.3), radius, length / 2 - 0.6, radius)
      for (let i = 0; i < 13; i++) {
        const y = side * (0.7 + i * 0.285)
        const x = -s * y, yy = 1.1 + c * y
        add('ring', 'rib', x, yy, 0, radius * 1.01, radius * 1.01, radius * 1.01, [0, 0, tilt])
      }
      part(side < 0 ? 'taperLeft' : 'taperRight', 'joint', side * 0.3, 1, 0.6, 1)
    }
    part('rod', 'active', 0, jointRadius, 0.12, jointRadius)
    view = { targetY: 1.1, height: 6.3, width: 6.3, depth: 0.8 }
  }
  return {
    root,
    get visibleParts() { return visibleParts },
    setState(state) {
      clear()
      if (state.view === 'detail') detail(state)
      else building(state)
      finish()
    },
    update() {},
    getView(aspect) {
      const halfFov = Math.tan(17 * Math.PI / 180)
      const vertical = (view.height + view.depth * 0.42) / (2 * halfFov * 0.88)
      const horizontal = (view.width + view.depth * 0.45) / (2 * halfFov * Math.max(0.5, aspect) * 0.88)
      return { targetY: view.targetY, distance: Math.max(10, vertical, horizontal) }
    },
    select(hit) { return hit.instanceId == null ? null : hit.object.userData.levels[hit.instanceId] || null },
    dispose() {
      clear()
      Object.values(geometry).forEach((item) => item.dispose())
      Object.values(materials).forEach((item) => item.dispose())
    },
  }
}
