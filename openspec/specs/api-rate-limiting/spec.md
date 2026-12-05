# api-rate-limiting Specification

## Requirements

### Requirement: Unified API Rate Limiting

The NestJS backend MUST enforce rate limiting across API endpoints strictly using `@nestjs/throttler` with a single `default` throttler configuration and explicit per-route `@Throttle({ default: ... })` overrides, ensuring stricter route policies never leak onto unrelated endpoints.

#### Scenario: General endpoint rate limit

- **WHEN** a client sends requests to general API endpoints (such as `GET /templates`, `GET /sheets`, `PATCH /sheets/:id`, or `GET /tags`) within the configured `default` limit (120 requests per minute by default)
- **THEN** all requests within the limit MUST succeed without being blocked by auth or password-reset policies
- **AND** once requests exceed the configured `default` limit, the system MUST return an HTTP 429 status code with a JSON payload containing `statusCode: 429` and `message: "Throttled"`.

#### Scenario: Sensitive auth endpoint rate limit

- **WHEN** a client sends requests exceeding a sensitive auth endpoint's `@Throttle({ default: ... })` policy (`register`: 3/min, `login`: 10/min, `verify-email`: 5/min, `resend-verification`: 3/min, `password-reset/request`: 3/hour, `password-reset/confirm`: 5/min, `logout`: 30/min, `refresh`: 60/min)
- **THEN** the system MUST reject subsequent requests with an HTTP 429 status code and JSON payload `{ "statusCode": 429, "message": "Throttled" }`
- **AND** the stricter limit MUST NOT reduce the available quota on general endpoints.

#### Scenario: Root health check exemption

- **WHEN** a client or infrastructure probe repeatedly requests `GET /`
- **THEN** the endpoint MUST bypass rate limiting via `@SkipThrottle()`.

### Requirement: Verified User-Scoped and Proxy-Aware Tracker Resolution

The global rate-limit guard (`AppThrottlerGuard`) MUST track authenticated requests by cryptographically verified user identity and fall back to proxy-aware client IP tracking when unauthenticated or when credentials are invalid.

#### Scenario: Authenticated requests tracked per user ID

- **WHEN** two distinct users with valid signed `access` JWT Bearer tokens send requests from the same IP address (e.g., players sharing a Wi-Fi network)
- **THEN** the guard MUST track each user under independent `user:<userId>` buckets so one user's traffic does not exhaust the other's quota.

#### Scenario: Unauthenticated or invalid token fallback to IP

- **WHEN** a request has no Bearer token, an expired/malformed/forged Bearer token, or a non-`access` JWT
- **THEN** the guard MUST ignore unverified claims and track the request by `ip:<clientIp>` resolved from Express (`req.ips[0]`, `req.ip`, or socket remote address).

#### Scenario: Reverse proxy IP resolution

- **WHEN** `TRUST_PROXY` is configured (e.g., `1`, `true`, or `'loopback'`) behind a reverse proxy forwarding `X-Forwarded-For`
- **THEN** Express `trust proxy` MUST resolve distinct client IPs into independent `ip:<clientIp>` buckets while defaulting `TRUST_PROXY` to `false` when unset.

### Requirement: Environment-Aware Rate Limiting Controls

The backend MUST support Joi-validated configuration for enabling, disabling, and tuning the `default` throttler across environments without allowing throttling to be disabled in production.

#### Scenario: Test environment default bypass and explicit opt-in

- **WHEN** `NODE_ENV` is `test` and `THROTTLE_ENABLED` is unset
- **THEN** global rate limiting MUST be skipped so functional and E2E test suites do not hit false `429` failures
- **AND** when `THROTTLE_ENABLED=true` is explicitly set under `NODE_ENV=test`, rate limiting MUST be enforced using `THROTTLE_TTL_MS` and `THROTTLE_LIMIT`.

#### Scenario: Production enforcement guardrail

- **WHEN** `NODE_ENV` is `production` and `THROTTLE_ENABLED=false` is supplied
- **THEN** application configuration validation MUST reject startup rather than allowing an unthrottled production API.

### Requirement: Client Non-Retry on Client Errors (4xx / 429)

Web and Mobile API clients MUST share a platform-neutral retry policy from `@master-sheet/api-client` that suppresses automatic React Query retries on `4xx` responses (including HTTP `429`) and caller-aborted requests, while retrying `5xx`, timeout (`408`), and transport network (`status: 0`) failures.

#### Scenario: Query receives HTTP 429, other 4xx response, or caller abort

- **WHEN** a React Query request in `apps/web` or `apps/mobile` fails with an `ApiError` whose status is `429`, another non-408 `4xx` client error, or `aborted: true`
- **THEN** `shouldRetryApiRequest` MUST return `false` immediately so no automatic retry storm occurs.

#### Scenario: Query receives 5xx, timeout, or transport network failure

- **WHEN** a query fails with a `5xx` `ApiError`, a `408` timeout, or a non-aborted transport network failure (`status: 0` or plain `Error`) and `failureCount < DEFAULT_QUERY_RETRY_COUNT`
- **THEN** `shouldRetryApiRequest` MUST allow retrying until `DEFAULT_QUERY_RETRY_COUNT` is reached.
