/**
 * Eine installierte App bleibt oft stunden- oder tagelang offen. Der Service Worker prüft
 * von sich aus nur beim Start – daher regelmäßig nachfragen. Die neue Version wird im
 * Hintergrund geladen und erst nach Bestätigung aktiviert (SPEC §1).
 */
export const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;

export function scheduleUpdateChecks(
  registration: { update(): Promise<unknown> },
  isOnline: () => boolean = () => navigator.onLine,
): () => void {
  const timer = setInterval(() => {
    if (isOnline()) registration.update().catch(() => {});
  }, UPDATE_CHECK_INTERVAL_MS);
  return () => clearInterval(timer);
}
