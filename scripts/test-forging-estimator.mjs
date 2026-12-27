import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { estimateForging, publicTariffIsUsable, validateTariff } from './forging-estimator.mjs'
import { forgingEstimateHandler, forgingEstimatePlugin, readTariff, saveDraftTariff } from './forging-estimator-api.mjs'
import { createSeoPageCatalog } from '../src/seo-pages.js'

const tariff = {
  tariffDate: '2026-12-19', validThrough: '2026-12-31', publicEstimatesApproved: true,
  rates: { 18: 10, 20: 20, 22: 30, 25: 40, 28: 50, 32: 60 },
  smallCountLimit: 200, smallAmount: 4000, difficultyPercent: 50,
}
const input = (changes = {}) => ({
  mode: 'direct', groups: [{ diameter: 20, count: 200 }],
  rootCm: 80, barM: 3, location: 'karaj', difficultSite: false, mixedConditions: false, ...changes,
})
const calculate = (changes) => estimateForging(input(changes), tariff)

test('floors, direct counts, transitions and aggregation', () => {
  const floors = calculate({
    mode: 'floors', floors: 5, levels: 4,
    groups: [{ diameter: 20, members: 12, bars: 12 }, { diameter: 18, otherDiameter: 20, members: 2, bars: 2 }],
  })
  assert.equal(floors.totalJoints, 592)
  assert.deepEqual(floors.lines, [{ diameter: 20, count: 592 }])
  assert.equal(floors.estimatedTotal, 11840)
  const direct = calculate({ groups: [{ diameter: 22, otherDiameter: 25, count: 10 }, { diameter: 28, count: 5 }] })
  assert.equal(direct.estimatedTotal, 650)
})
test('minimum boundary and individual difficulty conditions', () => {
  assert.equal(calculate({ groups: [{ diameter: 20, count: 199 }] }).estimatedTotal, 4000)
  assert.equal(calculate({ groups: [{ diameter: 20, count: 200 }] }).small, false)
  assert.equal(calculate({ groups: [{ diameter: 20, count: 201 }] }).estimatedTotal, 4020)
  for (const changes of [{ rootCm: 49 }, { rootCm: 151 }, { barM: 6 }, { difficultSite: true }]) {
    const result = calculate(changes)
    assert.equal(result.estimatedTotal, 6000)
    assert.equal(result.difficultyAmount, 2000)
  }
  assert.equal(calculate({ location: 'outside' }).outsideTravel, true)
})
test('ambiguous conditions require review', () => {
  for (const [changes, reason] of [
    [{ rootCm: 50 }, 'rootBoundary'], [{ rootCm: 150 }, 'rootBoundary'],
    [{ barM: 4 }, 'barLength'], [{ barM: 5 }, 'barLength'],
    [{ rootCm: 40, barM: 6 }, 'multipleDifficulties'],
    [{ groups: [{ diameter: 20, count: 100 }], difficultSite: true }, 'smallWithDifficulty'],
    [{ groups: [{ diameter: 20, count: 100 }, { diameter: 25, count: 100 }] }, 'mixedMinimum'],
    [{ mixedConditions: true }, 'mixedConditions'],
  ]) {
    const result = calculate(changes)
    assert.equal(result.status, 'review')
    assert.ok(result.reasons.includes(reason))
    assert.equal(result.estimatedTotal, undefined)
  }
})
test('invalid inputs and tariff publication dates', () => {
  for (const changes of [
    { rootCm: -1 }, { barM: 0 }, { groups: [] }, { groups: [{ diameter: 99, count: 1 }] },
    { groups: [{ diameter: 20, otherDiameter: 20, count: 1 }] }, { groups: [{ diameter: 20, count: 1.2 }] },
    { mode: 'floors', floors: 2, levels: 4, groups: [{ diameter: 20, members: 1, bars: 1 }] },
  ]) assert.throws(() => calculate(changes), /invalid_input/)
  assert.throws(() => validateTariff({ ...tariff, tariffDate: '2026-02-30' }), /invalid_tariff/)
  assert.equal(publicTariffIsUsable(tariff, new Date('2026-12-23T12:00Z')), true)
  assert.equal(publicTariffIsUsable(tariff, new Date('2027-01-01T12:00Z')), false)
  assert.equal(publicTariffIsUsable({ ...tariff, publicEstimatesApproved: false }, new Date('2026-12-23T12:00Z')), false)
})
test('Vite hooks install middleware without returning a post hook', () => {
  const plugin = forgingEstimatePlugin('/unused')
  for (const hook of [plugin.configureServer, plugin.configurePreviewServer]) {
    let handler
    assert.equal(hook({ middlewares: { use(value) { handler = value; return this } } }), undefined)
    assert.equal(typeof handler, 'function')
  }
})
test('the public estimator is included when enabled', () => {
  assert.equal(createSeoPageCatalog().some((page) => page.basePath === '/forging-estimator'), false)
  const pages = createSeoPageCatalog({ forgingEstimatorEnabled: true }).filter((page) => page.basePath === '/forging-estimator')
  assert.equal(pages.length, 2)
  assert.ok(pages.every((page) => page.indexable === true))
})
test('local previews reject forwarded requests', async () => {
  const handler = forgingEstimateHandler({ projectRoot: '/unused' })
  let status
  await handler({
    method: 'POST', url: '/api/forging-estimate', socket: { remoteAddress: '127.0.0.1' },
    headers: { host: 'localhost:8000', origin: 'http://localhost:8000', 'x-forwarded-for': '192.0.2.1' },
  }, {
    writeHead(value) { status = value }, end() {},
  }, () => assert.fail('Unexpected fallthrough'))
  assert.equal(status, 403)
})
test('private draft storage and HTTP origin and approval checks', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'arcpol-forging-test-'))
  const file = path.join(directory, 'tariff.json')
  const previous = process.env.ARCPOL_FORGING_TARIFF_FILE
  process.env.ARCPOL_FORGING_TARIFF_FILE = file
  const handler = forgingEstimateHandler({ projectRoot: directory, production: true, allowedOrigin: 'https://arcpol.com' })
  const server = http.createServer((req, res) => handler(req, res, () => { res.writeHead(404); res.end() }))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    await saveDraftTariff(file, tariff)
    assert.equal((await readTariff(file)).publicEstimatesApproved, false)
    const url = 'http://127.0.0.1:' + server.address().port + '/api/forging-estimate'
    const post = (origin, body = input()) => fetch(url, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    assert.equal((await post('https://evil.example')).status, 403)
    assert.equal((await post('https://arcpol.com')).status, 503)
    await fs.writeFile(file, JSON.stringify({ ...tariff, tariffDate: '2020-01-01', validThrough: '2099-12-31' }))
    const response = await post('https://arcpol.com')
    assert.equal(response.status, 200)
    assert.equal((await response.json()).estimatedTotal, 4000)
    assert.equal((await post('https://arcpol.com', { bad: true })).status, 400)
    assert.equal((await post('https://arcpol.com', { text: 'a'.repeat(9000) })).status, 400)
  } finally {
    await new Promise((resolve) => server.close(resolve))
    if (previous == null) delete process.env.ARCPOL_FORGING_TARIFF_FILE
    else process.env.ARCPOL_FORGING_TARIFF_FILE = previous
    await fs.rm(directory, { recursive: true, force: true })
  }
})
