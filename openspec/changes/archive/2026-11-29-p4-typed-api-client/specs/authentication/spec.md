## ADDED Requirements

### Requirement: Shared Client Transport Implements The Declared Token Model

Both clients SHALL implement the per-platform token model declared by this capability through the shared transport contract. The transport SHALL obtain credentials from an injected token provider and SHALL NOT implement token storage itself. The access token SHALL remain in memory on both platforms. The refresh token SHALL live in the platform-appropriate store — an HttpOnly cookie on web and `expo-secure-store` on mobile — and SHALL never be readable by application code on web or written to general-purpose storage on mobile.

#### Scenario: Mobile restores the session on bootstrap

- **WHEN** the mobile application starts with a valid stored refresh token
- **THEN** it obtains a fresh access token through `POST /auth/refresh`, marks the session authenticated, and keeps the refresh token in secure storage only

#### Scenario: Mobile rotates instead of logging out

- **WHEN** a mobile request fails with `401` because the access token expired
- **THEN** the transport asks its token provider to refresh once, retries the original request, and only logs the user out if the refresh is rejected

#### Scenario: The client platform is declared

- **WHEN** either client calls an authentication endpoint
- **THEN** it sends `x-client-platform` with its own value (`web` or `mobile`) so the API applies the matching token delivery mechanism

#### Scenario: Access token never persists

- **WHEN** either client stores or restores session state
- **THEN** the access token exists only in memory and no general-purpose storage holds it

#### Scenario: Refresh is attempted once per failure

- **WHEN** several requests fail with `401` concurrently
- **THEN** the transport performs a single refresh and retries them, rather than issuing one refresh per failed request
