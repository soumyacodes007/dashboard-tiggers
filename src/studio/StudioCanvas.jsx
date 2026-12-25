// OpenTrigger Studio Canvas v3: single compact 48px header, dot-grid vertical auto-layout DAG,
// floating bottom-left zoom pill, contextual 320px Inspector drawer, bidirectional Canvas | Runs | Code.
import '@xyflow/react/dist/style.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  ReactFlow,
  ReactFlowProvider,
} from '@xyflow/react';
import { evaluateExpr, normalizeRuleToWorkflow, validateWorkflow } from 'arkiv-triggers';
import { I } from '../ui/icons.jsx';
import { StateIcon, copy, cx, toast } from '../ui/kit.jsx';
import { go } from '../lib/router.js';
import {
  publishMonitor,
  publishWorkflow,
  saveStudioDraft,
  setUi,
  useStore,
} from '../lib/store.js';
import { NETWORK_NAME, blockTime, sameAddr, short } from '../lib/format.js';
import { Inspector } from './Inspector.jsx';
import { StudioNode } from './StudioNode.jsx';
import { STEP_PALETTE, cloneWorkflow, getTemplateWorkflow } from './templates.js';
import { TRIGGER_NODE_ID, addStepAfter, buildGraph, deleteStepFromWorkflow } from './layout.js';

const NODE_TYPES = { studioNode: StudioNode };

function resolveConnectionsForPublish(wf, connections) {
  const resolved = cloneWorkflow(wf);
  for (const step of Object.values(resolved.steps || {})) {
    if (step.kind !== 'action' || !step.destination) continue;
    const conn = connections.find(c => c.id === step.destination);
    if (!conn) continue;
    step.params = { ...(step.params || {}) };
    if (step.action === 'notify.telegram' && conn.sealed) {
      step.params.chat = conn.sealed;
      if (conn.worker && (!resolved.worker || resolved.worker === 'any')) resolved.worker = conn.worker;
    } else if (['notify.slack', 'notify.discord', 'notify.pagerduty'].includes(step.action) && conn.sealed) {
      step.params.url = conn.sealed;
      if (conn.worker && (!resolved.worker || resolved.worker === 'any')) resolved.worker = conn.worker;
    } else if (['webhook.http', 'archive.cold'].includes(step.action)) {
      if (conn.endpoint || conn.sealed) step.params.url = conn.endpoint || conn.sealed;
    }
    delete step.destination;
  }
  return resolved;
}

function CanvasInner({ workflowKey }) {
  const { wallet, workflows, rules, receipts, studioDrafts, connections, clock } = useStore();
  const rfRef = useRef(null);

  const initialWf = useMemo(() => {
    if (!workflowKey) {
      const tplId = sessionStorage.getItem('trg.template');
      if (tplId) sessionStorage.removeItem('trg.template');
      return getTemplateWorkflow(tplId || 'escrow-settlement-saga');
    }
    const foundWf = workflows.find(w => sameAddr(w.key, workflowKey) || w.slug === workflowKey);
    if (foundWf) return cloneWorkflow(foundWf);
    const foundDraft = studioDrafts.find(d => d.id === workflowKey || d.slug === workflowKey);
    if (foundDraft) return cloneWorkflow(foundDraft);
    const foundRule = rules.find(r => sameAddr(r.key, workflowKey));
    if (foundRule) return normalizeRuleToWorkflow(foundRule);
    return getTemplateWorkflow('escrow-settlement-saga');
  }, [workflowKey, workflows, rules, studioDrafts]);

  const [workflow, setWorkflow] = useState(initialWf);
  const [mode, setMode] = useState('canvas'); // 'canvas' | 'runs' | 'code'
  const [selectedId, setSelectedId] = useState(
    () => (initialWf.entryStepId ? initialWf.entryStepId : TRIGGER_NODE_ID),
  );
  const [zoom, setZoom] = useState(1);
  const [codeText, setCodeText] = useState(() => JSON.stringify(initialWf, null, 2));
  const [codeErr, setCodeErr] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [addMenuParent, setAddMenuParent] = useState(null);
  const [testResults, setTestResults] = useState({});
  const [testRuns, setTestRuns] = useState([]);

  // Sync code view when workflow changes from canvas/inspector.
  useEffect(() => {
    if (mode !== 'code') {
      setCodeText(JSON.stringify(workflow, null, 2));
      setCodeErr('');
    }
  }, [workflow, mode]);

  const onTestStep = useCallback(
    nodeId => {
      const now = Date.now();
      let ok = true;
      let message = 'Step configuration is valid.';
      if (nodeId === TRIGGER_NODE_ID) {
        ok = !!workflow.trigger?.kind;
        message = ok ? `Trigger "${workflow.trigger.kind}" ready on ${NETWORK_NAME}.` : 'Trigger kind missing.';
      } else {
        const s = workflow.steps?.[nodeId];
        if (!s) return;
        if (s.kind === 'wait.entity' && s.where) {
          try {
            const matched = evaluateExpr(s.where, { entity: { status: 'paid', active: true } });
            message = matched ? 'Sample match: condition evaluated to true.' : 'Sample match: evaluated to false.';
          } catch (e) {
            ok = false;
            message = e.message;
          }
        } else if (s.kind === 'condition' && s.expr) {
          try {
            const matched = evaluateExpr(s.expr, { entity: { status: 'paid', active: true } });
            message = `AST check OK (sample → ${matched ? 'then' : 'else'}).`;
          } catch (e) {
            ok = false;
            message = e.message;
          }
        } else if (s.kind === 'action') {
          message = `${s.action} dry-run OK (${workflow.shadow ? 'shadow mode' : 'ready'}).`;
        }
      }
      setTestResults(prev => ({ ...prev, [nodeId]: { ok, message, at: now } }));
      toast(message, { kind: ok ? 'ok' : 'err' });
    },
    [workflow],
  );

  const onQuickAdd = useCallback(parentId => {
    setAddMenuParent(curr => (curr === parentId ? null : parentId));
  }, []);

  const testStatusMap = useMemo(() => {
    const m = {};
    for (const [id, r] of Object.entries(testResults)) m[id] = r.ok ? 'ok' : 'err';
    return m;
  }, [testResults]);

  const { nodes, edges } = useMemo(() => {
    const built = buildGraph(workflow, { selectedId, testStatusMap });
    return {
      nodes: built.nodes.map(n => ({
        ...n,
        data: { ...n.data, onTestStep, onQuickAdd },
      })),
      edges: built.edges,
    };
  }, [workflow, selectedId, testStatusMap, onTestStep, onQuickAdd]);

  const handleRunTest = () => {
    const errs = [];
    try {
      validateWorkflow(workflow);
    } catch (e) {
      errs.push(e.message);
    }
    const nextRes = {};
    const trace = [];
    const visited = [TRIGGER_NODE_ID, ...Object.keys(workflow.steps || {})];
    for (const id of visited) {
      nextRes[id] = { ok: errs.length === 0, message: errs.length === 0 ? 'Dry-run OK' : errs[0], at: Date.now() };
      trace.push({
        id,
        label: id === TRIGGER_NODE_ID ? workflow.trigger?.kind : workflow.steps?.[id]?.name || id,
        status: errs.length === 0 ? 'shadow' : 'failed',
      });
    }
    setTestResults(nextRes);
    setTestRuns(prev => [
      {
        id: `sim-${Date.now()}`,
        at: Date.now(),
        status: errs.length === 0 ? 'shadow' : 'failed',
        reason: errs.length === 0 ? `Dry-run passed (${trace.length} nodes)` : errs[0],
        trace,
      },
      ...prev,
    ]);
    if (errs.length === 0) toast('Dry-run test passed across all nodes.');
    else toast(errs[0], { kind: 'err' });
  };

  const handlePublish = async () => {
    const resolvedWf = resolveConnectionsForPublish(workflow, connections);
    const isMonitor = String(resolvedWf.trigger?.kind || '').startsWith('monitor.');
    if (!isMonitor) {
      try {
        validateWorkflow(resolvedWf);
      } catch (e) {
        toast(`Fix before publishing: ${e.message}`, { kind: 'err' });
        return;
      }
    }
    if (!wallet) {
      saveStudioDraft({ ...resolvedWf, id: resolvedWf.slug });
      toast('Saved locally. Connect a wallet to publish on Arkiv Rabdi.');
      setUi({ modal: { type: 'connect' } });
      return;
    }
    setPublishing(true);
    try {
      const slug = resolvedWf.slug || `wf-${Date.now().toString(36)}`;
      const res = isMonitor
        ? await publishMonitor({
            slug,
            name: resolvedWf.name || slug,
            app: resolvedWf.app,
            severity: resolvedWf.severity || 'warning',
            paused: !!resolvedWf.paused,
            shadow: !!resolvedWf.shadow,
            worker: resolvedWf.worker || 'any',
            watch: resolvedWf.trigger,
          })
        : await publishWorkflow({
            ...resolvedWf,
            slug,
            source: 'dashboard',
          });
      toast(`Published ${isMonitor ? 'monitor' : 'workflow'} to Arkiv ${NETWORK_NAME}.`);
      if (res?.key) go(`workflows/${res.key}`);
    } catch (e) {
      saveStudioDraft({ ...resolvedWf, id: resolvedWf.slug });
      toast(e?.message || 'Could not publish; saved as draft.', { kind: 'err' });
    } finally {
      setPublishing(false);
    }
  };

  const applyCode = () => {
    try {
      const parsed = JSON.parse(codeText);
      validateWorkflow(parsed);
      setWorkflow(parsed);
      setCodeErr('');
      setMode('canvas');
      toast('Applied opentrigger.json to canvas.');
    } catch (e) {
      setCodeErr(e.message);
    }
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(workflow, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${workflow.slug || 'opentrigger'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const matchingReceipts = receipts.filter(
    r => workflowKey && sameAddr(r.rule || r.workflow, workflowKey),
  );

  const zoomTo = factor => {
    const inst = rfRef.current;
    if (!inst) return;
    if (factor === 'fit') {
      inst.fitView({ padding: 0.28, maxZoom: 1, duration: 220 });
      return;
    }
    inst.zoomTo(Math.max(0.4, Math.min(1.8, factor)), { duration: 150 });
  };

  return (
    <div className="studio-root">
      {/* Single compact 48px Studio Top Bar (zero double headers) */}
      <header className="studio-bar">
        <div className="studio-bar-l">
          <button type="button" className="studio-crumb" onClick={() => go('workflows')}>
            Workflows
          </button>
          <span className="studio-sep">/</span>
          <input
            className="studio-title-in"
            value={workflow.name || ''}
            onChange={e =>
              setWorkflow(w => ({
                ...w,
                name: e.target.value,
                slug:
                  workflowKey
                    ? w.slug
                    : e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, '-')
                        .replace(/^-|-$/g, '')
                        .slice(0, 64) || w.slug,
              }))
            }
            aria-label="Workflow name"
          />
          {workflow.shadow && <span className="studio-shadow-pill">Shadow</span>}
        </div>

        <div className="studio-bar-c" role="tablist" aria-label="Studio view mode">
          {[
            ['canvas', 'Canvas'],
            ['runs', 'Runs'],
            ['code', 'Code'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id}
              className={cx('studio-mode-btn', mode === id && 'on')}
              onClick={() => setMode(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="studio-bar-r">
          <span className="studio-net">
            <i />
            {NETWORK_NAME}
          </span>
          <button type="button" className="btn btn-secondary studio-btn" onClick={handleRunTest}>
            Run test
          </button>
          <button
            type="button"
            className="btn btn-primary studio-btn"
            onClick={handlePublish}
            disabled={publishing}
          >
            {publishing ? 'Publishing…' : 'Publish'}
          </button>
        </div>
      </header>

      {/* Main Studio Body */}
      <div className="studio-body">
        {mode === 'canvas' && (
          <>
            <div className="studio-canvas-wrap">
              <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={NODE_TYPES}
                onInit={inst => {
                  rfRef.current = inst;
                  setTimeout(() => inst.fitView({ padding: 0.28, maxZoom: 1 }), 40);
                }}
                onMoveEnd={(_e, vp) => setZoom(vp.zoom)}
                onNodeClick={(_e, node) => {
                  setSelectedId(node.id);
                  setAddMenuParent(null);
                }}
                onPaneClick={() => {
                  setSelectedId(null);
                  setAddMenuParent(null);
                }}
                nodesDraggable={false}
                nodesConnectable={false}
                panOnScroll
                zoomOnPinch
                minZoom={0.4}
                maxZoom={1.8}
                proOptions={{ hideAttribution: true }}
              >
                <Background
                  variant={BackgroundVariant.Dots}
                  gap={16}
                  size={1.25}
                  color="var(--studio-dot)"
                />
              </ReactFlow>

              {/* Bottom-left minimal zoom pill (exact match to stitch-canvas-v3.png) */}
              <div className="studio-zoom-pill" role="toolbar" aria-label="Canvas zoom">
                <button type="button" onClick={() => zoomTo(zoom - 0.15)} aria-label="Zoom out">
                  <I n="minus" s={12} />
                </button>
                <span className="studio-zoom-val">{Math.round(zoom * 100)}%</span>
                <button type="button" onClick={() => zoomTo(zoom + 0.15)} aria-label="Zoom in">
                  <I n="plus" s={12} />
                </button>
                <span className="studio-zoom-div" />
                <button type="button" className="studio-fit-btn" onClick={() => zoomTo('fit')}>
                  Fit
                </button>
              </div>

              {/* Contextual quick-add step popover when clicking `⋯` on a node */}
              {addMenuParent && (
                <div className="studio-add-pop" role="menu" aria-label="Add step">
                  <div className="studio-add-hd">
                    <span>Insert step</span>
                    <button type="button" className="ibtn ibtn-xs" onClick={() => setAddMenuParent(null)} aria-label="Close">
                      <I n="x" s={12} />
                    </button>
                  </div>
                  <div className="studio-add-list">
                    {STEP_PALETTE.map(item => (
                      <button
                        key={item.label}
                        type="button"
                        className="studio-add-item"
                        onClick={() => {
                          const { workflow: nextWf, newId } = addStepAfter(workflow, addMenuParent, item);
                          setWorkflow(nextWf);
                          setSelectedId(newId);
                          setAddMenuParent(null);
                        }}
                      >
                        <I n={item.icon} s={14} />
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {selectedId && (
              <Inspector
                workflow={workflow}
                nodeId={selectedId}
                onClose={() => setSelectedId(null)}
                onUpdateWorkflow={fn => setWorkflow(prev => (typeof fn === 'function' ? fn(prev) : fn))}
                onDeleteStep={id => {
                  setWorkflow(prev => deleteStepFromWorkflow(prev, id));
                  setSelectedId(TRIGGER_NODE_ID);
                }}
                onTestStep={onTestStep}
                testResult={testResults[selectedId]}
              />
            )}
          </>
        )}

        {mode === 'code' && (
          <div className="studio-code-wrap">
            <div className="studio-code-head">
              <div>
                <div className="studio-code-title">opentrigger.json</div>
                <div className="faint" style={{ fontSize: 12 }}>
                  Bidirectional sync with Studio Canvas. Validated against Schema v2.
                </div>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => copy(codeText, 'JSON copied')}>
                  <I n="copy" s={13} />
                  Copy
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={exportJson}>
                  <I n="arrow-up-right" s={13} />
                  Export
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={applyCode}>
                  Apply to canvas
                </button>
              </div>
            </div>
            {codeErr && (
              <div className="alert err" style={{ marginBottom: 10 }}>
                <I n="circle-alert" s={14} />
                <span>{codeErr}</span>
              </div>
            )}
            <textarea
              className="studio-code-ed"
              value={codeText}
              onChange={e => {
                setCodeText(e.target.value);
                setCodeErr('');
              }}
              spellCheck={false}
              aria-label="opentrigger.json editor"
            />
          </div>
        )}

        {mode === 'runs' && (
          <div className="studio-runs-wrap">
            <div className="studio-code-head">
              <div>
                <div className="studio-code-title">Run history</div>
                <div className="faint" style={{ fontSize: 12 }}>
                  Dry-run simulations and on-chain receipts for this workflow.
                </div>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleRunTest}>
                <I n="play" s={13} />
                Run dry test
              </button>
            </div>
            <div className="panel" style={{ overflow: 'hidden' }}>
              {testRuns.length === 0 && matchingReceipts.length === 0 ? (
                <div className="panel-b faint" style={{ textAlign: 'center', padding: '48px 20px' }}>
                  No runs yet. Click <b>Run test</b> to simulate this DAG locally or publish to Arkiv {NETWORK_NAME}.
                </div>
              ) : (
                <div className="rlist">
                  {testRuns.map(run => (
                    <div key={run.id} className="arow" style={{ cursor: 'default' }}>
                      <time>{new Date(run.at).toLocaleTimeString('en-US', { hour12: false })}</time>
                      <StateIcon state={run.status === 'failed' ? 'failed' : 'active'} />
                      <span className="trunc">
                        <b style={{ fontWeight: 500 }}>Dry-run</b> <span className="res">· {run.reason}</span>
                      </span>
                      <span className="badge">{run.status}</span>
                      <span className="mono faint" style={{ fontSize: 11.5 }}>local</span>
                    </div>
                  ))}
                  {matchingReceipts.map(r => {
                    const d = blockTime(r.firedAt, clock);
                    return (
                      <div key={r.key} className="arow" style={{ cursor: 'default' }}>
                        <time>{d ? d.toLocaleTimeString('en-US', { hour12: false }) : '—'}</time>
                        <StateIcon state={r.status === 'ok' ? 'fired' : r.status === 'failed' ? 'failed' : 'skipped'} />
                        <span className="trunc">
                          <b style={{ fontWeight: 500 }}>{r.action}</b> <span className="res">· {r.reason || r.status}</span>
                        </span>
                        <span className="mono faint" style={{ fontSize: 11.5 }}>
                          {r.firedAt >= r.deadline ? `+${r.firedAt - r.deadline} blk` : ''}
                        </span>
                        <span className="mono faint" style={{ fontSize: 11.5 }}>{short(r.worker)}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function StudioCanvas({ workflowKey }) {
  return (
    <ReactFlowProvider>
      <CanvasInner workflowKey={workflowKey} />
    </ReactFlowProvider>
  );
}
