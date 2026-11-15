import type { Locale } from '../lib/i18n'

type RuntimePoint = {
  label: string
  runtimeMs: number
}

type RuntimeBreakdown = {
  totalRuntimeMs: number
  publicTestCases: RuntimePoint[]
}

type SubmissionRuntimeChartProps = {
  result: unknown
  locale: Locale
}

export function SubmissionRuntimeChart({ result, locale }: SubmissionRuntimeChartProps) {
  const breakdown = readRuntimeBreakdown(result)
  if (!breakdown) {
    return <p className="runtime-chart-unavailable">
      {locale === 'vi' ? 'Không có dữ liệu thời gian thực thi.' : 'Execution-time data is unavailable.'}
    </p>
  }

  const maxRuntimeMs = breakdown.publicTestCases.reduce(
    (max, { runtimeMs }) => Math.max(max, runtimeMs),
    1,
  )

  return <section className="runtime-chart" aria-labelledby="runtime-chart-title">
    <div className="runtime-chart-heading">
      <div>
        <h4 id="runtime-chart-title">{locale === 'vi' ? 'Thời gian thực thi' : 'Execution time'}</h4>
        <p>{locale === 'vi' ? 'Theo testcase công khai' : 'By public testcase'}</p>
      </div>
      <strong>
        {locale === 'vi' ? 'Tổng' : 'Total'}: {breakdown.totalRuntimeMs} ms
      </strong>
    </div>
    <div className="runtime-chart-bars" role="list" aria-label={locale === 'vi' ? 'Thời gian chạy từng testcase' : 'Runtime per testcase'}>
      {breakdown.publicTestCases.map(({ label, runtimeMs }, index) => (
        <div className="runtime-chart-item" role="listitem" aria-label={`${label}: ${runtimeMs} ms`} key={label}>
          <span className="runtime-chart-value">{runtimeMs} ms</span>
          <div className="runtime-chart-track">
            <div
              className="runtime-chart-bar"
              style={{
                height: `${Math.max(3, (runtimeMs / maxRuntimeMs) * 100)}%`,
                animationDelay: `${Math.min(index * 75, 525)}ms`,
              }}
            />
          </div>
          <span className="runtime-chart-label">
            {locale === 'vi' ? label.replace('Test', 'Ca kiểm thử') : label}
          </span>
        </div>
      ))}
    </div>
    <p className="runtime-chart-note">
      {locale === 'vi'
        ? 'Biểu đồ chỉ hiển thị testcase công khai; tổng thời gian bao gồm toàn bộ testcase.'
        : 'The chart shows public testcases only; total time includes all testcases.'}
    </p>
  </section>
}

function readRuntimeBreakdown(result: unknown): RuntimeBreakdown | null {
  let detail: unknown[]
  let totalRuntimeMs: number | undefined
  if (Array.isArray(result)) {
    detail = result
  } else if (isRecord(result) && Array.isArray(result.detail)) {
    detail = result.detail
    if (result.totalRuntimeMs !== undefined) {
      if (!isNonNegativeNumber(result.totalRuntimeMs)) return null
      totalRuntimeMs = result.totalRuntimeMs
    }
  } else {
    return null
  }

  const testCases = detail.flatMap((entry) => {
    if (!isRecord(entry) || typeof entry.isHidden !== 'boolean' || !isNonNegativeNumber(entry.runtimeMs)) {
      return []
    }

    return {
      runtimeMs: entry.runtimeMs,
      isHidden: entry.isHidden,
    }
  })

  if (testCases.length !== detail.length || testCases.length === 0) return null
  const publicTestCases = testCases.flatMap((testCase, index) => (
    testCase.isHidden ? [] : [{ label: `Test ${index + 1}`, runtimeMs: testCase.runtimeMs }]
  ))
  if (publicTestCases.length === 0) {
    return null
  }

  return {
    totalRuntimeMs: totalRuntimeMs ?? testCases.reduce((total, { runtimeMs }) => total + runtimeMs, 0),
    publicTestCases,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}
