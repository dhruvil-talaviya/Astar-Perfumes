'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, RotateCcw } from 'lucide-react';
import { adminFetch } from '@/lib/adminApi';
import { formatISTDate } from '@/lib/format';
import { AdminPagination } from '@/components/admin/AdminPagination';
import { useStore } from '@/context/StoreContext';

export default function AdminMarketingPage() {
  const { showToast } = useStore();
  const [view, setView] = useState<'outbox' | 'logs'>('outbox');
  const [emailJobs, setEmailJobs] = useState<any[]>([]);
  const [quota, setQuota] = useState<any>(null);
  const [jobStatus, setJobStatus] = useState<string>('');
  const [notifications, setNotifications] = useState<any[]>([]);
  const [channel, setChannel] = useState<'all' | 'email' | 'whatsapp'>('all');
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const loadData = useCallback(async () => {
    try {
      if (view === 'outbox') {
        const q = new URLSearchParams({ page: String(page), limit: String(limit) });
        if (jobStatus) q.set('status', jobStatus);
        const r = await adminFetch<{ data: { items: any[]; quota?: any; pagination?: { total: number; totalPages: number } } }>(
          `/ops/email-jobs?${q.toString()}`
        );
        setEmailJobs(r.data?.items || []);
        setQuota(r.data?.quota || null);
        setTotal(r.data?.pagination?.total ?? 0);
        setTotalPages(r.data?.pagination?.totalPages ?? 1);
      } else {
        const r = await adminFetch<{ data: { items: any[]; pagination?: { total: number; totalPages: number } } }>(
          `/ops/notifications?channel=${channel}&page=${page}&limit=${limit}`
        );
        setNotifications(r.data?.items || []);
        setTotal(r.data?.pagination?.total ?? (r.data?.items?.length || 0));
        setTotalPages(r.data?.pagination?.totalPages ?? 1);
      }
    } catch {
      // keep UI resilient
    }
  }, [view, jobStatus, channel, page, limit]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRetry = async (jobId: string) => {
    try {
      setRetryingId(jobId);
      const res = await adminFetch<{ data: { delivery?: { sent?: boolean; error?: string } } }>(
        `/ops/email-jobs/${jobId}/retry`,
        { method: 'POST' }
      );
      if (res.data?.delivery?.sent) {
        showToast('Email re-dispatched successfully');
      } else {
        showToast(res.data?.delivery?.error || 'Email queued for retry', 'info');
      }
      await loadData();
    } catch (err: any) {
      showToast(err.message || 'Retry failed', 'error');
    } finally {
      setRetryingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">Email Outbox &amp; Dispatch Logs</h1>
          <p className="text-xs text-[#6F675C]">
            Persistent email outbox queue, atomic daily quota tracking, failed-job recovery, and WhatsApp/Email logs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => {
              setView('outbox');
              setPage(1);
            }}
            className={`px-4 py-2 rounded-full border font-semibold cursor-pointer ${
              view === 'outbox' ? 'bg-[#171717] text-white border-[#171717]' : 'bg-white border-[#E9DFD0]'
            }`}
          >
            Persistent Email Outbox
          </button>
          <button
            type="button"
            onClick={() => {
              setView('logs');
              setPage(1);
            }}
            className={`px-4 py-2 rounded-full border font-semibold cursor-pointer ${
              view === 'logs' ? 'bg-[#171717] text-white border-[#171717]' : 'bg-white border-[#E9DFD0]'
            }`}
          >
            Notification Dispatch Log
          </button>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-full border border-[#E9DFD0] bg-white hover:bg-[#FAF9F6] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </div>

      {view === 'outbox' && quota && (
        <div className="grid sm:grid-cols-4 gap-3 text-xs">
          <div className="bg-white border border-[#E9DFD0] rounded-2xl p-4">
            <p className="text-[#6F675C]">Quota Date (IST)</p>
            <p className="font-display text-xl font-semibold mt-0.5">{quota.dateKey}</p>
          </div>
          <div className="bg-white border border-[#E9DFD0] rounded-2xl p-4">
            <p className="text-[#6F675C]">Atomic Reserved / Cap</p>
            <p className="font-display text-xl font-semibold mt-0.5">
              {quota.reservedCount} / {quota.configuredSoftLimit}
            </p>
          </div>
          <div className="bg-white border border-[#E9DFD0] rounded-2xl p-4">
            <p className="text-[#6F675C]">Remaining Today</p>
            <p className="font-display text-xl font-semibold mt-0.5 text-emerald-700">{quota.remaining}</p>
          </div>
          <div className="bg-white border border-[#E9DFD0] rounded-2xl p-4">
            <p className="text-[#6F675C]">Rolled Back Slots</p>
            <p className="font-display text-xl font-semibold mt-0.5">{quota.rolledBackCount || 0}</p>
          </div>
        </div>
      )}

      {view === 'outbox' ? (
        <>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {[
              { k: '', l: 'All Jobs' },
              { k: 'pending', l: 'Pending' },
              { k: 'processing', l: 'Processing' },
              { k: 'sent', l: 'Sent' },
              { k: 'failed', l: 'Failed' }
            ].map((s) => (
              <button
                key={s.k || 'all'}
                type="button"
                onClick={() => {
                  setJobStatus(s.k);
                  setPage(1);
                }}
                className={`px-3.5 py-1.5 rounded-full border font-semibold cursor-pointer ${
                  jobStatus === s.k ? 'bg-[#171717] text-white border-[#171717]' : 'bg-white border-[#E9DFD0]'
                }`}
              >
                {s.l}
              </button>
            ))}
          </div>

          <div className="bg-white border border-[#E9DFD0] rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F6] border-b border-[#E9DFD0] uppercase text-[11px] text-[#6F675C]">
                <tr>
                  <th className="p-3">Created</th>
                  <th className="p-3">Recipient</th>
                  <th className="p-3">Template / Subject</th>
                  <th className="p-3">Attempts</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {emailJobs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-[#777777]">
                      No email jobs found for this filter.
                    </td>
                  </tr>
                ) : (
                  emailJobs.map((job) => (
                    <tr key={job._id} className="border-b border-[#F2ECE1]">
                      <td className="p-3 whitespace-nowrap">{formatISTDate(job.createdAt)}</td>
                      <td className="p-3">{job.to}</td>
                      <td className="p-3">
                        <div className="font-mono text-[11px]">{job.templateName}</div>
                        <div className="text-[11px] text-[#6F675C] truncate max-w-xs">{job.subject}</div>
                      </td>
                      <td className="p-3">
                        {job.attempts} / {job.maxAttempts}
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                            job.status === 'sent'
                              ? 'bg-emerald-50 text-emerald-700'
                              : job.status === 'failed'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {job.status}
                        </span>
                        {job.lastError && <div className="text-[11px] text-red-600 mt-1 max-w-xs">{job.lastError}</div>}
                      </td>
                      <td className="p-3">
                        {job.status === 'failed' && (
                          <button
                            type="button"
                            disabled={retryingId === job._id}
                            onClick={() => handleRetry(job._id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#171717] text-white text-[10px] font-semibold uppercase tracking-wider hover:bg-[#C5A46D] hover:text-[#171717] cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className="w-3 h-3" /> {retryingId === job._id ? 'Retrying...' : 'Retry'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center gap-1.5 text-xs">
            {(['all', 'email', 'whatsapp'] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setChannel(c);
                  setPage(1);
                }}
                className={`px-3.5 py-1.5 rounded-full border uppercase font-semibold tracking-wider cursor-pointer ${
                  channel === c ? 'bg-[#171717] text-white border-[#171717]' : 'bg-white text-[#171717] border-[#E9DFD0]'
                }`}
              >
                {c === 'all' ? 'All Channels' : c}
              </button>
            ))}
          </div>

          <div className="bg-white border border-[#E9DFD0] rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F6] border-b border-[#E9DFD0] uppercase text-[11px] text-[#6F675C]">
                <tr>
                  <th className="p-3">Time</th>
                  <th className="p-3">Channel</th>
                  <th className="p-3">Recipient</th>
                  <th className="p-3">Template / Subject</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {notifications.map((n) => (
                  <tr key={n._id} className="border-b border-[#F2ECE1]">
                    <td className="p-3 whitespace-nowrap">{formatISTDate(n.createdAt)}</td>
                    <td className="p-3 uppercase font-semibold">{n.channel}</td>
                    <td className="p-3">{n.recipient}</td>
                    <td className="p-3">
                      <div className="font-mono text-[11px] text-[#171717]">{n.templateName || '—'}</div>
                      {n.subject && <div className="text-[11px] text-[#6F675C] truncate max-w-xs">{n.subject}</div>}
                    </td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                          n.status === 'sent'
                            ? 'bg-emerald-50 text-emerald-700'
                            : n.status === 'failed' || n.status === 'bounced' || n.status === 'complained'
                            ? 'bg-red-50 text-red-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {n.status}
                      </span>
                      {n.error && <div className="text-[11px] text-red-600 mt-1 max-w-xs">{n.error}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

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
        itemLabel={view === 'outbox' ? 'jobs' : 'messages'}
      />
    </div>
  );
}
