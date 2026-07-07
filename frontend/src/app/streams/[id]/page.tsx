'use client';
import { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { io, Socket } from 'socket.io-client';
import { useAuth } from '@/lib/auth';
import api from '@/lib/api';

interface Stream {
  _id: string; title: string; description: string;
  status: 'scheduled' | 'live' | 'ended'; roomId: string;
  viewerCount: number; startedAt?: string;
}
interface Invitation {
  _id: string; email: string; name: string;
  status: 'pending' | 'accepted' | 'refused' | 'expired';
  respondedAt?: string;
}
interface Viewer { email: string; name: string; }

export default function StreamPage() {
  const { id } = useParams<{ id: string }>();
  const { user, token, loading } = useAuth();
  const router = useRouter();

  const [stream, setStream] = useState<Stream | null>(null);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [viewers, setViewers] = useState<Viewer[]>([]);
  const [viewerCount, setViewerCount] = useState(0);
  const [inviteEmails, setInviteEmails] = useState('');
  const [sending, setSending] = useState(false);
  const [inviteResult, setInviteResult] = useState('');
  const [tab, setTab] = useState<'invites' | 'live'>('invites');

  // WebRTC
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const pcRefs = useRef<Record<string, RTCPeerConnection>>({});
  const localStreamRef = useRef<MediaStream | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamError, setStreamError] = useState('');

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [user, loading]);

  const fetchData = useCallback(async () => {
    const [streamRes, invRes] = await Promise.all([
      api.get(`/streams/${id}`),
      api.get(`/streams/${id}/invitations`),
    ]);
    setStream(streamRes.data);
    setInvitations(invRes.data);
    if (streamRes.data.status === 'live') setTab('live');
  }, [id]);

  useEffect(() => {
    if (!user) return;
    fetchData();
  }, [user, fetchData]);

  // Socket setup for host
  useEffect(() => {
    if (!token || !id) return;
    const socket = io(process.env.NEXT_PUBLIC_SOCKET_URL!, { transports: ['websocket'] });
    socketRef.current = socket;

    socket.emit('host:join', { streamId: id, hostToken: token });

    socket.on('viewers:update', ({ count, viewers: v }: { count: number; viewers: Viewer[] }) => {
      setViewerCount(count);
      setViewers(v);
    });

    // WebRTC: new viewer requests stream
    socket.on('viewer:new', async ({ viewerSocketId }: { viewerSocketId: string }) => {
      if (!localStreamRef.current) return;
      const pc = createPC(viewerSocketId, socket);
      localStreamRef.current.getTracks().forEach(t => pc.addTrack(t, localStreamRef.current!));
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit('webrtc:offer', { streamId: id, offer, viewerSocketId });
    });

    // WebRTC: viewer sent answer
    socket.on('webrtc:answer', async ({ answer, fromId }: any) => {
      const pc = pcRefs.current[fromId];
      if (pc) await pc.setRemoteDescription(new RTCSessionDescription(answer));
    });

    // ICE from viewer
    socket.on('webrtc:ice', async ({ candidate, fromId }: any) => {
      const pc = pcRefs.current[fromId];
      if (pc && candidate) await pc.addIceCandidate(new RTCIceCandidate(candidate));
    });

    return () => { socket.disconnect(); };
  }, [token, id]);

  const createPC = (viewerSocketId: string, socket: Socket) => {
    const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    pcRefs.current[viewerSocketId] = pc;
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) socket.emit('webrtc:ice', { streamId: id, candidate, targetId: viewerSocketId });
    };
    return pc;
  };

  const startStream = async () => {
    setStreamError('');
    try {
      const media = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      localStreamRef.current = media;
      if (localVideoRef.current) { localVideoRef.current.srcObject = media; localVideoRef.current.muted = true; }
      await api.post(`/streams/${id}/start`);
      setStream(s => s ? { ...s, status: 'live' } : s);
      setIsStreaming(true);
      setTab('live');
    } catch (err: any) {
      setStreamError(err.message || 'Could not access camera/microphone');
    }
  };

  const endStream = async () => {
    localStreamRef.current?.getTracks().forEach(t => t.stop());
    Object.values(pcRefs.current).forEach(pc => pc.close());
    pcRefs.current = {};
    await api.post(`/streams/${id}/end`);
    setStream(s => s ? { ...s, status: 'ended' } : s);
    setIsStreaming(false);
  };

  const sendInvites = async () => {
    const emails = inviteEmails.split(/[\n,;]+/).map(e => e.trim()).filter(Boolean);
    if (!emails.length) return;
    setSending(true); setInviteResult('');
    try {
      const invitees = emails.map(email => ({ email }));
      const { data } = await api.post('/invitations', { streamId: id, invitees });
      setInviteResult(`✅ Sent: ${data.sent.length}${data.failed.length ? `  ❌ Failed: ${data.failed.length}` : ''}`);
      setInviteEmails('');
      fetchData();
    } catch (err: any) {
      setInviteResult('❌ ' + (err.response?.data?.error || 'Failed to send'));
    } finally { setSending(false); }
  };

  const copyLink = (token: string) => {
    navigator.clipboard.writeText(`${window.location.origin}/invite/${token}`);
  };

  if (!stream) return <Spinner />;

  const stats = {
    pending: invitations.filter(i => i.status === 'pending').length,
    accepted: invitations.filter(i => i.status === 'accepted').length,
    refused: invitations.filter(i => i.status === 'refused').length,
  };

  return (
    <div className="min-h-screen">
      {/* Header */}
      <div className="border-b border-zinc-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/dashboard" className="text-zinc-400 hover:text-white text-sm">← Dashboard</Link>
          <div>
            <div className="flex items-center gap-2">
              <StatusBadge status={stream.status} />
              <h1 className="font-bold">{stream.title}</h1>
            </div>
            {stream.description && <p className="text-zinc-400 text-xs mt-0.5">{stream.description}</p>}
          </div>
        </div>
        <div className="flex items-center gap-3">
          {stream.status === 'scheduled' && (
            <button onClick={startStream} className="btn-red">
              🔴 Go Live
            </button>
          )}
          {stream.status === 'live' && (
            <button onClick={endStream} className="btn-gray">
              ⏹ End Stream
            </button>
          )}
        </div>
      </div>

      {streamError && (
        <div className="mx-6 mt-4 text-red-400 bg-red-900/20 px-4 py-2 rounded-lg text-sm">{streamError}</div>
      )}

      {/* Stats bar */}
      <div className="px-6 py-4 flex gap-4 border-b border-zinc-800">
        {[
          { label: 'Invited', val: invitations.length, color: 'text-white' },
          { label: 'Pending', val: stats.pending, color: 'text-yellow-400' },
          { label: 'Accepted', val: stats.accepted, color: 'text-green-400' },
          { label: 'Refused', val: stats.refused, color: 'text-red-400' },
          { label: 'Watching Now', val: viewerCount, color: 'text-blue-400' },
        ].map(s => (
          <div key={s.label} className="card py-3 px-4 flex-1 text-center">
            <p className={`text-2xl font-bold ${s.color}`}>{s.val}</p>
            <p className="text-zinc-500 text-xs mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="px-6 pt-6 flex gap-2 mb-6">
        {(['invites', 'live'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${tab === t ? 'bg-zinc-700 text-white' : 'text-zinc-400 hover:text-white'}`}>
            {t === 'invites' ? '📧 Invitations' : '📺 Live Monitor'}
          </button>
        ))}
      </div>

      <div className="px-6 pb-10 max-w-5xl">
        {/* INVITATIONS TAB */}
        {tab === 'invites' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Send invites */}
            <div className="card space-y-4">
              <h2 className="font-semibold">Send Invitations</h2>
              <div>
                <label className="text-sm text-zinc-400 mb-1 block">
                  Email addresses (one per line, or comma-separated)
                </label>
                <textarea
                  className="input resize-none h-32 font-mono text-sm"
                  placeholder={"alice@company.com\nbob@company.com\ncarol@company.com"}
                  value={inviteEmails}
                  onChange={e => setInviteEmails(e.target.value)}
                />
              </div>
              {inviteResult && (
                <p className="text-sm bg-zinc-800 px-3 py-2 rounded-lg">{inviteResult}</p>
              )}
              <button onClick={sendInvites} disabled={sending || !inviteEmails.trim()} className="btn-red w-full">
                {sending ? 'Sending…' : '📨 Send Invitations'}
              </button>
            </div>

            {/* Invite list */}
            <div className="card space-y-3">
              <h2 className="font-semibold">Invitation List ({invitations.length})</h2>
              {invitations.length === 0 ? (
                <p className="text-zinc-500 text-sm text-center py-6">No invitations sent yet</p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {invitations.map(inv => (
                    <div key={inv._id} className="flex items-center justify-between bg-zinc-800 rounded-lg px-3 py-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{inv.email}</p>
                        {inv.respondedAt && (
                          <p className="text-zinc-500 text-xs">{new Date(inv.respondedAt).toLocaleString()}</p>
                        )}
                      </div>
                      <span className={`badge-${inv.status} ml-2 shrink-0`}>
                        {inv.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* LIVE TAB */}
        {tab === 'live' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Camera preview */}
            <div className="lg:col-span-2 space-y-4">
              <div className="card p-0 overflow-hidden aspect-video bg-black relative">
                <video ref={localVideoRef} autoPlay playsInline
                  className="w-full h-full object-cover" />
                {!isStreaming && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-900">
                    <span className="text-5xl mb-4">📷</span>
                    <p className="text-zinc-400 text-sm">Camera preview will appear here</p>
                    {stream.status === 'scheduled' && (
                      <button onClick={startStream} className="btn-red mt-4">🔴 Start Streaming</button>
                    )}
                    {stream.status === 'ended' && (
                      <p className="text-zinc-500 text-sm mt-2">Stream has ended</p>
                    )}
                  </div>
                )}
                {isStreaming && (
                  <div className="absolute top-3 left-3 badge-live">
                    <span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" />
                    LIVE
                  </div>
                )}
              </div>
              {isStreaming && (
                <button onClick={endStream} className="btn-gray w-full">⏹ End Stream</button>
              )}
            </div>

            {/* Live viewers */}
            <div className="card space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Live Viewers</h2>
                <span className="text-blue-400 font-bold text-lg">{viewerCount}</span>
              </div>
              {viewers.length === 0 ? (
                <p className="text-zinc-500 text-sm text-center py-8">No viewers yet</p>
              ) : (
                <div className="space-y-2">
                  {viewers.map((v, i) => (
                    <div key={i} className="flex items-center gap-2 bg-zinc-800 rounded-lg px-3 py-2">
                      <div className="w-2 h-2 bg-green-400 rounded-full" />
                      <p className="text-sm truncate">{v.name || v.email}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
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
  return <div className="min-h-screen flex items-center justify-center"><div className="w-8 h-8 border-2 border-red-500 border-t-transparent rounded-full animate-spin" /></div>;
}
