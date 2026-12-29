/** The API's limit for the search in a list of the admin panel. */
export const MAX_SEARCH = 100;

/** Shortens a search that the API would refuse. */
export function cleanSearch(search: string): string {
  return [...search.trim()].slice(0, MAX_SEARCH).join('');
}

/** Reads a page number from the address, where anyone can type anything. */
export function readPage(page: string | null | undefined): number {
  return page && /^[1-9]\d{0,8}$/.test(page) ? Number(page) : 1;
}

export function pageCount({ total, per_page }: { total: number; per_page: number }): number {
  return Math.max(1, Math.ceil(total / per_page));
}

export function count(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}
