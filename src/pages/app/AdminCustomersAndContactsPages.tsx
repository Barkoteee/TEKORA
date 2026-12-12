import React, { useEffect, useState } from 'react';
import { Building2, Mail, Search, X } from 'lucide-react';
import { apiRequest } from '../../client/api.ts';
import {
  AssessmentRequest,
  Company,
  ContactSubmission,
  Customer,
} from '../../shared/types.ts';

export function AdminCustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [requests, setRequests] = useState<AssessmentRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Customer | null>(null);
  const [editNotes, setEditNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadCustomers = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        customers: Customer[];
        companies: Company[];
        requests: AssessmentRequest[];
      }>('/api/admin/customers');
      setCustomers(res.customers);
      setCompanies(res.companies);
      setRequests(res.requests);
    } catch (err: any) {
      setError(err?.message || 'Unable to load customer records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCustomers();
  }, []);

  const handleSaveNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await apiRequest(`/api/admin/customers/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ notes: editNotes }),
      });
      setEditing(null);
      await loadCustomers();
    } catch (err: any) {
      setError(err?.message || 'Unable to update customer record.');
    } finally {
      setSaving(false);
    }
  };

  const filtered = customers.filter((c) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      c.companyName.toLowerCase().includes(q) ||
      c.contactName.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-white">
            Customers &amp; Organizations
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#9CA3AF]">
            Ethiopian organizations and contacts who requested website security assessments.
          </p>
        </div>
        <div className="text-xs font-mono text-[#D4D7DF] bg-[#13151B] border border-white/10 rounded-[10px] px-3.5 py-2 self-start shrink-0 tabular-nums">
          {companies.length} organization(s) · {customers.length} contact(s)
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-[10px] bg-[#D94B4B]/12 border border-[#D94B4B]/30 text-xs text-[#FCA5A5] flex items-center justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError('')}
            className="cursor-pointer text-[#FCA5A5] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-3.5 sm:p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[#8D929C] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customers by company, contact, or email..."
            className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-[10px] border border-white/12 bg-[#0D0F14] text-sm text-white placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20]"
          />
        </div>
      </div>

      {loading ? (
        <div className="h-56 bg-[#13151B] border border-white/10 rounded-[12px] animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-8 sm:p-10 text-center text-sm text-[#9CA3AF]">
          No customer records yet. Assessment request submissions automatically populate this
          directory.
        </div>
      ) : (
        <div className="bg-[#13151B] border border-white/10 rounded-[12px] overflow-hidden">
          {/* Mobile Customer Cards */}
          <div className="md:hidden divide-y divide-white/8">
            {filtered.map((c) => {
              const comp = companies.find((co) => co.id === c.companyId);
              const linked = requests.filter((r) => r.customerId === c.id);
              return (
                <div key={c.id} className="p-4 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-semibold text-sm text-white">
                        <Building2 className="w-3.5 h-3.5 text-[#F47B20] shrink-0" />
                        <span className="truncate">{c.companyName}</span>
                      </div>
                      <p className="text-[11px] text-[#8D929C] mt-0.5">
                        {comp?.businessType || 'Organization'} · {c.country}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(c);
                        setEditNotes(c.notes || '');
                      }}
                      className="min-h-[34px] px-3 py-1.5 rounded-[8px] bg-[#181B22] border border-white/12 hover:border-[#F47B20]/50 text-xs font-medium text-[#E5E7EB] cursor-pointer shrink-0"
                    >
                      {c.notes ? 'Edit Notes' : 'Add Notes'}
                    </button>
                  </div>
                  <div className="text-white font-medium">{c.contactName}</div>
                  <div className="font-mono text-[#A1A5AE] break-all">
                    {c.email} · {c.phone}
                  </div>
                  <div className="font-mono text-[11px] text-[#8D929C]">
                    Requests ({linked.length}): {linked.map((r) => r.referenceCode).join(', ')}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-white/10 bg-[#0E1015] text-xs font-medium text-[#8D929C]">
                  <th className="py-3 px-5">Organization</th>
                  <th className="py-3 px-4">Contact Person</th>
                  <th className="py-3 px-4">Email &amp; Phone</th>
                  <th className="py-3 px-4">Requests</th>
                  <th className="py-3 px-5 text-right">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-xs">
                {filtered.map((c) => {
                  const comp = companies.find((co) => co.id === c.companyId);
                  const linked = requests.filter((r) => r.customerId === c.id);
                  return (
                    <tr key={c.id} className="hover:bg-white/[0.03] transition-colors">
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-2 font-semibold text-white">
                          <Building2 className="w-3.5 h-3.5 text-[#F47B20]" />
                          <span>{c.companyName}</span>
                        </div>
                        <div className="text-[11px] text-[#8D929C] mt-0.5">
                          {comp?.businessType || 'Organization'} · {c.country}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-white">{c.contactName}</td>
                      <td className="py-3.5 px-4 font-mono text-[#A1A5AE]">
                        <div>{c.email}</div>
                        <div className="text-[11px] text-[#8D929C]">{c.phone}</div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[#D4D7DF] tabular-nums">
                        {linked.length} ({linked.map((r) => r.referenceCode).join(', ')})
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(c);
                            setEditNotes(c.notes || '');
                          }}
                          className="px-3 py-1.5 rounded-[8px] bg-[#181B22] border border-white/12 hover:border-[#F47B20]/50 text-xs font-medium text-[#E5E7EB] cursor-pointer"
                        >
                          {c.notes ? 'Edit Notes' : 'Add Notes'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[3px] flex items-center justify-center p-4">
          <div className="bg-[#13151B] border border-white/15 rounded-[14px] max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h2 className="font-display font-bold text-base text-white">
                Notes: {editing.companyName}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1 text-[#9CA3AF] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveNotes} className="mt-4 space-y-4">
              <textarea
                rows={4}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="Internal relationship or technical context..."
                className="w-full px-3.5 py-2.5 rounded-[10px] border border-white/12 bg-[#0D0F14] text-sm text-white placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 rounded-[10px] bg-[#181B22] border border-white/12 hover:border-white/25 text-xs font-medium text-[#E5E7EB] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-xs font-semibold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Notes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminContactsPage() {
  const [contacts, setContacts] = useState<ContactSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadContacts = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ contacts: ContactSubmission[] }>('/api/admin/contacts');
      setContacts(res.contacts);
    } catch (err: any) {
      setError(err?.message || 'Unable to load contact inquiries.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadContacts();
  }, []);

  const updateStatus = async (id: string, status: ContactSubmission['status']) => {
    try {
      await apiRequest(`/api/admin/contacts/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadContacts();
    } catch (err: any) {
      setError(err?.message || 'Unable to update inquiry status.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-xl sm:text-2xl text-white">
          Contact Inquiries
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-[#9CA3AF]">
          Messages submitted through the public TEKORA Contact page.
        </p>
      </div>

      {error && (
        <div className="p-3.5 rounded-[10px] bg-[#D94B4B]/12 border border-[#D94B4B]/30 text-xs text-[#FCA5A5]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-48 bg-[#13151B] border border-white/10 rounded-[12px] animate-pulse" />
      ) : contacts.length === 0 ? (
        <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-8 sm:p-10 text-center text-sm text-[#9CA3AF]">
          No contact inquiries received yet.
        </div>
      ) : (
        <div className="space-y-4">
          {contacts.map((c) => (
            <div
              key={c.id}
              className="bg-[#13151B] border border-white/10 rounded-[12px] p-4 sm:p-6 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-white/10">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-[#F47B20] shrink-0" />
                    <h2 className="font-display font-semibold text-base text-white break-words">
                      {c.subject}
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-[#A1A5AE] break-all">
                    {c.name} ({c.email})
                    {c.company ? ` · ${c.company}` : ''}
                    {c.phone ? ` · ${c.phone}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <span className="text-[11px] font-mono text-[#8D929C]">
                    {new Date(c.createdAt).toLocaleString()}
                  </span>
                  <select
                    value={c.status}
                    onChange={(e) => updateStatus(c.id, e.target.value as any)}
                    className="min-h-[34px] px-2.5 py-1.5 rounded-[8px] border border-white/12 bg-[#0D0F14] text-xs font-medium text-white focus:outline-none focus:border-[#F47B20]"
                  >
                    <option value="New">New</option>
                    <option value="Reviewed">Reviewed</option>
                    <option value="Replied">Replied</option>
                  </select>
                </div>
              </div>
              <p className="text-sm text-[#D4D7DF] leading-relaxed whitespace-pre-wrap break-words">
                {c.message}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
