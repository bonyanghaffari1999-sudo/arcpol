import test from 'node:test'
import assert from 'node:assert/strict'
import { createForgingModel } from '../src/components/services/forging-model.js'

const sample = {
  view: 'building', floors: 5, levels: 4, selectedLevel: 1, diameter: 20,
  groups: [{ diameter: 20, members: 12, bars: 12 }],
}
const meshWithColor = (model, color) => model.root.children.find((mesh) => mesh.material.color.getHexString() === color)

test('building responds to floor, member and bar counts', () => {
  const model = createForgingModel()
  try {
    model.setState(sample)
    const firstView = model.getView(1.3)
    assert.equal(meshWithColor(model, '536e63').count, 144)
    model.setState({ ...sample, floors: 8, levels: 7, groups: [{ diameter: 25, members: 8, bars: 6 }] })
    assert.equal(meshWithColor(model, '536e63').count, 48)
    assert.ok(model.getView(1.3).targetY > firstView.targetY)
    const mesh = model.root.children.find((item) => item.userData.levels.includes(3))
    assert.ok(mesh)
    assert.equal(model.select({ object: mesh, instanceId: mesh.userData.levels.indexOf(3) }), 3)
  } finally { model.dispose() }
})

test('joint detail reflects both diameters and disposes resources', () => {
  const model = createForgingModel()
  try {
    model.setState({ ...sample, view: 'detail', diameter: 18, otherDiameter: 32 })
    assert.ok(model.root.children.some((mesh) => mesh.geometry.type === 'CylinderGeometry' && mesh.geometry.parameters.radiusTop > 0.6))
    assert.ok(model.getView(0.9).distance > model.getView(1.5).distance)
    model.setState({ ...sample, view: 'detail', diameter: 20 })
    const tapers = model.root.children.filter((mesh) => mesh.material.color.getHexString() === 'd78638')
    assert.ok(tapers.length > 0 && tapers.every((mesh) => mesh.geometry.parameters.radiusTop <= 0.43))
  } finally { model.dispose() }
})
