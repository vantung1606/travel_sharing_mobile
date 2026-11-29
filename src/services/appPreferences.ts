import AsyncStorage from '@react-native-async-storage/async-storage';

export interface AppPreferences {
  notifAlerts: boolean;
  chatAlerts: boolean;
  autoplayVideo: boolean;
}

const STORAGE_KEYS: Record<keyof AppPreferences, string> = {
  notifAlerts: 'wayfare_pref_notif_alerts',
  chatAlerts: 'wayfare_pref_chat_alerts',
  autoplayVideo: 'wayfare_pref_autoplay_video',
};

const DEFAULT_PREFS: AppPreferences = {
  notifAlerts: true,
  chatAlerts: true,
  autoplayVideo: true,
};

let currentPrefs: AppPreferences = { ...DEFAULT_PREFS };
let hydrated = false;
const listeners = new Set<(prefs: AppPreferences) => void>();

function notify() {
  const snapshot = { ...currentPrefs };
  listeners.forEach((cb) => {
    try {
      cb(snapshot);
    } catch {
      // ignore listener errors
    }
  });
}

async function hydrateOnce() {
  if (hydrated) return;
  hydrated = true;
  try {
    const entries = await AsyncStorage.multiGet(Object.values(STORAGE_KEYS));
    const map = Object.fromEntries(entries);
    const next: AppPreferences = {
      notifAlerts: map[STORAGE_KEYS.notifAlerts] !== 'false',
      chatAlerts: map[STORAGE_KEYS.chatAlerts] !== 'false',
      autoplayVideo: map[STORAGE_KEYS.autoplayVideo] !== 'false',
    };
    currentPrefs = next;
    notify();
  } catch {
    // keep defaults
  }
}

void hydrateOnce();

export const appPreferences = {
  get(): AppPreferences {
    return currentPrefs;
  },

  async load(): Promise<AppPreferences> {
    await hydrateOnce();
    return { ...currentPrefs };
  },

  async set<K extends keyof AppPreferences>(key: K, value: AppPreferences[K]): Promise<void> {
    currentPrefs = { ...currentPrefs, [key]: value };
    notify();
    try {
      await AsyncStorage.setItem(STORAGE_KEYS[key], String(value));
    } catch {
      // ignore storage errors
    }
  },

  subscribe(listener: (prefs: AppPreferences) => void): () => void {
    listeners.add(listener);
    listener({ ...currentPrefs });
    void hydrateOnce();
    return () => {
      listeners.delete(listener);
    };
  },
};

