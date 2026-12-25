import { useConnectivity } from "../hooks/useConnectivity";
import { checkNow } from "../services/connectivity";

const MESSAGES = {
  offline: "You are offline. please check your connection and try again.",
  unreachable: "Cannot reach the server. Ping requires a connection.",
};

const ConnectivityBanner = () => {
  const status = useConnectivity();
  if (status === "online") return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-0 z-[10000] bg-slate-950 text-white text-sm px-4 py-2 text-center shadow"
    >
      {MESSAGES[status]}{" "}
      <button
        type="button"
        onClick={checkNow}
        className="underline font-semibold"
      >
        Retry now
      </button>
    </div>
  );
};

export default ConnectivityBanner;
