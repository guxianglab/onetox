import { resolveAbsoluteDirOverride } from '../../../../shared/file-access/absolute-dir-override'
import { homedir } from 'node:os'

/** Account home from the launch overlay over the runtime env, then the user-home default. */
export function resolveStructuredEnvAccountHomePath(input: {
  launchEnv: NodeJS.ProcessEnv
  variable: string
  /** `env` has the runtime env as its prototype: spreading it or Object.keys drops host values. */
  defaultPath: (homePath: string, env: NodeJS.ProcessEnv) => string
  homePath?: string
}): string {
  const env: NodeJS.ProcessEnv = Object.assign(Object.create(process.env), input.launchEnv)
  return resolveAbsoluteDirOverride(
    env[input.variable],
    input.defaultPath(input.homePath ?? homedir(), env)
  )
}
