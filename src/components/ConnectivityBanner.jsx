import { useConnectivity } from '../hooks/useConnectivity';
import { checkNow } from '../services/connectivity';

const MESSAGES = {
  offline: 'You are offline. Some data may be out of date; attendance actions will be saved on this device and sent when you reconnect.',
  unreachable: 'Cannot reach the server. Retrying automatically; attendance actions will be saved on this device until it is back.',
};

const ConnectivityBanner = () => {
  const status = useConnectivity();
  if (status === 'online') return null;
  return (
    <div
      role="status"
      aria-live="polite"
      style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 10000 }}
      className="bg-amber-500 text-white text-sm px-4 py-2 text-center shadow"
    >
      {MESSAGES[status]}{' '}
      <button type="button" onClick={checkNow} className="underline font-semibold">
        Retry now
      </button>
    </div>
  );
};

export default ConnectivityBanner;
