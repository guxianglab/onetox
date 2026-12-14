import React, { useCallback, useMemo, useState } from 'react'
import { Settings } from 'lucide-react'
import { Popover, PopoverContent } from '@/components/ui/popover'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { isWithinComboboxRoot, useTypeAheadCombobox } from '../type-ahead/use-type-ahead-combobox'
import {
  COMBOBOX_MENU_ROW,
  COMBOBOX_POPOVER_SURFACE
} from '../type-ahead/type-ahead-combobox-styles'
import {
  buildRunTargetRows,
  getEphemeralVmLabel,
  getRecipeDetail,
  RUN_TARGET_MANAGE_HOSTS_KEY,
  type EphemeralVmRecipeOption,
  type RunTargetHostOption
} from './run-target-options'
import RunTargetRowList from './RunTargetRowList'
import RunTargetField from './RunTargetField'
import { HostListOverflowNote } from '@/components/host-picker/HostListOverflowNote'

type RunTargetComboboxProps = {
  hostOptions: readonly RunTargetHostOption[]
  selectedHostId: string | null
  recipes?: readonly EphemeralVmRecipeOption[]
  recipeValue?: string | null
  onRecipeChange?: (recipeId: string | null) => void
  onManageHosts?: () => void
  onOpenChange?: (open: boolean) => void
  fieldName?: string
  errorId?: string
  emptyMessage?: string
  /** The chosen host's name loses its middle rather than its end when it doesn't fit. */
  truncateMiddle?: boolean
  disabled?: boolean
}

const ROOT_ATTRIBUTE = 'data-run-target-combobox-root'
const NO_RECIPES: readonly EphemeralVmRecipeOption[] = []

/** Match project-picker navigation; Connect must not select its host, and recipe rows open nested lists. */
const NON_DEFAULT_RUN_TARGET_KEYS: ReadonlySet<string> = new Set([RUN_TARGET_MANAGE_HOSTS_KEY])

export default function RunTargetCombobox({
  hostOptions,
  selectedHostId,
  recipes = NO_RECIPES,
  recipeValue = null,
  onRecipeChange,
  onManageHosts,
  onOpenChange,
  fieldName,
  errorId,
  emptyMessage,
  truncateMiddle,
  disabled = false
}: RunTargetComboboxProps): React.JSX.Element {
  const t = useTranslate()
  const [submenu, setSubmenu] = useState<'recipes' | null>(null)

  const hasManageHosts = Boolean(onManageHosts)
  const deriveRowKeys = useCallback(
    (query: string): string[] =>
      buildRunTargetRows({ hostOptions, recipes, query, hasManageHosts }).rows.map(
        (row) => row.key
      ),
    [hasManageHosts, hostOptions, recipes]
  )
  const combobox = useTypeAheadCombobox(deriveRowKeys, {
    nonDefaultKeys: NON_DEFAULT_RUN_TARGET_KEYS
  })
  const { query, setQuery, open, setOpen, armedKey, arm, moveArm, inputRef, listId, setListNode } =
    combobox

  const { rows, matchedRecipes, hiddenHostCount } = useMemo(
    () => buildRunTargetRows({ hostOptions, recipes, query, hasManageHosts }),
    [hasManageHosts, hostOptions, query, recipes]
  )
  const selectedHost = hostOptions.find((option) => option.id === selectedHostId) ?? null
  const selectedRecipe = recipes.find((recipe) => recipe.id === recipeValue) ?? null
  const armedRow = armedKey === null ? null : (rows.find((row) => row.key === armedKey) ?? null)
  const committed = query.length === 0 && (selectedRecipe !== null || selectedHost !== null)

  // Closing also drops any open submenu, which the shared hook doesn't know about.
  const close = useCallback((): void => {
    combobox.close()
    setSubmenu(null)
    if (open) {
      onOpenChange?.(false)
    }
  }, [combobox, onOpenChange, open])

  const openPicker = useCallback((): void => {
    if (!disabled && !open) {
      setOpen(true)
      onOpenChange?.(true)
    }
  }, [disabled, onOpenChange, open, setOpen])

  const selectHost = useCallback(
    (option: RunTargetHostOption): void => {
      if (!option.onSelect) {
        return
      }
      if (!option.keepOpen) {
        close()
      }
      option.onSelect()
      if (option.available) {
        onRecipeChange?.(null)
      }
    },
    [close, onRecipeChange]
  )

  const selectRecipe = useCallback(
    (recipeId: string): void => {
      onRecipeChange?.(recipeId)
      close()
    },
    [close, onRecipeChange]
  )

  const activate = useCallback(
    (key: string | null): void => {
      const row = rows.find((candidate) => candidate.key === key)
      if (!row) {
        return
      }
      if (row.kind === 'host') {
        selectHost(row.option)
        return
      }
      if (row.kind === 'manage-hosts') {
        close()
        onManageHosts?.()
        return
      }
      setSubmenu('recipes')
    },
    [close, onManageHosts, rows, selectHost]
  )

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>): void => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        openPicker()
        moveArm(event.key === 'ArrowDown' ? 1 : -1)
        setSubmenu(null)
        return
      }
      if (event.key === 'ArrowRight' && open && armedRow?.kind === 'recipes') {
        event.preventDefault()
        activate(armedRow.key)
        return
      }
      if (event.key === 'Enter' && open) {
        event.preventDefault()
        activate(armedRow?.key ?? null)
        return
      }
      if (event.key === 'Escape' && (open || query.length > 0)) {
        event.preventDefault()
        event.stopPropagation()
        if (submenu !== null) {
          setSubmenu(null)
          return
        }
        close()
      }
    },
    [activate, armedRow, close, moveArm, open, openPicker, query, submenu]
  )

  const handleOpenChange = useCallback(
    (next: boolean): void => {
      if (next) {
        openPicker()
        return
      }
      close()
    },
    [close, openPicker]
  )

  const fieldLabel = selectedRecipe
    ? `${getEphemeralVmLabel(t)} / ${selectedRecipe.name}`
    : (selectedHost?.label ?? '')
  const fieldDetail = selectedRecipe
    ? getRecipeDetail(selectedRecipe, t)
    : (selectedHost?.detail ?? '')

  return (
    <Popover open={open && !disabled} onOpenChange={handleOpenChange}>
      <RunTargetField
        fieldName={fieldName}
        errorId={errorId}
        query={query}
        onQueryChange={(value) => {
          if (disabled) {
            return
          }
          setQuery(value)
          openPicker()
          setSubmenu(null)
        }}
        open={open && !disabled}
        onOpenRequest={openPicker}
        onToggle={() => handleOpenChange(!open)}
        committed={committed}
        isRecipe={selectedRecipe !== null}
        hostId={selectedHost?.hostId ?? null}
        icon={selectedRecipe ? undefined : selectedHost?.icon}
        label={fieldLabel}
        detail={fieldDetail}
        listId={listId}
        hasArmedRow={armedRow !== null}
        inputRef={inputRef}
        onKeyDown={handleKeyDown}
        truncateMiddle={truncateMiddle}
        disabled={disabled}
      />
      <PopoverContent
        align="start"
        sideOffset={4}
        wheelScroll
        className={cn(
          'flex w-(--radix-popover-trigger-width) min-w-[min(18rem,var(--radix-popover-content-available-width))] max-w-(--radix-popover-content-available-width) flex-col',
          COMBOBOX_POPOVER_SURFACE
        )}
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        // The search anchor is outside Radix content; preserve interactions inside this control.
        onFocusOutside={(event) => {
          if (isWithinComboboxRoot(event.target, ROOT_ATTRIBUTE)) {
            event.preventDefault()
          }
        }}
        onInteractOutside={(event) => {
          if (isWithinComboboxRoot(event.target, ROOT_ATTRIBUTE)) {
            event.preventDefault()
          }
        }}
      >
        <div
          id={listId}
          role="listbox"
          aria-label={t('auto.components.new.workspace.RunTargetCombobox.listLabel', 'Run targets')}
          className="flex min-h-0 flex-col"
        >
          <div
            ref={setListNode}
            role="presentation"
            className="max-h-72 min-h-0 flex-1 overflow-y-auto p-1 scrollbar-sleek"
          >
            {rows.filter((row) => row.kind !== 'manage-hosts').length === 0 ? (
              <p className="flex h-9 items-center justify-center px-2.5 text-[13px] leading-4 text-muted-foreground">
                {emptyMessage ??
                  t(
                    'auto.components.NewWorkspaceComposerCard.noRunTargets',
                    'No run targets are ready for this project.'
                  )}
              </p>
            ) : null}
            <RunTargetRowList
              rows={rows}
              armedKey={armedRow?.key ?? null}
              listId={listId}
              selectedHostId={selectedRecipe === null ? selectedHostId : null}
              selectedRecipeId={selectedRecipe?.id ?? null}
              matchedRecipes={matchedRecipes}
              recipesOpen={submenu === 'recipes'}
              onArm={(key, nextSubmenu) => {
                arm(key)
                setSubmenu(nextSubmenu)
              }}
              onRecipesOpenChange={(next) => setSubmenu(next ? 'recipes' : null)}
              onSelectHost={selectHost}
              onSelectRecipe={selectRecipe}
            />
          </div>
          <HostListOverflowNote hiddenCount={hiddenHostCount} />
          {hasManageHosts ? (
            <div className="shrink-0 border-t border-border p-1">
              <div
                role="option"
                id={armedRow?.key === RUN_TARGET_MANAGE_HOSTS_KEY ? `${listId}-armed` : undefined}
                aria-selected={armedRow?.key === RUN_TARGET_MANAGE_HOSTS_KEY}
                data-armed={armedRow?.key === RUN_TARGET_MANAGE_HOSTS_KEY || undefined}
                onMouseDown={(event) => event.preventDefault()}
                onMouseMove={() => {
                  arm(RUN_TARGET_MANAGE_HOSTS_KEY)
                  setSubmenu(null)
                }}
                onClick={() => {
                  close()
                  onManageHosts?.()
                }}
                className={cn(
                  COMBOBOX_MENU_ROW,
                  armedRow?.key === RUN_TARGET_MANAGE_HOSTS_KEY &&
                    'bg-accent text-accent-foreground'
                )}
              >
                <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                  <Settings className="size-3.5 text-muted-foreground" />
                </span>
                <span className="truncate">
                  {t('auto.components.NewWorkspaceComposerCard.manageHosts', 'Manage hosts')}
                </span>
              </div>
            </div>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  )
}
