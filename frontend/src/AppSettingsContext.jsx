import { createContext, useContext, useEffect, useState } from "react";

const KEY = "safevoice-app-settings";
export const APP_DEFAULTS = {
  units: "km",
  hour12: false,
  reduceMotion: false,
  defaultIdentity: "anonymous",
};

const AppSettingsContext = createContext({ settings: APP_DEFAULTS, update: () => {}, reset: () => {} });

export function readAppSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    return { ...APP_DEFAULTS, ...saved };
  } catch {
    return { ...APP_DEFAULTS };
  }
}

export function AppSettingsProvider({ children }) {
  const [settings, setSettings] = useState(readAppSettings);

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* storage unavailable */ }
    document.documentElement.dataset.motion = settings.reduceMotion ? "reduced" : "full";
  }, [settings]);

  const update = (patch) => setSettings((s) => ({ ...s, ...patch }));
  const reset = () => {
    setSettings({ ...APP_DEFAULTS });
    try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
    document.documentElement.dataset.motion = "full";
  };

  return <AppSettingsContext.Provider value={{ settings, update, reset }}>{children}</AppSettingsContext.Provider>;
}

export const useAppSettings = () => useContext(AppSettingsContext);
