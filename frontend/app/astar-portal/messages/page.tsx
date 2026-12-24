'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Mail, MessageCircle, Phone, Search, Trash2 } from 'lucide-react';
import { adminFetch } from '@/lib/adminApi';
import { formatISTDate } from '@/lib/format';
import { useStore } from '@/context/StoreContext';
import { LuxurySelect } from '@/components/ui/LuxurySelect';
import { AdminPagination } from '@/components/admin/AdminPagination';

const MESSAGE_STATUSES = [
  { value: 'new', label: 'New' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'archived', label: 'Archived' }
];

export default function AdminContactMessagesPage() {
  const { showToast } = useStore();
  const [messages, setMessages] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const q = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (statusFilter) q.set('status', statusFilter);
      if (unreadOnly) q.set('unreadOnly', 'true');
      if (appliedSearch) q.set('search', appliedSearch);

      const res = await adminFetch<{
        data: { items: any[]; unreadCount?: number; pagination?: { total: number; totalPages: number } };
      }>(`/ops/contact-messages?${q.toString()}`);

      const items = res.data?.items || [];
      setMessages(items);
      setUnreadCount(res.data?.unreadCount ?? 0);
      setTotal(res.data?.pagination?.total ?? items.length);
      setTotalPages(res.data?.pagination?.totalPages ?? 1);
      setNotesDraft((prev) => {
        const next = { ...prev };
        for (const m of items) {
          if (next[m._id] === undefined) next[m._id] = m.adminNotes || '';
        }
        return next;
      });
    } catch (err: any) {
      showToast(err.message || 'Could not load contact messages', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, limit, statusFilter, unreadOnly, appliedSearch, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const updateMessage = async (id: string, patch: { status?: string; isRead?: boolean; adminNotes?: string }) => {
    try {
      await adminFetch(`/ops/contact-messages/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch)
      });
      showToast('Inquiry updated');
      load();
    } catch (err: any) {
      showToast(err.message || 'Update failed', 'error');
    }
  };

  const removeMessage = async (id: string) => {
    try {
      await adminFetch(`/ops/contact-messages/${id}`, { method: 'DELETE' });
      showToast('Message removed', 'info');
      load();
    } catch (err: any) {
      showToast(err.message || 'Delete failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-[#9E7E49] font-semibold">Customer Inquiries</p>
            <h1 className="font-display text-3xl font-semibold">Contact Us Messages</h1>
          </div>
          {unreadCount > 0 && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-600 text-white text-xs font-bold">
              {unreadCount} Unread
            </span>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setAppliedSearch(search.trim());
          }}
          className="flex items-center gap-1.5 w-full sm:w-auto"
        >
          <input
            placeholder="Name, email, phone, ticket #"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:w-56 px-3.5 py-2 border border-[#E9DFD0] rounded-xl text-xs bg-white focus:outline-none focus:border-[#C6A46A]"
          />
          <button
            type="submit"
            aria-label="Search messages"
            className="p-2.5 rounded-xl bg-[#111111] text-white hover:bg-[#C6A46A] hover:text-[#111111] cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
        <button
          type="button"
          onClick={() => {
            setStatusFilter('');
            setUnreadOnly(false);
            setPage(1);
          }}
          className={`px-3 py-1.5 rounded-full border font-semibold whitespace-nowrap cursor-pointer ${
            !statusFilter && !unreadOnly
              ? 'bg-[#171717] text-[#C5A46D] border-[#171717]'
              : 'bg-white border-[#E9DFD0] text-[#555555]'
          }`}
        >
          All Messages
        </button>
        <button
          type="button"
          onClick={() => {
            setUnreadOnly((v) => !v);
            setPage(1);
          }}
          className={`px-3 py-1.5 rounded-full border font-semibold whitespace-nowrap cursor-pointer ${
            unreadOnly ? 'bg-red-600 text-white border-red-600' : 'bg-white border-red-200 text-red-700'
          }`}
        >
          Unread ({unreadCount})
        </button>
        {MESSAGE_STATUSES.map((s) => (
          <button
            key={s.value}
            type="button"
            onClick={() => {
              setStatusFilter(statusFilter === s.value ? '' : s.value);
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-full border whitespace-nowrap cursor-pointer ${
              statusFilter === s.value
                ? 'bg-[#171717] text-[#C5A46D] border-[#171717] font-semibold'
                : 'bg-white border-[#E9DFD0] text-[#555555]'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="text-sm text-[#6F675C]">Loading customer messages...</div>
      ) : messages.length === 0 ? (
        <div className="bg-white border border-[#E9DFD0] rounded-2xl p-10 text-center text-sm text-[#6F675C]">
          No Contact Us inquiries match your filter.
        </div>
      ) : (
        <>
          <div className="space-y-4">
            {messages.map((m) => {
              const cleanDigits = String(m.phone || '').replace(/\D/g, '');
              const waDigits = cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;
              return (
                <div
                  key={m._id}
                  className={`bg-white border rounded-2xl p-5 space-y-3 text-xs ${
                    !m.isRead ? 'border-[#E9DFD0] border-l-4 border-l-red-600' : 'border-[#E9DFD0]'
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#F2ECE1] pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-[#9E7E49]">{m.ticketNumber}</span>
                        {!m.isRead && (
                          <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold uppercase">
                            NEW
                          </span>
                        )}
                        <h2 className="font-display text-lg font-semibold text-[#111111]">{m.subject || 'General Inquiry'}</h2>
                      </div>
                      <p className="text-[#6F675C] mt-0.5">
                        From <strong className="text-[#111111]">{m.name}</strong> • {m.email}
                        {m.phone ? ` • ${m.phone}` : ''} • {formatISTDate(m.createdAt)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!m.isRead && (
                        <button
                          type="button"
                          onClick={() => updateMessage(m._id, { isRead: true })}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Mark Read
                        </button>
                      )}
                      <LuxurySelect
                        value={m.status}
                        onChange={(val) => updateMessage(m._id, { status: val, isRead: true })}
                        align="right"
                        className="min-w-[140px]"
                        options={MESSAGE_STATUSES}
                      />
                      <button
                        type="button"
                        onClick={() => removeMessage(m._id)}
                        aria-label={`Delete message ${m.ticketNumber}`}
                        className="p-2 rounded-lg border border-[#E9DFD0] text-[#6F675C] hover:text-red-600 hover:border-red-200 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="text-sm text-[#222222] leading-relaxed whitespace-pre-wrap bg-[#FAF9F6] border border-[#F0ECE4] rounded-xl p-3.5">
                    {m.message}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={`mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(`Re: ${m.subject || 'Your inquiry'} (${m.ticketNumber})`)}`}
                        onClick={() => !m.isRead && updateMessage(m._id, { isRead: true })}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#111111] text-white font-semibold hover:bg-[#C6A46A] hover:text-[#111111] transition-colors"
                      >
                        <Mail className="w-3.5 h-3.5" /> Reply via Email
                      </a>
                      {m.phone && (
                        <>
                          <a
                            href={`tel:${m.phone}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#E9DFD0] hover:border-[#111111]"
                          >
                            <Phone className="w-3.5 h-3.5" /> Call
                          </a>
                          {waDigits && (
                            <a
                              href={`https://wa.me/${waDigits}?text=${encodeURIComponent(`Hello ${m.name}, this is ASTAR PERFUME regarding your message (${m.ticketNumber}): `)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-600 text-white hover:bg-emerald-700 font-semibold"
                            >
                              <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                            </a>
                          )}
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <input
                        placeholder="Add internal concierge note..."
                        value={notesDraft[m._id] ?? m.adminNotes ?? ''}
                        onChange={(e) => setNotesDraft((prev) => ({ ...prev, [m._id]: e.target.value }))}
                        className="flex-1 sm:w-64 px-3 py-1.5 border border-[#E9DFD0] rounded-lg bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => updateMessage(m._id, { adminNotes: notesDraft[m._id] ?? '', isRead: true })}
                        className="px-3 py-1.5 rounded-lg bg-[#FAF9F6] border border-[#E9DFD0] hover:border-[#111111] font-semibold cursor-pointer"
                      >
                        Save Note
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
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
            itemLabel="messages"
          />
        </>
      )}
    </div>
  );
}
