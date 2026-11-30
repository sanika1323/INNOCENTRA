import { create } from 'zustand';
import type { Passage } from '@/core/types';
import type { GateRequest } from '@/ai/router';
import type { NanoState } from '@/ai/probe';

interface PendingGate extends GateRequest {
  resolve: (p: Passage[] | null) => void;
}

interface RuntimeState {
  nano: NanoState | 'checking';
  nanoProgress: number | null;
  running: { mode: 'local' | 'cloud' | 'hybrid'; since: number } | null;
  lastRoute: { source: 'on_device' | 'in_cloud' | 'cache'; task: string; ms: number } | null;
  gate: PendingGate | null;
  online: boolean;
  pulses: { id: string; documentId?: string; kind: string; at: number }[];
  toast: { id: number; text: string; tone: 'ok' | 'warn' | 'error' } | null;
  setNano: (s: NanoState | 'checking') => void;
  setNanoProgress: (v: number | null) => void;
  setRunning: (r: RuntimeState['running']) => void;
  setLastRoute: (r: RuntimeState['lastRoute']) => void;
  openGate: (req: GateRequest) => Promise<Passage[] | null>;
  resolveGate: (p: Passage[] | null) => void;
  setOnline: (o: boolean) => void;
  pulse: (kind: string, documentId?: string) => void;
  notify: (text: string, tone?: 'ok' | 'warn' | 'error') => void;
}

export const useRuntime = create<RuntimeState>((set, get) => ({
  nano: 'checking',
  nanoProgress: null,
  running: null,
  lastRoute: null,
  gate: null,
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  pulses: [],
  toast: null,
  setNano: (nano) => set({ nano }),
  setNanoProgress: (nanoProgress) => set({ nanoProgress }),
  setRunning: (running) => set({ running }),
  setLastRoute: (lastRoute) => set({ lastRoute }),
  openGate: (req) =>
    new Promise((resolve) => {
      get().gate?.resolve(null);
      set({ gate: { ...req, resolve } });
    }),
  resolveGate: (p) => {
    const g = get().gate;
    set({ gate: null });
    g?.resolve(p);
  },
  setOnline: (online) => set({ online }),
  pulse: (kind, documentId) =>
    set((s) => ({ pulses: [...s.pulses.slice(-20), { id: Math.random().toString(36).slice(2), kind, documentId, at: Date.now() }] })),
  notify: (text, tone = 'ok') => set({ toast: { id: Date.now(), text, tone } }),
}));
