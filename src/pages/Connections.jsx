// Connections: configure reusable Destinations once (Telegram, Slack, Discord, PagerDuty,
// HTTPS Webhooks, S3/IPFS archival buckets, EVM L2 RPCs) and select them in any Studio Canvas Action node.
import { useState } from 'react';
import { I } from '../ui/icons.jsx';
import { Code, Panel } from '../ui/kit.jsx';
import { removeConnection, setTelegram, setUi, useStore } from '../lib/store.js';
import { short } from '../lib/format.js';
import { TG_BOT } from '../modals/Telegram.jsx';
import { ConnectionModal } from '../modals/ConnectionModal.jsx';

const DEST_CATALOG = [
  { kind: 'slack', title: 'Slack', sub: 'Sealed incoming webhook', color: '#4A154B', icon: 'message-square' },
  { kind: 'discord', title: 'Discord', sub: 'Sealed channel webhook', color: '#5865F2', icon: 'message-square' },
  { kind: 'pagerduty', title: 'PagerDuty', sub: 'Events API v2 routing key', color: '#06AC38', icon: 'bell' },
  { kind: 'ipfs', title: 'IPFS / S3 Archive', sub: 'Pre-expiry cold snapshots', color: '#7652c2', icon: 'archive' },
  { kind: 'evm', title: 'EVM L2 RPCs', sub: 'Base, Arbitrum, Optimism', color: '#3570c4', icon: 'layers' },
];

export function Connections() {
  const { telegram, connections, workflows } = useStore();
  const [addingKind, setAddingKind] = useState(null);

  const usageCount = id =>
    workflows.reduce((sum, w) => sum + Object.values(w.steps || {}).filter(s => s.destination === id).length, 0);

  return (
    <div className="page" style={{ maxWidth: 960 }}>
      <div className="ph">
        <div>
          <h1>Connections</h1>
          <p>Reusable sealed destinations. Configure once here, then select inside any Action node on Studio Canvas.</p>
        </div>
        <div className="acts">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setAddingKind('slack')}>
            <I n="plus" s={14} />
            Add connection
          </button>
        </div>
      </div>

      {/* Saved Connections */}
      {connections.length > 0 && (
        <Panel title="Configured destinations" body={false} style={{ marginBottom: 16 }}>
          <div className="rlist">
            {connections.map(c => (
              <div key={c.id} className="rrow" style={{ cursor: 'default' }}>
                <span className="sn-ico" style={{ background: 'var(--surface-2)', color: 'var(--text)' }}>
                  <I n={c.kind === 'telegram' ? 'send' : c.kind === 'evm' ? 'layers' : c.kind === 'ipfs' || c.kind === 's3' ? 'archive' : 'link'} s={13} />
                </span>
                <div style={{ minWidth: 0 }}>
                  <div className="t trunc">{c.name}</div>
                  <div className="s trunc mono" style={{ fontSize: 11.5 }}>
                    {c.kind} · {c.hint}{c.worker ? ` · sealed to ${short(c.worker)}` : ''}
                  </div>
                </div>
                <div className="hide-sm">
                  <span className="badge green">
                    <span className="dot" />
                    Healthy
                  </span>
                </div>
                <div className="hide-sm faint" style={{ fontSize: 12 }}>
                  Used by {usageCount(c.id)} workflow{usageCount(c.id) === 1 ? '' : 's'}
                </div>
                <div className="hide-sm" />
                <button
                  type="button"
                  className="ibtn ibtn-sm"
                  aria-label={`Remove ${c.name}`}
                  onClick={() => removeConnection(c.id)}
                >
                  <I n="trash-2" s={14} />
                </button>
              </div>
            ))}
          </div>
        </Panel>
      )}

      <div className="grid2" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)' }}>
        <div className="panel ccard">
          <div className="hd">
            <span className="logo-t" style={{ '--c': '#2AABEE' }}>
              <I n="send" s={17} />
            </span>
            <div className="grow">
              <div className="t">Telegram</div>
              <div className="faint" style={{ fontSize: 12 }}>via @{TG_BOT}</div>
            </div>
            {telegram ? (
              <span className="badge green"><span className="dot" />Connected</span>
            ) : (
              <span className="badge">Not linked</span>
            )}
          </div>
          <p>
            {telegram
              ? `Chat •••• ${telegram.hint} sealed to worker ${short(telegram.worker)}.`
              : 'Tap Start on the bot, paste the chat code, and seal it locally to a Telegram worker.'}
          </p>
          <div className="row" style={{ gap: 6 }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setUi({ modal: { type: 'telegram' } })}>
              {telegram ? 'Reconnect' : 'Connect Telegram'}
            </button>
            {telegram && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTelegram(null)}>
                Remove
              </button>
            )}
          </div>
        </div>

        <div className="panel ccard">
          <div className="hd">
            <span className="logo-t" style={{ '--c': 'var(--text)' }}>
              <I n="webhook" s={17} />
            </span>
            <div className="grow">
              <div className="t">HTTPS Webhooks</div>
              <div className="faint" style={{ fontSize: 12 }}>Svix v2 signed · replay protected</div>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAddingKind('webhook')}>
              Add
            </button>
          </div>
          <Code>{`import { verifyWebhook } from "arkiv-triggers"

const ok = await verifyWebhook(
  rawBody,
  req.headers,
  [WORKER],
)`}</Code>
        </div>

        {DEST_CATALOG.map(d => (
          <div key={d.kind} className="panel ccard">
            <div className="hd">
              <span className="logo-t" style={{ '--c': d.color }}>
                <I n={d.icon} s={17} />
              </span>
              <div className="grow">
                <div className="t">{d.title}</div>
                <div className="faint" style={{ fontSize: 12 }}>{d.sub}</div>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAddingKind(d.kind)}>
                Add
              </button>
            </div>
          </div>
        ))}
      </div>

      <Panel style={{ marginTop: 16 }}>
        <div className="row" style={{ gap: 10, alignItems: 'flex-start' }}>
          <I n="shield-check" s={16} style={{ color: 'var(--green)', marginTop: 2 }} />
          <p className="muted" style={{ margin: 0, fontSize: 13, lineHeight: 1.55 }}>
            <b style={{ color: 'var(--text)' }}>Zero plaintext secrets on Arkiv.</b> Credentials added here are sealed client-side with <span className="mono">sealed:v2:</span> (XChaCha20-Poly1305 with AAD context binding) or stored off-chain via <span className="mono">SecretRef</span>.
          </p>
        </div>
      </Panel>

      {addingKind && <ConnectionModal initialKind={addingKind} onClose={() => setAddingKind(null)} />}
    </div>
  );
}
