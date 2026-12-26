export const DIAMETERS = [18, 20, 22, 25, 28, 32]

function isDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && !Number.isNaN(Date.parse(value))
    && new Date(value).toISOString().slice(0, 10) === value
}
function integer(value, min, max) {
  return Number.isSafeInteger(value) && value >= min && value <= max
}
function number(value, min, max) {
  return typeof value === 'number' && Number.isFinite(value) && value > min && value <= max
}

export function validateTariff(value) {
  if (!value || !isDate(value.tariffDate)
    || (value.validThrough != null && (!isDate(value.validThrough) || value.validThrough < value.tariffDate))
    || typeof value.publicEstimatesApproved !== 'boolean'
    || !integer(value.smallCountLimit, 1, 100000)
    || !integer(value.smallAmount, 1, 1000000000)
    || !integer(value.difficultyPercent, 0, 200)
    || !DIAMETERS.every((diameter) => integer(value.rates?.[diameter], 1, 1000000000))) {
    throw new Error('invalid_tariff')
  }
  return {
    tariffDate: value.tariffDate,
    validThrough: value.validThrough || null,
    publicEstimatesApproved: value.publicEstimatesApproved,
    rates: Object.fromEntries(DIAMETERS.map((diameter) => [diameter, value.rates[diameter]])),
    smallCountLimit: value.smallCountLimit,
    smallAmount: value.smallAmount,
    difficultyPercent: value.difficultyPercent,
  }
}

export function tehranDate(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now).map(({ type, value }) => [type, value]))
  return `${parts.year}-${parts.month}-${parts.day}`
}

export function publicTariffIsUsable(tariff, now = new Date()) {
  const today = tehranDate(now)
  return tariff.publicEstimatesApproved && Boolean(tariff.validThrough)
    && tariff.tariffDate <= today && today <= tariff.validThrough
}

export function estimateForging(input, tariffValue) {
  const tariff = validateTariff(tariffValue)
  if (!input || !['floors', 'direct'].includes(input.mode)
    || !['karaj', 'outside'].includes(input.location)
    || typeof input.difficultSite !== 'boolean' || typeof input.mixedConditions !== 'boolean'
    || !number(input.rootCm, 0, 1000) || !number(input.barM, 0, 100)
    || !Array.isArray(input.groups) || input.groups.length < 1 || input.groups.length > 12) {
    throw new Error('invalid_input')
  }
  if (input.mode === 'floors' && (!integer(input.floors, 1, 500)
    || !integer(input.levels, 1, input.floors + 1))) throw new Error('invalid_input')

  const quantities = new Map()
  for (const group of input.groups) {
    if (!group || !DIAMETERS.includes(group.diameter)
      || (group.otherDiameter != null && (!DIAMETERS.includes(group.otherDiameter) || group.otherDiameter === group.diameter))) {
      throw new Error('invalid_input')
    }
    let quantity
    if (input.mode === 'floors') {
      if (!integer(group.members, 1, 10000) || !integer(group.bars, 1, 500)) throw new Error('invalid_input')
      quantity = input.levels * group.members * group.bars
    } else {
      if (!integer(group.count, 1, 10000000)) throw new Error('invalid_input')
      quantity = group.count
    }
    const diameter = Math.max(group.diameter, group.otherDiameter || 0)
    quantities.set(diameter, (quantities.get(diameter) || 0) + quantity)
  }
  const lines = [...quantities].sort(([a], [b]) => a - b).map(([diameter, count]) => ({ diameter, count }))
  const totalJoints = lines.reduce((sum, line) => sum + line.count, 0)
  if (!integer(totalJoints, 1, 10000000)) throw new Error('invalid_input')

  const reasons = []
  const difficulties = []
  if (input.mixedConditions) reasons.push('mixedConditions')
  if (input.rootCm === 50 || input.rootCm === 150) reasons.push('rootBoundary')
  else if (input.rootCm < 50 || input.rootCm > 150) difficulties.push('root')
  if (input.barM === 6) difficulties.push('bar')
  else if (input.barM >= 4) reasons.push('barLength')
  if (input.difficultSite) difficulties.push('site')
  if (difficulties.length > 1) reasons.push('multipleDifficulties')

  const small = lines.length === 1 && [18, 20].includes(lines[0].diameter)
    && totalJoints < tariff.smallCountLimit
  if (lines.length > 1 && lines.some((line) => [18, 20].includes(line.diameter) && line.count < tariff.smallCountLimit)) {
    reasons.push('mixedMinimum')
  }
  if (small && difficulties.length) reasons.push('smallWithDifficulty')
  if (reasons.length) return { status: 'review', totalJoints, lines, reasons, tariffDate: tariff.tariffDate }

  const baseAmount = small ? tariff.smallAmount : lines.reduce((sum, line) => sum + tariff.rates[line.diameter] * line.count, 0)
  const difficultyAmount = difficulties.length ? Math.round(baseAmount * tariff.difficultyPercent / 100) : 0
  const estimatedTotal = baseAmount + difficultyAmount
  if (![baseAmount, difficultyAmount, estimatedTotal].every(Number.isSafeInteger)) throw new Error('invalid_input')
  return {
    status: 'estimate', totalJoints, lines, baseAmount, difficultyAmount, estimatedTotal,
    difficulties, small, outsideTravel: input.location === 'outside', tariffDate: tariff.tariffDate,
  }
}
