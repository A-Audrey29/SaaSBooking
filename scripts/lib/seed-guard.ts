/**
 * Safety net for scripts/seed.ts, which wipes every table before reseeding.
 *
 * NODE_ENV only protects the machine running the script, not the database it
 * targets: running the seed locally with a production DATABASE_URL would erase
 * real users. This guard looks at the data itself and refuses to wipe a database
 * that contains any account that is not a seed/test account.
 */

// Emails created by the seed itself (fake domains, never real people).
const SEED_EMAIL_PATTERN = /(\.dev|@example\.gp|@cs-abymes\.gp)$/i;

export function findNonSeedEmails(emails: string[]): string[] {
  return emails.filter((email) => !SEED_EMAIL_PATTERN.test(email.trim()));
}

/**
 * Throws if the database holds real accounts, unless the caller explicitly
 * opts in with SEED_ALLOW_WIPE=yes (dev branch only, never production).
 */
export function assertSafeToWipe(emails: string[], allowWipe: string | undefined): void {
  const real = findNonSeedEmails(emails);
  if (real.length === 0) return;
  if (allowWipe === "yes") return;
  throw new Error(
    `Seed refused: the target database contains ${real.length} non-seed account(s). ` +
      `This may be production. If you are SURE it is a dev branch, rerun with SEED_ALLOW_WIPE=yes.`
  );
}
