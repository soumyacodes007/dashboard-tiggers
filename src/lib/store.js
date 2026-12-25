// Unified OpenTrigger v2 store. Everything comes from Arkiv Rabdi: snapshot on load, WebSocket feed
// for receipts/rules, and local browser storage for drafts, preferences, and reusable sealed connections.
import { useSyncExternalStore } from 'react';
import { createPublicClient } from '@arkiv-network/sdk';
import { rabdi } from '@arkiv-network/sdk/chains';
import { fallback, http } from 'viem';
import { NETWORKS, createTriggers, sealForWorker, sealForWorkerV2 } from 'arkiv-triggers';
import { forgetWallet, restoreWallet } from './wallet.js';
import { sameAddr } from './format.js';

export const APP = 'triggers-dashboard';
const PREFS_KEY = 'trg.prefs';
const TG_KEY = 'trg.telegram';
const CONN_KEY = 'trg.connections';
const DRAFTS_KEY = 'trg.drafts';
const STUDIO_DRAFTS_KEY = 'trg.studio-drafts';
const DLQ_KEY = 'trg.dlq-replays';

const read = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem(k) || 'null') ?? d;
  } catch {
    return d;
  }
};
const write = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* storage blocked: keep it in memory */
  }
};

const initialTg = read(TG_KEY, null);
const initialConns = read(CONN_KEY, null);
const seedConnections = () => {
  if (Array.isArray(initialConns)) return initialConns;
  if (initialTg) {
    return [
      {
        id: 'conn-tg-default',
        kind: 'telegram',
        name: 'Telegram (Default)',
        hint: `•••• ${initialTg.hint}`,
        worker: initialTg.worker,
        sealed: initialTg.sealed,
        createdAt: initialTg.at || Date.now(),
        healthy: true,
      },
    ];
  }
  return [];
};

let state = {
  wallet: null,
  restoring: true,
  balance: null,
  clock: null,
  workflows: [],
  monitors: [],
  rules: [],
  rulesLoaded: false,
  receipts: [],
  workers: [],
  workersLoaded: false,
  live: 'off',
  error: null,
  limited: false,
  rulesError: null,
  prefs: { theme: 'light', accent: 'indigo', defaultWorker: 'any', ...read(PREFS_KEY, {}) },
  telegram: initialTg,
  connections: seedConnections(),
  drafts: read(DRAFTS_KEY, []),
  studioDrafts: read(STUDIO_DRAFTS_KEY, []),
  dlqReplays: read(DLQ_KEY, {}),
  unseen: 0,
  ui: { palette: false, modal: null, collapsed: false, mnav: false },
};
const subs = new Set();
export const getState = () => state;
export function set(patch) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
  subs.forEach(f => f());
}
export const setUi = patch => set(s => ({ ui: { ...s.ui, ...patch } }));
export function useStore(sel = s => s) {
  return useSyncExternalStore(
    f => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => sel(state),
  );
}

const RABDI_RPC = NETWORKS.rabdi.rpcUrls[0].url;
const RABDI_CHAIN = rabdi({ accessKey: '' });
const rpcEnv = import.meta.env.VITE_ARKIV_RPC_URL;
export const RPC_URL = rpcEnv ? (rpcEnv.startsWith('/') ? location.origin + rpcEnv : rpcEnv) : RABDI_RPC;
const RELAY = import.meta.env.PROD && import.meta.env.VITE_ARKIV_RELAY !== 'off' ? location.origin + '/api/rpc' : null;
const direct = http(RPC_URL, { retryCount: 0, timeout: 20_000 });
const publicClient = createPublicClient({
  chain: RABDI_CHAIN,
  transport: RELAY ? fallback([direct, http(RELAY, { retryCount: 0, timeout: 25_000 })], { retryCount: 0 }) : direct,
});
const reader = createTriggers({ app: APP, network: 'rabdi', publicClient });
let writer = null;
const isLimit = e => /429|ANON_COST_LIMITED|QUOTA_EXCEEDED|rate-limit/i.test(`${e?.status} ${e?.details} ${e?.message}`);
const ok = () => state.limited && set({ limited: false });
const failed = e => set({ error: e, limited: isLimit(e) || state.limited });
export const triggers = () => writer || reader;

export function setPrefs(p) {
  set(s => ({ prefs: { ...s.prefs, ...p } }));
  write(PREFS_KEY, state.prefs);
}
export function setTelegram(t) {
  set(s => {
    const rest = s.connections.filter(c => c.kind !== 'telegram');
    const connections = t
      ? [
          {
            id: 'conn-tg-default',
            kind: 'telegram',
            name: 'Telegram',
            hint: `•••• ${t.hint}`,
            worker: t.worker,
            sealed: t.sealed,
            createdAt: t.at || Date.now(),
            healthy: true,
          },
          ...rest,
        ]
      : rest;
    write(CONN_KEY, connections);
    return { telegram: t, connections };
  });
  write(TG_KEY, t);
}
export function saveConnection(conn) {
  let sealed = conn.sealed;
  if (conn.secret && conn.workerSealKey && conn.worker) {
    try {
      const creator = state.wallet?.address || conn.worker;
      sealed = sealForWorkerV2(conn.secret, conn.workerSealKey, {
        creator,
        worker: conn.worker,
        field: conn.kind === 'telegram' ? 'chat' : 'url',
        app: APP,
      });
    } catch {
      sealed = sealForWorker(conn.secret, conn.workerSealKey);
    }
  }
  const entry = {
    id: conn.id || `conn-${conn.kind}-${Date.now()}`,
    kind: conn.kind,
    name: conn.name.trim() || conn.kind,
    hint: conn.hint || (conn.secret ? `•••• ${conn.secret.slice(-4)}` : conn.endpoint || 'configured'),
    endpoint: conn.endpoint || '',
    worker: conn.worker || '',
    sealed: sealed || undefined,
    meta: conn.meta || {},
    createdAt: conn.createdAt || Date.now(),
    healthy: true,
  };
  const connections = [entry, ...state.connections.filter(c => c.id !== entry.id)];
  set({ connections });
  write(CONN_KEY, connections);
  return entry;
}
export function removeConnection(id) {
  const target = state.connections.find(c => c.id === id);
  const connections = state.connections.filter(c => c.id !== id);
  set({ connections, ...(target?.kind === 'telegram' && id === 'conn-tg-default' ? { telegram: null } : {}) });
  write(CONN_KEY, connections);
  if (target?.kind === 'telegram' && id === 'conn-tg-default') write(TG_KEY, null);
}
export function saveDraft(d) {
  const drafts = [d, ...state.drafts.filter(x => x.id !== d.id)].slice(0, 20);
  set({ drafts });
  write(DRAFTS_KEY, drafts);
}
export function dropDraft(id) {
  const drafts = state.drafts.filter(x => x.id !== id);
  set({ drafts });
  write(DRAFTS_KEY, drafts);
}
export function saveStudioDraft(wf) {
  const id = wf.id || wf.slug || `wf-${Date.now()}`;
  const entry = { ...wf, id, updatedAt: Date.now() };
  const studioDrafts = [entry, ...state.studioDrafts.filter(x => x.id !== id)].slice(0, 30);
  set({ studioDrafts });
  write(STUDIO_DRAFTS_KEY, studioDrafts);
  return entry;
}
export function dropStudioDraft(id) {
  const studioDrafts = state.studioDrafts.filter(x => x.id !== id);
  set({ studioDrafts });
  write(STUDIO_DRAFTS_KEY, studioDrafts);
}
export async function replayReceipt(receipt) {
  const apiUrl = state.prefs.cloudApiUrl || import.meta.env.VITE_CLOUD_API_URL;
  const apiKey = state.prefs.cloudApiKey;
  let status = 'queued';
  if (apiUrl && apiKey) {
    try {
      const ts = Number(receipt.firedAtMs || Date.now());
      const since = new Date(ts - 60_000).toISOString();
      const until = new Date(ts + 60_000).toISOString();
      const res = await fetch(`${apiUrl.replace(/\/$/, '')}/v1/dlq/replay`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ since, until, workflowKey: receipt.rule }),
      });
      status = res.ok ? 'sent' : 'failed';
    } catch {
      status = 'failed';
    }
  }
  const next = {
    ...state.dlqReplays,
    [receipt.key]: { at: Date.now(), status, rule: receipt.rule },
  };
  set({ dlqReplays: next });
  write(DLQ_KEY, next);
  return next[receipt.key];
}
export async function fetchGasTankBalance(tenantId) {
  const apiUrl = state.prefs.cloudApiUrl || import.meta.env.VITE_CLOUD_API_URL;
  const apiKey = state.prefs.cloudApiKey;
  if (!apiUrl || !apiKey || !tenantId) return null;
  const res = await fetch(`${apiUrl.replace(/\/$/, '')}/v1/gas-tank/${encodeURIComponent(tenantId)}`, {
    headers: { authorization: `Bearer ${apiKey}` },
  });
  if (!res.ok) return null;
  const json = await res.json();
  return json.balance || null;
}

// ---- public data: clock and workers -------------------------------------------------------------

export async function loadClock() {
  try {
    const c = await reader.clock();
    set({ clock: { block: c.block, timeMs: c.timeMs, blockMs: (c.blockSeconds || 2) * 1000 } });
    ok();
  } catch (e) {
    failed(e);
  }
}
export async function loadWorkers() {
  try {
    set({ workers: await reader.listWorkers(), workersLoaded: true });
    ok();
  } catch (e) {
    failed(e);
  }
}

// ---- my data: workflows, monitors, legacy rules, receipts ---------------------------------------

export async function loadMine() {
  const me = state.wallet?.address;
  if (!me) return;
  try {
    const [rules, receipts, workflows, monitors] = await Promise.all([
      reader.listRules({ creator: me }).catch(() => []),
      reader.listReceipts({ creator: me }).catch(() => []),
      reader.listWorkflows ? reader.listWorkflows({ creator: me }).catch(() => []) : Promise.resolve([]),
      reader.listMonitors ? reader.listMonitors({ creator: me }).catch(() => []) : Promise.resolve([]),
    ]);
    if (!sameAddr(state.wallet?.address, me)) return;
    set({ rules, receipts, workflows, monitors, rulesLoaded: true, rulesError: null });
    ok();
  } catch (e) {
    failed(e);
    set({ rulesError: isLimit(e) ? 'Arkiv is limiting reads from this browser right now.' : 'Arkiv did not answer.' });
  }
}
export async function loadBalance() {
  const me = state.wallet?.address;
  if (!me) return;
  try {
    set({ balance: await reader.reader.getBalance({ address: me }) });
  } catch {
    /* balance is a nicety */
  }
}

let stopWatch = null;
const receiptListeners = new Set();
export const onLiveReceipt = f => (receiptListeners.add(f), () => receiptListeners.delete(f));

function startWatch() {
  stopWatch?.();
  const me = state.wallet?.address;
  if (!me) return;
  set({ live: 'connecting' });
  stopWatch = reader.watch({
    creator: me,
    minIntervalMs: 8000,
    onStatus: s => set({ live: s }),
    onRule: r => {
      if (state.rules.some(x => sameAddr(x.key, r.key))) return;
      void loadMine();
    },
    onReceipt: r => {
      if (state.receipts.some(x => x.key === r.key)) return;
      set(s => ({
        receipts: [r, ...s.receipts],
        rules: s.rules.map(x =>
          sameAddr(x.key, r.rule) ? { ...x, receipts: [r, ...x.receipts], status: r.status === 'failed' && x.status !== 'fired' ? 'failed' : 'fired' } : x,
        ),
        unseen: s.unseen + 1,
      }));
      receiptListeners.forEach(f => f(r));
      void loadBalance();
    },
    onError: () => {},
  });
}

// ---- wallet -------------------------------------------------------------------------------------

export function adoptWallet(w) {
  writer = createTriggers({ wallet: w.client, app: APP, network: 'rabdi', publicClient });
  set({ wallet: w, rules: [], workflows: [], monitors: [], receipts: [], rulesLoaded: false, rulesError: null, balance: null, unseen: 0, error: null });
  void loadMine();
  void loadBalance();
  startWatch();
  w.provider?.on?.('accountsChanged', a => {
    if (!a?.length) disconnect();
    else if (!sameAddr(a[0], state.wallet?.address)) location.reload();
  });
}
export function disconnect() {
  stopWatch?.();
  stopWatch = null;
  writer = null;
  forgetWallet();
  set({ wallet: null, rules: [], workflows: [], monitors: [], receipts: [], rulesLoaded: false, balance: null, live: 'off' });
}

// ---- writes -------------------------------------------------------------------------------------

export async function publishRules(inputs) {
  const t = triggers();
  const res = inputs.length === 1 ? await t.createRule(inputs[0]) : await t.createRules(inputs);
  const keys = res.keys || [res.key];
  await loadMine();
  void loadBalance();
  return { keys, txHash: res.txHash, warnings: res.warnings };
}
export async function publishWorkflow(def) {
  const t = triggers();
  const res = await t.createWorkflow(def);
  await loadMine();
  void loadBalance();
  return res;
}
export async function publishMonitor(def) {
  const t = triggers();
  const res = await t.createMonitor(def);
  await loadMine();
  void loadBalance();
  return res;
}
export async function toggleWorkflowPaused(key, paused) {
  const res = await triggers().pauseWorkflow(key, paused);
  await loadMine();
  return res;
}
export async function deleteRule(key) {
  const res = await triggers().deleteRule(key);
  set(s => ({ rules: s.rules.filter(r => !sameAddr(r.key, key)) }));
  void loadBalance();
  return res;
}

// ---- boot ---------------------------------------------------------------------------------------

let booted = false;
export function boot() {
  if (booted) return;
  booted = true;
  void loadClock();
  void loadWorkers();
  setInterval(loadClock, 30_000);
  setInterval(loadWorkers, 30_000);
  setInterval(() => state.wallet && loadBalance(), 60_000);
  setInterval(() => state.wallet && (!state.rulesLoaded || state.rulesError) && loadMine(), 30_000);
  restoreWallet()
    .then(w => w && adoptWallet(w))
    .catch(() => {})
    .finally(() => set({ restoring: false }));
}
