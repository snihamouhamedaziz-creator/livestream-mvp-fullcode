'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import api from '@/lib/api';

export default function NewStreamPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({ title: '', description: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  if (loading || !user) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setSaving(true);
    try {
      const { data } = await api.post('/streams', form);
      router.push(`/streams/${data._id}`);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to create stream');
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen max-w-2xl mx-auto px-6 py-10">
      <Link href="/dashboard" className="text-zinc-400 hover:text-white text-sm mb-6 inline-block">← Back to Dashboard</Link>
      <h1 className="text-2xl font-bold mb-6">Create New Stream</h1>
      <form onSubmit={submit} className="card space-y-5">
        {error && <p className="text-red-400 text-sm bg-red-900/20 px-3 py-2 rounded-lg">{error}</p>}
        <div>
          <label className="text-sm text-zinc-400 mb-1 block">Stream Title *</label>
          <input className="input" placeholder="e.g. Q3 Company All-Hands"
            value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} required />
        </div>
        <div>
          <label className="text-sm text-zinc-400 mb-1 block">Description</label>
          <textarea className="input resize-none h-24" placeholder="What is this stream about?"
            value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
        </div>
        <div className="flex gap-3 pt-2">
          <button type="submit" className="btn-red flex-1 py-3" disabled={saving}>
            {saving ? 'Creating…' : 'Create Stream'}
          </button>
          <Link href="/dashboard" className="btn-gray py-3 px-6">Cancel</Link>
        </div>
      </form>
    </div>
  );
}
