import { Wordmark } from "../components/Wordmark.jsx";

export function SplashScreen() {
  return (
    <div className="splash-screen">
      <Wordmark size={44} gradientId="wmSplash" />
      <div className="splash-sub">catatan keuangan pribadi · Y = C + I + S</div>
    </div>
  );
}
