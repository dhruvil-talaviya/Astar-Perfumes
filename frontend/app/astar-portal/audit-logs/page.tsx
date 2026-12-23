'use client';

import React, { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/adminApi';
import { formatISTDate } from '@/lib/format';
import { AdminPagination } from '@/components/admin/AdminPagination';

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    adminFetch<{ data: { items: any[]; pagination?: { total: number; totalPages: number } } }>(
      `/ops/audit-logs?page=${page}&limit=${limit}`
    )
      .then((r) => {
        setLogs(r.data?.items || []);
        setTotal(r.data?.pagination?.total ?? (r.data?.items?.length || 0));
        setTotalPages(r.data?.pagination?.totalPages ?? 1);
      })
      .catch(() => {});
  }, [page, limit]);

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-semibold">Administrative Audit Logs</h1>
      <div className="bg-white border border-[#E9DFD0] rounded-2xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#FAF9F6] border-b border-[#E9DFD0] uppercase text-[11px] text-[#6F675C]">
            <tr><th className="p-3">Time (IST)</th><th className="p-3">Actor</th><th className="p-3">Action</th><th className="p-3">Resource</th><th className="p-3">Summary</th></tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l._id} className="border-b border-[#F2ECE1]">
                <td className="p-3 whitespace-nowrap">{formatISTDate(l.createdAt)}</td>
                <td className="p-3">{l.actorEmail} ({l.actorRole})</td>
                <td className="p-3 font-mono font-semibold">{l.action}</td>
                <td className="p-3">{l.resourceType}</td>
                <td className="p-3">{l.summary}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <AdminPagination
        page={page}
        totalPages={totalPages}
        totalItems={total}
        limit={limit}
        onPageChange={setPage}
        onLimitChange={(next) => {
          setLimit(next);
          setPage(1);
        }}
        itemLabel="audit logs"
      />
    </div>
  );
}
