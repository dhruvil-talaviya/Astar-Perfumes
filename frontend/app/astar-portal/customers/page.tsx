'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileText,
  Mail,
  MapPin,
  Phone,
  Search,
  ShoppingBag,
  UserCheck,
  X
} from 'lucide-react';
import { API_URL } from '@/lib/api';
import { adminFetch, getAdminAccessToken } from '@/lib/adminApi';
import { formatINR, formatISTDate } from '@/lib/format';
import { useStore } from '@/context/StoreContext';
import { AdminPagination } from '@/components/admin/AdminPagination';
import { useClientPagination } from '@/hooks/useClientPagination';

interface CustomerDetailPayload {
  customer: any;
  stats: {
    totalOrdersCount: number;
    paidOrders: number;
    failedOrders: number;
    cancelledOrRefundedOrders: number;
    totalSpent: number;
    averageOrderValue: number;
    totalUnitsPurchased: number;
  };
  addresses: any[];
  orders: any[];
  complaints: any[];
}

export default function AdminCustomersPage() {
  const { showToast } = useStore();
  const [customers, setCustomers] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [selectedDetail, setSelectedDetail] = useState<CustomerDetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const orderHistoryPager = useClientPagination<any>(selectedDetail?.orders || [], 5);

  useEffect(() => {
    setLoading(true);
    const q = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (appliedSearch) q.set('search', appliedSearch);
    adminFetch<{ data: { items: any[]; pagination?: { total: number; totalPages: number } } }>(`/ops/customers?${q.toString()}`)
      .then((r) => {
        setCustomers(r.data?.items || []);
        setTotal(r.data?.pagination?.total ?? (r.data?.items?.length || 0));
        setTotalPages(r.data?.pagination?.totalPages ?? 1);
      })
      .catch((err: any) => showToast(err.message || 'Could not load customers', 'error'))
      .finally(() => setLoading(false));
  }, [page, limit, appliedSearch, showToast]);

  const openCustomerDetails = async (customerId: string) => {
    try {
      setDetailLoading(true);
      const res = await adminFetch<{ data: CustomerDetailPayload }>(`/ops/customers/${customerId}`);
      setSelectedDetail(res.data);
      orderHistoryPager.setPage(1);
    } catch (err: any) {
      showToast(err.message || 'Could not load customer history', 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  const openInvoice = async (orderId: string) => {
    const token = getAdminAccessToken();
    const res = await fetch(`${API_URL}/orders/${orderId}/invoice`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include'
    });
    if (!res.ok) return showToast('Could not open invoice PDF', 'error');
    const blob = await res.blob();
    window.open(URL.createObjectURL(blob), '_blank');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-[#9E7E49] font-semibold">Client Directory &amp; LTV</p>
          <h1 className="font-display text-3xl font-semibold">Customers</h1>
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
            placeholder="Search name / email / phone"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 sm:w-56 px-3.5 py-2 border border-[#E9DFD0] rounded-xl text-xs bg-white focus:outline-none focus:border-[#C6A46A]"
          />
          <button type="submit" aria-label="Search customers" className="p-2 rounded-xl bg-[#111111] text-white cursor-pointer">
            <Search className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>

      {loading ? (
        <div className="text-sm text-[#6F675C]">Loading customers...</div>
      ) : customers.length === 0 ? (
        <div className="bg-white border border-[#E9DFD0] rounded-2xl p-10 text-center text-sm text-[#6F675C]">
          No customers found.
        </div>
      ) : (
        <div className="bg-white border border-[#E9DFD0] rounded-2xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF9F6] border-b border-[#E9DFD0] uppercase text-[11px] text-[#6F675C]">
              <tr>
                <th className="p-3.5">Customer</th>
                <th className="p-3.5">Email &amp; Phone</th>
                <th className="p-3.5">Account</th>
                <th className="p-3.5">Paid Orders</th>
                <th className="p-3.5">Total Spent</th>
                <th className="p-3.5">Last Order</th>
                <th className="p-3.5 text-right">Details &amp; History</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr
                  key={c._id}
                  onClick={() => openCustomerDetails(c._id)}
                  className="border-b border-[#F2ECE1] hover:bg-[#FAF9F6]/80 cursor-pointer transition-colors"
                >
                  <td className="p-3.5 font-semibold text-[#111111]">{c.name}</td>
                  <td className="p-3.5">
                    <p>{c.email}</p>
                    <p className="text-[#6F675C]">{c.phone || '—'}</p>
                  </td>
                  <td className="p-3.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-semibold text-[10px] uppercase ${
                        c.accountType === 'Guest'
                          ? 'bg-[#F0ECE4] text-[#6F675C]'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}
                    >
                      {c.accountType || (c.isGuest ? 'Guest' : 'Registered')}
                    </span>
                  </td>
                  <td className="p-3.5 font-medium">{c.totalOrders}</td>
                  <td className="p-3.5 font-bold">{formatINR(c.totalSpent)}</td>
                  <td className="p-3.5 whitespace-nowrap">{c.lastOrderAt ? formatISTDate(c.lastOrderAt) : '—'}</td>
                  <td className="p-3.5 text-right">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openCustomerDetails(c._id);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#E9DFD0] bg-white hover:border-[#C6A46A] font-semibold cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> View History
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
        itemLabel="customers"
      />

      {/* Customer Details & Purchase History Modal */}
      {(detailLoading || selectedDetail) && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3 sm:p-4"
          onClick={() => !detailLoading && setSelectedDetail(null)}
        >
          <div
            className="bg-[#FAF9F6] border border-[#E9DFD0] rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-5 sm:p-8 shadow-2xl space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            {detailLoading || !selectedDetail ? (
              <div className="py-16 text-center text-sm text-[#6F675C]">Loading customer profile &amp; purchase history...</div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-4 border-b border-[#E9DFD0] pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#111111]">
                        {selectedDetail.customer.name}
                      </h2>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#111111] text-[#C6A46A] text-[10px] font-semibold uppercase">
                        {selectedDetail.customer.accountType}
                      </span>
                      {selectedDetail.customer.isEmailVerified && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
                          <CheckCircle2 className="w-3 h-3" /> Verified
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-[#6F675C] mt-2">
                      <span className="inline-flex items-center gap-1">
                        <Mail className="w-3.5 h-3.5 text-[#C6A46A]" /> {selectedDetail.customer.email}
                      </span>
                      {selectedDetail.customer.phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-[#C6A46A]" /> {selectedDetail.customer.phone}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <UserCheck className="w-3.5 h-3.5 text-[#C6A46A]" /> Since {formatISTDate(selectedDetail.customer.joinedAt)}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedDetail(null)}
                    className="p-2 rounded-full hover:bg-[#E9DFD0] cursor-pointer shrink-0"
                    aria-label="Close customer details"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Customer Purchase KPIs */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="bg-white border border-[#E9DFD0] rounded-2xl p-4">
                    <p className="text-[#6F675C]">Paid Orders</p>
                    <p className="text-xl font-bold mt-1">{selectedDetail.stats.paidOrders}</p>
                    {selectedDetail.stats.failedOrders > 0 && (
                      <p className="text-[11px] text-red-600 mt-0.5">{selectedDetail.stats.failedOrders} failed attempt(s)</p>
                    )}
                  </div>
                  <div className="bg-white border border-[#E9DFD0] rounded-2xl p-4">
                    <p className="text-[#6F675C]">Total Paid Spend</p>
                    <p className="text-xl font-bold mt-1">{formatINR(selectedDetail.stats.totalSpent)}</p>
                  </div>
                  <div className="bg-white border border-[#E9DFD0] rounded-2xl p-4">
                    <p className="text-[#6F675C]">Average Order</p>
                    <p className="text-xl font-bold mt-1">{formatINR(selectedDetail.stats.averageOrderValue)}</p>
                  </div>
                  <div className="bg-white border border-[#E9DFD0] rounded-2xl p-4">
                    <p className="text-[#6F675C]">Perfumes Bought</p>
                    <p className="text-xl font-bold mt-1">{selectedDetail.stats.totalUnitsPurchased} units</p>
                  </div>
                </div>

                {/* Saved Addresses */}
                {selectedDetail.addresses.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs uppercase tracking-widest font-semibold text-[#9E7E49] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" /> Saved Delivery Addresses
                    </h3>
                    <div className="grid sm:grid-cols-2 gap-3 text-xs">
                      {selectedDetail.addresses.map((addr) => (
                        <div key={addr._id} className="bg-white border border-[#E9DFD0] rounded-xl p-3.5">
                          <p className="font-semibold">
                            {addr.label} — {addr.fullName} {addr.isDefault ? '(Default)' : ''}
                          </p>
                          <p className="text-[#6F675C] mt-0.5">
                            {addr.line1}{addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}, {addr.state} - {addr.pincode}
                          </p>
                          <p className="text-[#6F675C] mt-0.5">Phone: {addr.phone}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Purchase History */}
                <div className="space-y-3">
                  <h3 className="text-xs uppercase tracking-widest font-semibold text-[#9E7E49] flex items-center gap-1.5">
                    <ShoppingBag className="w-3.5 h-3.5" /> Purchase History ({selectedDetail.orders.length})
                  </h3>

                  {selectedDetail.orders.length === 0 ? (
                    <div className="bg-white border border-[#E9DFD0] rounded-2xl p-6 text-center text-xs text-[#6F675C]">
                      No orders placed by this customer yet.
                    </div>
                  ) : (
                    <>
                      <div className="space-y-3">
                        {orderHistoryPager.paginatedItems.map((order: any) => (
                          <div key={order._id} className="bg-white border border-[#E9DFD0] rounded-2xl p-4 space-y-3 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2ECE1] pb-2.5">
                              <div>
                                <p className="font-bold text-sm">{order.orderNumber}</p>
                                <p className="text-[#6F675C]">
                                  {formatISTDate(order.placedAt)} • Ship to: {order.shippingAddress?.city}, {order.shippingAddress?.pincode}
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full font-semibold capitalize ${
                                    order.paymentStatus === 'paid'
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : order.paymentStatus === 'failed'
                                      ? 'bg-red-50 text-red-700 border border-red-200'
                                      : 'bg-[#E9DFD0]'
                                  }`}
                                >
                                  Pay: {order.paymentStatus}
                                </span>
                                <span className="px-2.5 py-0.5 rounded-full bg-[#FAF9F6] border border-[#E9DFD0] font-semibold">
                                  {order.orderStatus}
                                </span>
                                {order.paymentStatus === 'paid' && (
                                  <button
                                    type="button"
                                    onClick={() => openInvoice(order._id)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#111111] text-white cursor-pointer"
                                  >
                                    <FileText className="w-3 h-3" /> Invoice
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="space-y-1">
                              {(order.items || []).map((item: any) => (
                                <div key={item._id} className="flex flex-wrap justify-between gap-2">
                                  <span>
                                    {item.brandName} — <strong>{item.productName}</strong> ({item.sizeLabel}) × {item.quantity}
                                  </span>
                                  <span className="font-medium">{formatINR(item.lineTotal)}</span>
                                </div>
                              ))}
                            </div>

                            <div className="pt-2 border-t border-[#F2ECE1] flex flex-wrap items-center justify-between gap-2 text-[#6F675C]">
                              <div className="flex flex-wrap gap-3">
                                <span>Subtotal: {formatINR(order.subtotal)}</span>
                                {order.discountAmount > 0 && (
                                  <span className="text-emerald-700">Discount: -{formatINR(order.discountAmount)}</span>
                                )}
                                <span>Shipping: {order.shippingCharge === 0 ? 'FREE' : formatINR(order.shippingCharge)}</span>
                                {order.taxAmount > 0 && (
                                  <span>
                                    {order.taxInclusive === false ? 'GST' : 'Incl. GST'} ({order.taxRate || 18}%): {formatINR(order.taxAmount)}
                                  </span>
                                )}
                              </div>
                              <span className="font-bold text-sm text-[#111111]">Total: {formatINR(order.totalAmount)}</span>
                            </div>
                          </div>
                        ))}
                      </div>

                      {selectedDetail.orders.length > 5 && (
                        <AdminPagination
                          page={orderHistoryPager.page}
                          totalPages={orderHistoryPager.totalPages}
                          totalItems={orderHistoryPager.totalItems}
                          limit={orderHistoryPager.limit}
                          onPageChange={orderHistoryPager.setPage}
                          itemLabel="orders"
                        />
                      )}
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
