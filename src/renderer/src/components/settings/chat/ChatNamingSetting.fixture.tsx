import { defineFixture } from '../../../component-fixtures/component-fixture'
import { useAppStore } from '@/store/index'
import { LOCAL_SETTINGS_HOST_SCOPE } from '../host-scope/settings-host-scope'
import { ChatNamingSetting } from './ChatNamingSetting'

function ChatNamingPreview(): React.JSX.Element | null {
  const settings = useAppStore((state) => state.settings)
  const updateSettings = useAppStore((state) => state.updateSettings)
  return settings ? (
    <ChatNamingSetting
      settings={settings}
      updateSettings={updateSettings}
      writeSourceControlAiSettings={async () => {}}
      hostScope={LOCAL_SETTINGS_HOST_SCOPE}
      forceVisible
    />
  ) : null
}

export const off = defineFixture({ width: 720, render: () => <ChatNamingPreview /> })
