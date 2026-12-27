<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  view: { type: String, default: 'building' }, floors: { type: Number, default: 5 },
  levels: { type: Number, default: 4 }, selectedLevel: { type: Number, default: 1 },
  diameter: { type: Number, default: 20 }, otherDiameter: { type: Number, default: null },
  groups: { type: Array, default: () => [] }, locale: { type: String, default: 'fa' },
})
const emit = defineEmits(['select-level'])
const angle = ref(0.67), tilt = ref(0.41), scaleFactor = ref(1)
const limit = (n, min, max) => Math.max(min, Math.min(max, n))
function rotate(n) { angle.value += n }
function elevate(n) { tilt.value = limit(tilt.value + n, 0.15, 1.1) }
function zoom(n) { scaleFactor.value = limit(scaleFactor.value - n, 0.72, 1.4) }
function reset() { angle.value = 0.67; tilt.value = 0.41; scaleFactor.value = 1 }
defineExpose({ rotate, elevate, zoom, reset })

// Orthographic, interactive fallback for browsers without WebGL.
const drawing = computed(() => {
  const a = angle.value, t = tilt.value
  const ca = Math.cos(a), sa = Math.sin(a), ct = Math.cos(t), st = Math.sin(t)
  const shapes = []
  const project = ([x, y, z]) => {
    const depth = x * sa + z * ca
    return [x * ca - z * sa, y * ct - depth * st, depth * ct + y * st]
  }
  function polygon(points, fill, stroke = 'none', level = 0, opacity = 1) {
    shapes.push({ type: 'polygon', points: points.map(project), fill, stroke, level, opacity })
  }
  function line(from, to, color, width = 1, level = 0) {
    shapes.push({ type: 'line', points: [project(from), project(to)], color, width, level })
  }
  function box(x, y, z, w, h, d, colors, level = 0, opacity = 1) {
    const p = [[x-w/2,y-h/2,z-d/2],[x+w/2,y-h/2,z-d/2],[x+w/2,y-h/2,z+d/2],[x-w/2,y-h/2,z+d/2],
      [x-w/2,y+h/2,z-d/2],[x+w/2,y+h/2,z-d/2],[x+w/2,y+h/2,z+d/2],[x-w/2,y+h/2,z+d/2]]
    const faces = [[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7],[4,5,6,7]]
    faces.forEach((face, i) => polygon(face.map((j) => p[j]), colors[i], '#71927e', level, opacity))
  }
  function collar(x, y, z, size, color, level) {
    const r = size / 2
    for (const [p, q] of [ [[-r,-r],[r,-r]], [[r,-r],[r,r]], [[r,r],[-r,r]], [[-r,r],[-r,-r]] ])
      line([x+p[0],y,z+p[1]], [x+q[0],y,z+q[1]], color, 3, level)
  }
  if (props.view === 'building') {
    const floors = limit(Math.round(props.floors || 5), 1, 10)
    const levels = limit(Math.round(props.levels || 0), 0, floors + 1)
    const groups = props.groups.filter((g) => g.members > 0 && g.bars > 0)
    const members = groups.reduce((sum, g) => sum + g.members, 0)
    const shown = Math.min(members, 16)
    const cols = Math.max(1, Math.ceil(Math.sqrt(shown * 4 / 3)))
    const rows = Math.max(1, Math.ceil(shown / cols))
    const width = Math.max(4, (cols - 1) * 2.1 + 2.2), depth = Math.max(3, (rows - 1) * 2.1 + 2.2)
    const height = floors * 2.45
    const slab = ['#9db6a4','#b0c7b6','#a5bdaa','#90ac98','#d8e6d9']
    const highlighted = ['#bd8958','#d19b66','#c9915c','#b47e4d','#f0c897']
    box(0, -0.65, 0, width + 1.7, 0.3, depth + 1.7, ['#a8bfae','#bed1c2','#adc5b3','#9eb9a6','#dae9dd'])
    for (let x = -width/2; x <= width/2; x++) line([x,-0.48,-depth/2],[x,-0.48,depth/2],'#abc2b1',0.65)
    for (let z = -depth/2; z <= depth/2; z++) line([-width/2,-0.48,z],[width/2,-0.48,z],'#abc2b1',0.65)
    const selectedMark = Math.min(levels, Math.floor((props.selectedLevel - 0.5) / Math.max(1, props.levels) * levels) + 1)
    const chosenSlab = Math.round(floors * selectedMark / (levels + 1))
    for (let f = 0; f <= floors; f++) {
      const mark = limit(Math.round(f * (levels + 1) / floors), 1, Math.max(1, levels))
      const level = Math.max(1, Math.round(mark / Math.max(1, levels) * (props.levels || 1)))
      box(0, f * 2.45 - 0.08, 0, width, 0.15, depth, levels && f === chosenSlab ? highlighted : slab, level, 0.62)
      if (f) {
        for (let r = 0; r < rows; r++) box(0, f*2.45-0.24, (r-(rows-1)/2)*2.1, width-0.3, 0.25, 0.22, slab, level, 0.48)
        for (let c = 0; c < cols; c++) box((c-(cols-1)/2)*2.1, f*2.45-0.24, 0, 0.22, 0.25, depth-0.3, slab, level, 0.48)
      }
    }
    for (let m = 0; m < shown; m++) {
      const x = (m % cols - (cols-1)/2) * 2.1, z = (Math.floor(m/cols) - (rows-1)/2) * 2.1
      let offset = m * members / shown
      const group = groups.find((g) => { offset -= g.members; return offset < 0 }) || groups[0]
      if (!group) continue
      box(x, -0.37, z, 1.15, 0.22, 1.15, slab, 0, 0.8)
      const bars = limit(Math.round(group.bars), 1, 12)
      for (let b = 0; b < bars; b++) {
        const theta = b * Math.PI * 2 / bars + Math.PI / 4
        const bx = x + Math.cos(theta) * 0.32, bz = z + Math.sin(theta) * 0.32
        for (let f = 0; f < floors; f++) line([bx,f*2.45,bz],[bx,(f+1)*2.45,bz],'#506e5e', 1.5 * (group.diameter || 20)/20)
      }
      for (let f = 0; f < floors; f++) collar(x, f*2.45+0.32, z, 0.75, '#769282', 0)
      for (let l = 1; l <= levels; l++) collar(x, height*l/(levels+1), z, 0.81,
        l === selectedMark ? '#e08b36' : '#c17a35', Math.max(1, Math.round(l / levels * props.levels)))
    }
  } else {
    const radii = [props.diameter, props.otherDiameter || props.diameter].map((d) => 0.35 * limit(d || 20, 18, 32) / 20)
    const jointRadius = Math.max(...radii) * 1.2
    const axis = [0.78, 0.626, 0], side = [-0.626, 0.78, 0], up = [0, 0, 1]
    function point(y, r, phi) { return axis.map((v, i) => v*y + r*(side[i]*Math.cos(phi) + up[i]*Math.sin(phi))) }
    function cylinder(start, end, r1, r2, palette, slant = 0) {
      const sides = 18
      for (let i = 0; i < sides; i++) {
        const p = i*Math.PI*2/sides, q = (i+1)*Math.PI*2/sides
        polygon([point(start+slant*Math.sin(p),r1,p),point(start+slant*Math.sin(q),r1,q),
          point(end+slant*Math.sin(q),r2,q),point(end+slant*Math.sin(p),r2,p)], palette[Math.floor(i/3)%palette.length])
      }
      polygon(Array.from({length:sides}, (_, i) => point(start+slant*Math.sin(i*Math.PI*2/sides),r1,i*Math.PI*2/sides)), palette[0], '#4a6755')
      polygon(Array.from({length:sides}, (_, i) => point(end,r2,i*Math.PI*2/sides)), palette[1], '#4a6755')
    }
    const steel = ['#526f5f','#688575','#87a18f','#789583','#607d6b','#4a6756']
    const rib = ['#688572','#87a38e','#9db39f','#91aa98','#72917d','#557461']
    const joint = ['#ad6527','#c77c32','#f3ac5b','#e79845','#cb7d30','#ad6427']
    cylinder(-4.3,-0.6,radii[0],radii[0],steel); cylinder(0.6,4.3,radii[1],radii[1],steel)
    for (let i = 0; i < 13; i++) for (const sign of [-1,1]) {
      const y = sign*(0.7+i*0.28), radius = radii[sign < 0 ? 0 : 1]
      cylinder(y-0.035,y+0.035,radius*1.1,radius*1.1,rib,0.055)
    }
    cylinder(-0.6,-0.06,radii[0],jointRadius,joint)
    cylinder(-0.06,0.06,jointRadius,jointRadius,joint)
    cylinder(0.06,0.6,jointRadius,radii[1],joint)
  }
  if (!shapes.length) return []
  const all = shapes.flatMap((s) => s.points)
  const minX = Math.min(...all.map((p) => p[0])), maxX = Math.max(...all.map((p) => p[0]))
  const minY = Math.min(...all.map((p) => p[1])), maxY = Math.max(...all.map((p) => p[1]))
  const scale = Math.min(466 / Math.max(1, maxX-minX), 324 / Math.max(1, maxY-minY)) * scaleFactor.value
  const cx = (minX+maxX)/2, cy = (minY+maxY)/2
  const screen = (p) => [260+(p[0]-cx)*scale, 190-(p[1]-cy)*scale]
  return shapes.map((shape) => ({ ...shape, depth: shape.points.reduce((sum,p) => sum+p[2],0)/shape.points.length,
    coords: shape.points.map(screen) })).sort((x,y) => x.depth-y.depth)
})
let drag = null
function down(event) {
  if (event.button !== 0) return
  drag = { x: event.clientX, y: event.clientY, a: angle.value, t: tilt.value, level: Number(event.target.dataset.level) || 0, moved: false }
  event.currentTarget.setPointerCapture(event.pointerId)
}
function move(event) {
  if (!drag) return
  const dx = event.clientX-drag.x, dy = event.clientY-drag.y
  if (Math.hypot(dx,dy) > 5) drag.moved = true
  if (drag.moved) { angle.value = drag.a-dx*0.008; if (event.pointerType !== 'touch') tilt.value = limit(drag.t+dy*0.004,0.15,1.1) }
}
function up(event) {
  if (drag && !drag.moved && drag.level && event.type === 'pointerup') emit('select-level', drag.level)
  drag = null
}
</script>

<template>
  <svg class="projected-model" viewBox="0 0 520 380" role="img" :aria-label="locale === 'en'
    ? (view === 'building' ? 'Interactive building schematic' : 'Interactive rebar joint schematic')
    : (view === 'building' ? 'نمای تعاملی شماتیک ساختمان' : 'نمای تعاملی شماتیک اتصال میلگرد')"
    @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up">
    <template v-for="(shape, index) in drawing" :key="index">
      <polygon v-if="shape.type === 'polygon'" :points="shape.coords.map((p) => p.join(',')).join(' ')" :fill="shape.fill" :stroke="shape.stroke" :opacity="shape.opacity" stroke-width=".6" :data-level="shape.level"/>
      <line v-else :x1="shape.coords[0][0]" :y1="shape.coords[0][1]" :x2="shape.coords[1][0]" :y2="shape.coords[1][1]" :stroke="shape.color" :stroke-width="shape.width" stroke-linecap="round" :data-level="shape.level"/>
    </template>
  </svg>
</template>

<style scoped>
.projected-model { width: 100%; height: 100%; display: block; cursor: grab; touch-action: pan-y; }
.projected-model:active { cursor: grabbing; }
</style>
