import { translate } from '@/i18n/i18n'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import { translateSearchKeyword } from '../search/settings-search-keywords'

export const ACCOUNTS_DEEPSEEK_SECTION_ID = 'accounts-deepseek'

export const getAccountsDeepSeekSearchEntries = createLocalizedCatalog(() => [
  {
    targetSectionId: ACCOUNTS_DEEPSEEK_SECTION_ID,
    title: translate('auto.components.settings.accounts.search.deepseek.title', 'DeepSeek API'),
    description: translate(
      'auto.components.settings.accounts.search.deepseek.description',
      'Configure the DeepSeek API key.'
    ),
    keywords: [
      ...translateSearchKeyword(
        'auto.components.settings.accounts.search.deepseek.kw.deepseek',
        'deepseek'
      ),
      ...translateSearchKeyword('auto.components.settings.accounts.search.deepseek.kw.dsh', 'dsh'),
      ...translateSearchKeyword(
        'auto.components.settings.accounts.search.deepseek.kw.apikey',
        'api key'
      )
    ]
  }
])

/** The key row inside the DeepSeek section; no global result of its own. */
export const DEEPSEEK_ROW_SEARCH_KEYWORDS = ['deepseek', 'dsh', 'api key']
