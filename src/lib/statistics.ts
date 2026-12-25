export interface MomentsSummary {
  n: number;
  mean: number;
  median: number;
  q1: number;
  q3: number;
  iqr: number;
  min: number;
  max: number;
  stdDev: number | null;
  variance: number | null;
  skewness: number | null;
  excessKurtosis: number | null;
  rawKurtosis: number | null;
  jarqueBera: number | null;
  jbPValue: number | null;
}

export interface IntervalComparisonRow {
  label: string;
  sigma: number;
  lower: number;
  upper: number;
  theoreticalPct: number;
  theoreticalCount: number;
  observedCount: number;
  observedPct: number;
  diffPctPts: number;
}

export interface HistogramBin {
  x0: number;
  x1: number;
  center: number;
  count: number;
  observedPct: number;
  observedDensity: number;
  theoreticalDensity: number;
  expectedCount: number;
  residualCount: number;
}

export interface SideBreakdown {
  n: number;
  sharePct: number;
  mean: number;
  median: number;
  stdDev: number | null;
  skewness: number | null;
  excessKurtosis: number | null;
  p90: number;
  p95: number;
  p99: number;
  extreme: number;
}

export interface DistributionAnalysis {
  moments: MomentsSummary;
  intervals: IntervalComparisonRow[];
  beyondThreeSigma: {
    observedCount: number;
    observedPct: number;
    theoreticalPct: number;
    theoreticalCount: number;
  };
  bins: HistogramBin[];
  plotMin: number;
  plotMax: number;
  binWidth: number;
  clippedLowCount: number;
  clippedHighCount: number;
  positive: SideBreakdown | null;
  negative: SideBreakdown | null;
  neutralCount: number;
  neutralSharePct: number;
}

export function quantileSorted(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const frac = idx - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

export function normalPdf(x: number, mean: number, stdDev: number): number {
  if (stdDev <= 0) return 0;
  const z = (x - mean) / stdDev;
  return Math.exp(-0.5 * z * z) / (stdDev * Math.sqrt(2 * Math.PI));
}

// Standard normal CDF via Abramowitz & Stegun 7.1.26 erf approximation (max error ~1.5e-7)
function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return sign * y;
}

export function normalCdf(x: number, mean: number, stdDev: number): number {
  if (stdDev <= 0) return x < mean ? 0 : 1;
  return 0.5 * (1 + erf((x - mean) / (stdDev * Math.SQRT2)));
}

export function computeMoments(values: number[]): MomentsSummary {
  const n = values.length;
  if (n === 0) {
    return {
      n: 0,
      mean: 0,
      median: 0,
      q1: 0,
      q3: 0,
      iqr: 0,
      min: 0,
      max: 0,
      stdDev: null,
      variance: null,
      skewness: null,
      excessKurtosis: null,
      rawKurtosis: null,
      jarqueBera: null,
      jbPValue: null,
    };
  }

  const sorted = [...values].sort((a, b) => a - b);
  const mean = values.reduce((acc, v) => acc + v, 0) / n;
  const q1 = quantileSorted(sorted, 0.25);
  const median = quantileSorted(sorted, 0.5);
  const q3 = quantileSorted(sorted, 0.75);
  const iqr = q3 - q1;

  if (n < 2) {
    return {
      n,
      mean,
      median,
      q1,
      q3,
      iqr,
      min: sorted[0],
      max: sorted[sorted.length - 1],
      stdDev: null,
      variance: null,
      skewness: null,
      excessKurtosis: null,
      rawKurtosis: null,
      jarqueBera: null,
      jbPValue: null,
    };
  }

  let m2Sum = 0;
  let m3Sum = 0;
  let m4Sum = 0;
  for (const v of values) {
    const d = v - mean;
    const d2 = d * d;
    m2Sum += d2;
    m3Sum += d2 * d;
    m4Sum += d2 * d2;
  }

  const variance = m2Sum / (n - 1);
  const stdDev = Math.sqrt(variance);

  // Population moments for Jarque-Bera
  const m2Pop = m2Sum / n;
  const sPop = m2Pop > 0 ? m3Sum / n / Math.pow(m2Pop, 1.5) : 0;
  const kPop = m2Pop > 0 ? m4Sum / n / (m2Pop * m2Pop) : 0;

  let skewness: number | null = null;
  if (n >= 3 && stdDev > 0) {
    const sumZ3 = m3Sum / Math.pow(stdDev, 3);
    skewness = (n / ((n - 1) * (n - 2))) * sumZ3;
  }

  let excessKurtosis: number | null = null;
  let rawKurtosis: number | null = null;
  if (n >= 4 && stdDev > 0) {
    const sumZ4 = m4Sum / Math.pow(stdDev, 4);
    excessKurtosis =
      ((n * (n + 1)) / ((n - 1) * (n - 2) * (n - 3))) * sumZ4 -
      (3 * (n - 1) * (n - 1)) / ((n - 2) * (n - 3));
    rawKurtosis = excessKurtosis + 3;
  }

  let jarqueBera: number | null = null;
  let jbPValue: number | null = null;
  if (n >= 4 && m2Pop > 0) {
    jarqueBera = (n / 6) * (sPop * sPop + Math.pow(kPop - 3, 2) / 4);
    // Exact chi-square(df=2) survival function: P(X >= jb) = exp(-jb / 2)
    jbPValue = Math.exp(-jarqueBera / 2);
  }

  return {
    n,
    mean,
    median,
    q1,
    q3,
    iqr,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    stdDev,
    variance,
    skewness,
    excessKurtosis,
    rawKurtosis,
    jarqueBera,
    jbPValue,
  };
}

function buildSideBreakdown(subset: number[], totalN: number, isNegative: boolean): SideBreakdown | null {
  if (subset.length === 0) return null;
  const m = computeMoments(subset);
  const magnitudes = subset.map((v) => Math.abs(v)).sort((a, b) => a - b);
  return {
    n: subset.length,
    sharePct: totalN > 0 ? (subset.length / totalN) * 100 : 0,
    mean: m.mean,
    median: m.median,
    stdDev: m.stdDev,
    skewness: m.skewness,
    excessKurtosis: m.excessKurtosis,
    p90: quantileSorted(magnitudes, 0.9),
    p95: quantileSorted(magnitudes, 0.95),
    p99: quantileSorted(magnitudes, 0.99),
    extreme: isNegative ? Math.min(...subset) : Math.max(...subset),
  };
}

export function analyzeDistribution(
  values: number[],
  rangeMode: 'core' | 'full'
): DistributionAnalysis {
  const moments = computeMoments(values);
  const n = moments.n;
  const mean = moments.mean;
  const sd = moments.stdDev ?? 0;

  const sigmaSpecs = [
    { sigma: 1, label: 'μ ± 1σ', theoreticalPct: 68.27 },
    { sigma: 2, label: 'μ ± 2σ', theoreticalPct: 95.45 },
    { sigma: 3, label: 'μ ± 3σ', theoreticalPct: 99.73 },
  ];

  const intervals: IntervalComparisonRow[] = sigmaSpecs.map((spec) => {
    const lower = mean - spec.sigma * sd;
    const upper = mean + spec.sigma * sd;
    const observedCount =
      sd > 0 ? values.filter((v) => v >= lower && v <= upper).length : n;
    const observedPct = n > 0 ? (observedCount / n) * 100 : 0;
    return {
      label: spec.label,
      sigma: spec.sigma,
      lower,
      upper,
      theoreticalPct: spec.theoreticalPct,
      theoreticalCount: (n * spec.theoreticalPct) / 100,
      observedCount,
      observedPct,
      diffPctPts: observedPct - spec.theoreticalPct,
    };
  });

  const within3Count = intervals[2]?.observedCount ?? n;
  const beyondCount = Math.max(0, n - within3Count);
  const beyondThreeSigma = {
    observedCount: beyondCount,
    observedPct: n > 0 ? (beyondCount / n) * 100 : 0,
    theoreticalPct: 0.27,
    theoreticalCount: n * 0.0027,
  };

  // Determine histogram plot range
  let plotMin = moments.min;
  let plotMax = moments.max;
  if (rangeMode === 'core' && sd > 0 && n >= 10) {
    const bound = Math.max(4 * sd, 1e-6);
    plotMin = Math.max(moments.min, mean - bound);
    plotMax = Math.min(moments.max, mean + bound);
    // Keep roughly symmetric around mean so bell curve centers cleanly
    const maxHalf = Math.max(mean - plotMin, plotMax - mean);
    plotMin = mean - maxHalf;
    plotMax = mean + maxHalf;
  } else if (plotMax === plotMin) {
    plotMin -= 1;
    plotMax += 1;
  }

  const binCount =
    n >= 1000 ? 36 : n >= 300 ? 28 : n >= 80 ? 20 : Math.max(8, Math.round(Math.sqrt(Math.max(n, 4))));
  const binWidth = (plotMax - plotMin) / binCount || 1;

  const counts = new Array<number>(binCount).fill(0);
  let clippedLowCount = 0;
  let clippedHighCount = 0;

  for (const v of values) {
    if (v < plotMin) {
      clippedLowCount++;
      continue;
    }
    if (v > plotMax) {
      clippedHighCount++;
      continue;
    }
    let idx = Math.floor((v - plotMin) / binWidth);
    if (idx >= binCount) idx = binCount - 1;
    if (idx < 0) idx = 0;
    counts[idx]++;
  }

  const bins: HistogramBin[] = counts.map((count, i) => {
    const x0 = plotMin + i * binWidth;
    const x1 = x0 + binWidth;
    const center = (x0 + x1) / 2;
    const observedDensity = n > 0 ? count / (n * binWidth) : 0;
    const theoreticalDensity = sd > 0 ? normalPdf(center, mean, sd) : 0;
    const binProb = sd > 0 ? normalCdf(x1, mean, sd) - normalCdf(x0, mean, sd) : 0;
    const expectedCount = n * binProb;
    return {
      x0,
      x1,
      center,
      count,
      observedPct: n > 0 ? (count / n) * 100 : 0,
      observedDensity,
      theoreticalDensity,
      expectedCount,
      residualCount: count - expectedCount,
    };
  });

  const positives = values.filter((v) => v > 0);
  const negatives = values.filter((v) => v < 0);
  const neutralCount = values.filter((v) => v === 0).length;

  return {
    moments,
    intervals,
    beyondThreeSigma,
    bins,
    plotMin,
    plotMax,
    binWidth,
    clippedLowCount,
    clippedHighCount,
    positive: buildSideBreakdown(positives, n, false),
    negative: buildSideBreakdown(negatives, n, true),
    neutralCount,
    neutralSharePct: n > 0 ? (neutralCount / n) * 100 : 0,
  };
}
