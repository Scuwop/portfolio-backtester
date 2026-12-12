import { TRADING_DAYS } from "./constants"
import { covarianceMatrix, dot, matVec, mean, mulberry32, quadForm, sum } from "./stats"

export type FrontierPoint = {
  weights: number[]
  annualReturn: number
  annualVolatility: number
  sharpe: number
}

export type FrontierSample = {
  annualReturn: number
  annualVolatility: number
  sharpe: number
}

export type FrontierResult = {
  samples: FrontierSample[]
  curve: { annualReturn: number; annualVolatility: number }[]
  maxSharpe: FrontierPoint
  minVariance: FrontierPoint
  current: FrontierPoint
}

const RIDGE = 1e-10

function ridge(cov: number[][]): number[][] {
  return cov.map((row, i) => row.map((value, j) => value + (i === j ? RIDGE : 0)))
}

export function portfolioStats(
  weights: number[],
  annualMean: number[],
  annualCov: number[][],
  riskFreeAnnual: number,
): FrontierPoint {
  const annualReturn = dot(weights, annualMean)
  const variance = quadForm(weights, annualCov)
  const annualVolatility = Math.sqrt(Math.max(0, variance))
  const sharpe =
    annualVolatility === 0 ? (annualReturn > riskFreeAnnual ? Number.POSITIVE_INFINITY : 0) : (annualReturn - riskFreeAnnual) / annualVolatility
  return { weights, annualReturn, annualVolatility, sharpe }
}

function softmax(logits: number[]): number[] {
  let max = logits[0]
  for (let i = 1; i < logits.length; i++) if (logits[i] > max) max = logits[i]
  const ex = new Array<number>(logits.length)
  let total = 0
  for (let i = 0; i < logits.length; i++) {
    const value = Math.exp(logits[i] - max)
    ex[i] = value
    total += value
  }
  for (let i = 0; i < ex.length; i++) ex[i] /= total
  return ex
}

function logitGradient(weights: number[], gradW: number[]): number[] {
  const expected = dot(weights, gradW)
  const out = new Array<number>(weights.length)
  for (let i = 0; i < weights.length; i++) out[i] = weights[i] * (gradW[i] - expected)
  return out
}

function cleanWeights(weights: number[], epsilon = 1e-4): number[] {
  const clipped = weights.map((value) => (value < epsilon ? 0 : value))
  const total = sum(clipped)
  if (total <= 0) return weights.slice()
  return clipped.map((value) => value / total)
}

type Loss = { loss: number; gradW: number[] }

/**
 * Long-only (simplex) minimization. Logits are unconstrained; softmax keeps
 * weights positive and summing to one. Several starts, then a unit-direction
 * backtracking line search.
 */
export function optimizeOnSimplex(
  lossAndGrad: (weights: number[]) => Loss,
  n: number,
  rng: () => number,
  options?: { iterations?: number; restarts?: number },
): number[] {
  const iterations = options?.iterations ?? 100
  const extraRestarts = options?.restarts ?? 4
  const starts: number[][] = [new Array<number>(n).fill(0)]
  for (let i = 0; i < n; i++) {
    const logits = new Array<number>(n).fill(0)
    logits[i] = 3
    starts.push(logits)
  }
  for (let r = 0; r < extraRestarts; r++) {
    const logits = new Array<number>(n)
    for (let i = 0; i < n; i++) logits[i] = (rng() - 0.5) * 2
    starts.push(logits)
  }

  let bestWeights = softmax(starts[0])
  let bestLoss = Number.POSITIVE_INFINITY

  for (let s = 0; s < starts.length; s++) {
    let logits = starts[s].slice()
    let step = 0.7
    for (let iter = 0; iter < iterations; iter++) {
      const weights = softmax(logits)
      const current = lossAndGrad(weights)
      if (current.loss < bestLoss) {
        bestLoss = current.loss
        bestWeights = weights
      }
      const raw = logitGradient(weights, current.gradW)
      let norm = 0
      for (let i = 0; i < n; i++) norm += raw[i] * raw[i]
      norm = Math.sqrt(norm)
      if (norm < 1e-9) break
      const direction = raw.map((value) => value / norm)

      let accepted = false
      let trial = step
      for (let bt = 0; bt < 12; bt++) {
        const nextLogits = new Array<number>(n)
        for (let i = 0; i < n; i++) {
          const moved = logits[i] - trial * direction[i]
          nextLogits[i] = moved < -12 ? -12 : moved > 12 ? 12 : moved
        }
        const nextLoss = lossAndGrad(softmax(nextLogits)).loss
        if (nextLoss <= current.loss - 1e-12 * (1 + Math.abs(current.loss))) {
          logits = nextLogits
          step = Math.min(1.6, trial * 1.25)
          accepted = true
          break
        }
        trial *= 0.5
      }
      if (!accepted) {
        step *= 0.5
        if (step < 1e-6) break
      }
    }
  }

  return cleanWeights(bestWeights)
}

function varianceLoss(cov: number[][]): (weights: number[]) => Loss {
  return (weights) => ({
    loss: 0.5 * quadForm(weights, cov),
    gradW: matVec(cov, weights),
  })
}

export function minVarianceWeights(cov: number[][], seed = 1): number[] {
  const stable = ridge(cov)
  return optimizeOnSimplex(varianceLoss(stable), stable.length, mulberry32(seed), {
    iterations: 120,
    restarts: 4,
  })
}

export function maxSharpeWeights(annualMean: number[], cov: number[][], riskFreeAnnual: number, seed = 1): number[] {
  const stable = ridge(cov)
  const loss = (weights: number[]): Loss => {
    const ret = dot(weights, annualMean)
    const excess = ret - riskFreeAnnual
    const variance = Math.max(quadForm(weights, stable), 1e-18)
    const sigma = Math.sqrt(variance)
    const sharpe = excess / sigma
    const sigmaW = matVec(stable, weights)
    const gradW = new Array<number>(weights.length)
    const sigma3 = sigma * sigma * sigma
    for (let i = 0; i < weights.length; i++) {
      const dSharpe = annualMean[i] / sigma - (excess * sigmaW[i]) / sigma3
      gradW[i] = -dSharpe
    }
    return { loss: -sharpe, gradW }
  }
  return optimizeOnSimplex(loss, stable.length, mulberry32(seed), { iterations: 140, restarts: 6 })
}

/** Minimum variance among long-only mixes with a target annual return (penalty method). */
export function targetReturnWeights(
  annualMean: number[],
  cov: number[][],
  target: number,
  seed = 1,
): number[] {
  const stable = ridge(cov)
  // Large penalty so the soft return target sits close to the hard constraint.
  // The step direction is normalized, so the size does not blow up the line search.
  const lambda = 20_000
  const loss = (weights: number[]): Loss => {
    const gap = dot(weights, annualMean) - target
    const gradVar = matVec(stable, weights)
    const gradW = new Array<number>(weights.length)
    for (let i = 0; i < weights.length; i++) gradW[i] = gradVar[i] + lambda * gap * annualMean[i]
    return { loss: 0.5 * quadForm(weights, stable) + 0.5 * lambda * gap * gap, gradW }
  }
  return optimizeOnSimplex(loss, stable.length, mulberry32(seed + 17), { iterations: 80, restarts: 2 })
}

function dirichlet(n: number, rng: () => number): number[] {
  const raw = new Array<number>(n)
  let total = 0
  for (let i = 0; i < n; i++) {
    const u = Math.min(1 - 1e-12, Math.max(1e-12, rng()))
    const value = -Math.log(u)
    raw[i] = value
    total += value
  }
  for (let i = 0; i < n; i++) raw[i] /= total
  return raw
}

/**
 * Mean-variance picture of daily simple returns.
 * Means and covariances are annualized by multiplying by 252 (covariance too).
 * Random mixes are long-only. The curve is the long-only minimum variance at
 * target returns from the global minimum up to the highest single-asset mean.
 * It is fit on the same sample as the backtest — in sample, not a forecast.
 */
export function buildFrontier(input: {
  dailyReturns: number[][]
  weights: number[]
  riskFreeAnnual: number
  seed: number
  samples?: number
}): FrontierResult {
  const { dailyReturns, weights, riskFreeAnnual, seed } = input
  const sampleCount = input.samples ?? 400
  const n = dailyReturns.length
  const annualMean = dailyReturns.map((column) => mean(column) * TRADING_DAYS)
  const annualCov = covarianceMatrix(dailyReturns).map((row) => row.map((value) => value * TRADING_DAYS))
  const stable = ridge(annualCov)
  const rng = mulberry32(seed)

  const minWeights = minVarianceWeights(stable, seed)
  const maxWeights = maxSharpeWeights(annualMean, stable, riskFreeAnnual, seed + 1)
  const minVariance = portfolioStats(minWeights, annualMean, stable, riskFreeAnnual)
  const maxSharpe = portfolioStats(maxWeights, annualMean, stable, riskFreeAnnual)
  const current = portfolioStats(weights, annualMean, stable, riskFreeAnnual)

  const samples: FrontierSample[] = []
  const equal = new Array<number>(n).fill(1 / n)
  const seeds = [equal, weights, minWeights, maxWeights]
  for (let i = 0; i < seeds.length; i++) {
    const stats = portfolioStats(seeds[i], annualMean, stable, riskFreeAnnual)
    samples.push({ annualReturn: stats.annualReturn, annualVolatility: stats.annualVolatility, sharpe: stats.sharpe })
  }
  for (let i = 0; i < sampleCount; i++) {
    const stats = portfolioStats(dirichlet(n, rng), annualMean, stable, riskFreeAnnual)
    samples.push({ annualReturn: stats.annualReturn, annualVolatility: stats.annualVolatility, sharpe: stats.sharpe })
  }

  let high = annualMean[0]
  for (let i = 1; i < annualMean.length; i++) if (annualMean[i] > high) high = annualMean[i]
  const low = minVariance.annualReturn
  const curve: { annualReturn: number; annualVolatility: number }[] = []
  if (n === 1 || high - low < 1e-6) {
    curve.push({ annualReturn: minVariance.annualReturn, annualVolatility: minVariance.annualVolatility })
  } else {
    const steps = 18
    for (let s = 0; s <= steps; s++) {
      const target = low + ((high - low) * s) / steps
      const w = targetReturnWeights(annualMean, stable, target, seed + 3 + s)
      const stats = portfolioStats(w, annualMean, stable, riskFreeAnnual)
      curve.push({ annualReturn: stats.annualReturn, annualVolatility: stats.annualVolatility })
    }
    curve.sort((a, b) => a.annualVolatility - b.annualVolatility || a.annualReturn - b.annualReturn)
  }

  return { samples, curve, maxSharpe, minVariance, current }
}
