import { useCallback, useEffect, useState } from "react";
import { STORAGE_ERROR_EVENT } from "../services/storage.js";

/**
 * Surface localStorage write failures (usually quota exceeded) so the UI can
 * warn instead of silently losing data.
 */
export function useStorageHealth() {
  const [storageError, setStorageError] = useState(null);

  useEffect(() => {
    const onError = (event) => {
      setStorageError(event?.detail?.error || new Error("Penyimpanan browser gagal."));
    };
    window.addEventListener(STORAGE_ERROR_EVENT, onError);
    return () => window.removeEventListener(STORAGE_ERROR_EVENT, onError);
  }, []);

  const clearStorageError = useCallback(() => setStorageError(null), []);

  return { storageError, clearStorageError };
}
