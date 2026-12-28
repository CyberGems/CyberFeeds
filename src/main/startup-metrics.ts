import { app } from 'electron'
import { monitorEventLoopDelay, performance } from 'node:perf_hooks'

// Opt-in development trace. Never log queries, feed URLs or article data.
let totals: Record<string, { calls: number; ms: number }> | undefined

export function measureRead<T>(name: string, read: () => T): T {
  if (!totals) return read()
  const start = performance.now()
  try {
    return read()
  } finally {
    const entry = (totals[name] ??= { calls: 0, ms: 0 })
    entry.calls++
    entry.ms += performance.now() - start
  }
}

export function startStartupMetrics(): void {
  if (app.isPackaged || process.env.CYBERFEEDS_STARTUP_METRICS !== '1') return
  totals = {}
  const delay = monitorEventLoopDelay({ resolution: 20 })
  delay.enable()
  const start = performance.now()
  app.getAppMetrics()
  const timer = setInterval(() => {
    const processes = app.getAppMetrics()
    const elapsed = Math.round(performance.now() - start)
    console.log(
      '[StartupMetrics]',
      JSON.stringify({
        elapsed,
        maxDelayMs: Math.round(delay.max / 1e6),
        cpu: Math.round(processes.reduce((sum, p) => sum + p.cpu.percentCPUUsage, 0) * 10) / 10,
        gpuProcessCpu: processes.find((p) => p.type === 'GPU')?.cpu.percentCPUUsage,
        workingMiB: Math.round(
          processes.reduce((sum, p) => sum + p.memory.workingSetSize, 0) / 1024
        ),
        totals
      })
    )
    delay.reset()
    if (elapsed >= 360000) {
      clearInterval(timer)
      delay.disable()
      totals = undefined
    }
  }, 2000)
  timer.unref()
}
