// Contextual 320px Right Inspector Drawer (opens on node click only, matching stitch-canvas-v3.png).
// Follows Modern Web Guidance accessible tablist pattern (role="tablist", arrow keys, aria-selected underline).
import { useState } from 'react';
import { I } from '../ui/icons.jsx';
import { cx } from '../ui/kit.jsx';
import { go } from '../lib/router.js';
import { useStore } from '../lib/store.js';
import { CATEGORY_STYLE, TRIGGER_NODE_ID, blocksToShortTime, stepMeta, triggerMeta } from './layout.js';

const TABS = [
  ['configure', 'Configure'],
  ['guardrails', 'Guardrails'],
  ['shadow', 'Shadow'],
];

const VAR_CHIPS = ['{entity}', '{owner}', '{block}'];

export function Inspector({
  workflow,
  nodeId,
  onClose,
  onUpdateWorkflow,
  onDeleteStep,
  onTestStep,
  testResult,
}) {
  const { connections } = useStore();
  const [tab, setTab] = useState('configure');

  const isTrigger = nodeId === TRIGGER_NODE_ID;
  const step = isTrigger ? null : workflow.steps?.[nodeId];
  if (!isTrigger && !step) return null;

  const meta = isTrigger ? triggerMeta(workflow.trigger) : stepMeta(step);
  const st = CATEGORY_STYLE[meta.category] || CATEGORY_STYLE.flow;

  const patchTrigger = patch => {
    onUpdateWorkflow(w => ({ ...w, trigger: { ...w.trigger, ...patch } }));
  };
  const patchStep = patch => {
    onUpdateWorkflow(w => ({
      ...w,
      steps: { ...w.steps, [nodeId]: { ...w.steps[nodeId], ...patch } },
    }));
  };
  const patchParams = patch => {
    onUpdateWorkflow(w => ({
      ...w,
      steps: {
        ...w.steps,
        [nodeId]: {
          ...w.steps[nodeId],
          params: { ...(w.steps[nodeId]?.params || {}), ...patch },
        },
      },
    }));
  };
  const patchGuardrails = patch => {
    onUpdateWorkflow(w => ({
      ...w,
      guardrails: { ...(w.guardrails || {}), ...patch },
    }));
  };

  const onTabKeyDown = (e, idx) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setTab(TABS[(idx + 1) % TABS.length][0]);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setTab(TABS[(idx - 1 + TABS.length) % TABS.length][0]);
    }
  };

  const switchWaitKind = nextKind => {
    if (nextKind === 'wait.entity') {
      patchStep({
        kind: 'wait.entity',
        where: step.where || { path: 'entity.status', op: 'eq', value: 'paid' },
        timeoutBlocks: step.timeoutBlocks || 900,
        onMatch: step.onMatch || step.onApprove || '',
      });
    } else if (nextKind === 'wait.quorum') {
      patchStep({
        kind: 'wait.quorum',
        targets: step.targets || [],
        required: step.required || 2,
        timeoutBlocks: step.timeoutBlocks || 900,
        onMatch: step.onMatch || step.onApprove || '',
      });
    } else {
      patchStep({
        kind: 'wait.approval',
        approvers: step.approvers || [],
        required: step.required || 1,
        timeoutBlocks: step.timeoutBlocks || 900,
        onApprove: step.onApprove || step.onMatch || '',
      });
    }
  };

  const matchExprText = (() => {
    const w = step?.where;
    if (!w) return 'entity.status == "paid"';
    const opMap = { eq: '==', neq: '!=', gt: '>', gte: '>=', lt: '<', lte: '<=' };
    const v = typeof w.value === 'string' ? `"${w.value}"` : String(w.value ?? '');
    return `${w.path || 'entity.status'} ${opMap[w.op] || '=='} ${v}`;
  })();

  const applyExprText = raw => {
    const m = raw.trim().match(/^([a-zA-Z0-9_.-]+)\s*(==|!=|>=|<=|>|<)\s*(.+)$/);
    if (!m) return;
    const opRev = { '==': 'eq', '!=': 'neq', '>': 'gt', '>=': 'gte', '<': 'lt', '<=': 'lte' };
    let val = m[3].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    } else if (val === 'true') val = true;
    else if (val === 'false') val = false;
    else if (!Number.isNaN(Number(val))) val = Number(val);
    const expr = { path: m[1], op: opRev[m[2]], value: val };
    if (step.kind === 'condition') patchStep({ expr });
    else patchStep({ where: expr });
  };

  const matchingConns = connections.filter(c => {
    if (!step || step.kind !== 'action') return false;
    if (step.action === 'notify.telegram') return c.kind === 'telegram';
    if (step.action === 'notify.slack') return c.kind === 'slack';
    if (step.action === 'notify.discord') return c.kind === 'discord';
    if (step.action === 'notify.pagerduty') return c.kind === 'pagerduty';
    if (step.action === 'webhook.http') return c.kind === 'webhook';
    if (step.action === 'archive.cold') return c.kind === 'ipfs' || c.kind === 's3';
    return false;
  });

  const isConnAction =
    step?.kind === 'action' &&
    ['notify.telegram', 'notify.slack', 'notify.discord', 'notify.pagerduty', 'webhook.http', 'archive.cold'].includes(step.action);

  return (
    <aside className="studio-inspector" aria-label="Step inspector">
      <div className="insp-head">
        <span className="sn-ico" style={{ color: st.color, background: st.bg }}>
          <I n={meta.icon} s={13} />
        </span>
        <span className="insp-title trunc">{meta.title}</span>
        <button type="button" className="ibtn ibtn-sm" onClick={onClose} aria-label="Close inspector">
          <I n="x" s={14} />
        </button>
      </div>

      <div className="insp-tabs" role="tablist" aria-label="Inspector sections">
        {TABS.map(([id, label], idx) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`insp-tab-${id}`}
            aria-selected={tab === id}
            tabIndex={tab === id ? 0 : -1}
            className="insp-tab"
            onClick={() => setTab(id)}
            onKeyDown={e => onTabKeyDown(e, idx)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="insp-body" role="tabpanel" aria-labelledby={`insp-tab-${tab}`}>
        {tab === 'configure' && isTrigger && (
          <>
            <div className="insp-field">
              <label className="insp-label" htmlFor="trig-kind">Trigger type</label>
              <select
                id="trig-kind"
                className="input"
                value={workflow.trigger.kind}
                onChange={e => patchTrigger({ kind: e.target.value })}
              >
                <option value="collection.expiring">Collection expiring</option>
                <option value="entity.expiring">Entity expiring</option>
                <option value="schedule.block">At block height</option>
                <option value="monitor.anomaly">Anomaly monitor</option>
                <option value="monitor.heartbeat">Heartbeat watchdog</option>
                <option value="monitor.wallet">Wallet balance</option>
                <option value="evm.event">EVM L2 event</option>
              </select>
            </div>

            {workflow.trigger.kind === 'collection.expiring' && (
              <>
                <div className="insp-field">
                  <label className="insp-label" htmlFor="trig-where">Filter expression</label>
                  <input
                    id="trig-where"
                    className="input mono"
                    value={workflow.trigger.where || ''}
                    onChange={e => patchTrigger({ where: e.target.value })}
                    placeholder='app = "escrow"'
                  />
                </div>
                <div className="insp-field">
                  <label className="insp-label" htmlFor="trig-lead">Lead time (Arkiv blocks)</label>
                  <div className="insp-input-unit">
                    <input
                      id="trig-lead"
                      className="input mono"
                      type="number"
                      min="1"
                      value={workflow.trigger.leadBlocks ?? 1800}
                      onChange={e => patchTrigger({ leadBlocks: Math.max(1, Number(e.target.value || 1)) })}
                    />
                    <span className="insp-unit">{blocksToShortTime(workflow.trigger.leadBlocks ?? 1800)}</span>
                  </div>
                </div>
              </>
            )}

            {workflow.trigger.kind === 'entity.expiring' && (
              <div className="insp-field">
                <label className="insp-label" htmlFor="trig-target">Target entity key</label>
                <input
                  id="trig-target"
                  className="input mono"
                  value={workflow.trigger.target || ''}
                  onChange={e => patchTrigger({ target: e.target.value })}
                  placeholder="0x…"
                />
              </div>
            )}

            {workflow.trigger.kind === 'schedule.block' && (
              <div className="insp-field">
                <label className="insp-label" htmlFor="trig-fireat">Fire at block</label>
                <input
                  id="trig-fireat"
                  className="input mono"
                  value={workflow.trigger.fireAt || ''}
                  onChange={e => patchTrigger({ fireAt: e.target.value })}
                />
              </div>
            )}

            {workflow.trigger.kind === 'monitor.anomaly' && (
              <>
                <div className="insp-field">
                  <label className="insp-label" htmlFor="trig-evt">Event name</label>
                  <input
                    id="trig-evt"
                    className="input mono"
                    value={workflow.trigger.event || 'EntityDeleted'}
                    onChange={e => patchTrigger({ event: e.target.value })}
                  />
                </div>
                <div className="insp-field">
                  <label className="insp-label" htmlFor="trig-thr">Threshold count</label>
                  <input
                    id="trig-thr"
                    className="input mono"
                    type="number"
                    min="1"
                    value={workflow.trigger.threshold || 25}
                    onChange={e => patchTrigger({ threshold: Math.max(1, Number(e.target.value || 1)) })}
                  />
                </div>
              </>
            )}
          </>
        )}

        {tab === 'configure' && !isTrigger && (
          <>
            <div className="insp-field">
              <label className="insp-label" htmlFor="step-name">Step title</label>
              <input
                id="step-name"
                className="input"
                value={step.name || ''}
                onChange={e => patchStep({ name: e.target.value })}
                placeholder={meta.title}
              />
            </div>

            {['wait.entity', 'wait.quorum', 'wait.approval'].includes(step.kind) && (
              <>
                <div className="insp-field">
                  <span className="insp-label">Wait mode</span>
                  <div className="insp-seg" role="group" aria-label="Wait mode">
                    {[
                      ['wait.entity', 'Entity match'],
                      ['wait.quorum', 'Quorum'],
                      ['wait.approval', 'Approval'],
                    ].map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        className={cx('insp-seg-btn', step.kind === k && 'on')}
                        onClick={() => switchWaitKind(k)}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                {step.kind === 'wait.entity' && (
                  <div className="insp-field">
                    <label className="insp-label" htmlFor="wait-cond">Match condition</label>
                    <input
                      id="wait-cond"
                      className="input mono"
                      defaultValue={matchExprText}
                      key={`${nodeId}-expr`}
                      onBlur={e => applyExprText(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && applyExprText(e.currentTarget.value)}
                    />
                    <div className="insp-chips">
                      <span className="insp-chip-lbl">Insert:</span>
                      {VAR_CHIPS.map(ch => (
                        <button
                          key={ch}
                          type="button"
                          className="insp-chip"
                          onClick={() => {
                            const el = document.getElementById('wait-cond');
                            if (el) {
                              el.value = `${el.value} ${ch}`.trim();
                              el.focus();
                            }
                          }}
                        >
                          {ch}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {step.kind !== 'wait.entity' && (
                  <div className="insp-field">
                    <label className="insp-label" htmlFor="wait-req">Required confirmations</label>
                    <input
                      id="wait-req"
                      className="input mono"
                      type="number"
                      min="1"
                      value={step.required || 2}
                      onChange={e => patchStep({ required: Math.max(1, Number(e.target.value || 1)) })}
                    />
                  </div>
                )}

                <div className="insp-field">
                  <label className="insp-label" htmlFor="wait-ttl">Timeout (Arkiv TTL)</label>
                  <div className="insp-input-unit">
                    <input
                      id="wait-ttl"
                      className="input mono"
                      value={blocksToShortTime(step.timeoutBlocks || 900)}
                      onChange={e => {
                        const v = e.target.value.trim().toLowerCase();
                        const num = parseFloat(v);
                        if (Number.isNaN(num)) return;
                        const mult = v.endsWith('h') ? 1800 : v.endsWith('d') ? 43200 : v.endsWith('s') ? 0.5 : 30;
                        patchStep({ timeoutBlocks: Math.max(30, Math.round(num * mult)) });
                      }}
                    />
                    <span className="insp-unit">{Number(step.timeoutBlocks || 900).toLocaleString()} blocks</span>
                  </div>
                  <p className="insp-hint">Backed by Arkiv TTL. Resumes on match or routes to timed out.</p>
                </div>
              </>
            )}

            {step.kind === 'condition' && (
              <div className="insp-field">
                <label className="insp-label" htmlFor="cond-expr">Condition expression</label>
                <input
                  id="cond-expr"
                  className="input mono"
                  defaultValue={matchExprText}
                  onBlur={e => applyExprText(e.target.value)}
                />
                <p className="insp-hint">Evaluated via safe non-eval AST engine.</p>
              </div>
            )}

            {step.kind === 'action' && isConnAction && (
              <div className="insp-field">
                <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                  <label className="insp-label" htmlFor="step-conn" style={{ margin: 0 }}>Connection</label>
                  <button
                    type="button"
                    className="insp-link-btn"
                    onClick={() => go('connections')}
                  >
                    + Add new
                  </button>
                </div>
                <select
                  id="step-conn"
                  className="input"
                  value={step.destination || ''}
                  onChange={e => patchStep({ destination: e.target.value || undefined })}
                >
                  <option value="">Default / inline</option>
                  {matchingConns.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.hint})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {step.kind === 'action' && step.action === 'arkiv.extend' && (
              <>
                <div className="insp-field">
                  <label className="insp-label" htmlFor="ext-days">Extend duration (days)</label>
                  <input
                    id="ext-days"
                    className="input mono"
                    type="number"
                    min="1"
                    max="365"
                    value={step.params?.extendDays ?? 30}
                    onChange={e => patchParams({ extendDays: Number(e.target.value || 1) })}
                  />
                </div>
                <div className="insp-field">
                  <label className="insp-label" htmlFor="ext-cap">Gas cap (GLM)</label>
                  <input
                    id="ext-cap"
                    className="input mono"
                    value={step.params?.capGlm ?? '2'}
                    onChange={e => patchParams({ capGlm: e.target.value })}
                  />
                </div>
              </>
            )}

            {step.kind === 'action' && step.action === 'webhook.http' && (
              <div className="insp-field">
                <label className="insp-label" htmlFor="wh-url">Endpoint URL</label>
                <input
                  id="wh-url"
                  className="input mono"
                  value={step.params?.url || ''}
                  onChange={e => patchParams({ url: e.target.value })}
                  placeholder="https://api.example.com/settle"
                />
                <p className="insp-hint">Signed with Svix v2 timestamp &amp; EIP-191 worker signature.</p>
              </div>
            )}

            {step.kind === 'action' && step.action === 'archive.cold' && (
              <div className="insp-field">
                <label className="insp-label" htmlFor="arc-prov">Provider</label>
                <select
                  id="arc-prov"
                  className="input"
                  value={step.params?.provider || 'ipfs'}
                  onChange={e => patchParams({ provider: e.target.value })}
                >
                  <option value="ipfs">IPFS (Pinata / web3.storage)</option>
                  <option value="s3">S3 / Cloudflare R2</option>
                  <option value="arweave">Arweave</option>
                </select>
              </div>
            )}

            {step.kind === 'action' && ['notify.telegram', 'notify.slack', 'notify.discord', 'arkiv.receipt'].includes(step.action) && (
              <div className="insp-field">
                <label className="insp-label" htmlFor="step-msg">Message template</label>
                <textarea
                  id="step-msg"
                  className="input mono"
                  rows={3}
                  value={step.params?.message || ''}
                  onChange={e => patchParams({ message: e.target.value })}
                />
                <div className="insp-chips">
                  <span className="insp-chip-lbl">Insert:</span>
                  {VAR_CHIPS.map(ch => (
                    <button
                      key={ch}
                      type="button"
                      className="insp-chip"
                      onClick={() => patchParams({ message: `${step.params?.message || ''} ${ch}`.trim() })}
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {tab === 'guardrails' && (
          <>
            <div className="insp-field">
              <label className="insp-label" htmlFor="gr-runs">Max total runs</label>
              <input
                id="gr-runs"
                className="input mono"
                type="number"
                min="1"
                value={workflow.guardrails?.maxRuns ?? ''}
                onChange={e => patchGuardrails({ maxRuns: e.target.value ? Number(e.target.value) : undefined })}
                placeholder="500"
              />
            </div>
            <div className="insp-field">
              <label className="insp-label" htmlFor="gr-spend">Max spend cap (GLM)</label>
              <input
                id="gr-spend"
                className="input mono"
                value={workflow.guardrails?.maxSpendGlm ?? ''}
                onChange={e => patchGuardrails({ maxSpendGlm: e.target.value || undefined })}
                placeholder="2"
              />
            </div>
            <div className="insp-field">
              <label className="insp-label" htmlFor="gr-ext">Max extend days</label>
              <input
                id="gr-ext"
                className="input mono"
                type="number"
                min="1"
                max="365"
                value={workflow.guardrails?.maxExtendDays ?? ''}
                onChange={e => patchGuardrails({ maxExtendDays: e.target.value ? Number(e.target.value) : undefined })}
                placeholder="30"
              />
            </div>
            <div className="insp-field">
              <label className="insp-label" htmlFor="gr-rec">Receipt mode</label>
              <select
                id="gr-rec"
                className="input"
                value={workflow.receiptMode || 'onchain'}
                onChange={e => onUpdateWorkflow(w => ({ ...w, receiptMode: e.target.value }))}
              >
                <option value="onchain">On-chain (trg.receipt)</option>
                <option value="signed">Signed + hourly Merkle anchor</option>
              </select>
            </div>
          </>
        )}

        {tab === 'shadow' && (
          <div className="insp-field">
            <label className="insp-toggle">
              <input
                type="checkbox"
                checked={!!workflow.shadow}
                onChange={e => onUpdateWorkflow(w => ({ ...w, shadow: e.target.checked }))}
              />
              <span>
                <b>Shadow mode (dry-run)</b>
                <span className="insp-hint" style={{ display: 'block', marginTop: 4 }}>
                  Evaluates conditions, waitpoints, and monitors against live Rabdi blocks and writes shadow receipts without sending webhooks, Telegram messages, or spending GLM on extends.
                </span>
              </span>
            </label>
          </div>
        )}

        {testResult && (
          <div className={cx('insp-test-res', testResult.ok ? 'ok' : 'err')}>
            <I n={testResult.ok ? 'circle-check' : 'circle-alert'} s={13} />
            <span>{testResult.message}</span>
          </div>
        )}
      </div>

      <div className="insp-foot">
        {!isTrigger ? (
          <button
            type="button"
            className="insp-del-btn"
            onClick={() => onDeleteStep(nodeId)}
          >
            Delete step
          </button>
        ) : (
          <span className="faint" style={{ fontSize: 12 }}>Entry trigger</span>
        )}
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => onTestStep(nodeId)}
        >
          Test step
        </button>
      </div>
    </aside>
  );
}
