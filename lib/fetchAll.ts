// Supabase (PostgREST) returns at most 1,000 rows per request by default, and
// silently stops there. Reports need every row, so fetch page by page.
// `page(from, to)` must build a fresh, stably ordered query with `.range(from, to)`.
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  size = 1000,
): Promise<{ data: T[]; error: { message: string } | null }> {
  const out: T[] = []
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1)
    if (error) return { data: out, error }
    out.push(...(data ?? []))
    if (!data || data.length < size) return { data: out, error: null }
  }
}
