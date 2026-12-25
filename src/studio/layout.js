// Deterministic vertical auto-layout converter (@dagrejs/dagre) for OpenTrigger Studio Canvas v3.
// Guarantees mathematically non-overlapping 248px cards and orthogonal smoothstep edges.
import dagre from '@dagrejs/dagre';
import { cloneWorkflow } from './templates.js';

export const NODE_W = 248;
export const NODE_H = 82;
export const TRIGGER_NODE_ID = '__trigger__';

export const CATEGORY_STYLE = {
  trigger: { color: '#3570c4', bg: 'rgba(53, 112, 196, 0.11)', dot: '#3570c4' },
  wait: { color: '#b47412', bg: 'rgba(180, 116, 18, 0.12)', dot: '#4b5bd6' },
  extend: { color: '#c0612b', bg: 'rgba(192, 97, 43, 0.12)', dot: '#c0612b' },
  flow: { color: '#7652c2', bg: 'rgba(118, 82, 194, 0.11)', dot: '#7652c2' },
  success: { color: '#25754b', bg: 'rgba(37, 117, 75, 0.11)', dot: '#25754b' },
  warn: { color: '#8f5e0e', bg: 'rgba(143, 94, 14, 0.12)', dot: '#8f5e0e' },
};

export function blocksToShortTime(blocks) {
  const secs = Math.max(0, Number(blocks || 0) * 2);
  if (secs === 0) return '0s';
  if (secs < 60) return `${secs}s`;
  const m = Math.round(secs / 60);
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.round(h / 24)}d`;
}

export function formatExprShort(expr) {
  if (!expr || typeof expr !== 'object') return 'true';
  if ('all' in expr) return `${expr.all.length} conditions`;
  if ('any' in expr) return `any of ${expr.any.length}`;
  if ('not' in expr) return `not (${formatExprShort(expr.not)})`;
  const path = String(expr.path || '').replace(/^entity\./, '').replace(/^trigger\.entity\./, '');
  const opMap = { eq: '==', neq: '!=', gt: '>', gte: '>=', lt: '<', lte: '<=', contains: 'has', exists: 'exists' };
  const op = opMap[expr.op] || expr.op || '==';
  const val = typeof expr.value === 'string' ? `"${expr.value}"` : expr.value === undefined ? '' : String(expr.value);
  return `${path} ${op} ${val}`.trim();
}

export function triggerMeta(trigger = {}) {
  switch (trigger.kind) {
    case 'collection.expiring':
      return {
        title: 'Collection expiring',
        category: 'trigger',
        icon: 'clock',
        codePrefix: '',
        summary: `${trigger.where || 'all entities'} · -${blocksToShortTime(trigger.leadBlocks || 1800)}`,
        tooltip: `${Number(trigger.leadBlocks || 1800).toLocaleString()} blocks lead · ~2s/block · Rabdi`,
      };
    case 'entity.expiring':
      return {
        title: 'Entity expiring',
        category: 'trigger',
        icon: 'clock',
        codePrefix: '',
        summary: `${(trigger.target || '0x…').slice(0, 8)}… · -${blocksToShortTime(trigger.offsetBlocks || 0)}`,
        tooltip: `Single entity TTL trigger · Rabdi`,
      };
    case 'schedule.block':
      return {
        title: 'At block height',
        category: 'trigger',
        icon: 'calendar',
        codePrefix: '',
        summary: `block #${trigger.fireAt || '—'}`,
        tooltip: `Scheduled execution on Arkiv Rabdi`,
      };
    case 'monitor.anomaly':
      return {
        title: 'Anomaly monitor',
        category: 'warn',
        icon: 'triangle-alert',
        codePrefix: '',
        summary: `${trigger.event || 'Event'} ≥ ${trigger.threshold || 10} / ${blocksToShortTime(trigger.windowBlocks || 150)}`,
        tooltip: `${trigger.windowBlocks || 150} block sliding window`,
      };
    case 'monitor.heartbeat':
      return {
        title: 'Heartbeat watchdog',
        category: 'warn',
        icon: 'radio',
        codePrefix: '',
        summary: `silent > ${blocksToShortTime(trigger.expectedWithinBlocks || 300)}`,
        tooltip: `Dead-man switch alert`,
      };
    case 'monitor.wallet':
      return {
        title: 'Wallet balance',
        category: 'warn',
        icon: 'wallet',
        codePrefix: '',
        summary: `< ${trigger.minBalanceGlm || '1'} GLM`,
        tooltip: `Low gas alert across ${(trigger.addresses || []).length || 1} wallet(s)`,
      };
    case 'evm.event':
      return {
        title: 'EVM L2 event',
        category: 'trigger',
        icon: 'layers',
        codePrefix: '',
        summary: `${trigger.event || 'Log'} · chain ${trigger.chainId || 8453}`,
        tooltip: `Cross-chain listener · ${trigger.contract?.slice(0, 8) || '0x…'}`,
      };
    default:
      return {
        title: trigger.kind || 'Trigger',
        category: 'trigger',
        icon: 'zap',
        codePrefix: '',
        summary: trigger.where || 'On event',
        tooltip: 'Workflow trigger',
      };
  }
}

export function stepMeta(step = {}) {
  switch (step.kind) {
    case 'wait.entity':
      return {
        title: step.name || 'Wait for match',
        category: 'wait',
        icon: 'hourglass',
        codePrefix: '{x} ',
        summary: `${formatExprShort(step.where)} · ${blocksToShortTime(step.timeoutBlocks || 900)}`,
        tooltip: `${Number(step.timeoutBlocks || 900).toLocaleString()} blocks · ~2s/block · Arkiv TTL`,
      };
    case 'wait.quorum':
      return {
        title: step.name || 'Wait for quorum',
        category: 'wait',
        icon: 'hourglass',
        codePrefix: '',
        summary: `${step.required || 2} of ${(step.targets || []).length || 3} · ${blocksToShortTime(step.timeoutBlocks || 900)}`,
        tooltip: `${Number(step.timeoutBlocks || 900).toLocaleString()} blocks · quorum gate · Arkiv TTL`,
      };
    case 'wait.approval':
      return {
        title: step.name || 'Wait for approval',
        category: 'wait',
        icon: 'shield-check',
        codePrefix: '',
        summary: `${step.required || 1} EIP-191 sig · ${blocksToShortTime(step.timeoutBlocks || 900)}`,
        tooltip: `Human/multisig approval gate`,
      };
    case 'condition':
      return {
        title: step.name || 'Condition',
        category: 'flow',
        icon: 'split',
        codePrefix: 'if ',
        summary: formatExprShort(step.expr),
        tooltip: 'Safe AST branch evaluation',
      };
    case 'switch':
      return {
        title: step.name || 'Switch route',
        category: 'flow',
        icon: 'git-branch',
        codePrefix: '',
        summary: `${step.path || 'status'} · ${Object.keys(step.cases || {}).length} cases`,
        tooltip: 'Multi-branch router',
      };
    case 'cooldown':
      return {
        title: step.name || 'Cooldown',
        category: 'flow',
        icon: 'timer',
        codePrefix: '',
        summary: `suppress ${Math.round((step.windowSec || 600) / 60)}m`,
        tooltip: 'Anti-spam alert suppression window',
      };
    case 'debounce':
      return {
        title: step.name || 'Debounce',
        category: 'flow',
        icon: 'layers',
        codePrefix: '',
        summary: `batch ${step.windowSec || 60}s`,
        tooltip: 'Coalesces bursts into one digest',
      };
    case 'action': {
      const p = step.params || {};
      switch (step.action) {
        case 'arkiv.extend':
          return {
            title: step.name || 'Extend batch',
            category: 'extend',
            icon: 'refresh-cw',
            codePrefix: '',
            summary: `+${p.extendDays || 30}d · cap ${p.capGlm || '2'} GLM`,
            tooltip: `Additive extend · max ${p.extendDays || 30} days`,
          };
        case 'archive.cold':
          return {
            title: step.name || 'Archive to IPFS',
            category: 'flow',
            icon: 'archive',
            codePrefix: '',
            summary: p.bucket || `${p.provider || 'ipfs'} · snapshot`,
            tooltip: 'SHA-256 JSON snapshot before expiry',
          };
        case 'webhook.http': {
          let pathLabel = '/webhook';
          try {
            if (p.url) pathLabel = new URL(p.url).pathname || '/';
          } catch {
            pathLabel = String(p.url || '/settle').slice(0, 18);
          }
          return {
            title: step.name || 'Call webhook',
            category: 'success',
            icon: 'globe',
            codePrefix: '',
            summary: `${p.method || 'POST'} ${pathLabel} · signed`,
            tooltip: 'Svix v2 signed · DNS-pinned SSRF guard',
          };
        }
        case 'notify.telegram':
          return {
            title: step.name || 'Notify Telegram',
            category: 'trigger',
            icon: 'send',
            codePrefix: '',
            summary: step.destination ? `conn:${step.destination}` : 'sealed chat · bot',
            tooltip: 'X25519 sealed chat ID · never plaintext',
          };
        case 'notify.slack':
          return {
            title: step.name || 'Alert Slack',
            category: 'flow',
            icon: 'message-square',
            codePrefix: '',
            summary: step.destination ? `conn:${step.destination}` : 'sealed webhook',
            tooltip: 'Sealed Slack incoming webhook',
          };
        case 'notify.discord':
          return {
            title: step.name || 'Alert Discord',
            category: 'flow',
            icon: 'message-square',
            codePrefix: '',
            summary: step.destination ? `conn:${step.destination}` : 'sealed webhook',
            tooltip: 'Sealed Discord webhook',
          };
        case 'notify.pagerduty':
          return {
            title: step.name || 'Page on-call',
            category: 'warn',
            icon: 'bell',
            codePrefix: '',
            summary: step.destination ? `conn:${step.destination}` : 'routing key',
            tooltip: 'PagerDuty Events API v2',
          };
        case 'evm.call':
          return {
            title: step.name || 'EVM contract call',
            category: 'warn',
            icon: 'layers',
            codePrefix: '',
            summary: `chain ${p.chainId || 8453} · allowlisted`,
            tooltip: 'Simulate-first allowlisted L2 relayer',
          };
        default:
          return {
            title: step.name || 'Record receipt',
            category: 'success',
            icon: 'receipt',
            codePrefix: '',
            summary: p.message ? String(p.message).slice(0, 24) : 'arkiv.receipt',
            tooltip: 'On-chain proof receipt',
          };
      }
    }
    default:
      return {
        title: step.name || step.kind || 'Step',
        category: 'flow',
        icon: 'circle-dot',
        codePrefix: '',
        summary: step.kind || 'step',
        tooltip: 'Workflow step',
      };
  }
}

export function buildGraph(workflow, { selectedId, testStatusMap = {} } = {}) {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: 'TB', nodesep: 64, ranksep: 68, marginx: 40, marginy: 32 });

  const rawNodes = [];
  const rawEdges = [];

  const tMeta = triggerMeta(workflow.trigger);
  rawNodes.push({
    id: TRIGGER_NODE_ID,
    type: 'studioNode',
    data: {
      id: TRIGGER_NODE_ID,
      isTrigger: true,
      ...tMeta,
      selected: selectedId === TRIGGER_NODE_ID,
      testStatus: testStatusMap[TRIGGER_NODE_ID],
    },
  });
  g.setNode(TRIGGER_NODE_ID, { width: NODE_W, height: NODE_H });

  const steps = workflow.steps || {};
  for (const [id, step] of Object.entries(steps)) {
    const meta = stepMeta(step);
    rawNodes.push({
      id,
      type: 'studioNode',
      data: {
        id,
        isTrigger: false,
        stepKind: step.kind,
        ...meta,
        selected: selectedId === id,
        testStatus: testStatusMap[id],
      },
    });
    g.setNode(id, { width: NODE_W, height: NODE_H });
  }

  const pushEdge = (source, target, label = '') => {
    if (!target || (!steps[target] && target !== TRIGGER_NODE_ID)) return;
    rawEdges.push({
      id: `${source}->${target}:${label}`,
      source,
      target,
      type: 'smoothstep',
      label: label || undefined,
      labelShowBg: !!label,
      labelBgPadding: [6, 3],
      labelBgBorderRadius: 4,
      labelBgStyle: { fill: 'var(--bg)', fillOpacity: 0.96 },
      labelStyle: {
        fill: 'var(--text-3)',
        fontFamily: 'var(--mono)',
        fontSize: 11,
        fontWeight: 400,
      },
      style: {
        stroke: 'var(--border-strong)',
        strokeWidth: 1.5,
      },
    });
    g.setEdge(source, target);
  };

  if (workflow.entryStepId && steps[workflow.entryStepId]) {
    pushEdge(TRIGGER_NODE_ID, workflow.entryStepId, '');
  }

  for (const [id, step] of Object.entries(steps)) {
    if (step.kind === 'wait.entity' || step.kind === 'wait.quorum') {
      if (step.onMatch) pushEdge(id, step.onMatch, 'matched');
      if (step.onTimeout) pushEdge(id, step.onTimeout, 'timed out');
    } else if (step.kind === 'wait.approval') {
      if (step.onApprove) pushEdge(id, step.onApprove, 'approved');
      if (step.onTimeout) pushEdge(id, step.onTimeout, 'timed out');
    } else if (step.kind === 'condition') {
      if (step.thenStep) pushEdge(id, step.thenStep, 'then');
      if (step.elseStep) pushEdge(id, step.elseStep, 'else');
    } else if (step.kind === 'switch') {
      for (const [val, target] of Object.entries(step.cases || {})) pushEdge(id, target, val);
      if (step.defaultStep) pushEdge(id, step.defaultStep, 'default');
    } else if (step.next) {
      pushEdge(id, step.next, '');
    }
    if (step.onFail) pushEdge(id, step.onFail, 'onFail');
  }

  dagre.layout(g);

  const nodes = rawNodes.map(n => {
    const pos = g.node(n.id);
    return {
      ...n,
      position: {
        x: Math.round(pos.x - NODE_W / 2),
        y: Math.round(pos.y - NODE_H / 2),
      },
      draggable: false,
      selectable: true,
    };
  });

  return { nodes, edges: rawEdges };
}

export function createDefaultStepFromPalette(item) {
  switch (item.kind) {
    case 'wait.entity':
      return {
        name: 'Wait for match',
        kind: 'wait.entity',
        target: '0x0000000000000000000000000000000000000000000000000000000000000001',
        where: { path: 'entity.status', op: 'eq', value: 'paid' },
        timeoutBlocks: 900,
        onMatch: '',
      };
    case 'condition':
      return {
        name: 'Condition',
        kind: 'condition',
        expr: { path: 'entity.active', op: 'eq', value: true },
        thenStep: '',
      };
    case 'cooldown':
      return { name: 'Cooldown 10m', kind: 'cooldown', windowSec: 600 };
    case 'action':
      if (item.action === 'arkiv.extend') {
        return { name: 'Extend batch', kind: 'action', action: 'arkiv.extend', params: { extendDays: 30, extendMode: 'additive', capGlm: '2' } };
      }
      if (item.action === 'archive.cold') {
        return { name: 'Archive to IPFS', kind: 'action', action: 'archive.cold', params: { provider: 'ipfs', bucket: 'snapshot · payload' } };
      }
      if (item.action === 'webhook.http') {
        return { name: 'Call webhook', kind: 'action', action: 'webhook.http', params: { method: 'POST', url: 'https://api.example.com/hook', signed: true } };
      }
      if (item.action === 'evm.call') {
        return { name: 'EVM contract call', kind: 'action', action: 'evm.call', params: { chainId: 8453, to: '', data: '0x8456cb59' } };
      }
      return { name: item.label, kind: 'action', action: item.action, params: { message: 'Triggered for {entity} at {block}' } };
    default:
      return { name: item.label, kind: 'action', action: 'arkiv.receipt', params: { message: 'OK' } };
  }
}

export function addStepAfter(wf, parentId, paletteItem) {
  const next = cloneWorkflow(wf);
  const id = `step_${Date.now().toString(36).slice(-4)}`;
  next.steps = next.steps || {};
  next.steps[id] = createDefaultStepFromPalette(paletteItem);

  if (parentId === TRIGGER_NODE_ID || !next.entryStepId) {
    if (next.entryStepId) next.steps[id].next = next.entryStepId;
    next.entryStepId = id;
  } else {
    const p = next.steps[parentId];
    if (p) {
      if (p.kind === 'wait.entity' || p.kind === 'wait.quorum') {
        if (!p.onMatch) p.onMatch = id;
        else if (!p.onTimeout) p.onTimeout = id;
        else p.next = id;
      } else if (p.kind === 'wait.approval') {
        if (!p.onApprove) p.onApprove = id;
        else p.onTimeout = id;
      } else if (p.kind === 'condition') {
        if (!p.thenStep) p.thenStep = id;
        else p.elseStep = id;
      } else {
        p.next = id;
      }
    }
  }
  return { workflow: next, newId: id };
}

export function deleteStepFromWorkflow(wf, stepId) {
  if (stepId === TRIGGER_NODE_ID) return wf;
  const next = cloneWorkflow(wf);
  const removed = next.steps?.[stepId];
  if (!removed) return next;
  delete next.steps[stepId];

  const replacement = removed.next || removed.onMatch || removed.thenStep || undefined;
  if (next.entryStepId === stepId) next.entryStepId = replacement;

  for (const s of Object.values(next.steps)) {
    if (s.next === stepId) s.next = replacement;
    if (s.onMatch === stepId) s.onMatch = replacement;
    if (s.onTimeout === stepId) s.onTimeout = undefined;
    if (s.onApprove === stepId) s.onApprove = replacement;
    if (s.thenStep === stepId) s.thenStep = replacement;
    if (s.elseStep === stepId) s.elseStep = undefined;
    if (s.onFail === stepId) s.onFail = undefined;
  }
  return next;
}
