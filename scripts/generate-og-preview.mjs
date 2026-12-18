import { readFile, writeFile } from 'node:fs/promises'
import * as THREE from 'three'
import { SVGRenderer } from 'three/addons/renderers/SVGRenderer.js'
import { Resvg } from '@resvg/resvg-js'
import { createBuildingModel } from '../src/components/building/building-scene.js'

class SvgNode {
  constructor(name) {
    this.name = name
    this.attributes = new Map()
    this.children = []
    this.style = {}
  }

  get childNodes() { return this.children }
  setAttribute(name, value) { this.attributes.set(name, String(value)) }
  appendChild(node) { this.children.push(node); return node }
  removeChild(node) { this.children.splice(this.children.indexOf(node), 1); return node }

  get outerHTML() {
    const style = Object.entries(this.style).filter(([, value]) => value).map(([key, value]) => `${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}:${value}`).join(';')
    const attributes = [...this.attributes, ...(style ? [['style', style]] : [])]
      .map(([key, value]) => ` ${key}="${String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;')}"`).join('')
    return `<${this.name}${attributes}>${this.children.map((child) => child.outerHTML).join('')}</${this.name}>`
  }
}

globalThis.document = { createElementNS: (_namespace, name) => new SvgNode(name) }

const palette = {
  background: '#edf0e9', soil: '#b3afa0', earth: '#8c8170', concrete: '#bebeb0', stone: '#e6e3d5',
  frame: '#658273', metal: '#42584d', glass: '#608e87', glassLight: '#a4beb2', wood: '#a77950',
  supply: '#397e88', return: '#a77950', cable: '#ba9448', light: '#fff0c5', leaf: '#52735b',
  leafLight: '#849b6f', solar: '#2f4f5a', line: '#9eaa99',
}
const width = 780
const height = 630
const scene = new THREE.Scene()
const model = createBuildingModel(palette)
model.update(8, false, [])
scene.add(model.root)
scene.add(new THREE.HemisphereLight(0xffffff, palette.earth, 2.6))
const sun = new THREE.DirectionalLight(0xfff8e9, 3.6)
sun.position.set(-12, 28, 20)
scene.add(sun)
const fill = new THREE.DirectionalLight(0xe3efff, 1.8)
fill.position.set(15, 12, -10)
scene.add(fill)

const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 180)
const targetY = 6.7
const distance = Math.max(54, 38 / camera.aspect)
const angle = 0.67
const tilt = 0.41
camera.position.set(Math.sin(angle) * distance * Math.cos(tilt), targetY + distance * Math.sin(tilt), Math.cos(angle) * distance * Math.cos(tilt))
camera.lookAt(0, targetY, 0)

const renderer = new SVGRenderer()
renderer.setQuality('high')
renderer.setPrecision(2)
renderer.setSize(width, height)
renderer.autoClear = false
renderer.render(scene, camera)
const renderedBuilding = renderer.domElement.childNodes.map((node) => node.outerHTML).join('')

const svgContents = (svg) => svg.match(/<svg\b[^>]*>([\s\S]*?)<\/svg>/)?.[1] || ''
const [footerLogo, wordmark] = await Promise.all([
  readFile(new URL('../public/images/logo-footer.svg', import.meta.url), 'utf8'),
  readFile(new URL('../public/images/logo.svg', import.meta.url), 'utf8'),
])
const watermarkMark = svgContents(footerLogo)
  .replaceAll('#FFFFFF', '#17392b')
  .replaceAll('SVGID_', 'WatermarkSVGID_')
const wordmarkMarkup = svgContents(wordmark)
const wordmarkEnglish = wordmarkMarkup.replace(/<path\b(?=[^>]*\bd="M(?:151\.5|137\.4|174\.9|170\.7|162\.2),)[^>]*\/>/g, '')
const wordmarkPersian = wordmarkMarkup.replaceAll('SVGID_', 'PersianSVGID_')

const image = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="نشان ARCPOL و نشان‌های مهندسین مشاور غفاری در کنار مدل مفهومی ساختمان پنج‌طبقه با واترمارک G">
  <defs>
    <pattern id="engineering-grid" width="36" height="36" patternUnits="userSpaceOnUse">
      <path d="M36 0H0V36" fill="none" stroke="#78917d" stroke-width="0.8" opacity="0.18"/>
    </pattern>
    <radialGradient id="model-wash" cx="52%" cy="46%" r="64%">
      <stop offset="0" stop-color="#dfe8dd"/>
      <stop offset="1" stop-color="#f6f6ef" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="#f6f6ef"/>
  <rect width="1200" height="630" fill="url(#engineering-grid)"/>
  <path d="M0 0H490L550 315 490 630H0Z" fill="#e9eee7" opacity="0.76"/>
  <circle cx="886" cy="312" r="286" fill="url(#model-wash)"/>
  <svg x="80" y="-205" width="1040" height="1040" viewBox="0 0 320 320" opacity="0.17">${watermarkMark}</svg>
  <path d="M42 42H500V588H42Z" fill="none" stroke="#d5dfd4" stroke-width="1.4"/>
  <g fill="none" stroke="#17392b" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M75 137V93L101 82L127 93V137M75 106L101 115L127 106M75 123L101 132L127 123M88 98V137M114 98V137M101 84V137"/>
    <path d="M94 94H108" stroke-width="2.5"/>
  </g>
  <text x="150" y="121" fill="#17392b" font-family="Arial, sans-serif" font-size="60" font-weight="700" letter-spacing="5">ARCPOL</text>
  <path d="M65 174H472" stroke="#b9cfb8" stroke-width="1.5"/>
  <svg x="80" y="196" width="380" height="98" viewBox="0 0 137 35">${wordmarkEnglish}</svg>
  <path d="M65 332H472" stroke="#b9cfb8" stroke-width="1.5"/>
  <svg x="197" y="362" width="144" height="94" viewBox="130 0 54 35">${wordmarkPersian}</svg>
  <ellipse cx="892" cy="446" rx="188" ry="22" fill="#17392b" opacity="0.08"/>
  <svg x="640" y="100" width="504" height="408" viewBox="-390 -315 780 630">${renderedBuilding}</svg>
</svg>
`

await writeFile(new URL('../public/share-preview.svg', import.meta.url), image, 'utf8')
const png = new Resvg(image, { fitTo: { mode: 'original' } }).render().asPng()
await writeFile(new URL('../public/share-preview.png', import.meta.url), png)
await writeFile(new URL('../public/share-preview-v8.png', import.meta.url), png)
console.log('Generated 1200×630 SVG and PNG share images from the interactive 3D building scene.')
