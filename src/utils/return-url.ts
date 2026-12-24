/**
 * The page to return to after logging in. Anyone can write a link with a returnUrl,
 * so anything other than a page on this site becomes the home page.
 */
export function safeReturnUrl(value: string | null | undefined): string {
  // Browsers read a backslash as a slash, and leave out tabs and line breaks.
  if (!value || /[\\\s\u0000-\u001f\u007f]/.test(value)) return '/';
  return /^\/(?!\/)/.test(value) && !isLoginPage(value) ? value : '/';
}

/** Returning to these would only ask for another login, or go round in circles. */
function isLoginPage(path: string): boolean {
  try {
    return /^\/(login|register|set-password|auth)(?![^/;?#])/.test(decodeURIComponent(path));
  } catch {
    return true;
  }
}
