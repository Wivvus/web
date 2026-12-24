// The names that posthog-js 1.367.0 uses: its own data, the opt-out marker, the
// check for the cookie domain, and what its surveys and toolbar remember.
const NAMES = /^(ph_|__ph_|dmn_chk_|seenSurvey_|inProgressSurvey_|abandonedSurvey_|lastSeenSurveyDate$|_postHogToolbarParams$)/;

/**
 * Removes everything that PostHog stored in this browser, without starting it.
 * Visitors who never accepted may still have some from before we asked. Without
 * sharedCookies, this leaves the cookies that other sites can use too.
 */
export function removePostHogStorage(sharedCookies: boolean, doc: Document = document): void {
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    try {
      const storage = window[name];
      Object.keys(storage).filter(key => NAMES.test(key)).forEach(key => storage.removeItem(key));
    } catch {
      // Storage is blocked, so there is nothing to remove.
    }
  }
  const names = doc.cookie.split(';').map(cookie => cookie.split('=')[0].trim()).filter(name => NAMES.test(name));
  for (const name of names) {
    // The page can't see a cookie's domain, so this tries its own and each parent.
    const labels = doc.location.hostname.split('.');
    const parents = labels.map((_, i) => `; domain=.${labels.slice(i).join('.')}`);
    const domains = sharedCookies ? ['', ...parents] : [''];
    for (const domain of domains) doc.cookie = `${name}=; max-age=0; path=/${domain}`;
  }
}
