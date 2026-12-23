/**
 * Runs a Mongoose query with optional server-side pagination when `req.query.page` is supplied.
 * Preserves legacy array responses when `?page` is omitted so existing dropdown fetches keep working.
 */
export function parsePaginationParams(query = {}, defaultLimit = 20, maxLimit = 100) {
  const hasPagination = query.page !== undefined;
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number(query.limit) || defaultLimit));
  const skip = (page - 1) * limit;
  return { hasPagination, page, limit, skip };
}

export function buildPaginationMeta(page, limit, total) {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit))
  };
}
