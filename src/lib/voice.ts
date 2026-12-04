"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getBrowserSupabase } from "./supabase/client";

/**
 * Stanze vocali: l'audio va direttamente tra i browser (WebRTC, rete a maglia, poche persone per stanza).
 * Supabase Realtime serve solo per sapere chi c'è (presence) e per scambiarsi offerte e candidati (broadcast).
 */

export type VoiceMember = { id: string; name: string; muted: boolean };

type Signal =
  | { kind: "offer"; from: string; to: string; sdp: RTCSessionDescriptionInit }
  | { kind: "answer"; from: string; to: string; sdp: RTCSessionDescriptionInit }
  | { kind: "ice"; from: string; to: string; candidate: RTCIceCandidateInit };

const ICE: RTCConfiguration = {
  iceServers: [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }],
};

export function useVoiceRooms(rooms: string[], me: { id: string; name: string } | null) {
  const [members, setMembers] = useState<Record<string, VoiceMember[]>>({});
  const [joined, setJoined] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const channels = useRef(new Map<string, RealtimeChannel>());
  const peers = useRef(new Map<string, RTCPeerConnection>());
  const audios = useRef(new Map<string, HTMLAudioElement>());
  const local = useRef<MediaStream | null>(null);
  const joinedRef = useRef<string | null>(null);
  const roomsKey = rooms.join("|");

  const closePeer = useCallback((id: string) => {
    peers.current.get(id)?.close();
    peers.current.delete(id);
    const a = audios.current.get(id);
    if (a) {
      a.srcObject = null;
      a.remove();
    }
    audios.current.delete(id);
  }, []);

  const send = useCallback((room: string, payload: Signal) => {
    void channels.current.get(room)?.send({ type: "broadcast", event: "signal", payload });
  }, []);

  const makePeer = useCallback(
    (room: string, other: string) => {
      const existing = peers.current.get(other);
      if (existing) return existing;
      if (!me) throw new Error("Utente sconosciuto");
      const pc = new RTCPeerConnection(ICE);
      local.current?.getTracks().forEach((t) => pc.addTrack(t, local.current!));
      pc.onicecandidate = (e) => {
        if (e.candidate) send(room, { kind: "ice", from: me.id, to: other, candidate: e.candidate.toJSON() });
      };
      pc.ontrack = (e) => {
        let a = audios.current.get(other);
        if (!a) {
          a = new Audio();
          a.autoplay = true;
          audios.current.set(other, a);
        }
        a.srcObject = e.streams[0];
        void a.play().catch(() => {});
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "failed") closePeer(other);
      };
      peers.current.set(other, pc);
      return pc;
    },
    [me, send, closePeer],
  );

  // Ogni stanza è un canale Realtime che osserviamo sempre, per mostrare chi c'è.
  useEffect(() => {
    const supabase = getBrowserSupabase();
    if (!supabase || !me) return;
    const map = channels.current;
    for (const room of roomsKey.split("|").filter(Boolean)) {
      const ch = supabase.channel(`voice:${room}`, {
        config: { presence: { key: me.id }, broadcast: { self: false } },
      });
      ch.on("presence", { event: "sync" }, () => {
        const state = ch.presenceState<{ name: string; muted: boolean }>();
        const list = Object.entries(state).map(([id, metas]) => ({
          id,
          name: metas[0]?.name ?? "Utente",
          muted: !!metas[0]?.muted,
        }));
        setMembers((m) => ({ ...m, [room]: list }));
        if (joinedRef.current !== room) return;
        // Chi ha l'id più piccolo apre la connessione; si chiudono quelle di chi è uscito.
        const others = new Set(list.map((p) => p.id).filter((id) => id !== me.id));
        for (const id of [...peers.current.keys()]) if (!others.has(id)) closePeer(id);
        for (const id of others) {
          if (peers.current.has(id) || me.id > id) continue;
          const pc = makePeer(room, id);
          void pc
            .createOffer()
            .then((o) => pc.setLocalDescription(o))
            .then(() => send(room, { kind: "offer", from: me.id, to: id, sdp: pc.localDescription!.toJSON() }));
        }
      });
      ch.on("broadcast", { event: "signal" }, async ({ payload }: { payload: Signal }) => {
        if (payload.to !== me.id || joinedRef.current !== room) return;
        try {
          if (payload.kind === "offer") {
            const pc = makePeer(room, payload.from);
            await pc.setRemoteDescription(payload.sdp);
            await pc.setLocalDescription(await pc.createAnswer());
            send(room, { kind: "answer", from: me.id, to: payload.from, sdp: pc.localDescription!.toJSON() });
          } else if (payload.kind === "answer") {
            await peers.current.get(payload.from)?.setRemoteDescription(payload.sdp);
          } else if (payload.kind === "ice") {
            await peers.current.get(payload.from)?.addIceCandidate(payload.candidate);
          }
        } catch (e) {
          console.warn("Segnale vocale non gestito:", e);
        }
      });
      ch.subscribe();
      map.set(room, ch);
    }
    return () => {
      for (const ch of map.values()) void supabase.removeChannel(ch);
      map.clear();
    };
  }, [roomsKey, me, makePeer, send, closePeer]);

  const leave = useCallback(async () => {
    const room = joinedRef.current;
    joinedRef.current = null;
    setJoined(null);
    for (const id of [...peers.current.keys()]) closePeer(id);
    local.current?.getTracks().forEach((t) => t.stop());
    local.current = null;
    if (room) await channels.current.get(room)?.untrack();
  }, [closePeer]);

  const join = useCallback(
    async (room: string) => {
      if (!me) return;
      setError(null);
      if (joinedRef.current) await leave();
      try {
        local.current = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
        });
      } catch {
        setError("Serve il permesso del microfono per entrare nella stanza.");
        return;
      }
      setMuted(false);
      joinedRef.current = room;
      setJoined(room);
      await channels.current.get(room)?.track({ name: me.name, muted: false });
    },
    [me, leave],
  );

  const toggleMute = useCallback(async () => {
    const next = !muted;
    local.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    setMuted(next);
    const room = joinedRef.current;
    if (room && me) await channels.current.get(room)?.track({ name: me.name, muted: next });
  }, [muted, me]);

  // Uscendo dalla pagina si lascia la stanza.
  useEffect(
    () => () => {
      void leave();
    },
    [leave],
  );

  return { members, joined, muted, error, join, leave, toggleMute };
}
