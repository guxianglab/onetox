import { expect, it } from 'vitest'
import { addRepoDialogPreferredHostId } from './add-repo-dialog-preferred-host'

it('pins a dropped Windows folder to this computer over any default host', () => {
  expect(
    addRepoDialogPreferredHostId({
      entryRequest: null,
      droppedLocalPath: 'C:\\src\\app'
    })
  ).toBe('local')
})

it('leaves the host open when nothing was dropped', () => {
  expect(
    addRepoDialogPreferredHostId({
      entryRequest: null,
      droppedLocalPath: ''
    })
  ).toBeNull()
})
