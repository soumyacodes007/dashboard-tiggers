import { Suspense, lazy, useEffect } from 'react';
import { Shell } from './shell/Shell.jsx';
import { Palette } from './shell/Palette.jsx';
import { ToastHost, Empty, toast } from './ui/kit.jsx';
import { boot, onLiveReceipt, getState, setUi, useStore } from './lib/store.js';
import { go, href, useRoute } from './lib/router.js';
import { resultText } from './ui/rules.jsx';
import { Overview } from './pages/Overview.jsx';
import { Workflows } from './pages/Workflows.jsx';
import { Runs } from './pages/Runs.jsx';
import { Workers } from './pages/Workers.jsx';
import { Connections } from './pages/Connections.jsx';
import { Settings } from './pages/Settings.jsx';
import { ConnectModal } from './modals/Connect.jsx';
import { TelegramModal } from './modals/Telegram.jsx';
import { DeleteModal } from './modals/Delete.jsx';

const StudioCanvas = lazy(() =>
  import('./studio/StudioCanvas.jsx').then(m => ({ default: m.StudioCanvas })),
);

function StudioFallback() {
  return (
    <div style={{ display: 'grid', placeItems: 'center', height: '100%', color: 'var(--text-3)', fontSize: 13 }}>
      Loading Studio Canvas…
    </div>
  );
}

function useTheme() {
  const prefs = useStore(s => s.prefs);
  useEffect(() => {
    const r = document.documentElement;
    if (prefs.theme === 'system') r.removeAttribute('data-theme');
    else r.setAttribute('data-theme', prefs.theme);
    if (prefs.accent === 'indigo') r.removeAttribute('data-accent');
    else r.setAttribute('data-accent', prefs.accent);
  }, [prefs.theme, prefs.accent]);
}

function Page() {
  const route = useRoute();
  switch (route.name) {
    case 'overview':
      return <Overview />;
    case 'workflows':
      return <Workflows />;
    case 'studio-new':
      return (
        <Suspense fallback={<StudioFallback />}>
          <StudioCanvas key={`new-${route.seq}`} workflowKey={null} />
        </Suspense>
      );
    case 'studio':
      return (
        <Suspense fallback={<StudioFallback />}>
          <StudioCanvas key={route.params.key} workflowKey={route.params.key} />
        </Suspense>
      );
    case 'runs':
      return <Runs />;
    case 'workers':
      return <Workers />;
    case 'connections':
      return <Connections />;
    case 'settings':
      return <Settings sec={route.params.sec} />;
    default:
      return (
        <div className="page">
          <div className="panel" style={{ maxWidth: 520, margin: '40px auto' }}>
            <Empty icon="search" title="Page not found" text="The page was moved, or never existed.">
              <a className="btn btn-secondary btn-sm" href={href('')}>
                Go to Overview
              </a>
            </Empty>
          </div>
        </div>
      );
  }
}

export function App() {
  const { ui } = useStore();
  useTheme();
  useEffect(() => {
    boot();
    const off = onLiveReceipt(r => {
      const rule = getState().rules.find(x => x.key.toLowerCase() === r.rule.toLowerCase());
      toast(`${rule?.name || 'A workflow'} fired · ${resultText(r)}`, {
        kind: r.status === 'failed' ? 'err' : 'ok',
        action: 'View',
        onAction: () => go('workflows/' + r.rule),
      });
    });
    const key = e => {
      const typing = e.target.closest?.('input,textarea,select,[contenteditable]');
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setUi({ palette: !getState().ui.palette });
      } else if (!typing && !e.metaKey && !e.ctrlKey && e.key.toLowerCase() === 'n' && !getState().ui.modal) {
        go('workflows/new');
      }
    };
    addEventListener('keydown', key);
    return () => {
      off();
      removeEventListener('keydown', key);
    };
  }, []);
  return (
    <>
      <Shell>
        <Page />
      </Shell>
      {ui.palette && <Palette />}
      {ui.modal?.type === 'connect' && <ConnectModal />}
      {ui.modal?.type === 'telegram' && <TelegramModal />}
      {ui.modal?.type === 'delete' && <DeleteModal rule={ui.modal.rule} />}
      <ToastHost />
    </>
  );
}
