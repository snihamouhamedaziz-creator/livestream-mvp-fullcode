'use client';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import api from '@/lib/api';

interface InviteData {
  id: string; email: string; name: string; status: string; expiresAt: string;
  stream: { _id: string; title: string; description: string; status: string; hostName: string; };
}

export default function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const [data, setData] = useState<InviteData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [done, setDone] = useState<'accepted' | 'refused' | null>(null);

  useEffect(() => {
    api.get(`/invitations/${token}`)
      .then(r => setData(r.data))
      .catch(err => setError(err.response?.data?.error || 'Invitation not found'))
      .finally(() => setLoading(false));
  }, [token]);

  const accept = async () => {
    setActing(true);
    try {
      await api.post(`/invitations/${token}/accept`);
      setDone('accepted');
      // Redirect to watch page
      setTimeout(() => router.push(`/watch/${token}`), 1500);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to accept');
      setActing(false);
    }
  };

  const refuse = async () => {
    setActing(true);
    try {
      await api.post(`/invitations/${token}/refuse`);
      setDone('refused');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to refuse');
      setActing(false);
    }
  };

  if (loading) return <Screen><Spinner /></Screen>;

  if (error) return (
    <Screen>
      <div className="text-center">
        <span className="text-5xl">❌</span>
        <h2 className="text-xl font-bold mt-4">{error}</h2>
        <p className="text-zinc-400 mt-2 text-sm">This invitation may have expired or already been used.</p>
      </div>
    </Screen>
  );

  if (!data) return null;

  if (done === 'refused') return (
    <Screen>
      <div className="text-center">
        <span className="text-5xl">👋</span>
        <h2 className="text-xl font-bold mt-4">Invitation Declined</h2>
        <p className="text-zinc-400 mt-2 text-sm">You have declined to watch this stream.</p>
      </div>
    </Screen>
  );

  if (done === 'accepted') return (
    <Screen>
      <div className="text-center">
        <span className="text-5xl">✅</span>
        <h2 className="text-xl font-bold mt-4">Invitation Accepted!</h2>
        <p className="text-zinc-400 mt-2 text-sm">Redirecting to the stream…</p>
        <Spinner />
      </div>
    </Screen>
  );

  if (data.status === 'accepted') {
    return (
      <Screen>
        <div className="text-center">
          <span className="text-5xl">✅</span>
          <h2 className="text-xl font-bold mt-4">Already Accepted</h2>
          <p className="text-zinc-400 mt-2 text-sm">You have already accepted this invitation.</p>
          <button onClick={() => router.push(`/watch/${token}`)} className="btn-red mt-6 px-8 py-3">
            Watch Stream →
          </button>
        </div>
      </Screen>
    );
  }

  if (data.status === 'expired') return (
    <Screen>
      <div className="text-center">
        <span className="text-5xl">⏰</span>
        <h2 className="text-xl font-bold mt-4">Invitation Expired</h2>
        <p className="text-zinc-400 mt-2 text-sm">This invitation is no longer valid.</p>
      </div>
    </Screen>
  );

  return (
    <Screen>
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <span className="text-5xl">🎥</span>
          <p className="text-zinc-400 text-sm mt-3">You've been invited to watch</p>
          <h1 className="text-2xl font-bold mt-2">{data.stream.title}</h1>
          <p className="text-zinc-400 text-sm mt-1">Hosted by <span className="text-white">{data.stream.hostName}</span></p>
        </div>

        <div className="card mb-6">
          {data.stream.description && (
            <p className="text-zinc-300 text-sm mb-4">{data.stream.description}</p>
          )}
          <div className="flex items-center justify-between text-sm">
            <span className="text-zinc-500">Status</span>
            <span className={`font-semibold ${data.stream.status === 'live' ? 'text-red-400' : 'text-zinc-300'}`}>
              {data.stream.status === 'live' ? '🔴 Live Now' : data.stream.status === 'scheduled' ? '📅 Upcoming' : 'Ended'}
            </span>
          </div>
          <div className="flex items-center justify-between text-sm mt-2">
            <span className="text-zinc-500">Invited as</span>
            <span className="text-zinc-300">{data.name || data.email}</span>
          </div>
          <div className="flex items-center justify-between text-sm mt-2">
            <span className="text-zinc-500">Expires</span>
            <span className="text-zinc-300">{new Date(data.expiresAt).toLocaleDateString()}</span>
          </div>
        </div>

        {error && <p className="text-red-400 text-sm mb-4 bg-red-900/20 px-3 py-2 rounded-lg">{error}</p>}

        <div className="flex gap-3">
          <button onClick={accept} disabled={acting} className="btn-green flex-1 py-4 text-base">
            ✅ Accept & Watch
          </button>
          <button onClick={refuse} disabled={acting} className="btn-gray flex-1 py-4 text-base">
            ❌ Decline
          </button>
        </div>
      </div>
    </Screen>
  );
}

function Screen({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      {children}
    </div>
  );
}
function Spinner() {
  return <div className="flex justify-center mt-6"><div className="w-7 h-7 border-2 border-red-500 border-t-transparent rounded-full animate-spin" /></div>;
}
