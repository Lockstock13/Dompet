import { useCallback, useEffect, useState } from "react";
import { loadMonthlyBudget, saveMonthlyBudget } from "../services/storage.js";
import { getMonthKey } from "../utils/date.js";

function getPreviousMonthMeta(year, monthIndex) {
  const prev = new Date(year, monthIndex - 1, 1);
  return {
    year: prev.getFullYear(),
    monthIndex: prev.getMonth(),
    key: getMonthKey(prev.getFullYear(), prev.getMonth()),
  };
}

export function useBudget(year, monthIndex) {
  const monthKey = getMonthKey(year, monthIndex);
  const prevMeta = getPreviousMonthMeta(year, monthIndex);

  const [cBudget, setCBudget] = useState(() => loadMonthlyBudget(monthKey));
  const [prevMonthBudget, setPrevMonthBudget] = useState(() =>
    loadMonthlyBudget(prevMeta.key)
  );

  const reloadBudget = useCallback(() => {
    setCBudget(loadMonthlyBudget(monthKey));
    setPrevMonthBudget(loadMonthlyBudget(prevMeta.key));
  }, [monthKey, prevMeta.key]);

  useEffect(() => {
    setCBudget(loadMonthlyBudget(monthKey));
    setPrevMonthBudget(loadMonthlyBudget(prevMeta.key));
  }, [monthKey, prevMeta.key]);

  const updateBudget = useCallback(
    (amount) => {
      const saved = saveMonthlyBudget(monthKey, amount);
      setCBudget(saved);
      return saved;
    },
    [monthKey]
  );

  const clearBudget = useCallback(() => {
    saveMonthlyBudget(monthKey, 0);
    setCBudget(0);
  }, [monthKey]);

  return {
    monthKey,
    cBudget,
    prevMonthBudget,
    updateBudget,
    clearBudget,
    reloadBudget,
  };
}
