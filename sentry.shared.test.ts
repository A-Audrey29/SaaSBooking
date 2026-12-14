import { afterEach, describe, expect, it, vi } from "vitest";
import { sentrySharedOptions } from "./sentry.shared";

afterEach(() => vi.unstubAllEnvs());

describe("sentrySharedOptions", () => {
  it("is disabled when no DSN is configured", () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
    const opts = sentrySharedOptions();
    expect(opts.enabled).toBe(false);
  });

  it("is enabled when a DSN is configured", () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://key@o1.ingest.de.sentry.io/1");
    expect(sentrySharedOptions().enabled).toBe(true);
  });

  it("never sends personal data", () => {
    const { dataCollection } = sentrySharedOptions();
    expect(dataCollection).toEqual({
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      stackFrameVariables: false,
    });
  });

  it("samples 10% of traces outside development", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(sentrySharedOptions().tracesSampleRate).toBe(0.1);
  });
});
