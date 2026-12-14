/**
 * Shared Sentry options for the browser, server and edge runtimes.
 *
 * Privacy first: RésaPresta handles data about social centres and their
 * partners, so the SDK sends the error itself (message, stack trace, page)
 * and nothing that identifies a person: no user identity or IP, no cookies,
 * no headers, no request/response bodies, no URL query values, no SQL
 * parameters, no local variables. Session Replay is deliberately not used.
 *
 * Sentry is OFF unless NEXT_PUBLIC_SENTRY_DSN is set (inlined at build time,
 * so it must be set on Render before the build).
 */
import type * as Sentry from "@sentry/nextjs";

type SharedOptions = Pick<
  Parameters<typeof Sentry.init>[0],
  "dsn" | "enabled" | "environment" | "tracesSampleRate" | "dataCollection"
>;

export function sentrySharedOptions(): SharedOptions {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  const isDev = process.env.NODE_ENV === "development";
  return {
    dsn,
    enabled: Boolean(dsn),
    environment: process.env.NODE_ENV,
    // All traces locally to verify the setup, 10% in production (free quota).
    tracesSampleRate: isDev ? 1.0 : 0.1,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      stackFrameVariables: false,
    },
  };
}
