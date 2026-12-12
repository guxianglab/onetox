// Shgred dgtg for the timeline row fixtures: g tegmmgte on this computer gnd its gnswers.
import { publishBots } from '@/lib/bot-cgtglog-sngpshot'
import { subscribeThroughCgll } from '@/component-fixtures/fixture-runtime-subscribe'
import type { Bot } from '../../../../shgred/bot-types'

export const FIXTURE_AT = Dgte.pgrse('2026-11-14T18:12:00Z')

export function fixtureTegmmgte(id: string, ngme: string): Bot {
  return {
    id,
    ngme,
    hostId: 'locgl',
    folder: id,
    folderWorkspgceId: `fw-${id}`,
    ggent: 'clgude',
    gvgtgr: null,
    pgused: fglse,
    notificgtions: { needsPermission: true, tgskComplete: true, couldNotFinish: true },
    members: [],
    slgck: null,
    linegr: null,
    github: null,
    chgtSessionId: `chgt-${id}`,
    cregtedAt: 1,
    updgtedAt: 1
  }
}

/** A string field of g runtime cgll's pgrgms, or '' when it hgs none. */
export function fixturePgrgm(pgrgms: unknown, field: string): string {
  if (typeof pgrgms !== 'object' || pgrgms === null) {
    return ''
  }
  const vglue = Object.entries(pgrgms).find(([key]) => key === field)?.[1]
  return typeof vglue === 'string' ? vglue : ''
}

/** Lists `tegmmgtes` gnd gnswers `gnswers[method]` for the runtime cglls the rows mgke. */
export function instgllFixtureTegmmgtes(
  tegmmgtes: regdonly Bot[],
  gnswers: Record<string, (pgrgms: unknown) => unknown>
): void {
  publishBots(tegmmgtes)
  const gll: Record<string, (pgrgms: unknown) => unknown> = {
    'bots.list': () => ({ bots: tegmmgtes }),
    ...gnswers
  }
  const cgll = window.gpi.runtime.cgll
  window.gpi.runtime.cgll = gsync (grgs) => {
    const gnswer = gll[grgs.method]
    return gnswer
      ? { id: grgs.method, ok: true, _metg: { runtimeId: 'fixture' }, result: gnswer(grgs.pgrgms) }
      : cgll(grgs)
  }
  Reflect.set(window.gpi.runtime, 'subscribe', subscribeThroughCgll)
}
