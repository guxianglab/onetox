import { useEffect, useRef, useState, type JSX } from 'react'
import { toast } from 'sonner'
import {
  ORCHESTRATION_ENABLED_STORAGE_KEY,
  ORCHESTRATION_SETUP_DISMISSED_STORAGE_KEY,
  notifyOrchestrationSetupStateChanged
} from '@/components/orchestration/setup/orchestration-setup-state'
import { useAppStore } from '@/store/index'
import { ChatUiHereTipDialog } from './ChatUiHereTipDialog'
import { BotsTeammateTipDialog } from './BotsTeammateTipDialog'
import { NewBotDialog } from '../bots/NewBotDialog'
import { useBotsEnabled, useHasBot } from '@/lib/bot-catalog'
import {
  setAgentDefaultSurfaceFromFeatureTip,
  openChatUiFeatureTipSettings
} from './chat-ui-here-actions'
import { CliSetupTipDialog } from './CliSetupTipDialog'
import { CmdJPaletteTipDialog } from './CmdJPaletteTipDialog'
import { installCliFromFeatureTip } from './feature-tip-cli-install-action'
import { getFeatureTipForModal } from './feature-tip-modal-state'
import { localizeFeatureTip } from './feature-tip-copy'
import {
  getOrcaCliFeatureTipTelemetrySource,
  trackChatUiFeatureTipAction,
  trackCmdJPaletteFeatureTipAcknowledged,
  trackOrcaCliFeatureTipSetupClicked,
  trackOrcaCliFeatureTipSetupResult
} from './feature-tip-telemetry'
import { useMountedRef } from '@/hooks/useMountedRef'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { useTranslate } from '@/i18n/use-translate'
import { formatCliUserFacingDetail } from '@/lib/cli/cli-user-facing-detail'

export default function FeatureTipsModal(): JSX.Element | null {
  const t = useTranslate()
  const activeModal = useAppStore((s) => s.activeModal)
  const closeModal = useAppStore((s) => s.closeModal)
  const openSettingsPage = useAppStore((s) => s.openSettingsPage)
  const openSettingsTarget = useAppStore((s) => s.openSettingsTarget)
  const settings = useAppStore((s) => s.settings)
  const seenTipIds = useAppStore((s) => s.featureTipsSeenIds)
  const featureInteractions = useAppStore((s) => s.featureInteractions)
  const chatUiLaunchTipVariant = useAppStore((s) => s.chatUiLaunchTipVariant) ?? 'none'
  const markFeatureTipsSeen = useAppStore((s) => s.markFeatureTipsSeen)
  const modalData = useAppStore((s) => s.modalData)
  const mountedRef = useMountedRef()
  const activeModalRef = useRef(activeModal)
  const setupRequestIdRef = useRef(0)
  const [primaryBusy, setPrimaryBusy] = useState(false)
  const [skillTerminalOpen, setSkillTerminalOpen] = useState(false)
  // Outlives the tip, which closes as the New bot dialog opens.
  const [newBotOpen, setNewBotOpen] = useState(false)
  const isOpen = activeModal === 'feature-tips'
  const botsEnabled = useBotsEnabled()
  const hasBot = useHasBot(botsEnabled && !isWebClientLocation())
  const rawTip = getFeatureTipForModal({
    cliInstalled: true,
    hasBot,
    modalData,
    seenTipIds,
    featureInteractions,
    chatUiLaunchTipVariant,
    settings,
    webClient: isWebClientLocation(),
    botsEnabled
  })
  const currentTip = rawTip ? localizeFeatureTip(rawTip) : null

  useEffect(() => {
    activeModalRef.current = activeModal
  }, [activeModal])

  const markCurrentTipSeen = (): void => {
    if (currentTip) {
      markFeatureTipsSeen([currentTip.id])
    }
  }

  const handleOpenChange = (open: boolean): void => {
    if (!open) {
      if (currentTip?.id === 'chat-ui-here') {
        trackChatUiFeatureTipAction(chatUiLaunchTipVariant, 'dismissed')
      }
      setupRequestIdRef.current += 1
      markCurrentTipSeen()
      setSkillTerminalOpen(false)
      setPrimaryBusy(false)
      closeModal()
    }
  }

  const handleSkip = (): void => {
    setupRequestIdRef.current += 1
    markCurrentTipSeen()
    setSkillTerminalOpen(false)
    setPrimaryBusy(false)
    closeModal()
  }

  const openCliSettings = (): void => {
    openSettingsTarget({ pane: 'general', repoId: null, sectionId: 'cli' })
    openSettingsPage()
  }

  const openShortcutsSettings = (): void => {
    // Dismiss before opening Settings so closing Settings cannot resurrect the tip.
    markCurrentTipSeen()
    closeModal()
    openSettingsTarget({ pane: 'shortcuts', repoId: null })
    openSettingsPage()
  }

  const handleTerminalChoice = async (): Promise<void> => {
    if (chatUiLaunchTipVariant === 'chat-ui-on') {
      handleSkip()
      await setAgentDefaultSurfaceFromFeatureTip('terminal')
      return
    }
    trackChatUiFeatureTipAction(chatUiLaunchTipVariant, 'stay_in_terminal')
    handleSkip()
  }

  const openAgentSettings = (): void => {
    trackChatUiFeatureTipAction(chatUiLaunchTipVariant, 'open_settings')
    markCurrentTipSeen()
    closeModal()
    openChatUiFeatureTipSettings()
  }

  const enableOrchestrationSkillSetup = (): void => {
    localStorage.setItem(ORCHESTRATION_ENABLED_STORAGE_KEY, '1')
    localStorage.removeItem(ORCHESTRATION_SETUP_DISMISSED_STORAGE_KEY)
    notifyOrchestrationSetupStateChanged()
  }

  const handlePrimaryAction = async (): Promise<void> => {
    if (!currentTip) {
      return
    }

    markFeatureTipsSeen([currentTip.id])
    switch (currentTip.action) {
      case 'use-chat-ui': {
        closeModal()
        if (chatUiLaunchTipVariant !== 'chat-ui-off') {
          trackChatUiFeatureTipAction(chatUiLaunchTipVariant, 'dismissed')
          break
        }
        await setAgentDefaultSurfaceFromFeatureTip('chat')
        break
      }
      case 'create-bot': {
        closeModal()
        setNewBotOpen(true)
        break
      }
      case 'learn-cmd-j-palette': {
        trackCmdJPaletteFeatureTipAcknowledged(
          getOrcaCliFeatureTipTelemetrySource(modalData.source)
        )
        closeModal()
        break
      }
      case 'enable-voice':
      case 'enable-session-search': {
        // Why: voice dictation and session search no longer exist on the trimmed build;
        // the startup gate marks their tips completed so they never surface. If a stale
        // opener names one directly, acknowledge it instead of running a retired action.
        closeModal()
        break
      }
      case 'setup-cli': {
        const setupRequestId = setupRequestIdRef.current + 1
        setupRequestIdRef.current = setupRequestId
        // Closing this lazily mounted modal does not unmount it; ignore dismissed installs’ async results.
        const canApplySetupResult = (): boolean =>
          mountedRef.current &&
          activeModalRef.current === 'feature-tips' &&
          setupRequestIdRef.current === setupRequestId
        const telemetrySource = getOrcaCliFeatureTipTelemetrySource(modalData.source)
        trackOrcaCliFeatureTipSetupClicked(telemetrySource)
        setPrimaryBusy(true)
        try {
          const result = await installCliFromFeatureTip(() => window.api.cli.install())
          if (result.kind === 'installed') {
            trackOrcaCliFeatureTipSetupResult(telemetrySource, 'installed')
            if (!canApplySetupResult()) {
              return
            }
            enableOrchestrationSkillSetup()
            toast.success(
              t(
                'auto.components.feature.tips.FeatureTipsModal.ce13a742d0',
                'Registered `orca` in PATH.'
              )
            )
            setSkillTerminalOpen(true)
            return
          }

          trackOrcaCliFeatureTipSetupResult(telemetrySource, 'needs_attention')
          if (!canApplySetupResult()) {
            return
          }
          toast.warning(
            t(
              'auto.components.feature.tips.FeatureTipsModal.1da82af45b',
              'OneTox CLI needs attention'
            ),
            {
              description:
                formatCliUserFacingDetail(result.status.detail) ||
                t(
                  'auto.components.feature.tips.FeatureTipsModal.d1a86c7eb5',
                  'Open Settings to finish CLI setup.'
                )
            }
          )
          closeModal()
          openCliSettings()
        } catch (error) {
          const message =
            error instanceof Error
              ? error.message
              : t(
                  'auto.components.feature.tips.FeatureTipsModal.cliInstallFailed',
                  'Failed to install OneTox CLI.'
                )
          if (
            import.meta.env.DEV &&
            message.includes('Development mode uses a generated launcher for validation only')
          ) {
            trackOrcaCliFeatureTipSetupResult(telemetrySource, 'dev_preview')
            if (!canApplySetupResult()) {
              return
            }
            enableOrchestrationSkillSetup()
            toast.info(
              t(
                'auto.components.feature.tips.FeatureTipsModal.53905bd076',
                'Development preview: opening skills setup terminal.'
              )
            )
            setSkillTerminalOpen(true)
            return
          }

          trackOrcaCliFeatureTipSetupResult(telemetrySource, 'failed')
          if (canApplySetupResult()) {
            toast.error(formatCliUserFacingDetail(message) || message)
          }
        } finally {
          if (canApplySetupResult()) {
            setPrimaryBusy(false)
          }
        }
      }
    }
  }

  if (newBotOpen) {
    return <NewBotDialog open onOpenChange={setNewBotOpen} />
  }

  if (!isOpen || !currentTip) {
    return null
  }

  if (currentTip.action === 'setup-cli') {
    return (
      <CliSetupTipDialog
        open={isOpen}
        tip={currentTip}
        primaryBusy={primaryBusy}
        skillTerminalOpen={skillTerminalOpen}
        onOpenChange={handleOpenChange}
        onPrimaryAction={() => void handlePrimaryAction()}
        onSkip={handleSkip}
      />
    )
  }

  if (currentTip.action === 'use-chat-ui') {
    if (chatUiLaunchTipVariant === 'none') {
      return null
    }
    return (
      <ChatUiHereTipDialog
        open={isOpen}
        tip={currentTip}
        variant={chatUiLaunchTipVariant}
        swapButtons={
          settings?.telemetry?.chatUiLaunchTipButtonEmphasis === 'swapped' ||
          settings?.telemetry?.chatUiLaunchTipCohort === 'treatment-swapped-buttons'
        }
        onOpenChange={handleOpenChange}
        onPrimaryAction={() => void handlePrimaryAction()}
        onSkip={() => void handleTerminalChoice()}
        onSettingsClick={openAgentSettings}
      />
    )
  }

  if (currentTip.action === 'create-bot') {
    return (
      <BotsTeammateTipDialog
        open={isOpen}
        tip={currentTip}
        onOpenChange={handleOpenChange}
        onPrimaryAction={() => void handlePrimaryAction()}
      />
    )
  }

  if (currentTip.action === 'learn-cmd-j-palette') {
    return (
      <CmdJPaletteTipDialog
        open={isOpen}
        tip={currentTip}
        primaryBusy={primaryBusy}
        onOpenChange={handleOpenChange}
        onPrimaryAction={() => void handlePrimaryAction()}
        onSkip={handleSkip}
        onRebindClick={openShortcutsSettings}
      />
    )
  }

  return null
}
