const { withSentryConfig } = require("@sentry/nextjs/config");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
};

module.exports = withSentryConfig(nextConfig, {
  org: "feves-4g",
  project: "resapresta",
  // EU data region (Frankfurt).
  sentryUrl: "https://de.sentry.io/",
  // Source map upload runs only when SENTRY_AUTH_TOKEN is set (Render build env).
  // Never commit the token.
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  widenClientFileUpload: true,
  telemetry: false,
});
