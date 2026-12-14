import React, { useContext, useId, useRef } from 'react'
import { BotConnectorSection } from './bot-connector-people'
import { BotConnectorPageShown, BotConnectorRowKey, useBotRowOpen } from './bot-connector-page'
import { BotFoldChevron } from './BotFoldChevron'
import { botConnectorTitleText } from './bot-connector-titles'
import {
  BotConnectorMenu,
  RowFixOrStatus,
  RowName,
  type BotConnectorRowFrameProps
} from './bot-connector-row-parts'
import { BotConnectorPageRow } from './BotConnectorPageRow'

export {
  ConnectorStatus,
  type BotConnectorActions,
  type BotConnectorFix
} from './bot-connector-row-parts'

/**
 * A row's header and what a click opens; connector rows, Tools and Skills fill it. In a connector
 * list (under `BotConnectorPageShown` and a `BotConnectorRowKey`) a click shows the connector's own
 * page in place of the list; elsewhere the row folds open in place, a chevron ending its header
 * after the ⋯ menu when there are `actions` (connectors).
 */
export function BotConnectorRowFrame(props: BotConnectorRowFrameProps): React.JSX.Element {
  const rowKey = useContext(BotConnectorRowKey)
  const page = useContext(BotConnectorPageShown)
  return rowKey !== null && page !== undefined ? (
    <BotConnectorPageRow {...props} rowKey={rowKey} page={page} />
  ) : (
    <BotConnectorFoldRow {...props} />
  )
}

/** A row that folds open in place, e.g. Tools and Skills. */
function BotConnectorFoldRow(props: BotConnectorRowFrameProps): React.JSX.Element {
  const [open, setOpen] = useBotRowOpen(props.defaultOpen ?? false)
  const panelId = useId()
  const rowButton = useRef<HTMLButtonElement>(null)
  const { actions, name } = props
  return (
    <div
      data-state={open ? 'open' : 'closed'}
      data-menu={actions !== undefined}
      className="group data-[menu=true]:rounded-lg data-[menu=true]:data-[state=open]:bg-accent/40"
    >
      <div className="group/header relative flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/40 group-data-[menu=true]:rounded-lg group-data-[menu=true]:px-2 group-data-[menu=true]:py-2">
        {props.logo ?? (
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted">
            {props.icon}
          </span>
        )}
        <div className="min-w-0 flex-1">
          {/* Stretched over the row, so a click anywhere but the fix opens it. */}
          <button
            ref={rowButton}
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((value) => !value)}
            className="flex max-w-full min-w-0 text-left text-sm font-medium outline-none after:absolute after:inset-0 after:rounded-[inherit] focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50"
          >
            <RowName name={name} />
          </button>
          <p className="truncate text-xs text-muted-foreground">{props.description}</p>
        </div>
        {props.notice}
        <RowFixOrStatus props={props} onOpen={() => setOpen(true)} fallbackFocusRef={rowButton} />
        {props.trailing}
        {actions ? (
          <BotConnectorMenu
            name={typeof name === 'string' ? name : botConnectorTitleText(name)}
            actions={actions}
            popover={props.menuPopover}
          />
        ) : null}
        {/* Passes clicks to the stretched name button, so it folds the row too. */}
        <BotFoldChevron open={open} className="size-4 group-hover/header:text-foreground" />
      </div>
      <div
        id={panelId}
        hidden={!open}
        data-wide={props.widePanel === true}
        data-narrow-spans={props.narrowSpans === true}
        // The connectors panel below 300 px (its px-2 aside): the indent past the logo would leave
        // the body too narrow, so it spans the row from the menu row's own inset.
        className="pr-4 pb-4 pl-15 data-[wide=true]:pl-4 group-data-[menu=true]:pr-3 group-data-[menu=true]:pb-3 group-data-[menu=true]:pl-13 group-data-[menu=true]:data-[narrow-spans=true]:@max-[284px]/connectors-panel:pl-3"
      >
        {props.children}
      </div>
    </div>
  )
}

/** An open row's label and value lines, e.g. Uses and Who can use it. */
export function BotConnectorDetails({
  rows
}: {
  rows: readonly { label: string; value: React.ReactNode }[]
}): React.JSX.Element {
  return (
    <BotConnectorSection>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-xs leading-5">
        {rows.map((row) => (
          <React.Fragment key={row.label}>
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="min-w-0 text-foreground">{row.value}</dd>
          </React.Fragment>
        ))}
      </dl>
    </BotConnectorSection>
  )
}
