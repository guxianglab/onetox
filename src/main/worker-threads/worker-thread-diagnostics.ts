import { getHeapSpaceStatistics, getHeapStatistics } from 'node:v8'
import type { Worker } from 'node:worker_threads'
import { crashReporter } from 'electron'
import { readWorkerSendLedger, type WorkerSendLedgerEntry } from './worker-send-ledger'
import type { WorkerThreadRole } from './worker-thread-roles'
import { readJournalReaderRetention } from '../native-chat/agent-session-journal/journal-sql-reader-retention'
import { readSubscriberRetention } from '../native-chat/agent-session-wire/publication/subscribers/agent-session-subscriber-retention'
import { liveTextCapReachedCount } from '../native-chat/retention/subscriber-live-text-cap'
import { observeWorkerThreads } from './worker-thread-spawn'
import {
  readWorkerHeap,
  WORKER_HEAP_PRESSURED_BYTES,
  WORKER_HEAP_PRESSURED_SAMPLE_INTERVAL_MS,
  WORKER_HEAP_SAMPLE_INTERVAL_MS
} from './worker-heap-sample'

/**
 * The main thread and every worker share one V8 pointer cage (~3.25 GB measured on Electron 43):
 * when it fills, whichever isolate allocates next aborts the whole app. Committed heap per isolate
 * goes into the crash report's annotations, so the next such crash names the isolate that grew.
 */
const REPORTED_WORKERS = 4
/** Electron truncates crash annotation values past this many bytes. */
const ANNOTATION_MAX_LENGTH = 127
const MB = 2 ** 20

type LiveWorker = { worker: Worker; role: WorkerThreadRole; threadId: number }
type WorkerHeap = { entry: LiveWorker; heap: number }

const live = new Set<LiveWorker>()

export function installWorkerThreadDiagnostics(): void {
  let sampling: ReturnType<typeof setTimeout> | undefined
  const schedule = (delayMs: number): void => {
    sampling = setTimeout(() => {
      void sampleHeaps(live)
        .catch(() => 0)
        .then((total) =>
          schedule(
            total >= WORKER_HEAP_PRESSURED_BYTES
              ? WORKER_HEAP_PRESSURED_SAMPLE_INTERVAL_MS
              : WORKER_HEAP_SAMPLE_INTERVAL_MS
          )
        )
    }, delayMs)
    sampling.unref?.()
  }
  observeWorkerThreads({
    beforeSpawn: () => {},
    spawned: (worker, role) => {
      live.add({ worker, role, threadId: worker.threadId })
      if (!sampling) {
        schedule(WORKER_HEAP_SAMPLE_INTERVAL_MS)
      }
    }
  })
}

async function readLiveWorkerHeaps(live: Set<LiveWorker>): Promise<WorkerHeap[]> {
  for (const entry of live) {
    if (entry.worker.threadId === -1) {
      live.delete(entry)
    }
  }
  const ledger = new Map(readWorkerSendLedger().map((slot) => [slot.threadId, slot]))
  const heaps: WorkerHeap[] = await Promise.all(
    [...live].map(async (entry) => ({
      entry,
      heap: (await readWorkerHeap(entry.worker, ledger.get(entry.threadId))).bytes ?? 0
    }))
  )
  return heaps.sort((a, b) => b.heap - a.heap)
}

/** Returns the committed heap of main plus every live worker. */
async function sampleHeaps(live: Set<LiveWorker>): Promise<number> {
  const heaps = await readLiveWorkerHeaps(live)
  // After the worker reads, which can take seconds, so main's and the ledger's figures are current.
  const sent = new Map(readWorkerSendLedger().map((slot) => [slot.threadId, slot]))
  const mainHeap = getHeapStatistics().total_heap_size
  const total = heaps.reduce((sum, { heap }) => sum + heap, mainHeap)
  annotateCrashReport(mainHeap, total, heaps, sent)
  return total
}

/** A cage-wide OOM aborts before any JS runs, so the minidump carries the last sample. */
function annotateCrashReport(
  mainHeap: number,
  total: number,
  heaps: readonly WorkerHeap[],
  ledger: ReadonlyMap<number, WorkerSendLedgerEntry>
): void {
  const spaces = mainHeapSpaces()
  const annotations: [string, string][] = [
    [
      'orca-isolate-heap',
      `main=${Math.round(mainHeap / MB)}MB old=${spaces.mainOldMB}MB ` +
        `large=${spaces.mainLargeObjectMB}MB total=${Math.round(total / MB)}MB ` +
        `workers=${heaps.length} at=${new Date().toISOString()}`
    ],
    ...retentionAnnotations(readRetention())
  ]
  for (let index = 0; index < REPORTED_WORKERS; index += 1) {
    const sample = heaps[index]
    annotations.push([
      `orca-worker-${index}`,
      sample ? workerAnnotation(sample, ledger.get(sample.entry.threadId)) : ''
    ])
  }
  try {
    for (const [key, value] of annotations) {
      if (value) {
        crashReporter.addExtraParameter(key, value.slice(0, ANNOTATION_MAX_LENGTH))
      } else {
        crashReporter.removeExtraParameter(key)
      }
    }
  } catch {
    // Crash reporting may be off; diagnostics only.
  }
}

/** Replies and live text main holds across async boundaries, beside the heap they may explain. */
type Retention = {
  reads: ReturnType<typeof readJournalReaderRetention>
  lanes: ReturnType<typeof readSubscriberRetention>
}

function readRetention(): Retention {
  return { reads: readJournalReaderRetention(), lanes: readSubscriberRetention() }
}

function retentionAnnotations({ reads, lanes }: Retention): [string, string][] {
  return [
    [
      'orca-reader-pool',
      `flight=${reads.inFlight} unconsumed=${reads.unconsumed} wait=${reads.waiting} ` +
        `oldest=${reads.oldestWaitMs}ms held=${Math.round(reads.outstandingBytes / MB)}MB ` +
        `recv=${Math.round(reads.receivedBytes / MB)}MB cons=${Math.round(reads.consumedBytes / MB)}MB exp=${reads.creditWaitsExpired}`
    ],
    [
      'orca-chat-subscribers',
      `busy=${lanes.busy} pending=${lanes.pending} oldest=${lanes.oldestMs}ms ` +
        `liveText=${Math.round(lanes.liveTextBytes / MB)}MB capped=${liveTextCapReachedCount()}`
    ]
  ]
}

/** Large-object growth means retained big strings or arrays (payloads); old space, many objects. */
function mainHeapSpaces(): { mainOldMB: number; mainLargeObjectMB: number } {
  const spaces = getHeapSpaceStatistics()
  const used = (name: string): number =>
    Math.round((spaces.find((space) => space.space_name === name)?.space_used_size ?? 0) / MB)
  return { mainOldMB: used('old_space'), mainLargeObjectMB: used('large_object_space') }
}

function workerAnnotation(sample: WorkerHeap, slot: WorkerSendLedgerEntry | undefined): string {
  const heap = `${sample.entry.role} heap=${Math.round(sample.heap / MB)}MB`
  if (!slot) {
    return heap
  }
  const lastKB = Math.round(slot.lastBytes / 1024)
  const maxKB = Math.round(slot.maxBytes / 1024)
  const producedMB = Math.round(slot.producedBytes / MB)
  return `${heap} prod=${producedMB}MB last=${slot.lastKind}/${slot.lastItems}/${lastKB}KB max=${slot.maxKind}/${maxKB}KB`
}
