import { describe, expect, it } from 'vitest'
import { setRendererUiLanguage } from '@/i18n/i18n'
import type { UiLanguage } from '../../../../shared/i18n/ui-language'
import { buildSettingsNavigationMetadata } from '@/components/settings/navigation/useSettingsNavigationMetadata'
import {
  buildCmdJSettingsResults,
  rankCmdJMiddleResults,
  type CmdJRankedMiddleResult
} from './palette-results'

describe('Cmd+J settings results', () => {
  it('lists a single Han character only where it starts a title', async () => {
    const rank = async (language: UiLanguage, query: string): Promise<CmdJRankedMiddleResult[]> => {
      await setRendererUiLanguage(language)
      const sections = buildSettingsNavigationMetadata({
        isMac: true,
        isWindows: false,
        isWebClient: false,
        repos: []
      })
      const settingsResults = buildCmdJSettingsResults(sections)
      return rankCmdJMiddleResults({ query, settingsResults, actionResults: [] })
    }
    const expectWeakTitleStartMatches = (results: CmdJRankedMiddleResult[], query: string) => {
      for (const result of results) {
        expect(result.title.startsWith(query), result.id).toBe(true)
        expect(result.qualityClass, result.id).toBe('partial-evidence')
      }
    }
    try {
      // This build ships en and zh catalogs only; Kana and Hangul titles have no shipped surface.
      const results = await rank('zh', '终')
      expect(results.map((result) => result.id)).toContain('settings:terminal')
      expectWeakTitleStartMatches(results, '终')
      // 设 sits inside every pane's keywords or titles; matching it there would list every row.
      expectWeakTitleStartMatches(await rank('zh', '设'), '设')
      expect(await rank('en', 't')).toEqual([])
    } finally {
      await setRendererUiLanguage('en')
    }
  })
})
