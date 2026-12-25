// OpenTrigger v2 Shell: clean 6-item sidebar (expanded on list pages, auto-collapsed 52px icon rail
// on Studio Canvas routes with zero double headers — matching stitch-canvas-v3.png).
import { formatEther } from 'viem';
import { I } from '../ui/icons.jsx';
import { Blob, Menu, MenuItem, copy, cx } from '../ui/kit.jsx';
import { disconnect, setUi, useStore } from '../lib/store.js';
import { go, href, useRoute } from '../lib/router.js';
import { DOCS, FAUCET, NETWORK_CHAIN_ID, NETWORK_NAME, addrUrl, short } from '../lib/format.js';

export const ROUTES = {
  overview: ['Overview', 'layout-dashboard'],
  workflows: ['Workflows', 'zap'],
  runs: ['Runs & DLQ', 'activity'],
  workers: ['Workers', 'clock'],
  connections: ['Connections', 'link'],
  settings: ['Settings', 'settings'],
};
const MOD = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl';

export const glm = b => (b == null ? '—' : Number(formatEther(b)).toLocaleString('en-US', { maximumFractionDigits: 3 }));

function SItem({ to, label, icon, ct, dot, on, collapsed }) {
  return (
    <a
      className={cx('sitem', on && 'on')}
      href={href(to)}
      aria-current={on ? 'page' : undefined}
      aria-label={collapsed ? label : undefined}
      title={collapsed ? label : undefined}
      data-tip={collapsed ? label : undefined}
      data-tip-pos="right"
      onClick={() => setUi({ mnav: false })}
    >
      <I n={icon} s={16} />
      {!collapsed && <span className="trunc">{label}</span>}
      {!collapsed && ct ? <span className={cx('ct', dot && 'dotc')}>{ct}</span> : null}
    </a>
  );
}

function Sidebar({ isCanvas }) {
  const route = useRoute();
  const { wallet, workflows, monitors, rules, workers, unseen, balance, ui } = useStore();
  const collapsed = isCanvas || ui.collapsed;
  const totalCount = workflows.length + monitors.length + rules.length;
  const online = workers.filter(w => w.online).length;
  const r = route.name;
  const wfActive = r === 'workflows' || r === 'studio' || r === 'studio-new';

  return (
    <nav className={cx('side', isCanvas && 'rail')} aria-label="Main">
      <div className="side-top">
        {collapsed ? (
          <a
            href={href('')}
            className="rail-logo"
            aria-label="OpenTrigger home"
            title="OpenTrigger"
          >
            <I n="zap" s={14} />
          </a>
        ) : (
          <div className="row" style={{ gap: 2 }}>
            <Menu
              width={240}
              trigger={p => (
                <button className="ws grow" {...p} aria-label="OpenTrigger menu">
                  <span className="rail-logo sm">
                    <I n="zap" s={12} />
                  </span>
                  <span className="ws-name trunc">OpenTrigger</span>
                  <span className="chev-d faint">
                    <I n="chevrons-up-down" s={13} />
                  </span>
                </button>
              )}
            >
              <div className="mh">OpenTrigger v2</div>
              <MenuItem icon="book-open" href={DOCS}>
                Documentation
              </MenuItem>
              <MenuItem icon="github" href="https://github.com/soumyacodes007/arkiv-triggers">
                Source on GitHub
              </MenuItem>
              <MenuItem icon="box" href="https://www.npmjs.com/package/arkiv-triggers">
                npm package
              </MenuItem>
              <div className="msep" />
              <MenuItem icon="globe" href="https://arkiv.network">
                About Arkiv
              </MenuItem>
            </Menu>
            <button
              className="ibtn ibtn-sm hide-m"
              onClick={() => setUi({ collapsed: true })}
              data-tip="Collapse sidebar"
              aria-label="Collapse sidebar"
            >
              <I n="panel-left" s={15} />
            </button>
          </div>
        )}
      </div>

      <div className="side-scroll">
        {!isCanvas && ui.collapsed && (
          <button
            className="sitem"
            onClick={() => setUi({ collapsed: false })}
            aria-label="Expand sidebar"
            title="Expand sidebar"
          >
            <I n="panel-left" s={16} />
          </button>
        )}
        <SItem to="" label="Overview" icon="layout-dashboard" on={r === 'overview'} collapsed={collapsed} />
        <SItem to="workflows" label="Workflows" icon="zap" on={wfActive} ct={wallet && totalCount ? totalCount : ''} collapsed={collapsed} />
        <SItem to="runs" label="Runs & DLQ" icon="activity" on={r === 'runs'} ct={unseen || ''} dot collapsed={collapsed} />
        <SItem to="workers" label="Workers" icon="clock" on={r === 'workers'} ct={online || ''} collapsed={collapsed} />
        <SItem to="connections" label="Connections" icon="link" on={r === 'connections'} collapsed={collapsed} />
      </div>

      <div className="side-bot">
        {!collapsed && (
          <a className="sitem" href={DOCS} target="_blank" rel="noreferrer">
            <I n="book-open" s={16} />
            <span>Docs</span>
            <span className="ct">
              <I n="arrow-up-right" s={12} />
            </span>
          </a>
        )}
        <SItem to="settings" label="Settings" icon="settings" on={r === 'settings'} collapsed={collapsed} />
        {collapsed ? (
          <button
            className="rail-wallet"
            onClick={() => (wallet ? go('settings/account') : setUi({ modal: { type: 'connect' } }))}
            aria-label={wallet ? `Wallet ${short(wallet.address)}` : 'Connect wallet'}
            title={wallet ? `${short(wallet.address)} · ${glm(balance)} GLM` : 'Connect wallet'}
          >
            0x
          </button>
        ) : wallet ? (
          <a className="sitem" href={href('settings/account')} style={{ height: 36 }}>
            <Blob a={wallet.address} size={20} />
            <span className="trunc mono" style={{ color: 'var(--text)', fontSize: 12 }}>
              {short(wallet.address)}
            </span>
            <span className="ct num">{glm(balance)} GLM</span>
          </a>
        ) : (
          <button className="sitem" onClick={() => setUi({ modal: { type: 'connect' } })} style={{ height: 36 }}>
            <I n="wallet" s={16} />
            <span>Connect wallet</span>
          </button>
        )}
      </div>
    </nav>
  );
}

function crumbs(route) {
  const n = route.name;
  if (n === 'settings') return [['Settings', 'settings']];
  return [[ROUTES[n]?.[0] || 'Not found']];
}

function LiveInd() {
  const { live, wallet } = useStore();
  if (!wallet) return null;
  const map = {
    live: ['Live', 'var(--green)', 'Receipts and rules arrive over a WebSocket as workers write them'],
    connecting: ['Connecting', 'var(--amber)', 'Opening the live feed'],
    reconnecting: ['Reconnecting', 'var(--amber)', 'The live feed dropped; reconnecting'],
    off: ['Offline', 'var(--text-4)', 'No live feed'],
  };
  const [t, c, tip] = map[live] || map.off;
  return (
    <span className={cx('pill-ind hide-m', live === 'live' && 'live')} style={{ '--c': c }} data-tip={tip}>
      <i />
      {t}
    </span>
  );
}

function Topbar() {
  const route = useRoute();
  const { wallet, balance } = useStore();
  const cs = crumbs(route);
  return (
    <header className="topbar">
      <button className="ibtn mnav-btn" onClick={() => setUi({ mnav: true })} aria-label="Open navigation">
        <I n="menu" s={17} />
      </button>
      <nav className="crumbs trunc" aria-label="Breadcrumb">
        {cs.flatMap(([label, to], i) => [
          i > 0 && (
            <span key={'s' + i} className="sep">
              /
            </span>
          ),
          to && i < cs.length - 1 ? (
            <button key={i} onClick={() => go(to)}>
              {label}
            </button>
          ) : (
            <button key={i} className="cur" aria-current="page">
              {label}
            </button>
          ),
        ])}
      </nav>
      <span className="sp" />
      <LiveInd />
      <span className="pill-ind hide-m" style={{ '--c': 'var(--green)' }} data-tip={`Arkiv ${NETWORK_NAME} testnet, chain ${NETWORK_CHAIN_ID}`}>
        <i />
        {NETWORK_NAME}
      </span>
      <button className="topsearch" onClick={() => setUi({ palette: true })} aria-label="Search and commands">
        <I n="search" s={14} />
        <span className="lbltxt">Search or jump to…</span>
        <span className="kbd">{MOD}K</span>
      </button>
      <button className="btn btn-primary btn-sm" onClick={() => go('workflows/new')}>
        <I n="plus" s={14} />
        <span className="hide-m">New workflow</span>
      </button>
      {wallet ? (
        <Menu
          width={250}
          align="right"
          trigger={p => (
            <button className="ibtn" {...p} aria-label="Account menu" style={{ width: 'auto', padding: '0 2px' }}>
              <Blob a={wallet.address} size={24} />
            </button>
          )}
        >
          <div className="mh" style={{ textTransform: 'none', letterSpacing: 0 }}>
            <div className="mono" style={{ fontSize: 12, color: 'var(--text)' }}>
              {short(wallet.address, 6)}
            </div>
            <div className="faint" style={{ fontWeight: 400, marginTop: 2 }}>
              {wallet.name} · {glm(balance)} GLM
            </div>
          </div>
          <MenuItem icon="copy" onClick={() => copy(wallet.address, 'Address copied')}>
            Copy address
          </MenuItem>
          <MenuItem icon="arrow-up-right" href={addrUrl(wallet.address)}>
            View in explorer
          </MenuItem>
          <MenuItem icon="sparkles" href={FAUCET}>
            Get test GLM
          </MenuItem>
          <MenuItem icon="settings" href={href('settings/account')}>
            Account settings
          </MenuItem>
          <div className="msep" />
          <MenuItem icon="log-out" onClick={disconnect}>
            Disconnect
          </MenuItem>
        </Menu>
      ) : (
        <button className="btn btn-secondary btn-sm hide-m" onClick={() => setUi({ modal: { type: 'connect' } })}>
          <I n="wallet" s={14} />
          Connect
        </button>
      )}
    </header>
  );
}

function BottomNav() {
  const r = useRoute().name;
  const b = (to, name, label, icon) => (
    <button className={r === name ? 'on' : ''} onClick={() => go(to)}>
      <I n={icon} s={19} />
      <span>{label}</span>
    </button>
  );
  return (
    <nav className="bottomnav" aria-label="Primary">
      {b('', 'overview', 'Overview', 'layout-dashboard')}
      {b('workflows', 'workflows', 'Workflows', 'zap')}
      {b('runs', 'runs', 'Runs', 'activity')}
      {b('connections', 'connections', 'Links', 'link')}
      <button onClick={() => setUi({ mnav: true })}>
        <I n="ellipsis" s={19} />
        <span>More</span>
      </button>
    </nav>
  );
}

export function Shell({ children }) {
  const route = useRoute();
  const ui = useStore(s => s.ui);
  const limited = useStore(s => s.limited);
  const isCanvas = route.name === 'studio' || route.name === 'studio-new';
  const collapsed = isCanvas || ui.collapsed;

  return (
    <div className={cx('shell', collapsed && 'collapsed', isCanvas && 'studio-mode', ui.mnav && 'mnav')}>
      <Sidebar isCanvas={isCanvas} />
      {ui.mnav && <div className="side-scrim" onClick={() => setUi({ mnav: false })} />}
      <main className="main" id="main">
        {!isCanvas && <Topbar />}
        {limited && !isCanvas && (
          <div className="offline-bar" role="status">
            <I n="wifi-off" s={15} />
            <span>
              <b>Arkiv is limiting reads from this browser.</b> Its free anonymous quota is used up for now, so some data may be a little behind. Retrying every 30 seconds.
            </span>
          </div>
        )}
        <div className={cx('content', isCanvas && 'content-studio')} id="main-content" tabIndex={-1}>
          {children}
        </div>
      </main>
      {!isCanvas && <BottomNav />}
    </div>
  );
}
