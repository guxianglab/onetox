import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card'
import { NativeChatWebPeekBody } from './NativeChatWebLinkPeek'
import { NativeChatLinkPeekContext } from './native-chat-link-peek-context'
import { previewableWebUrl } from './native-chat-web-link-preview'
import { CARD_OFFSET, sideWithRoom, WINDOW_MARGIN, type PeekSide } from './link-peek-side'

/** Hover or focus a link to preview what the page it points to says about itself. */
export function NativeChatLinkPeek({
  href,
  side = 'top',
  children
}: {
  href: string | undefined
  /** Where the card opens; it flips when there is no room. 'left' means beside the link: left, else
   *  right, else below, whichever has room. */
  side?: 'top' | 'bottom' | 'left'
  children: ReactNode
}): ReactNode {
  const peek = useContext(NativeChatLinkPeekContext)
  const body = useMemo(() => {
    const { webPreviews } = peek
    const webUrl = webPreviews ? previewableWebUrl(href) : null
    return webUrl ? (
      <NativeChatWebPeekBody
        key={webUrl}
        url={webUrl}
        runtimeEnvironmentId={webPreviews?.runtimeEnvironmentId ?? null}
      />
    ) : null
  }, [href, peek])
  if (!body) {
    return children
  }
  return (
    <LinkPeekCard body={body} side={side}>
      {children}
    </LinkPeekCard>
  )
}

function LinkPeekCard({
  body,
  side,
  children
}: {
  body: ReactNode
  side: 'top' | 'bottom' | 'left'
  children: ReactNode
}): ReactNode {
  const [open, setOpen] = useState(false)
  const [placed, setPlaced] = useState<PeekSide>(side)
  const trigger = useRef<HTMLSpanElement>(null)
  // A window resized under an open card can leave the side it opened on without room.
  useEffect(() => {
    if (!open || side !== 'left') {
      return
    }
    let frame = 0
    const place = () => {
      cancelAnimationFrame(frame)
      // After the popover holding the link has moved with the window.
      frame = requestAnimationFrame(() => setPlaced(sideWithRoom(side, trigger.current)))
    }
    window.addEventListener('resize', place)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', place)
    }
  }, [open, side])
  const pendingOpen = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const cancelPendingOpen = () => clearTimeout(pendingOpen.current)
  useEffect(() => () => clearTimeout(pendingOpen.current), [])
  const scheduleOpen = () => {
    cancelPendingOpen()
    pendingOpen.current = setTimeout(() => {
      setPlaced(sideWithRoom(side, trigger.current))
      setOpen(true)
    }, 350)
  }
  const dismiss = () => {
    cancelPendingOpen()
    setOpen(false)
  }
  return (
    <HoverCard
      open={open}
      onOpenChange={(next) => {
        // Only our cancelable intent may open; Radix retains closing and card traversal.
        if (!next && open) {
          dismiss()
        }
      }}
      openDelay={0}
      closeDelay={120}
    >
      <HoverCardTrigger
        asChild
        onPointerEnter={(event) => {
          if (!open) {
            event.preventDefault()
            if (event.pointerType !== 'touch' && event.buttons === 0) {
              scheduleOpen()
            }
          }
        }}
        onPointerLeave={cancelPendingOpen}
        onPointerDown={dismiss}
        onContextMenu={dismiss}
        onFocus={(event) => {
          const keyboardFocus =
            event.target instanceof Element && event.target.matches(':focus-visible')
          if (!open || !keyboardFocus) {
            event.preventDefault()
          }
          if (!open && keyboardFocus) {
            scheduleOpen()
          }
        }}
        onBlur={cancelPendingOpen}
      >
        {/* A click opens the link (or its action popover); the peek must not sit on top of it. */}
        <span
          ref={trigger}
          onClickCapture={dismiss}
          onAuxClickCapture={(event) => {
            if (event.button === 1) {
              dismiss()
            }
          }}
        >
          {children}
        </span>
      </HoverCardTrigger>
      {/* Never wider or taller than the window, with a margin, even at the largest zoom: what does not
          fit scrolls. */}
      <HoverCardContent
        side={placed}
        align="start"
        sideOffset={CARD_OFFSET}
        collisionPadding={WINDOW_MARGIN}
        className="flex max-h-(--radix-hover-card-content-available-height) w-96 max-w-[calc(100vw-1rem)] flex-col"
      >
        <div className="scrollbar-sleek min-h-0 overflow-y-auto">{body}</div>
      </HoverCardContent>
    </HoverCard>
  )
}
