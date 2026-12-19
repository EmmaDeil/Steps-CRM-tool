import { useState } from 'react';
import { useConnectivity } from '../hooks/useConnectivity';
import { checkNow } from '../services/connectivity';

const MESSAGES = {
  offline: {
    title: 'You are offline',
    description: 'Connect to the internet to use the application.',
    retry: 'Still offline. Check your internet connection and try again.',
    icon: 'fa-wifi',
  },
  unreachable: {
    title: 'Service temporarily unavailable',
    description: 'We cannot reach the server. Please try again shortly.',
    retry: 'The server is still unavailable. Please try again shortly.',
    icon: 'fa-server',
  },
};

const ConnectivityNotice = ({ status }) => {
  const [checking, setChecking] = useState(false);
  const [retryMessage, setRetryMessage] = useState('');
  const message = MESSAGES[status];

  const retry = async () => {
    setChecking(true);
    setRetryMessage('');
    try {
      const result = await checkNow();
      if (result !== 'online') setRetryMessage(MESSAGES[result].retry);
    } catch (error) {
      console.error('Unable to check connectivity:', error);
      setRetryMessage('Could not check the connection. Please try again.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      className="fixed inset-x-0 top-0 z-[10000] px-3 py-3 sm:px-6"
    >
      <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-white px-4 py-3 text-slate-900 shadow-lg">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-700">
          <i className={`fa-solid ${message.icon}`} aria-hidden="true"></i>
        </div>
        <div role="status" aria-live="polite" className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{message.title}</p>
          <p className="text-sm text-slate-600">{retryMessage || message.description}</p>
        </div>
        <button
          type="button"
          onClick={retry}
          disabled={checking}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-wait disabled:opacity-60"
        >
          <i className={`fa-solid fa-rotate-right ${checking ? 'animate-spin' : ''}`} aria-hidden="true"></i>
          {checking ? 'Checking...' : 'Retry connection'}
        </button>
      </div>
    </div>
  );
};

const ConnectivityBanner = () => {
  const status = useConnectivity();
  if (status === 'online') return null;
  return <ConnectivityNotice key={status} status={status} />;
};

export default ConnectivityBanner;
