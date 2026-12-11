import { parseGitLabIssueOrMRLink } from './gitlab-links'

/** Lookup references may be replaced by an auto-name; deliberate names may not. */
export function isWorkItemLookupText(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed) {
    return false
  }
  return parseGitLabIssueOrMRLink(trimmed) !== null
}
