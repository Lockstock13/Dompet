import { useCallback, useEffect, useRef, useState } from "react";
import { STORAGE_KEYS } from "../constants/categories.js";
import {
  loadTransactionsFromStorage,
  safeRemoveItem,
  saveTransactionsToStorage,
} from "../services/storage.js";
import { createId } from "../utils/id.js";

export function useTransactions() {
  const initialRef = useRef(null);
  if (initialRef.current === null) {
    initialRef.current = loadTransactionsFromStorage();
  }

  const [transactions, setTransactions] = useState(initialRef.current.transactions);
  const [storageCorrupted, setStorageCorrupted] = useState(initialRef.current.corrupted);
  const transactionsRef = useRef(transactions);
  transactionsRef.current = transactions;
  const shouldPersistRef = useRef(false);

  useEffect(() => {
    if (!shouldPersistRef.current) return;
    saveTransactionsToStorage(transactions);
  }, [transactions]);

  const addTransactions = useCallback((drafts) => {
    const list = Array.isArray(drafts) ? drafts : [drafts];
    const created = list.map((draft) => ({
      ...draft,
      id: draft.id ?? createId(),
    }));
    shouldPersistRef.current = true;
    setStorageCorrupted(false);
    setTransactions((prev) => [...created.slice().reverse(), ...prev]);
    return created;
  }, []);

  const updateTransaction = useCallback((id, updatedFields) => {
    shouldPersistRef.current = true;
    setStorageCorrupted(false);
    setTransactions((prev) =>
      prev.map((tx) => (tx.id === id ? { ...updatedFields, id } : tx))
    );
  }, []);

  const deleteTransaction = useCallback((id) => {
    const current = transactionsRef.current;
    const removedIndex = current.findIndex((tx) => tx.id === id);
    if (removedIndex === -1) return { removed: null, removedIndex: -1 };

    const removed = current[removedIndex];
    shouldPersistRef.current = true;
    setTransactions((prev) => prev.filter((tx) => tx.id !== id));
    return { removed, removedIndex };
  }, []);

  const restoreTransaction = useCallback((tx, index = 0) => {
    if (!tx) return;
    shouldPersistRef.current = true;
    setTransactions((prev) => {
      if (prev.some((item) => item.id === tx.id)) return prev;
      const next = prev.slice();
      const targetIndex = Math.min(Math.max(index, 0), next.length);
      next.splice(targetIndex, 0, tx);
      return next;
    });
  }, []);

  const replaceAllTransactions = useCallback((nextTransactions) => {
    shouldPersistRef.current = true;
    setStorageCorrupted(false);
    setTransactions(nextTransactions);
  }, []);

  const clearAllTransactions = useCallback(() => {
    shouldPersistRef.current = false;
    setStorageCorrupted(false);
    setTransactions([]);
    safeRemoveItem(STORAGE_KEYS.TRANSACTIONS);
  }, []);

  const clearDemoTransactions = useCallback(() => {
    shouldPersistRef.current = true;
    setTransactions((prev) => prev.filter((tx) => !tx.isDemo));
  }, []);

  return {
    transactions,
    storageCorrupted,
    addTransactions,
    updateTransaction,
    deleteTransaction,
    restoreTransaction,
    replaceAllTransactions,
    clearAllTransactions,
    clearDemoTransactions,
  };
}
