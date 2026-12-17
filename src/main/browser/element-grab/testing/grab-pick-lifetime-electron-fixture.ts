import type { WebContents } from 'electron'
import type { BrowserManager } from '../../guest-lifecycle/manager/browser-manager'
import type { BrowserGrabScreenshot } from '../../../../shared/browser/element-grab/browser-grab-types'
import { BROWSER_GRAB_SELECTED_ATTRIBUTE } from '../../../../shared/browser/annotations/browser-annotation-viewport-bridge'
import { hoverForPick } from './grab-fixture-hover'

/** Real private function handoff and capture; all bytes stay in memory on this synthetic page. */
export async function verifyGrabPickLifetime(
  page: WebContents,
  manager: BrowserManager,
  pageHtml: string
) {
  const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
  // CI's software-rendered GPU process (the mojo rejections in the fixture stderr) can hold the
  // native capture lane or a readback past the product's 2 s selection-capture budget, so a null
  // capture on a held pick is runner timing, not a broken guard. The lifetime subject is that a
  // held pick CAN be captured and a replaced one cannot, so the before-capture retries a bounded
  // number of times; the after-replacement capture stays single-shot because a guard that lets a
  // replaced pick through fails on the first attempt anyway. A persistent null still fails the
  // test, with the attempt count in the fixture's stderr for the failure message.
  const CAPTURE_ATTEMPTS = 6
  const CAPTURE_RETRY_MS = 250
  const captureHeldScreenshot = async (
    capture: () => Promise<BrowserGrabScreenshot | null>
  ): Promise<BrowserGrabScreenshot | null> => {
    for (let attempt = 1; ; attempt += 1) {
      const shot = await capture()
      if (shot || attempt >= CAPTURE_ATTEMPTS) {
        if (!shot) {
          process.stderr.write(
            `[pick-lifetime-diag] held-pick capture stayed null after ${attempt} attempt(s)\n`
          )
        }
        return shot
      }
      await wait(CAPTURE_RETRY_MS)
    }
  }
  const pick = async (replaceDuringHandoff: boolean) => {
    if (!(await manager.setGrabMode('page-1', true, page))) {
      throw new Error('Pick not armed')
    }
    if (replaceDuringHandoff) {
      // The page swaps the picked node for a copy the moment the picker marks it.
      await page.executeJavaScript(`(() => {
        const original = document.getElementById('target');
        const observer = new MutationObserver(() => {
          observer.disconnect(); original.replaceWith(original.cloneNode(true));
        });
        observer.observe(original, { attributes: true, attributeFilter: ['${BROWSER_GRAB_SELECTED_ATTRIBUTE}'] });
        return true;
      })()`)
    }
    const result = manager.awaitGrabSelection('page-1', 'original-lifetime', page)
    const deadline = Date.now() + 5_000
    while (
      !(await page.executeJavaScript(
        "Boolean(document.getElementById('__orca-grab-host')?.hasAttribute('data-orca-grab-awaiting'))"
      ))
    ) {
      if (Date.now() > deadline) {
        throw new Error('Selection did not start')
      }
      await wait(20)
    }
    await hoverForPick(page, { x: 280, y: 180 })
    page.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, x: 280, y: 180 })
    page.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, x: 280, y: 180 })
    return result
  }
  const handoff = await pick(true)
  await manager.setGrabMode('page-1', false, page)
  await page.loadURL(`data:text/html,${encodeURIComponent(pageHtml)}`)
  const selected = await pick(false)
  if (selected.kind !== 'selected' || !selected.payload.page.selectionId) {
    throw new Error('Original not selected')
  }
  const id = selected.payload.page.selectionId
  await page.executeJavaScript("history.pushState(null, '', '#same-document'); true")
  const heldAfterRoute = await manager.isGrabPickedElementPresent(id, page, true)
  const screenshot = await captureHeldScreenshot(() =>
    manager.captureSelectionScreenshot('page-1', selected.payload.target.rectViewport, id, page)
  )
  await page.executeJavaScript(
    "(() => {const original = document.getElementById('target'); original.replaceWith(original.cloneNode(true)); return true})()"
  )
  const presentAfterReplacement = await manager.isGrabPickedElementPresent(id, page, true)
  const replacedScreenshot = await manager.captureSelectionScreenshot(
    'page-1',
    selected.payload.target.rectViewport,
    id,
    page
  )
  await manager.setGrabMode('page-1', false, page)
  await page.loadURL(`data:text/html,${encodeURIComponent(pageHtml)}`)
  return {
    handoff: handoff.kind,
    heldAfterRoute,
    screenshotBeforeReplacement: Boolean(screenshot),
    presentAfterReplacement,
    screenshotAfterReplacement: Boolean(replacedScreenshot)
  }
}
