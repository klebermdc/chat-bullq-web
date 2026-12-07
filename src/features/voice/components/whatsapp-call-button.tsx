'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Mic, MicOff, Phone, PhoneOff } from 'lucide-react';
import {
  createLocalAudioTrack,
  Room,
  RoomEvent,
  Track,
  type LocalAudioTrack,
  type Participant,
  type RemoteTrack,
} from 'livekit-client';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { getErrorMessage } from '@/lib/errors';
import {
  blockedReason,
  callAction,
  checkSellerCall,
  endSellerCall,
  formatDuration,
  micErrorMessage,
  permissionSentMessage,
  phaseFromSipStatus,
  PHASE_LABEL,
  requestCallPermission,
  startSellerCall,
  type CallPhase,
} from '../seller-calls';
import { useCallCoach } from '../use-call-coach';
import { CallCoachPanel } from './call-coach-panel';

const CLIENT_IDENTITY = 'cliente';
const SIP_STATUS = 'sip.callStatus';

interface Props {
  conversationId: string;
  contactName: string | null;
  /** Esconde o ícone (topo estreito); a ligação continua podendo ser aberta por `requestId`. */
  hideTrigger?: boolean;
  /** Muda a cada pedido vindo do menu ("Ligar para o contato"). */
  requestId?: number;
}

interface ControlsProps {
  muted: boolean;
  canMute: boolean;
  onToggleMute: () => void;
  onHangUp: () => void;
}

function CallControls({ muted, canMute, onToggleMute, onHangUp }: ControlsProps) {
  return (
    <div className="mt-3 flex gap-2">
      <Button variant="outline" className="h-11 flex-1 sm:h-9 sm:flex-none" onClick={onToggleMute} disabled={!canMute} aria-pressed={muted}>
        {muted ? <MicOff className="size-4" /> : <Mic className="size-4" />}
        {muted ? 'Ativar microfone' : 'Mudo'}
      </Button>
      <Button variant="destructive" className="h-11 flex-1 sm:h-9 sm:flex-none" onClick={onHangUp}>
        <PhoneOff className="size-4" />
        Desligar
      </Button>
    </div>
  );
}

/** Vendedor liga para o cliente pelo WhatsApp; o áudio é o do navegador (microfone/headset). */
export function WhatsAppCallButton({ conversationId, contactName, hideTrigger, requestId }: Props) {
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<CallPhase | null>(null);
  const [muted, setMuted] = useState(false);
  const [seconds, setSeconds] = useState(0);
  // Sala também em estado: o copiloto ouve o canal de dados dela.
  const [coachRoom, setCoachRoom] = useState<Room | null>(null);
  const roomRef = useRef<Room | null>(null);
  const roomNameRef = useRef<string | null>(null);
  const audioEls = useRef<HTMLMediaElement[]>([]);
  const micRef = useRef<LocalAudioTrack | null>(null);
  const coach = useCallCoach(conversationId, coachRoom, phase !== null);

  const cleanup = useCallback(async (notifyServer: boolean) => {
    const room = roomRef.current;
    const roomName = roomNameRef.current;
    roomRef.current = null;
    roomNameRef.current = null;
    setCoachRoom(null);
    micRef.current?.stop();
    micRef.current = null;
    audioEls.current.forEach((el) => el.remove());
    audioEls.current = [];
    if (room) await room.disconnect().catch(() => undefined);
    if (notifyServer && roomName) await endSellerCall(conversationId, roomName).catch(() => undefined);
  }, [conversationId]);

  // Sair da página/conversa encerra a ligação.
  useEffect(() => () => void cleanup(true), [cleanup]);

  useEffect(() => {
    if (phase !== 'em_ligacao') return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  const hangUp = useCallback(async () => {
    setPhase('encerrada');
    await cleanup(true);
    setTimeout(() => setPhase(null), 1500);
  }, [cleanup]);

  const connect = useCallback(async (mic: LocalAudioTrack) => {
    const access = await startSellerCall(conversationId);
    const room = new Room({ adaptiveStream: false, dynacast: false });
    roomRef.current = room;
    roomNameRef.current = access.room;
    setCoachRoom(room);
    const update = (p: Participant) => {
      if (p.identity !== CLIENT_IDENTITY) return;
      const next = phaseFromSipStatus(p.attributes[SIP_STATUS], true);
      setPhase(next);
      if (next === 'encerrada') void hangUp();
    };
    room
      .on(RoomEvent.ParticipantConnected, update)
      .on(RoomEvent.ParticipantAttributesChanged, (_changed, p) => update(p))
      .on(RoomEvent.ParticipantDisconnected, (p) => {
        if (p.identity === CLIENT_IDENTITY) void hangUp();
      })
      .on(RoomEvent.TrackSubscribed, (track: RemoteTrack) => {
        if (track.kind !== Track.Kind.Audio) return;
        const el = track.attach();
        document.body.appendChild(el);
        audioEls.current.push(el);
      })
      .on(RoomEvent.Disconnected, () => {
        if (roomRef.current) void hangUp();
      });
    await room.connect(access.url, access.token);
    await room.localParticipant.publishTrack(mic);
    room.remoteParticipants.forEach(update);
  }, [conversationId, hangUp]);

  const begin = useCallback(async () => {
    if (busy || phase) return;
    setBusy(true);
    // O microfone é pedido já no clique, antes de qualquer espera: depois de ~10 s
    // discando, o Safari não aceita mais o pedido como vindo do clique e nega.
    // Assim também não se disca para o cliente sem ter o áudio do vendedor.
    const micPromise = createLocalAudioTrack();
    try {
      const [state, mic] = await Promise.all([checkSellerCall(conversationId), micPromise]);
      const action = callAction(state);
      if (action === 'AVISAR') {
        toast.error(blockedReason(state));
        return;
      }
      if (action === 'PEDIR_PERMISSAO') {
        await requestCallPermission(conversationId);
        toast.success(permissionSentMessage(contactName));
        return;
      }
      micRef.current = mic;
      setSeconds(0);
      setMuted(false);
      setPhase('conectando');
      await connect(micRef.current);
    } catch (err) {
      setPhase(null);
      await cleanup(true);
      toast.error(micErrorMessage(err) ?? getErrorMessage(err, 'Não foi possível ligar pelo WhatsApp.'));
    } finally {
      // Fora da ligação (aviso, pedido de permissão, erro) o microfone não fica aceso.
      void micPromise.then((t) => { if (t !== micRef.current) t.stop(); }, () => undefined);
      setBusy(false);
    }
  }, [busy, phase, conversationId, contactName, connect, cleanup]);

  // Pedido vindo do menu do topo.
  const lastRequest = useRef(requestId);
  useEffect(() => {
    if (requestId === undefined || requestId === lastRequest.current) return;
    lastRequest.current = requestId;
    void begin();
  }, [requestId, begin]);

  const toggleMute = async () => {
    const room = roomRef.current;
    if (!room) return;
    await room.localParticipant.setMicrophoneEnabled(muted);
    setMuted(!muted);
  };

  const status = phase ? `${PHASE_LABEL[phase]}${phase === 'em_ligacao' ? ` · ${formatDuration(seconds)}` : ''}` : '';
  const controls =
    phase && phase !== 'encerrada' ? (
      <CallControls muted={muted} canMute={phase === 'em_ligacao'} onToggleMute={() => void toggleMute()} onHangUp={() => void hangUp()} />
    ) : null;

  return (
    <>
      {!hideTrigger && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void begin()}
          disabled={busy || !!phase}
          title="Ligar pelo WhatsApp (sem permissão do cliente, envia o pedido)"
          aria-label="Ligar pelo WhatsApp"
        >
          <Phone className="size-4" />
        </Button>
      )}
      {phase && typeof document !== 'undefined' &&
        // Portal: fora do cabeçalho (no celular, contêiner com transform/corte escondia o painel).
        createPortal(
          coach.context?.enabled ? (
            <CallCoachPanel
              contactName={contactName}
              status={status}
              controls={controls}
              context={coach.context}
              ui={coach.ui}
              onDismissObjection={coach.dismissObjection}
            />
          ) : (
            <div
              role="dialog"
              aria-label="Ligação pelo WhatsApp"
              className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[1000] rounded-xl border border-border bg-background p-4 shadow-lg sm:inset-x-auto sm:bottom-4 sm:right-4 sm:top-auto sm:w-72"
            >
              <p className="truncate font-semibold">{contactName ?? 'Cliente'}</p>
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {status}
              </p>
              {controls}
            </div>
          ),
          document.body,
        )}
    </>
  );
}
