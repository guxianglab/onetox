import type { UISlice, UISliceGet, UISliceSet } from './ui-slice-contract'
import { findPrevLiveNonTaskStackHistoryIndex } from './workspace-navigation-history'
import { hasFeatureInteraction } from '../../../../../shared/feature-education/interactions/feature-interactions'

export function createUiTaskActions(set: UISliceSet, get: UISliceGet): Partial<UISlice> {
  return {
    activeView: 'terminal',
    previousViewBeforeTasks: 'terminal',
    previousViewBeforeSettings: 'terminal',
    previousViewBeforeActivity: 'terminal',
    previousViewBeforeAutomations: 'terminal',
    previousViewBeforeSpace: 'terminal',
    previousViewBeforeSkills: 'terminal',
    pendingSkillShareId: null,
    pendingSkillsSharedView: false,
    previousViewBeforeMobile: 'terminal',
    previousViewBeforePlugins: 'terminal',
    previousViewBeforeArtifacts: 'terminal',
    setActiveView: (view) => set({ activeView: view }),
    taskPageData: {},
    taskResumeState: undefined,
    taskListPosition: null,
    newWorkspaceDraft: null,
    openTaskPage: (data = {}, options = {}) => {
      if (options.recordTasksInteraction !== false) {
        const wasTasksPreviouslyInteracted = hasFeatureInteraction(
          get().featureInteractions,
          'tasks'
        )
        set((state) => ({
          contextualTourNavigationInteractionSnapshot: {
            ...state.contextualTourNavigationInteractionSnapshot,
            tasks: wasTasksPreviouslyInteracted
          }
        }))
        get().recordFeatureInteraction?.('tasks')
      }
      if (data.openGitLabWorkItem) {
        get().recordFeatureInteraction?.('gitlab-tasks')
      }
      // Why: record a Tasks visit in shared back/forward history; all task-source variants collapse to one deduped 'tasks' entry.
      const detailEntry = data.openGitLabWorkItem
        ? ({
            kind: 'task-detail',
            source: 'gitlab',
            workItem: data.openGitLabWorkItem,
            sourceContext: data.openGitLabSourceContext
          } as const)
        : null
      const currentEntry = get().worktreeNavHistory[get().worktreeNavHistoryIndex]
      const currentIsTaskStack =
        currentEntry === 'tasks' ||
        (typeof currentEntry === 'object' && currentEntry.kind === 'task-detail')
      if (!detailEntry || !currentIsTaskStack) {
        get().recordViewVisit('tasks')
      }
      if (detailEntry) {
        get().recordViewVisit(detailEntry)
      }
      set((state) => ({
        activeView: 'tasks',
        previousViewBeforeTasks:
          state.activeView === 'tasks' ? state.previousViewBeforeTasks : state.activeView,
        taskPageData: data
      }))
    },
    setTaskResumeState: (updates) =>
      set((s) => {
        const next = { ...s.taskResumeState, ...updates }
        window.api.ui.set({ taskResumeState: next }).catch(console.error)
        return { taskResumeState: next }
      }),
    setTaskListPosition: (taskListPosition) => set({ taskListPosition }),
    closeTaskPage: () =>
      set((state) => {
        // Leaving Tasks must rewind its parked history entry or Back/Forward does nothing; retain index zero if alone.
        const currentEntry = state.worktreeNavHistory[state.worktreeNavHistoryIndex]
        let nextHistoryIndex = state.worktreeNavHistoryIndex
        if (
          currentEntry === 'tasks' ||
          (typeof currentEntry === 'object' && currentEntry.kind === 'task-detail')
        ) {
          const prev = findPrevLiveNonTaskStackHistoryIndex(state)
          if (prev !== null) {
            nextHistoryIndex = prev
          } else if (typeof currentEntry === 'object' && state.worktreeNavHistory[0] === 'tasks') {
            nextHistoryIndex = 0
          }
        }
        return {
          activeView: state.previousViewBeforeTasks,
          taskPageData: {},
          worktreeNavHistoryIndex: nextHistoryIndex
        }
      })
  }
}
