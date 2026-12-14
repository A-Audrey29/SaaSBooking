"use client";

// Last-resort error boundary (errors in the root layout). Reports to Sentry.
import * as Sentry from "@sentry/nextjs";
import NextError from "next/error";
import { useEffect } from "react";

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="fr">
      <body>
        {/* App Router does not expose status codes for errors: 0 = generic message. */}
        <NextError statusCode={0} />
      </body>
    </html>
  );
}
