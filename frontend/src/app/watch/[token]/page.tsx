'use client';
import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { io, Socket } from 'socket.io-client';
import api from '@/lib/api';

interface StreamInfo {
  id: string; title: string; status: string; hostName: string; roomId: string;
}
interface InviteInfo {
  id: string; email: string; name: string;
}

export default function WatchPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();

  const [stream, setStream] = useState<StreamInfo | null>(null);
  const [invite, setInvite] = useState<InviteInfo | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [streamEnded, setStreamEnded] = useState(false);

  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);

  useEffect(() => {
    api.get(`/invitations/${token}/watch`)
      .then(r => {
        setStream({ ...r.data.stream, id: r.data.stream._id });
        setInvite(r.data.invitation);
        setLoading(false);
        if (r.data.stream.status === 'ended') setStreamEnded(true);
      })
      .catch(err => {
        setError(err.response?.data?.error || 'Access denied');
        setLoading(false);
      });
  }, [token]);

  // Connect to socket + WebRTC once we have stream info
  useEffect(() => {
    if (!stream || !invite) return;

    const socket = io(process.env.NEXT_PUBLIC_SOCKET_URL!, { transports: ['websocket'] });
    socketRef.current = socket;

    // Join as viewer
    socket.emit('viewer:join', { watchToken: token });

    socket.on('viewer:joined', () => {
      // Request the stream from host
      socket.emit('viewer:request-stream', { streamId: stream.id });
    });

    socket.on('stream:started', () => {
      setStreamEnded(false);
      socket.emit('viewer:request-stream', { streamId: stream.id });
    });

    socket.on('stream:ended', () => {
      setStreamEnded(true);
      setConnected(false);
      pcRef.current?.close();
    });

    // ── WebRTC ───────────────────────────────────────────────────
    socket.on('webrtc:offer', async ({ offer }: { offer: RTCSessionDescriptionInit }) => {
      const pc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      });
      pcRef.current = pc;

      pc.onicecandidate = ({ candidate }) => {
        if (candidate) socket.emit('webrtc:ice', { streamId: stream.id, candidate });
      };

      pc.ontrack = (event) => {
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = event.streams[0];
          setConnected(true);
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
          setConnected(false);
        }
      };

      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('webrtc:answer', { streamId: stream.id, answer, viewerSocketId: socket.id });
    });

    socket.on('webrtc:ice', async ({ candidate }: { candidate: RTCIceCandidateInit }) => {
      if (pcRef.current && candidate) {
        await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
      }
    });

    socket.on('error', ({ message }: { message: string }) => {
      setError(message);
    });

    return () => {
      socket.disconnect();
      pcRef.current?.close();
    };
  }, [stream, invite, token]);

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-red-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  if (error) return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="text-center">
        <span className="text-5xl">🔒</span>
        <h2 className="text-xl font-bold mt-4">{error}</h2>
        <p className="text-zinc-400 text-sm mt-2">
          You need to accept the invitation before watching.
        </p>
        <button onClick={() => router.push(`/invite/${token}`)} className="btn-red mt-6 px-8 py-3">
          Go to Invitation →
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-black">
      {/* Top bar */}
      <div className="px-4 py-3 flex items-center justify-between border-b border-zinc-800">
        <div className="flex items-center gap-3">
          <span className="text-xl">🎥</span>
          <div>
            <h1 className="font-bold text-sm">{stream?.title}</h1>
            <p className="text-zinc-400 text-xs">Hosted by {stream?.hostName}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {connected && !streamEnded && (
            <span className="badge-live">
              <span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" />
              LIVE
            </span>
          )}
          <span className="text-zinc-400 text-xs">{invite?.name || invite?.email}</span>
        </div>
      </div>

      {/* Video area */}
      <div className="flex-1 flex items-center justify-center bg-black">
        <div className="w-full max-w-4xl aspect-video relative bg-zinc-950">
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className="w-full h-full object-contain"
          />

          {/* Waiting overlay */}
          {!connected && !streamEnded && (
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div className="w-10 h-10 border-2 border-red-500 border-t-transparent rounded-full animate-spin mb-4" />
              <p className="text-zinc-400 text-sm">
                {stream?.status === 'live'
                  ? 'Connecting to stream…'
                  : 'Waiting for host to go live…'}
              </p>
            </div>
          )}

          {/* Stream ended overlay */}
          {streamEnded && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-900/90">
              <span className="text-5xl mb-4">📺</span>
              <h2 className="text-xl font-bold">Stream Has Ended</h2>
              <p className="text-zinc-400 text-sm mt-2">Thanks for watching!</p>
            </div>
          )}
        </div>
      </div>

      {/* Bottom info */}
      <div className="px-4 py-3 border-t border-zinc-800 text-center">
        <p className="text-zinc-600 text-xs">
          You are watching as an invited guest · This stream is private
        </p>
      </div>
    </div>
  );
}
