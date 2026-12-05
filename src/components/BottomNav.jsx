import {
  IconChat,
  IconDashboard,
  IconHistory,
  IconSettings,
} from "./Icons.jsx";

const TABS = [
  { id: "chat", label: "Catat AI", Icon: IconChat },
  { id: "dashboard", label: "Dashboard", Icon: IconDashboard },
  { id: "transactions", label: "Riwayat", Icon: IconHistory },
  { id: "settings", label: "Pengaturan", Icon: IconSettings },
];

export function BottomNav({ activeTab, onChangeTab }) {
  return (
    <nav className="bottom-nav" aria-label="Navigasi utama">
      {TABS.map(({ id, label, Icon }) => {
        const active = activeTab === id;
        return (
          <button
            key={id}
            type="button"
            className={`nav-item ${active ? "active" : ""}`}
            onClick={() => onChangeTab(id)}
            aria-current={active ? "page" : undefined}
          >
            <Icon size={19} />
            <span className="nav-label">{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
