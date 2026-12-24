/** For specs: forgets the choice about optional cookies. */
export function clearCookieChoice(): void {
  document.cookie = 'cookie_choice=; Path=/; Max-Age=0';
  localStorage.removeItem('cookie_choice');
}
