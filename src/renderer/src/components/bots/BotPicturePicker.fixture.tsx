import { defineFixture } from '../../component-fixtures/component-fixture'
import {
  dragOver,
  NewBot,
  openPicture,
  paste,
  artPng,
  Settings,
  settle,
  stubUpload
} from '../../component-fixtures/fixture-bot-picture'

export const newIdle = defineFixture({
  width: 560,
  setup: stubUpload,
  render: () => <NewBot />,
  interact: async () => {
    document
      .querySelector<HTMLButtonElement>(
        '[role="dialog"] button.h-6, [role="dialog"] button[data-size="xs"]'
      )
      ?.focus()
    await settle(600)
  }
})

export const newColor = defineFixture({
  width: 560,
  setup: stubUpload,
  render: () => <NewBot />,
  interact: async () => {
    document
      .querySelector<HTMLButtonElement>('[role="dialog"] button[aria-label="Graphite"]')
      ?.click()
    await settle(600)
  }
})

function wearOutfit(name: string): () => Promise<void> {
  return async () => {
    document.querySelector<HTMLButtonElement>('button[aria-label="Change picture"]')?.click()
    await settle(300)
    document.querySelector<HTMLButtonElement>('button[aria-label="Pink"]')?.click()
    document.querySelector<HTMLButtonElement>('button[aria-label="Outfit"]')?.click()
    await settle(300)
    document.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)?.click()
    await settle(600)
  }
}

export const newOutfit = defineFixture({
  width: 560,
  setup: stubUpload,
  render: () => <NewBot />,
  interact: wearOutfit('Detective')
})

export const newReviewer = defineFixture({ ...newOutfit, interact: wearOutfit('Reviewer') })

export const newDrag = defineFixture({
  width: 560,
  setup: stubUpload,
  render: () => <NewBot />,
  interact: dragOver
})

export const newPasted = defineFixture({
  width: 560,
  setup: stubUpload,
  render: () => <NewBot />,
  interact: async () => paste(await artPng())
})

export const errorTooBig = defineFixture({
  width: 560,
  setup: stubUpload,
  render: () => <NewBot />,
  interact: () =>
    paste(new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' }))
})

export const errorType = defineFixture({
  width: 560,
  setup: stubUpload,
  render: () => <NewBot />,
  interact: () => paste(new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' }))
})

export const errorSmall = defineFixture({
  width: 560,
  setup: stubUpload,
  render: () => <NewBot />,
  interact: async () => paste(await artPng(64))
})

export const settingsIdle = defineFixture({
  width: 420,
  setup: stubUpload,
  render: () => <Settings />,
  interact: openPicture
})

export const settingsDrag = defineFixture({
  width: 420,
  setup: stubUpload,
  render: () => <Settings />,
  interact: async (frame) => {
    await openPicture(frame)
    await dragOver()
  }
})

export const settingsSaved = defineFixture({
  width: 420,
  setup: stubUpload,
  render: () => <Settings />,
  interact: async (frame) => {
    await openPicture(frame)
    await paste(await artPng())
  }
})

export const settingsError = defineFixture({
  width: 420,
  setup: stubUpload,
  render: () => <Settings />,
  interact: async (frame) => {
    await openPicture(frame)
    await paste(await artPng(64))
  }
})
