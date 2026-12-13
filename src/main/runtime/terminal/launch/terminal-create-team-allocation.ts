import type { PtySpawnOutcome } from '../../../ipc/pty/spawn/spawn-outcome'
import { buildRuntimeAgentTeamsLaunchPlan } from './agent-teams-launch-plan'

export function terminalCreateTeamAllocation(_teams?: unknown) {
  return {
    release: () => {},
    prepare: (
      args: Omit<Parameters<typeof buildRuntimeAgentTeamsLaunchPlan>[0], 'createTeamEnv'>,
      _leaderHandle: string
    ) =>
      buildRuntimeAgentTeamsLaunchPlan({
        ...args,
        createTeamEnv: () => ({})
      }),
    acceptOutcome: (_outcome: PtySpawnOutcome) => {},
    acceptFresh: (
      _result: Pick<PtySpawnOutcome['result'], 'agentSessionEnsure' | 'stablePaneOwner'>
    ) => {}
  }
}
