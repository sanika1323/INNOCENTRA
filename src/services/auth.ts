import { create } from 'zustand';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth';
import { firebase } from './firebase';
import { getSetting, setSetting, uid } from '@/data/db';

export interface Reviewer {
  uid: string;
  name: string;
  mode: 'firebase' | 'local';
  provider: 'google' | 'anonymous' | 'local';
}

interface AuthState {
  reviewer: Reviewer | null;
  ready: boolean;
  error: string | null;
  init: () => Promise<void>;
  signInGoogle: () => Promise<void>;
  signInGuest: (name: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const fromUser = (u: User, fallbackName: string): Reviewer => ({
  uid: u.uid,
  name: u.displayName || fallbackName || 'Guest reviewer',
  mode: 'firebase',
  provider: u.isAnonymous ? 'anonymous' : 'google',
});

export const useAuth = create<AuthState>((set) => ({
  reviewer: null,
  ready: false,
  error: null,
  init: async () => {
    const fb = firebase();
    if (!fb) {
      const saved = await getSetting<Reviewer | null>('localReviewer', null);
      set({ reviewer: saved, ready: true });
      return;
    }
    const guestName = await getSetting<string>('guestName', '');
    await new Promise<void>((resolve) => {
      onAuthStateChanged(fb.auth, (u) => {
        set({ reviewer: u ? fromUser(u, guestName) : null, ready: true });
        resolve();
      });
    });
  },
  signInGoogle: async () => {
    const fb = firebase();
    if (!fb) return;
    try {
      const cred = await signInWithPopup(fb.auth, new GoogleAuthProvider());
      set({ reviewer: fromUser(cred.user, ''), error: null });
    } catch (e) {
      set({ error: (e as Error).message });
    }
  },
  signInGuest: async (name) => {
    const clean = name.trim().slice(0, 60) || 'Guest reviewer';
    const fb = firebase();
    if (!fb) {
      const r: Reviewer = { uid: `local-${uid()}`, name: clean, mode: 'local', provider: 'local' };
      await setSetting('localReviewer', r);
      set({ reviewer: r, error: null });
      return;
    }
    try {
      await setSetting('guestName', clean);
      const cred = await signInAnonymously(fb.auth);
      set({ reviewer: fromUser(cred.user, clean), error: null });
    } catch (e) {
      set({ error: (e as Error).message });
    }
  },
  signOut: async () => {
    const fb = firebase();
    if (fb) await fbSignOut(fb.auth);
    else await setSetting('localReviewer', null);
    set({ reviewer: null });
  },
}));
