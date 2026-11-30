import { create } from 'zustand';
import type { SourceRef } from '@/core/types';

export type TraceState = 'idle' | 'animating' | 'settled';

interface InvestigationState {
  selectedFindingId: string | null;
  selectedSource: SourceRef | null;
  selectedDocId: string | null;
  compare: [SourceRef, SourceRef] | null;
  traceState: TraceState;
  traceFromId: string | null; // DOM id of the citation chip the trace starts from
  graphFocus: string | null;
  graphMode: '3d' | '2d';
  reduceFx: boolean;
  railExpanded: boolean;
  activityOpen: boolean;
  attachMode: string | null; // findingId waiting for a reviewer text selection
  selectFinding: (id: string | null) => void;
  selectSource: (ref: SourceRef | null, fromChipId?: string) => void;
  selectDoc: (id: string | null) => void;
  setCompare: (pair: [SourceRef, SourceRef] | null) => void;
  setTraceState: (s: TraceState) => void;
  setGraphFocus: (id: string | null) => void;
  setGraphMode: (m: '3d' | '2d') => void;
  setReduceFx: (v: boolean) => void;
  toggleRail: () => void;
  setActivityOpen: (v: boolean) => void;
  setAttachMode: (id: string | null) => void;
}

const lowPower = () => {
  if (typeof window === 'undefined') return false;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const saved = (() => {
    try {
      return localStorage.getItem('innocentra.reduceFx');
    } catch {
      return null;
    }
  })();
  if (saved != null) return saved === '1';
  const cores = navigator.hardwareConcurrency ?? 8;
  return Boolean(reduced) || cores <= 2;
};

export const useInvestigation = create<InvestigationState>((set) => ({
  selectedFindingId: null,
  selectedSource: null,
  selectedDocId: null,
  compare: null,
  traceState: 'idle',
  traceFromId: null,
  graphFocus: null,
  graphMode: lowPower() ? '2d' : '3d',
  reduceFx: lowPower(),
  railExpanded: false,
  activityOpen: false,
  attachMode: null,
  selectFinding: (selectedFindingId) => set({ selectedFindingId }),
  selectSource: (ref, fromChipId) =>
    set({
      selectedSource: ref,
      selectedDocId: ref?.documentId ?? null,
      traceState: ref ? 'animating' : 'idle',
      traceFromId: fromChipId ?? null,
      compare: null,
    }),
  selectDoc: (selectedDocId) => set({ selectedDocId, selectedSource: null, traceState: 'idle' }),
  setCompare: (compare) => set({ compare, selectedSource: null }),
  setTraceState: (traceState) => set({ traceState }),
  setGraphFocus: (graphFocus) => set({ graphFocus }),
  setGraphMode: (graphMode) => set({ graphMode }),
  setReduceFx: (reduceFx) => {
    try {
      localStorage.setItem('innocentra.reduceFx', reduceFx ? '1' : '0');
    } catch {
      /* ignore */
    }
    set({ reduceFx, ...(reduceFx ? { graphMode: '2d' as const } : {}) });
  },
  toggleRail: () => set((s) => ({ railExpanded: !s.railExpanded })),
  setActivityOpen: (activityOpen) => set({ activityOpen }),
  setAttachMode: (attachMode) => set({ attachMode }),
}));
