import { useState } from "react";
import { formatRp, formatShort } from "../utils/format.js";

/**
 * Lightweight interactive SVG donut chart for Y=C+I+S monthly allocation.
 */
export function AllocationDonut({ data, privacyMode = false }) {
  const [activeId, setActiveId] = useState(null);
  const total = data.reduce((sum, item) => sum + item.value, 0);

  if (total <= 0 || data.length === 0) return null;

  const size = 122;
  const center = size / 2;
  const radius = 43;
  const strokeWidth = 14;
  const circumference = 2 * Math.PI * radius;
  const gap = data.length > 1 ? 2.5 : 0;

  let offset = 0;
  const segments = data.map((item) => {
    const rawLen = (item.value / total) * circumference;
    const drawLen = Math.max(rawLen - gap, 3.5);
    const segment = {
      ...item,
      dasharray: `${drawLen} ${circumference}`,
      dashoffset: -offset,
    };
    offset += rawLen;
    return segment;
  });

  const activeItem = data.find((d) => d.id === activeId) || null;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 4 }}>
      <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label="Diagram alokasi bulanan"
        >
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="#1b1b2d"
            strokeWidth={strokeWidth}
          />
          <g transform={`rotate(-90 ${center} ${center})`}>
            {segments.map((seg) => {
              const isActive = activeId === seg.id;
              return (
                <circle
                  key={seg.id}
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={isActive ? strokeWidth + 3 : strokeWidth}
                  strokeDasharray={seg.dasharray}
                  strokeDashoffset={seg.dashoffset}
                  style={{
                    cursor: "pointer",
                    opacity: activeId && !isActive ? 0.42 : 1,
                    transition: "opacity 0.15s ease, stroke-width 0.15s ease",
                  }}
                  onMouseEnter={() => setActiveId(seg.id)}
                  onMouseLeave={() => setActiveId(null)}
                  onClick={() => setActiveId((prev) => (prev === seg.id ? null : seg.id))}
                />
              );
            })}
          </g>
        </svg>
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            pointerEvents: "none",
            textAlign: "center",
            padding: 16,
          }}
        >
          <div style={{ fontSize: 10, color: "var(--text-muted)" }}>
            {activeItem ? activeItem.name : "Total"}
          </div>
          <div className="num" style={{ fontSize: 12, fontWeight: 700, marginTop: 1 }}>
            {activeItem ? `${activeItem.pct}%` : formatShort(total, privacyMode)}
          </div>
        </div>
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        {data.map((item) => {
          const isActive = activeId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onMouseEnter={() => setActiveId(item.id)}
              onMouseLeave={() => setActiveId(null)}
              onClick={() => setActiveId((prev) => (prev === item.id ? null : item.id))}
              style={{
                width: "100%",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
                padding: "5px 6px",
                borderRadius: 8,
                background: isActive ? "rgba(255,255,255,0.05)" : "transparent",
                marginBottom: 2,
              }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: item.color,
                    flexShrink: 0,
                  }}
                />
                <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{item.name}</span>
              </span>
              <span className="num" style={{ fontSize: 12, fontWeight: 700, color: item.color }}>
                {formatShort(item.value, privacyMode)}{" "}
                <span style={{ fontSize: 10, color: "var(--text-muted)", fontWeight: 500 }}>
                  ({item.pct}%)
                </span>
              </span>
            </button>
          );
        })}
        {activeItem && (
          <div
            className="num"
            style={{ fontSize: 11, color: "var(--text-muted)", paddingLeft: 6, marginTop: 4 }}
          >
            Detail: {formatRp(activeItem.value, privacyMode)}
          </div>
        )}
      </div>
    </div>
  );
}

function compactAxisLabel(n, privacyMode) {
  if (privacyMode) return "•••";
  if (n <= 0) return "0";
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}jt`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}rb`;
  return String(Math.round(n));
}

/**
 * Interactive SVG grouped bar chart (6-Month rolling or 12-Month yearly view).
 */
export function CashflowBarChart({
  rolling6Data,
  yearlyData,
  selectedYear,
  selectedMonth,
  onSelectPeriod,
  privacyMode = false,
}) {
  const [range, setRange] = useState("6m");
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const data = range === "6m" ? rolling6Data : yearlyData;
  const selectedIdx = data.findIndex(
    (d) => d.year === selectedYear && d.monthIndex === selectedMonth
  );
  const focusIdx =
    hoveredIdx !== null && hoveredIdx < data.length
      ? hoveredIdx
      : selectedIdx >= 0
      ? selectedIdx
      : data.length - 1;
  const activeRow = data[focusIdx] || data[0];

  const maxVal = Math.max(1, ...data.map((d) => Math.max(d.Y, d.C)));
  const chartW = 360;
  const chartH = 136;
  const leftPad = 38;
  const rightPad = 4;
  const topPad = 10;
  const bottomPad = 24;
  const plotW = chartW - leftPad - rightPad;
  const usableH = chartH - topPad - bottomPad;
  const groupW = plotW / Math.max(data.length, 1);
  const barW = range === "6m" ? 12 : 7;
  const gapBars = range === "6m" ? 3 : 2;

  return (
    <div>
      {/* Range switcher + active tooltip */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          marginBottom: 8,
          flexWrap: "wrap",
        }}
      >
        <div className="chart-tooltip" style={{ marginBottom: 0, flex: 1 }}>
          <span style={{ fontWeight: 700, color: "var(--text-primary)" }}>
            {activeRow?.name} {activeRow?.year}
          </span>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }} className="num">
            <span style={{ color: "var(--income)" }}>
              Y: {formatShort(activeRow?.Y || 0, privacyMode)}
            </span>
            <span style={{ color: "var(--expense)" }}>
              C: {formatShort(activeRow?.C || 0, privacyMode)}
            </span>
          </div>
        </div>

        <div
          style={{
            display: "inline-flex",
            background: "var(--bg-input)",
            border: "1px solid var(--border-strong)",
            borderRadius: 10,
            padding: 2,
          }}
        >
          {[
            ["6m", "6 Bulan"],
            ["1y", "1 Tahun"],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setHoveredIdx(null);
                setRange(id);
              }}
              style={{
                padding: "5px 9px",
                borderRadius: 8,
                fontSize: 11,
                fontWeight: 700,
                background: range === id ? "var(--brand-gradient)" : "transparent",
                color: range === id ? "#ffffff" : "var(--text-muted)",
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${chartW} ${chartH}`}
        style={{ width: "100%", height: 150, display: "block" }}
        role="img"
        aria-label="Grafik pemasukan vs konsumsi"
      >
        {[
          { frac: 1, label: compactAxisLabel(maxVal, privacyMode) },
          { frac: 0.5, label: compactAxisLabel(maxVal * 0.5, privacyMode) },
          { frac: 0, label: "0" },
        ].map(({ frac, label }) => {
          const y = topPad + usableH * (1 - frac);
          return (
            <g key={frac}>
              <line
                x1={leftPad}
                y1={y}
                x2={chartW - rightPad}
                y2={y}
                stroke={frac === 0 ? "#282842" : "#1d1d30"}
                strokeDasharray={frac === 0 ? undefined : "3 3"}
                strokeWidth="1"
              />
              <text
                x={leftPad - 6}
                y={y + 3}
                textAnchor="end"
                fontSize="8.5"
                fill="#7a829c"
              >
                {label}
              </text>
            </g>
          );
        })}

        {data.map((row, i) => {
          const x0 = leftPad + i * groupW;
          const isSelected = row.year === selectedYear && row.monthIndex === selectedMonth;
          const isFocus = i === focusIdx;
          const yH = row.Y > 0 ? Math.max((row.Y / maxVal) * usableH, 4) : 0;
          const cH = row.C > 0 ? Math.max((row.C / maxVal) * usableH, 4) : 0;
          const startX = x0 + (groupW - (barW * 2 + gapBars)) / 2;
          const baseY = topPad + usableH;

          return (
            <g
              key={`${row.year}-${row.monthIndex}`}
              style={{ cursor: "pointer" }}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => onSelectPeriod?.(row.year, row.monthIndex)}
            >
              <rect
                x={x0 + 2}
                y={2}
                width={Math.max(groupW - 4, 8)}
                height={chartH - 2}
                rx="6"
                fill={isFocus ? "rgba(99, 102, 241, 0.1)" : "transparent"}
              />
              {yH > 0 && (
                <rect
                  x={startX}
                  y={baseY - yH}
                  width={barW}
                  height={yH}
                  rx="3"
                  fill="#4ade80"
                  opacity={isFocus || isSelected ? 1 : 0.8}
                />
              )}
              {cH > 0 && (
                <rect
                  x={startX + barW + gapBars}
                  y={baseY - cH}
                  width={barW}
                  height={cH}
                  rx="3"
                  fill="#fb923c"
                  opacity={isFocus || isSelected ? 1 : 0.8}
                />
              )}
              <text
                x={x0 + groupW / 2}
                y={chartH - 6}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight={isSelected ? "700" : "500"}
                fill={isSelected ? "#c4b5fd" : "#8b93ab"}
              >
                {row.name}
              </text>
            </g>
          );
        })}
      </svg>

      <div style={{ display: "flex", gap: 14, justifyContent: "center", marginTop: 4 }}>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            fontSize: 11,
            color: "var(--text-secondary)",
          }}
        >
          <span style={{ width: 8, height: 8, borderRadius: 2, background: "var(--income)" }} />
          Pemasukan (Y)
        </span>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            fontSize: 11,
            color: "var(--text-secondary)",
          }}
        >
          <span style={{ width: 8, height: 8, borderRadius: 2, background: "var(--expense)" }} />
          Konsumsi (C)
        </span>
      </div>
    </div>
  );
}
