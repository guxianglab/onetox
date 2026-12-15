import { submitEnvironmentStoreCommand } from './runtime-environment-store-worker-client'
import type * as readEnvironmentStoreRecordsCore from './runtime-environment-store-records'
export async function readEnvironmentStoreRecords(
  ...args: Parameters<typeof readEnvironmentStoreRecordsCore.readEnvironmentStoreRecords>
): Promise<ReturnType<typeof readEnvironmentStoreRecordsCore.readEnvironmentStoreRecords>> {
  const reply = await submitEnvironmentStoreCommand({
    operation: 'readEnvironmentStoreRecords',
    args
  })
  if (reply.operation !== 'readEnvironmentStoreRecords') {
    throw new Error('Unexpected environment store response')
  }
  return reply.value
}
