'use client';

import { useEffect, useMemo, useState } from 'react';

export function useClientPagination<T>(items: T[], initialLimit = 10) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(initialLimit);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / limit));

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const paginatedItems = useMemo(() => {
    const start = (page - 1) * limit;
    return items.slice(start, start + limit);
  }, [items, page, limit]);

  const handleLimitChange = (nextLimit: number) => {
    setLimit(nextLimit);
    setPage(1);
  };

  return {
    page,
    setPage,
    limit,
    setLimit: handleLimitChange,
    totalItems,
    totalPages,
    paginatedItems
  };
}
