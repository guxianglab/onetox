export type MonacoSetupStep = readonly [name: string, setup: () => void]

// Isolate optional registrations so one failure cannot abort editor imports.
export function runMonacoSetupSteps(steps: readonly MonacoSetupStep[]): void {
  for (const [name, setup] of steps) {
    try {
      setup()
    } catch (error) {
      console.error(`[Monaco Setup] ${name} failed`, error)
    }
  }
}
