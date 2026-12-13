export const JOURNAL_DOMAIN_PROFILE_TABLES: readonly {
  name: string
  columns: readonly string[]
}[] = [
  { name: 'agent_session_records', columns: ['session_id', 'record_json'] },
  { name: 'agent_session_operations', columns: ['operation_key', 'row_json'] },
  { name: 'agent_session_retired_claim_keys', columns: ['key_id', 'retired_at'] },
  { name: 'agent_session_tabs', columns: ['tab_id', 'session_id', 'position'] },
  { name: 'agent_session_store_meta', columns: ['key', 'value'] },
  {
    name: 'agent_session_command_receipts',
    columns: [
      'operation_id',
      'session_id',
      'caller_key',
      'method',
      'fingerprint',
      'status',
      'result_json',
      'rejection_json',
      'accepted_at'
    ]
  },
  { name: 'agent_session_attachment_claims', columns: ['upload_id', 'session_id', 'claimed_at'] },
  { name: 'agent_session_attachment_sweeps', columns: ['upload_id', 'started_at'] }
]
