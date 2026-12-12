// One English table for transcript issue copy: `message` travels the wire, `messageCode` lets a client translate.
export const AI_VAULT_SCAN_ISSUE_COPY = {
  wslTranscriptFsSlow:
    'WSL transcript files are temporarily unavailable because filesystem access is taking too long. Try again shortly or restart Orca if the issue continues.',
  wslTranscriptFsCapacity:
    'WSL transcript discovery is temporarily unavailable because too many filesystem requests are already waiting. Try again shortly or restart Orca if the issue continues.',
  wslTranscriptFsProcessFailed:
    'WSL transcript files are temporarily unavailable because the filesystem helper process failed ({{detail}}). Try again shortly or restart Orca if the issue continues.',
  wslDistroNotRunning:
    "WSL transcript files are unavailable because WSL distro '{{distro}}' is not running. Open a terminal in it to start it.",
  wslDistroUnverifiable:
    "WSL transcript files are unavailable because WSL didn't answer whether '{{distro}}' is running. Try again shortly."
} as const

export type AiVaultScanIssueCode = keyof typeof AI_VAULT_SCAN_ISSUE_COPY

/** Wire fields: `message` stays English for older clients; `messageDetail` is verbatim diagnostic text. */
export type AiVaultScanIssueText = {
  message: string
  messageCode?: string
  messageParams?: Record<string, string | number>
  messageDetail?: string
}

type TemplateValues = {
  params?: Record<string, string | number>
  detail?: string
}

export function aiVaultScanIssueText(
  code: AiVaultScanIssueCode,
  values: TemplateValues = {}
): AiVaultScanIssueText {
  // One pass so a param containing "{{detail}}" stays verbatim.
  const message = AI_VAULT_SCAN_ISSUE_COPY[code].replace(
    /\{\{(\w+)\}\}/g,
    (slot, name: string) =>
      name === 'detail' ? (values.detail ?? '') : String(values.params?.[name] ?? slot)
  )
  return {
    message,
    messageCode: code,
    ...(values.params ? { messageParams: values.params } : {}),
    ...(values.detail !== undefined ? { messageDetail: values.detail } : {})
  }
}
