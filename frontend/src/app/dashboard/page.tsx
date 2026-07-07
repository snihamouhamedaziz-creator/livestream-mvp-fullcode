'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import api from '@/lib/api';

interface Stream {
  _id: string; title: string; description: string;
  status: 'scheduled' | 'live' | 'ended';
  viewerCount: number; createdAt: string;
}

export default function DashboardPage() {
  const { user, logout, loading } = useAuth();
  const router = useRouter();
  const [streams, setStreams] = useState<Stream[]>([]);
  const [fetching, setFetching] = useState(true);

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [user, loading]);

  useEffect(() => {
    if (!user) return;
    api.get('/streams').then(r => { setStreams(r.data); setFetching(false); });
  }, [user]);

  if (loading || !user) return <Spinner />;

  return (
    <div className="min-h-screen">
      {/* Nav */}
      <nav className="border-b border-zinc-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-2xl">🎥</span>
          <span className="font-bold text-lg">LiveStream</span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-zinc-400 text-sm">{user.name}</span>
          <button onClick={() => { logout(); router.push('/login'); }} className="btn-outline text-sm">
            Sign Out
          </button>
        </div>
      </nav>

      <div className="max-w-5xl mx-auto px-6 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold">Your Streams</h1>
            <p className="text-zinc-400 text-sm mt-1">Manage and monitor your live sessions</p>
          </div>
          <Link href="/streams/new" className="btn-red">+ New Stream</Link>
        </div>

        {fetching ? <Spinner /> : streams.length === 0 ? (
          <div className="card text-center py-16">
            <span className="text-5xl">📡</span>
            <p className="text-zinc-400 mt-4">No streams yet.</p>
            <Link href="/streams/new" className="btn-red mt-4 inline-block">Create your first stream</Link>
          </div>
        ) : (
          <div className="grid gap-4">
            {streams.map(s => (
              <div key={s._id} className="card flex items-center justify-between gap-4 hover:border-zinc-700 transition-colors">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 mb-1">
                    <StatusBadge status={s.status} />
                    <h2 className="font-semibold truncate">{s.title}</h2>
                  </div>
                  {s.description && <p className="text-zinc-400 text-sm truncate">{s.description}</p>}
                  <p className="text-zinc-600 text-xs mt-1">{new Date(s.createdAt).toLocaleDateString()}</p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {s.status === 'live' && (
                    <span className="text-sm text-zinc-400">
                      👁 {s.viewerCount} watching
                    </span>
                  )}
                  <Link href={`/streams/${s._id}`} className="btn-outline text-sm">Manage →</Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  if (status === 'live') return <span className="badge-live"><span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" />LIVE</span>;
  if (status === 'ended') return <span className="badge-ended">ENDED</span>;
  return <span className="badge-pending">SCHEDULED</span>;
}

function Spinner() {
  return <div className="flex justify-center py-16"><div className="w-8 h-8 border-2 border-red-500 border-t-transparent rounded-full animate-spin" /></div>;
}
