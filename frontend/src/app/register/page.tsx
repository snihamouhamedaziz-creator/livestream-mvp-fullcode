'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';

export default function RegisterPage() {
  const { register } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      await register(form.name, form.email, form.password);
      router.push('/dashboard');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Registration failed');
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <span className="text-4xl">🎥</span>
          <h1 className="text-2xl font-bold mt-2">LiveStream</h1>
          <p className="text-zinc-400 text-sm mt-1">Create your host account</p>
        </div>
        <form onSubmit={submit} className="card space-y-4">
          {error && <p className="text-red-400 text-sm bg-red-900/20 px-3 py-2 rounded-lg">{error}</p>}
          <div>
            <label className="text-sm text-zinc-400 mb-1 block">Name</label>
            <input className="input" placeholder="Your name"
              value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required />
          </div>
          <div>
            <label className="text-sm text-zinc-400 mb-1 block">Email</label>
            <input className="input" type="email" placeholder="you@example.com"
              value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} required />
          </div>
          <div>
            <label className="text-sm text-zinc-400 mb-1 block">Password</label>
            <input className="input" type="password" placeholder="Min. 8 characters"
              value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} required minLength={8} />
          </div>
          <button type="submit" className="btn-red w-full py-3" disabled={loading}>
            {loading ? 'Creating account…' : 'Create Account'}
          </button>
          <p className="text-center text-sm text-zinc-500">
            Have an account?{' '}
            <Link href="/login" className="text-red-400 hover:underline">Sign in</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
