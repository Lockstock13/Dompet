import { useCallback, useState } from "react";
import { DEFAULT_GEMINI_MODEL, STORAGE_KEYS } from "../constants/categories.js";
import {
  clampHealthTarget,
  loadSettingsFromStorage,
  safeRemoveItem,
  safeSetItem,
} from "../services/storage.js";

export function useSettings() {
  const [settings, setSettings] = useState(() => loadSettingsFromStorage());

  const saveGeminiKey = useCallback((rawKey) => {
    const clean = String(rawKey || "").trim();
    if (!clean) return false;
    safeSetItem(STORAGE_KEYS.GEMINI_KEY, clean);
    setSettings((prev) => ({ ...prev, geminiKey: clean }));
    return true;
  }, []);

  const removeGeminiKey = useCallback(() => {
    safeRemoveItem(STORAGE_KEYS.GEMINI_KEY);
    setSettings((prev) => ({ ...prev, geminiKey: "" }));
  }, []);

  const saveGeminiModel = useCallback((model) => {
    const clean = String(model || "").trim() || DEFAULT_GEMINI_MODEL;
    safeSetItem(STORAGE_KEYS.GEMINI_MODEL, clean);
    setSettings((prev) => ({ ...prev, geminiModel: clean }));
  }, []);

  const saveHealthTarget = useCallback((value) => {
    const clamped = clampHealthTarget(value);
    safeSetItem(STORAGE_KEYS.HEALTH_TARGET, String(clamped));
    setSettings((prev) => ({ ...prev, healthTarget: clamped }));
    return clamped;
  }, []);

  const togglePrivacyMode = useCallback(() => {
    setSettings((prev) => {
      const next = !prev.privacyMode;
      safeSetItem(STORAGE_KEYS.PRIVACY_MODE, String(next));
      return { ...prev, privacyMode: next };
    });
  }, []);

  const togglePrivacyOnLaunch = useCallback(() => {
    setSettings((prev) => {
      const next = !prev.privacyOnLaunch;
      safeSetItem(STORAGE_KEYS.PRIVACY_ON_LAUNCH, String(next));
      return { ...prev, privacyOnLaunch: next };
    });
  }, []);

  const markBackupDone = useCallback((isoDate = new Date().toISOString()) => {
    safeSetItem(STORAGE_KEYS.LAST_BACKUP_AT, isoDate);
    setSettings((prev) => ({ ...prev, lastBackupAt: isoDate }));
  }, []);

  const saveDefaultBudget = useCallback((amount) => {
    const clean = Math.round(Number(amount));
    const val = Number.isFinite(clean) && clean > 0 ? clean : 0;
    if (val > 0) {
      safeSetItem(STORAGE_KEYS.DEFAULT_BUDGET, String(val));
    } else {
      safeRemoveItem(STORAGE_KEYS.DEFAULT_BUDGET);
    }
    setSettings((prev) => ({ ...prev, defaultBudget: val }));
    return val;
  }, []);

  const saveStartTab = useCallback((tab) => {
    const safe = tab === "dashboard" ? "dashboard" : "chat";
    safeSetItem(STORAGE_KEYS.START_TAB, safe);
    setSettings((prev) => ({ ...prev, startTab: safe }));
  }, []);

  return {
    ...settings,
    saveGeminiKey,
    removeGeminiKey,
    saveGeminiModel,
    saveHealthTarget,
    togglePrivacyMode,
    togglePrivacyOnLaunch,
    markBackupDone,
    saveDefaultBudget,
    saveStartTab,
  };
}
