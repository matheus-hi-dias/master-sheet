## MODIFIED Requirements

### Requirement: Optimistic UI & Rollback (Web & Mobile)

Edits MUST apply optimistically in the UI before the API responds. When offline or when a sheet update fails with a retryable transport/server error (`status === 0`, `408`, or `5xx`), the client SHALL persist the coalesced mutation in the shared offline queue (`@master-sheet/api-client`), preserve the optimistic UI state, surface pending/offline sync status with a manual retry control, and reconcile upon reconnection using deterministic exponential backoff. When the request or background sync fails with a non-retryable `4xx` / conflict error, the client MUST immediately dequeue the mutation, roll back to the last server-confirmed state, and surface an error notification. Queued mutations MUST be cleared upon logout or session loss.

#### Scenario: Optimistic update queued offline and reconciled on reconnect

- **WHEN** a user edits a sheet while offline or encountering a transient network/`5xx` error
- **THEN** the optimistic edit remains visible, the coalesced payload is persisted locally in the offline queue, and the client automatically flushes FIFO and reconciles server state when connectivity returns

#### Scenario: Non-retryable 4xx or conflict error rolls back immediately

- **WHEN** a sheet update or background sync attempt receives a `4xx` / conflict response from the API
- **THEN** the mutation is not retained in the offline queue, the UI reverts to the server-confirmed state, and an error notification is displayed
