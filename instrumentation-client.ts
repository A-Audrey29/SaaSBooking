// Browser-side Sentry init. No Session Replay, no feedback widget (privacy).
import * as Sentry from "@sentry/nextjs";
import { sentrySharedOptions } from "./sentry.shared";

Sentry.init(sentrySharedOptions());

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
