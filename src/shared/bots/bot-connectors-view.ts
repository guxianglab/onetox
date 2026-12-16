// `orca bot connectors`: per service, the tool a bot uses, who it acts as, whether it is signed in on
// this computer, and whether OneTox wakes it there; with the workspaces it is in, as refs.
import {
  CONNECTOR_SOURCE_NAMES,
  type ConnectorSource
} from '../connectors/external-conversation-link'

export type BotConnectorService = {
  source: ConnectorSource
  tool: string
  /** Who what the tool does shows as: the bot's owner, or the bot itself. */
  actsAs: 'owner' | 'bot'
  signedIn: boolean
  connectionUnknown?: true
  /** The one line to tell the owner when it isn't signed in. */
  gap?: string
  /** Connected so OneTox wakes the bot there. */
  wakes: boolean
  /** A link the owner opens to approve what the bot's app newly needs. */
  approveUrl?: string
  /** Which accounts and services work, when that is more than signed in or not. */
  detail?: string
}

type RefView = { ref: string; label: string }
export type BotConnectorWorkspace = RefView & { source: string; places?: RefView[] }

export type BotConnectorsView = {
  bot: string
  services: BotConnectorService[]
  workspaces: BotConnectorWorkspace[]
  /** Why the workspaces couldn't be listed, when they couldn't. */
  workspacesNote?: string
}

/** What a caller says a bot can act through. */
export type CloudSource = { source: string; approveUrl?: string }

function serviceLines(service: BotConnectorService, botName: string): string[] {
  const name = CONNECTOR_SOURCE_NAMES[service.source]
  const as = service.actsAs === 'owner' ? 'as your owner' : `as ${botName}`
  const state = service.connectionUnknown
    ? `Couldn’t check connection. ${service.gap ?? ''}`.trim()
    : service.signedIn
      ? service.actsAs === 'bot'
        ? 'Connected.'
        : 'Signed in.'
      : `${service.actsAs === 'bot' ? 'Not connected.' : 'Not signed in.'} ${service.gap ?? ''}`.trim()
  const wakes = service.wakes
    ? `  Connected: OneTox wakes ${botName} on @mentions and watched events here.`
    : `  Not connected for wakes: \`orca bot connectors --offer ${service.source}\` to be @mentioned or to watch.`
  return [
    `${name}: \`${service.tool}\`, ${as}. ${state}`,
    ...(service.detail ? [`  ${service.detail}`] : []),
    wakes,
    ...(service.approveUrl ? [`  Ask your owner to approve: ${service.approveUrl}`] : [])
  ]
}

export function formatBotConnectors(view: BotConnectorsView): string {
  const places = view.workspaces.flatMap((workspace) => [
    `${workspace.ref}  ${workspace.source}: ${workspace.label}`,
    ...(workspace.places ?? []).map((place) => `  ${place.ref}  ${place.label}`)
  ])
  return [
    ...view.services.flatMap((service) => serviceLines(service, view.bot)),
    '',
    `Where ${view.bot} is (refs for automations):`,
    ...(places.length > 0 ? places : [view.workspacesNote ?? 'Nowhere yet.'])
  ].join('\n')
}
