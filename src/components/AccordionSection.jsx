import { IconChevronDown } from "./Icons.jsx";

export function AccordionSection({ title, subtitle, open, onToggle, right, children }) {
  return (
    <section className="accordion">
      <button
        type="button"
        className="accordion-trigger"
        onClick={onToggle}
        aria-expanded={open}
      >
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>{title}</div>
          {subtitle && (
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>{subtitle}</div>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {right}
          <span
            style={{
              display: "inline-flex",
              color: "var(--text-muted)",
              transform: open ? "rotate(180deg)" : "rotate(0deg)",
              transition: "transform 0.2s ease",
            }}
          >
            <IconChevronDown size={16} />
          </span>
        </div>
      </button>
      {open && <div className="accordion-body">{children}</div>}
    </section>
  );
}
