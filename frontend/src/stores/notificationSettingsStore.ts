import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface NotificationSettings {
  soundEnabled: boolean;
  desktopEnabled: boolean;
  toggleSound: () => void;
  toggleDesktop: () => void;
}

export const useNotificationSettings = create<NotificationSettings>()(
  persist(
    (set, get) => ({
      soundEnabled: true,
      desktopEnabled: true,
      toggleSound: () => set({ soundEnabled: !get().soundEnabled }),
      toggleDesktop: () => set({ desktopEnabled: !get().desktopEnabled }),
    }),
    { name: 'opera.notification-settings' },
  ),
);

let audioCtx: AudioContext | null = null;

export function playNotificationSound() {
  try {
    if (!audioCtx) audioCtx = new AudioContext();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.frequency.setValueAtTime(880, audioCtx.currentTime);
    osc.frequency.setValueAtTime(660, audioCtx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.4);
    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + 0.4);
  } catch { /* ignore audio errors */ }
}
