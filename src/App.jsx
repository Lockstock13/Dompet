import { useEffect, useState } from "react";
import { BottomNav } from "./components/BottomNav.jsx";
import { ConfirmModal } from "./components/ConfirmModal.jsx";
import { FormulaGuideModal } from "./components/FormulaGuideModal.jsx";
import {
  IconAlert,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconEye,
  IconEyeOff,
} from "./components/Icons.jsx";
import { SwUpdateBanner } from "./components/SwUpdateBanner.jsx";
import { Toast } from "./components/Toast.jsx";
import { Wordmark } from "./components/Wordmark.jsx";
import { MONTHS } from "./constants/categories.js";
import { buildDemoTransactions } from "./constants/demoData.js";
import { useBudget } from "./hooks/useBudget.js";
import { useOnlineStatus } from "./hooks/useOnlineStatus.js";
import { useSettings } from "./hooks/useSettings.js";
import { useStorageHealth } from "./hooks/useStorageHealth.js";
import { useToast } from "./hooks/useToast.js";
import { useTransactions } from "./hooks/useTransactions.js";
import { ChatTab, INITIAL_CHAT_MSG } from "./screens/ChatTab.jsx";
import { DashboardTab } from "./screens/DashboardTab.jsx";
import { FormTab } from "./screens/FormTab.jsx";
import { OnboardingScreen } from "./screens/OnboardingScreen.jsx";
import { SettingsTab } from "./screens/SettingsTab.jsx";
import { SplashScreen } from "./screens/SplashScreen.jsx";
import { TransactionsTab } from "./screens/TransactionsTab.jsx";
import {
  loadAllBudgetsFromStorage,
  replaceAllBudgetsInStorage,
  requestPersistentStorage,
} from "./services/storage.js";
import { isBackupDue, pad2, todayStr } from "./utils/date.js";
import {
  buildBackupPayload,
  exportTransactionsCSV,
  mergeTransactions,
  openMonthlyReportPrint,
  shareOrDownloadBackup,
} from "./utils/export.js";
import { calculatePeriodStats } from "./utils/finance.js";
import { formatSignedRp, formatThousandsInput } from "./utils/format.js";

const CHAT_SESSION_KEY = "dompet_chat_session";

const createEmptyForm = (date = todayStr()) => ({
  type: "expense",
  categoryId: "food",
  amount: "",
  note: "",
  date,
});

function loadInitialChatMessages() {
  try {
    const raw = sessionStorage.getItem(CHAT_SESSION_KEY);
    if (!raw) return [INITIAL_CHAT_MSG];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [INITIAL_CHAT_MSG];
  } catch {
    return [INITIAL_CHAT_MSG];
  }
}

export default function App() {
  const {
    geminiKey,
    geminiModel,
    healthTarget,
    defaultBudget,
    privacyMode,
    privacyOnLaunch,
    startTab,
    lastBackupAt,
    saveGeminiKey,
    removeGeminiKey,
    saveGeminiModel,
    saveHealthTarget,
    saveDefaultBudget,
    togglePrivacyMode,
    togglePrivacyOnLaunch,
    saveStartTab,
    markBackupDone,
  } = useSettings();

  const isOnline = useOnlineStatus();

  const {
    transactions,
    storageCorrupted,
    addTransactions,
    updateTransaction,
    deleteTransaction,
    restoreTransaction,
    replaceAllTransactions,
    clearAllTransactions,
    clearDemoTransactions,
  } = useTransactions();

  const { toast, showToast, dismissToast } = useToast();
  const { storageError, clearStorageError } = useStorageHealth();

  const [screen, setScreen] = useState("splash");
  const [activeTab, setActiveTab] = useState(() => {
    try {
      const requested = new URLSearchParams(window.location.search).get("tab");
      if (requested === "dashboard" || requested === "chat") return requested;
    } catch {
      // Ignore URL parsing errors
    }
    return startTab || "chat";
  });
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().getMonth());
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear());
  const [monthDrawerOpen, setMonthDrawerOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const [chatMessages, setChatMessages] = useState(loadInitialChatMessages);
  const [pendingQuickPrompt, setPendingQuickPrompt] = useState("");

  const [form, setForm] = useState(() => createEmptyForm());
  const [editId, setEditId] = useState(null);
  const [returnTabAfterEdit, setReturnTabAfterEdit] = useState(null);

  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [filterCategoryId, setFilterCategoryId] = useState("all");
  const [onlySelectedMonth, setOnlySelectedMonth] = useState(false);

  const [modal, setModal] = useState(null);

  const { cBudget, prevMonthBudget, updateBudget, clearBudget, reloadBudget } = useBudget(
    selectedYear,
    selectedMonth
  );

  // Frictionless entry: enter main app directly after crisp splash regardless of API key
  useEffect(() => {
    const timer = setTimeout(() => {
      setScreen("app");
    }, 240);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    requestPersistentStorage();
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(CHAT_SESSION_KEY, JSON.stringify(chatMessages.slice(-40)));
    } catch {
      // Ignore sessionStorage errors
    }
  }, [chatMessages]);

  const stats = calculatePeriodStats(transactions, selectedYear, selectedMonth);
  const backupDue = isBackupDue(lastBackupAt, transactions.length);

  const stepMonth = (delta) => {
    const d = new Date(selectedYear, selectedMonth + delta, 1);
    setSelectedYear(d.getFullYear());
    setSelectedMonth(d.getMonth());
  };

  const handleTabChange = (nextTab) => {
    setMonthDrawerOpen(false);
    if (nextTab === "form") {
      setReturnTabAfterEdit((prev) => prev || activeTab);
    } else {
      setReturnTabAfterEdit(null);
    }
    setActiveTab(nextTab);
  };

  const handleSaveBudget = (amount) => {
    const saved = updateBudget(amount);
    if (saved > 0) {
      showToast({ message: `Budget ${MONTHS[selectedMonth]} disimpan.`, tone: "success" });
    } else {
      showToast({ message: `Budget ${MONTHS[selectedMonth]} dihapus.`, tone: "info" });
    }
  };

  const handleClearBudget = () => {
    const prevBudget = cBudget;
    clearBudget();
    if (prevBudget > 0) {
      showToast({
        message: `Budget ${MONTHS[selectedMonth]} di-reset.`,
        tone: "info",
        duration: 5000,
        actionLabel: "Undo",
        onAction: () => {
          updateBudget(prevBudget);
          showToast({ message: "Budget dikembalikan.", tone: "success", duration: 2200 });
        },
      });
    }
  };

  const handleLoadDemoData = () => {
    const demoItems = buildDemoTransactions();
    addTransactions(demoItems);
    if (cBudget === 0) {
      updateBudget(3_500_000);
    }
    showToast({
      message: `${demoItems.length} transaksi contoh ditambahkan.`,
      tone: "success",
    });
  };

  const handleClearDemoData = () => {
    const snapshot = transactions;
    clearDemoTransactions();
    showToast({
      message: "Data contoh dihapus.",
      tone: "info",
      duration: 5000,
      actionLabel: "Undo",
      onAction: () => {
        replaceAllTransactions(snapshot);
        showToast({ message: "Data contoh dikembalikan.", tone: "success", duration: 2200 });
      },
    });
  };

  const handleExportCSVAll = () => {
    exportTransactionsCSV(transactions, "dompet-all.csv");
    showToast({ message: "CSV semua transaksi diunduh.", tone: "success" });
  };

  const handleExportCSVMonth = () => {
    exportTransactionsCSV(
      stats.monthTxs,
      `dompet-${selectedYear}-${pad2(selectedMonth + 1)}.csv`
    );
    showToast({
      message: `CSV ${MONTHS[selectedMonth]} ${selectedYear} diunduh.`,
      tone: "success",
    });
  };

  const handlePrintReport = () => {
    const opened = openMonthlyReportPrint({
      transactions,
      year: selectedYear,
      monthIndex: selectedMonth,
      cBudget,
    });
    if (!opened) {
      showToast({
        message: "Popup diblokir browser. Izinkan popup untuk mencetak PDF.",
        tone: "warning",
        duration: 5000,
      });
    }
  };

  const handleBackupJSON = async () => {
    const payload = buildBackupPayload({
      transactions,
      geminiModel,
      healthTarget,
      defaultBudget,
      budgets: loadAllBudgetsFromStorage(),
    });
    const mode = await shareOrDownloadBackup(payload);
    if (mode === "shared") {
      markBackupDone();
      showToast({ message: "Backup JSON siap dibagikan.", tone: "success" });
    } else if (mode === "downloaded") {
      markBackupDone();
      showToast({ message: "File backup JSON berhasil diunduh.", tone: "success" });
    }
  };

  const handleFormSubmit = (txData) => {
    if (editId) {
      updateTransaction(editId, txData);
      setEditId(null);
      setForm(createEmptyForm());
      showToast({ message: "Transaksi diperbarui.", tone: "success" });
      if (returnTabAfterEdit) {
        setActiveTab(returnTabAfterEdit);
        setReturnTabAfterEdit(null);
      }
      return;
    }

    addTransactions(txData);
    setForm(createEmptyForm(txData.date));
    showToast({ message: "Transaksi berhasil disimpan.", tone: "success" });
  };

  const handleStartEdit = (tx, returnTab = "transactions") => {
    setForm({
      type: tx.type,
      categoryId: tx.categoryId,
      amount: formatThousandsInput(tx.amount),
      note: tx.note || "",
      date: tx.date,
    });
    setEditId(tx.id);
    setReturnTabAfterEdit(returnTab);
    setActiveTab("form");
  };

  const handleDuplicateTx = (tx) => {
    addTransactions({
      type: tx.type,
      categoryId: tx.categoryId,
      amount: tx.amount,
      note: tx.note || "",
      date: todayStr(),
    });
    showToast({ message: "Transaksi diduplikasi ke hari ini.", tone: "success" });
  };

  const handleDeleteTx = (tx) => {
    const { removed, removedIndex } = deleteTransaction(tx.id);
    if (!removed) return;

    showToast({
      message: "Transaksi dihapus.",
      tone: "info",
      duration: 5000,
      actionLabel: "Undo",
      onAction: () => {
        restoreTransaction(removed, removedIndex);
        showToast({ message: "Transaksi dikembalikan.", tone: "success", duration: 2200 });
      },
    });
  };

  const handleOpenFilteredHistory = ({ filterType: nextType, categoryId: nextCat }) => {
    setFilterType(nextType || "all");
    setFilterCategoryId(nextCat || "all");
    setOnlySelectedMonth(true);
    setSearch("");
    setActiveTab("transactions");
  };

  const applyRestoreSnapshot = (snapshotTxs, snapshotBudgets) => {
    replaceAllTransactions(snapshotTxs);
    replaceAllBudgetsInStorage(snapshotBudgets);
    reloadBudget();
  };

  const handleRequestRestore = (parsedBackup) => {
    const budgetCount = Object.keys(parsedBackup.budgets || {}).length;
    const prevTxs = transactions;
    const prevBudgets = loadAllBudgetsFromStorage();

    const doOverwrite = () => {
      replaceAllTransactions(parsedBackup.transactions);
      saveGeminiModel(parsedBackup.geminiModel);
      saveHealthTarget(parsedBackup.healthTarget);
      if (parsedBackup.defaultBudget !== undefined) {
        saveDefaultBudget(parsedBackup.defaultBudget);
      }
      if (parsedBackup.budgets) {
        replaceAllBudgetsInStorage(parsedBackup.budgets);
        reloadBudget();
      }
      setModal(null);
      showToast({
        message: `Dipulihkan ${parsedBackup.transactions.length} transaksi.`,
        tone: "success",
        duration: 7000,
        actionLabel: "Undo",
        onAction: () => {
          applyRestoreSnapshot(prevTxs, prevBudgets);
          showToast({ message: "Pemulihan dibatalkan.", tone: "info" });
        },
      });
    };

    const doMerge = () => {
      const { merged, addedCount, skippedDuplicates } = mergeTransactions(
        prevTxs,
        parsedBackup.transactions
      );
      replaceAllTransactions(merged);
      if (parsedBackup.budgets) {
        const mergedBudgets = { ...parsedBackup.budgets, ...prevBudgets };
        replaceAllBudgetsInStorage(mergedBudgets);
        reloadBudget();
      }
      setModal(null);
      showToast({
        message: `Digabung: ${addedCount} baru${
          skippedDuplicates > 0 ? `, ${skippedDuplicates} duplikat dilewati` : ""
        }.`,
        tone: "success",
        duration: 7000,
        actionLabel: "Undo",
        onAction: () => {
          applyRestoreSnapshot(prevTxs, prevBudgets);
          showToast({ message: "Penggabungan dibatalkan.", tone: "info" });
        },
      });
    };

    setModal({
      title: "Pulihkan Backup JSON?",
      message:
        `File backup berisi ${parsedBackup.transactions.length} transaksi` +
        (budgetCount > 0 ? ` dan ${budgetCount} budget bulanan` : "") +
        (prevTxs.length > 0
          ? ".\n\nPilih 'Gabungkan' agar catatan sekarang tidak hilang, atau 'Timpa Semua' untuk mengganti total."
          : "."),
      altLabel: prevTxs.length > 0 ? "Gabungkan (Tanpa Duplikat)" : null,
      onAlt: prevTxs.length > 0 ? doMerge : null,
      confirmLabel: prevTxs.length > 0 ? "Timpa Semua" : "Pulihkan Sekarang",
      danger: false,
      onConfirm: doOverwrite,
    });
  };

  const handleRequestImportCSV = (parsedCSV) => {
    const prevTxs = transactions;
    setModal({
      title: "Impor Transaksi dari CSV?",
      message:
        `Ditemukan ${parsedCSV.transactions.length} transaksi valid` +
        (parsedCSV.skippedCount > 0
          ? ` (${parsedCSV.skippedCount} baris dilewati karena format tidak valid)`
          : "") +
        ".\n\nTransaksi akan digabungkan tanpa duplikat ke riwayat saat ini.",
      confirmLabel: "Impor & Gabungkan",
      danger: false,
      onConfirm: () => {
        const { merged, addedCount, skippedDuplicates } = mergeTransactions(
          prevTxs,
          parsedCSV.transactions
        );
        replaceAllTransactions(merged);
        setModal(null);
        showToast({
          message: `Impor CSV: ${addedCount} transaksi ditambahkan${
            skippedDuplicates > 0 ? `, ${skippedDuplicates} duplikat dilewati` : ""
          }.`,
          tone: "success",
          duration: 7000,
          actionLabel: "Undo",
          onAction: () => {
            replaceAllTransactions(prevTxs);
            showToast({ message: "Impor CSV dibatalkan.", tone: "info" });
          },
        });
      },
    });
  };

  const handleRequestResetAll = () => {
    const prevTxs = transactions;

    const performClear = () => {
      clearAllTransactions();
      setModal(null);
      showToast({
        message: "Semua transaksi dihapus.",
        tone: "info",
        duration: 8000,
        actionLabel: "Undo",
        onAction: () => {
          replaceAllTransactions(prevTxs);
          showToast({ message: "Data transaksi dikembalikan.", tone: "success" });
        },
      });
    };

    setModal({
      title: "Hapus Semua Transaksi?",
      message:
        "Seluruh riwayat transaksi di browser ini akan dihapus. Disarankan unduh backup JSON terlebih dahulu sebelum menghapus.",
      altLabel: prevTxs.length > 0 ? "Unduh Backup & Hapus" : null,
      onAlt:
        prevTxs.length > 0
          ? async () => {
              await handleBackupJSON();
              performClear();
            }
          : null,
      confirmLabel: prevTxs.length > 0 ? "Hapus Tanpa Backup" : "Ya, Hapus Semua",
      danger: true,
      onConfirm: performClear,
    });
  };

  const handleRequestRemoveKey = () => {
    setModal({
      title: "Hapus Gemini API Key?",
      message:
        "Pencatatan via chat akan beralih ke parser lokal sampai kamu menambahkan API key kembali.",
      confirmLabel: "Hapus Key",
      danger: true,
      onConfirm: () => {
        removeGeminiKey();
        setModal(null);
        showToast({ message: "API key berhasil dihapus.", tone: "info" });
      },
    });
  };

  if (screen === "splash") {
    return <SplashScreen />;
  }

  if (screen === "onboarding") {
    return (
      <>
        <OnboardingScreen
          geminiModel={geminiModel}
          onSaveModel={saveGeminiModel}
          onSaveKey={(key) => {
            if (saveGeminiKey(key)) {
              setScreen("app");
              showToast({ message: "Gemini API siap digunakan.", tone: "success" });
            }
          }}
          onSkip={() => setScreen("app")}
        />
        <SwUpdateBanner />
      </>
    );
  }

  return (
    <div className={`app-shell ${activeTab === "dashboard" ? "is-dashboard" : ""}`}>
      {/* Slim Header */}
      <header className="app-header">
        <div style={{ transform: "translateY(-1px)" }}>
          <Wordmark size={22} gradientId="wmHeader" />
        </div>

        <div className="header-controls">
          {activeTab === "dashboard" ? (
            <div className="period-stepper-compact">
              <button
                type="button"
                className="period-step-btn"
                onClick={() => stepMonth(-1)}
                aria-label="Bulan sebelumnya"
              >
                <IconChevronLeft size={15} />
              </button>
              <button
                type="button"
                className="period-label-btn"
                onClick={() => setMonthDrawerOpen((o) => !o)}
                aria-expanded={monthDrawerOpen}
              >
                <span className="num">
                  {MONTHS[selectedMonth]} {selectedYear}
                </span>
                <span
                  style={{
                    display: "inline-flex",
                    color: "var(--text-muted)",
                    transform: monthDrawerOpen ? "rotate(180deg)" : "rotate(0deg)",
                    transition: "transform 0.18s ease",
                  }}
                >
                  <IconChevronDown size={13} />
                </span>
              </button>
              <button
                type="button"
                className="period-step-btn"
                onClick={() => stepMonth(1)}
                aria-label="Bulan berikutnya"
              >
                <IconChevronRight size={15} />
              </button>
            </div>
          ) : (
            <div style={{ textAlign: "right" }}>
              <div className="header-balance-label">
                Saldo {MONTHS[selectedMonth]} {selectedYear}
              </div>
              <div
                className="header-balance-value num"
                style={{ color: stats.balance >= 0 ? "var(--income)" : "var(--danger)" }}
              >
                {formatSignedRp(stats.balance, privacyMode)}
              </div>
            </div>
          )}

          <button
            type="button"
            className="btn-icon"
            style={{ minWidth: 36, minHeight: 36 }}
            onClick={togglePrivacyMode}
            aria-label={privacyMode ? "Tampilkan nominal" : "Sembunyikan nominal"}
            title={privacyMode ? "Tampilkan nominal" : "Sembunyikan nominal"}
          >
            {privacyMode ? <IconEyeOff size={16} /> : <IconEye size={16} />}
          </button>
        </div>
      </header>

      <main className="main-content">
        {!isOnline && (
          <div className="alert-banner warning">
            <IconAlert size={15} />
            <span>Mode offline aktif — pencatatan lokal dan dashboard tetap berjalan normal.</span>
          </div>
        )}

        {storageCorrupted && (
          <div className="alert-banner danger">
            <IconAlert size={15} />
            <div style={{ flex: 1 }}>
              Data tersimpan sebelumnya tidak valid dan tidak ditimpa otomatis. Tambahkan transaksi baru atau pulihkan lewat Backup JSON.
            </div>
          </div>
        )}

        {storageError && (
          <div className="alert-banner danger">
            <IconAlert size={15} />
            <div style={{ flex: 1 }}>
              Penyimpanan browser penuh atau diblokir — perubahan terbaru{" "}
              <strong>belum tersimpan</strong>. Unduh backup JSON, lalu hapus data lama.
            </div>
            <button type="button" className="alert-action" onClick={clearStorageError}>
              Tutup
            </button>
          </div>
        )}

        {backupDue && activeTab !== "settings" && (
          <div className="alert-banner warning">
            <IconAlert size={15} />
            <div style={{ flex: 1 }}>
              {lastBackupAt
                ? "Sudah lebih dari 14 hari sejak backup terakhir."
                : "Data ini belum pernah di-backup."}{" "}
              Semua catatan hanya tersimpan di browser ini.
            </div>
            <button type="button" className="alert-action" onClick={handleBackupJSON}>
              Backup
            </button>
          </div>
        )}

        {activeTab === "dashboard" && (
          <DashboardTab
            transactions={transactions}
            stats={stats}
            selectedYear={selectedYear}
            selectedMonth={selectedMonth}
            monthDrawerOpen={monthDrawerOpen}
            onCloseMonthDrawer={() => setMonthDrawerOpen(false)}
            onSelectPeriod={(year, month) => {
              setSelectedYear(year);
              setSelectedMonth(month);
            }}
            onJumpToday={() => {
              const now = new Date();
              setSelectedYear(now.getFullYear());
              setSelectedMonth(now.getMonth());
            }}
            healthTarget={healthTarget}
            privacyMode={privacyMode}
            lastBackupAt={lastBackupAt}
            defaultBudget={defaultBudget}
            prevMonthBudget={prevMonthBudget}
            cBudget={cBudget}
            onSaveBudget={handleSaveBudget}
            onClearBudget={handleClearBudget}
            onNavigateTab={handleTabChange}
            onQuickChatSubmit={(promptText) => {
              setPendingQuickPrompt(promptText);
              setActiveTab("chat");
            }}
            onOpenFilteredHistory={handleOpenFilteredHistory}
            onEditTransaction={(tx) => handleStartEdit(tx, "dashboard")}
            onOpenGuide={() => setGuideOpen(true)}
            onLoadDemoData={handleLoadDemoData}
            onClearDemoData={handleClearDemoData}
            onExportCSVMonth={handleExportCSVMonth}
            onExportCSVAll={handleExportCSVAll}
            onPrintReport={handlePrintReport}
            onBackupJSON={handleBackupJSON}
          />
        )}

        {activeTab === "chat" && (
          <ChatTab
            transactions={transactions}
            messages={chatMessages}
            onChangeMessages={setChatMessages}
            geminiKey={geminiKey}
            geminiModel={geminiModel}
            isOnline={isOnline}
            selectedYear={selectedYear}
            selectedMonth={selectedMonth}
            cBudget={cBudget}
            healthTarget={healthTarget}
            pendingQuickPrompt={pendingQuickPrompt}
            onConsumeQuickPrompt={() => setPendingQuickPrompt("")}
            onOpenManualForm={() => handleTabChange("form")}
            onOpenSetup={() => setScreen("onboarding")}
            onSaveTransactions={(drafts) => {
              addTransactions(drafts);
              showToast({
                message:
                  drafts.length > 1
                    ? `${drafts.length} transaksi berhasil disimpan.`
                    : "Transaksi berhasil disimpan.",
                tone: "success",
              });
            }}
            onNotify={showToast}
          />
        )}

        {activeTab === "form" && (
          <FormTab
            transactions={transactions}
            form={form}
            editId={editId}
            onChangeForm={setForm}
            onSubmit={handleFormSubmit}
            onCancelEdit={() => {
              setEditId(null);
              setForm(createEmptyForm());
              if (returnTabAfterEdit) {
                setActiveTab(returnTabAfterEdit);
                setReturnTabAfterEdit(null);
              }
            }}
            onBack={() => {
              if (editId) {
                setEditId(null);
                setForm(createEmptyForm());
              }
              const target = returnTabAfterEdit || "chat";
              setReturnTabAfterEdit(null);
              setActiveTab(target);
            }}
          />
        )}

        {activeTab === "transactions" && (
          <TransactionsTab
            transactions={transactions}
            selectedYear={selectedYear}
            selectedMonth={selectedMonth}
            privacyMode={privacyMode}
            search={search}
            onChangeSearch={setSearch}
            filterType={filterType}
            onChangeFilterType={setFilterType}
            filterCategoryId={filterCategoryId}
            onChangeFilterCategoryId={setFilterCategoryId}
            onlySelectedMonth={onlySelectedMonth}
            onToggleSelectedMonth={setOnlySelectedMonth}
            onEdit={handleStartEdit}
            onDuplicate={handleDuplicateTx}
            onDelete={handleDeleteTx}
          />
        )}

        {activeTab === "settings" && (
          <SettingsTab
            geminiKey={geminiKey}
            geminiModel={geminiModel}
            healthTarget={healthTarget}
            defaultBudget={defaultBudget}
            privacyOnLaunch={privacyOnLaunch}
            startTab={startTab}
            lastBackupAt={lastBackupAt}
            transactionsCount={transactions.length}
            selectedMonth={selectedMonth}
            onSaveKey={saveGeminiKey}
            onRemoveKey={handleRequestRemoveKey}
            onSaveModel={saveGeminiModel}
            onSaveHealthTarget={saveHealthTarget}
            onSaveDefaultBudget={saveDefaultBudget}
            onTogglePrivacyOnLaunch={togglePrivacyOnLaunch}
            onSaveStartTab={saveStartTab}
            onExportCSVMonth={handleExportCSVMonth}
            onExportCSVAll={handleExportCSVAll}
            onPrintReport={handlePrintReport}
            onBackupJSON={handleBackupJSON}
            onRequestRestore={handleRequestRestore}
            onRequestImportCSV={handleRequestImportCSV}
            onRequestResetAll={handleRequestResetAll}
            onNotify={showToast}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab === "form" ? returnTabAfterEdit || "chat" : activeTab}
        onChangeTab={handleTabChange}
      />
      <Toast toast={toast} onDismiss={dismissToast} />
      <SwUpdateBanner />

      <FormulaGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />

      <ConfirmModal
        open={Boolean(modal)}
        title={modal?.title}
        message={modal?.message}
        altLabel={modal?.altLabel}
        onAlt={modal?.onAlt}
        confirmLabel={modal?.confirmLabel}
        danger={modal?.danger}
        onConfirm={modal?.onConfirm}
        onCancel={() => setModal(null)}
      />
    </div>
  );
}
