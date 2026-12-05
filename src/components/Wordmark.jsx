export function Wordmark({ size = 24, gradientId = "dompetWordmarkGrad" }) {
  return (
    <svg
      width={Math.round(size * 3.2)}
      height={size}
      viewBox="0 0 320 100"
      role="img"
      aria-label="dompet."
      style={{ display: "block" }}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6366f1" />
          <stop offset="0.55" stopColor="#a78bfa" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <text
        x="0"
        y="76"
        fontFamily="DM Sans, system-ui, -apple-system, Segoe UI, Roboto, Arial"
        fontWeight="800"
        fontSize="78"
        fill={`url(#${gradientId})`}
        letterSpacing="-2"
      >
        dompet.
      </text>
    </svg>
  );
}
