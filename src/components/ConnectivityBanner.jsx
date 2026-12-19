import { useConnectivity } from '../hooks/useConnectivity';
import { checkNow } from '../services/connectivity';

const MESSAGES = {
  offline: 'You are offline. Some features may be unavailable until your connection is restored.',
  unreachable: 'Cannot reach the server. Please check your connection and retry.',
};

const ConnectivityBanner = () => {
  const status = useConnectivity();
  if (status === 'online') return null;
  return (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/20 px-4 py-6">
      <div
        role="status"
        aria-live="polite"
        className="w-full max-w-md rounded-xl bg-amber-500 px-5 py-4 text-center text-sm text-white shadow-xl sm:px-7 sm:py-6"
      >
        <p>{MESSAGES[status]}</p>
        <button type="button" onClick={checkNow} className="mt-3 rounded-md border border-white/70 px-4 py-2 font-semibold hover:bg-amber-600 focus:outline-none focus:ring-2 focus:ring-white">
          Retry now
        </button>
      </div>
    </div>
  );
};

export default ConnectivityBanner;
