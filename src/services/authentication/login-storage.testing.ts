/** For specs: a token like the API's, though not signed. */
export function testToken(claims: Record<string, unknown> = {}): string {
  const encode = (value: unknown) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value))))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${encode({ alg: 'HS256' })}.${encode({ sub: '3', email: 'zoe@example.com', name: 'Zoe', iss: 'wivvus', exp, ...claims })}.c2ln`;
}

/** For specs: logs out and forgets everything that a login may have left behind. */
export function clearLoginStorage(): void {
  document.cookie = 'wivvus_login=; Path=/; Max-Age=0';
  for (const key of ['id_token', 'user_info', 'auth_provider', 'google_login']) localStorage.removeItem(key);
}
