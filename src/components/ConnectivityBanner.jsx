import { useConnectivity } from '../hooks/useConnectivity';
import { checkNow } from '../services/connectivity';

const MESSAGES = {
  offline: 'You are offline. Features will be unavailable until your connection is restored.',
  unreachable: 'Cannot reach the server. Please check your connection and retry.',
};

const ConnectivityBanner = () => {
  const status = useConnectivity();
  if (status === "online") return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-0 z-[10000] bg-slate-950 px-4 py-2 text-center text-sm text-white shadow"
    >
      {MESSAGES[status]}{' '}
      <button
        type="button"
        onClick={checkNow}
        className="font-semibold underline focus:outline-none focus:ring-2 focus:ring-white"
      >
        Retry now
      </button>
    </div>
  );
};

export default ConnectivityBanner;
