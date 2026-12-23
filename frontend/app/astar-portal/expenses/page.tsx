'use client';

import React, { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/adminApi';
import { formatINR, formatISTDate } from '@/lib/format';
import { useStore } from '@/context/StoreContext';
import { LuxurySelect } from '@/components/ui/LuxurySelect';
import { AdminPagination } from '@/components/admin/AdminPagination';

export default function AdminExpensesPage() {
  const { showToast } = useStore();
  const [expenses, setExpenses] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [form, setForm] = useState({ title: '', category: 'marketing', amount: 0, notes: '' });

  const load = (targetPage = page, targetLimit = limit) =>
    adminFetch<{ data: { items: any[]; pagination?: { total: number; totalPages: number } } }>(
      `/ops/expenses?page=${targetPage}&limit=${targetLimit}`
    ).then((r) => {
      setExpenses(r.data?.items || []);
      setTotal(r.data?.pagination?.total ?? (r.data?.items?.length || 0));
      setTotalPages(r.data?.pagination?.totalPages ?? 1);
    });

  useEffect(() => {
    load(page, limit).catch(() => {});
  }, [page, limit]);

  const addExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminFetch('/ops/expenses', { method: 'POST', body: JSON.stringify(form) });
      setForm({ title: '', category: 'marketing', amount: 0, notes: '' });
      showToast('Operating expense logged');
      setPage(1);
      load(1, limit);
    } catch (err: any) {
      showToast(err.message || 'Error', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-semibold">Operating Expenses</h1>
      <form onSubmit={addExpense} className="bg-white border border-[#E9DFD0] rounded-2xl p-5 grid sm:grid-cols-4 gap-3 text-xs">
        <input required placeholder="Expense Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="px-3 py-2 border border-[#E9DFD0] rounded-lg" />
        <LuxurySelect
          value={form.category}
          onChange={(val) => setForm({ ...form, category: val })}
          className="w-full"
          options={['shipping', 'packaging', 'marketing', 'payment_gateway', 'rent_utilities', 'salaries', 'software', 'other'].map((c) => ({
            value: c,
            label: c.replace('_', ' ')
          }))}
        />
        <input type="number" required placeholder="Amount ₹" value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} className="px-3 py-2 border border-[#E9DFD0] rounded-lg" />
        <button type="submit" className="px-4 py-2 rounded-full bg-[#171717] text-[#FAF9F6] font-semibold cursor-pointer">Log Expense</button>
      </form>
      <div className="bg-white border border-[#E9DFD0] rounded-2xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#FAF9F6] border-b border-[#E9DFD0] uppercase text-[11px] text-[#6F675C]">
            <tr><th className="p-3">Date</th><th className="p-3">Title</th><th className="p-3">Category</th><th className="p-3">Amount</th></tr>
          </thead>
          <tbody>
            {expenses.map((ex) => (
              <tr key={ex._id} className="border-b border-[#F2ECE1]">
                <td className="p-3">{formatISTDate(ex.date)}</td>
                <td className="p-3 font-semibold">{ex.title}</td>
                <td className="p-3 capitalize">{ex.category}</td>
                <td className="p-3 font-bold">{formatINR(ex.amount)}</td>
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
        itemLabel="expenses"
      />
    </div>
  );
}
