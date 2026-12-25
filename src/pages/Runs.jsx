// Runs & DLQ: global execution feed, verifiable receipts (onchain / signed), and 1-click DLQ replay.
import { useEffect, useRef, useState } from 'react';
import { I } from '../ui/icons.jsx';
import { Empty, Panel, Seg, StateIcon, cx, toast, useNow } from '../ui/kit.jsx';
import { resultText } from '../ui/rules.jsx';
import { replayReceipt, set, useStore } from '../lib/store.js';
import { go } from '../lib/router.js';
import { blockTime, short } from '../lib/format.js';

const dayOf = d => {
  if (!d) return 'Earlier';
  const t = new Date();
  const k = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const n = Math.round((k(t) - k(d)) / 864e5);
  return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : n < 7 ? 'This week' : 'Earlier';
};

export function Runs() {
  const { wallet, receipts, rules, workflows, clock, live, rulesLoaded, dlqReplays } = useStore();
  const [f, setF] = useState('all');
  const [paused, setPaused] = useState(null);
  const seen = useRef(new Set(receipts.map(r => r.key)));
  useNow(15000);
  useEffect(() => set({ unseen: 0 }), [receipts.length]);

  const src = paused || receipts;
  const failedItems = src.filter(r => r.status === 'failed');
  const list = src.filter(r => {
    if (f === 'all') return true;
    if (f === 'dlq') return r.status === 'failed';
    return r.status === f;
  });

  const nameOf = k => {
    const wf = workflows.find(w => w.key?.toLowerCase() === String(k).toLowerCase());
    if (wf) return wf.name || wf.slug;
    const rule = rules.find(x => x.key?.toLowerCase() === String(k).toLowerCase());
    return rule?.name || 'Workflow';
  };

  const groups = {};
  list.forEach(r => (groups[dayOf(blockTime(r.firedAt, clock))] ||= []).push(r));
  const fresh = r => !seen.current.has(r.key) && (seen.current.add(r.key), true);

  const handleBulkReplay = () => {
    failedItems.forEach(replayReceipt);
    toast(`Queued ${failedItems.length} failed delivery(s) for DLQ replay.`);
  };

  return (
    <div className="page" style={{ maxWidth: 960 }}>
      <div className="ph">
        <div>
          <h1>Runs &amp; DLQ</h1>
          <p>Global execution feed, verifiable receipts (on-chain &amp; signed), and 1-click replay for failed deliveries.</p>
        </div>
        <div className="acts">
          <span className={cx('pill-ind', live === 'live' && !paused && 'live')} style={{ '--c': paused ? 'var(--amber)' : live === 'live' ? 'var(--green)' : 'var(--text-4)' }}>
            <i />
            {paused ? 'Paused' : live === 'live' ? 'Live' : wallet ? 'Connecting' : 'Idle'}
          </span>
          {failedItems.length > 0 && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleBulkReplay}>
              <I n="rotate-ccw" s={13} />
              Replay all failed ({failedItems.length})
            </button>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPaused(p => (p ? null : receipts))}>
            <I n={paused ? 'play' : 'pause'} s={13} />
            {paused ? 'Resume' : 'Pause'}
          </button>
        </div>
      </div>

      <div className="row" style={{ marginBottom: 12 }}>
        <Seg
          value={f}
          onChange={setF}
          label="Filter runs"
          options={[
            ['all', 'All', src.length],
            ['ok', 'Delivered', src.filter(r => r.status === 'ok').length],
            ['failed', 'Failed', failedItems.length || ''],
            ['skipped', 'Skipped', src.filter(r => r.status === 'skipped').length || ''],
            ['dlq', 'DLQ', failedItems.length || ''],
          ]}
        />
      </div>

      {list.length ? (
        Object.entries(groups).map(([day, rows]) => (
          <div key={day} style={{ marginBottom: 14 }}>
            <div className="day-h" style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-2)', margin: '0 0 6px 2px' }}>
              {day}
            </div>
            <Panel body={false}>
              {rows.map(r => {
                const d = blockTime(r.firedAt, clock);
                const replayed = !!dlqReplays[r.key];
                return (
                  <div key={r.key} className={cx('arow', fresh(r) && rulesLoaded && 'new')} onClick={() => go('workflows/' + r.rule)}>
                    <time>{d ? d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }) : '—'}</time>
                    <StateIcon state={r.status === 'ok' ? 'fired' : r.status === 'failed' ? 'failed' : 'skipped'} />
                    <span className="trunc">
                      <b style={{ fontWeight: 500 }}>{nameOf(r.rule)}</b> <span className="res">· {resultText(r)}</span>
                    </span>
                    <span className="hide-sm mono faint" style={{ fontSize: 11.5 }}>
                      {r.firedAt >= r.deadline ? `+${r.firedAt - r.deadline} blk` : ''}
                    </span>
                    {r.status === 'failed' ? (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ height: 24, fontSize: 11.5 }}
                        onClick={e => {
                          e.stopPropagation();
                          replayReceipt(r);
                          toast('Queued for DLQ replay.');
                        }}
                      >
                        {replayed ? 'Queued' : 'Replay'}
                      </button>
                    ) : (
                      <span className="hide-sm mono faint" style={{ fontSize: 11.5, textAlign: 'right' }}>
                        {short(r.worker)}
                      </span>
                    )}
                  </div>
                );
              })}
            </Panel>
          </div>
        ))
      ) : (
        <Panel>
          <Empty
            icon="activity"
            title={wallet ? (f === 'all' ? 'No runs yet' : 'Nothing here') : 'Connect a wallet to view live receipts'}
            text={wallet ? 'Receipts signed by workers on Arkiv Rabdi stream in here live. Failed deliveries appear in DLQ for 1-click replay.' : 'You can still run dry-run simulations inside Studio Canvas before connecting a wallet.'}
          />
        </Panel>
      )}
    </div>
  );
}
