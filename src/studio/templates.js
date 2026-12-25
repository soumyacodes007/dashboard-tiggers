// Canonical WorkflowDefinitionV2 starter templates for OpenTrigger Studio Canvas v3.
// Default template ("escrow-settlement-saga") mirrors the verified stitch-canvas-v3.png mockup.

export const STUDIO_TEMPLATES = [
  {
    id: 'escrow-settlement-saga',
    category: 'Saga',
    description: 'Watch expiring escrow entities, wait for payment match, then extend or archive + webhook.',
    workflow: {
      slug: 'escrow-settlement-saga',
      name: 'Escrow Settlement Saga',
      version: 1,
      app: 'escrow',
      worker: 'any',
      shadow: true,
      receiptMode: 'onchain',
      trigger: {
        kind: 'collection.expiring',
        where: 'app = "escrow"',
        leadBlocks: 1800,
      },
      entryStepId: 'wait_match',
      guardrails: {
        maxRuns: 500,
        maxSpendGlm: '2',
        maxExtendDays: 30,
      },
      steps: {
        wait_match: {
          name: 'Wait for match',
          kind: 'wait.entity',
          target: '0x0000000000000000000000000000000000000000000000000000000000000001',
          where: { path: 'entity.status', op: 'eq', value: 'paid' },
          timeoutBlocks: 900,
          onMatch: 'extend_batch',
          onTimeout: 'archive_ipfs',
        },
        extend_batch: {
          name: 'Extend batch',
          kind: 'action',
          action: 'arkiv.extend',
          params: {
            extendDays: 30,
            extendMode: 'additive',
            capGlm: '2',
          },
        },
        archive_ipfs: {
          name: 'Archive to IPFS',
          kind: 'action',
          action: 'archive.cold',
          params: {
            provider: 'ipfs',
            bucket: 'snapshot · payload',
          },
          next: 'call_webhook',
        },
        call_webhook: {
          name: 'Call webhook',
          kind: 'action',
          action: 'webhook.http',
          params: {
            method: 'POST',
            url: 'https://api.example.com/settle',
            signed: true,
          },
        },
      },
    },
  },
  {
    id: 'keepalive-batch',
    category: 'Keep-Alive',
    description: 'Automatically extend an expiring collection before TTL runs out, with Telegram alert.',
    workflow: {
      slug: 'keepalive-batch',
      name: 'Agent Memory Keep-Alive',
      version: 1,
      app: 'agent-memory',
      worker: 'any',
      shadow: false,
      receiptMode: 'onchain',
      trigger: {
        kind: 'collection.expiring',
        where: 'app = "agent-memory"',
        leadBlocks: 43200,
      },
      entryStepId: 'check_active',
      guardrails: {
        maxRuns: 1000,
        maxSpendGlm: '5',
        maxExtendDays: 90,
      },
      steps: {
        check_active: {
          name: 'Check active lease',
          kind: 'condition',
          expr: { path: 'entity.active', op: 'eq', value: true },
          thenStep: 'extend_lease',
          elseStep: 'notify_expired',
        },
        extend_lease: {
          name: 'Extend lease',
          kind: 'action',
          action: 'arkiv.extend',
          params: { extendDays: 30, extendMode: 'additive', capGlm: '1' },
        },
        notify_expired: {
          name: 'Notify Telegram',
          kind: 'action',
          action: 'notify.telegram',
          params: { message: 'Lease {entity} skipped renewal at {block}' },
        },
      },
    },
  },
  {
    id: 'anomaly-monitor',
    category: 'Monitor',
    description: 'Detect sudden bursts of entity deletions and alert Slack with cooldown suppression.',
    workflow: {
      slug: 'deletion-spike-guard',
      name: 'Deletion Spike Guard',
      version: 1,
      app: 'protocol',
      worker: 'any',
      shadow: true,
      receiptMode: 'signed',
      trigger: {
        kind: 'monitor.anomaly',
        event: 'EntityDeleted',
        threshold: 25,
        windowBlocks: 150,
      },
      entryStepId: 'cooldown_gate',
      steps: {
        cooldown_gate: {
          name: 'Cooldown 10m',
          kind: 'cooldown',
          windowSec: 600,
          next: 'alert_slack',
        },
        alert_slack: {
          name: 'Alert Slack',
          kind: 'action',
          action: 'notify.slack',
          params: { message: 'Anomaly: {count} deletions in 5 minutes' },
        },
      },
    },
  },
  {
    id: 'simple-expiry-alert',
    category: 'Simple',
    description: 'Classic 2-node alert: notify Telegram or webhook when a single entity expires.',
    workflow: {
      slug: 'entity-expiry-alert',
      name: 'Entity Expiry Alert',
      version: 1,
      app: 'triggers-dashboard',
      worker: 'any',
      shadow: false,
      receiptMode: 'onchain',
      trigger: {
        kind: 'entity.expiring',
        target: '0x0000000000000000000000000000000000000000000000000000000000000001',
        offsetBlocks: '1800',
      },
      entryStepId: 'notify_tg',
      steps: {
        notify_tg: {
          name: 'Send Telegram',
          kind: 'action',
          action: 'notify.telegram',
          params: { message: 'Entity {entity} expires soon at {block}' },
        },
      },
    },
  },
];

export function cloneWorkflow(wf) {
  return JSON.parse(JSON.stringify(wf));
}

export function getTemplateWorkflow(id) {
  const found = STUDIO_TEMPLATES.find(t => t.id === id) || STUDIO_TEMPLATES[0];
  return cloneWorkflow(found.workflow);
}

export const STEP_PALETTE = [
  { label: 'Wait for match', kind: 'wait.entity', category: 'wait', icon: 'hourglass' },
  { label: 'Condition (If / Else)', kind: 'condition', category: 'flow', icon: 'split' },
  { label: 'Cooldown gate', kind: 'cooldown', category: 'flow', icon: 'timer' },
  { label: 'Extend entity', kind: 'action', action: 'arkiv.extend', category: 'extend', icon: 'refresh-cw' },
  { label: 'Archive to IPFS', kind: 'action', action: 'archive.cold', category: 'flow', icon: 'archive' },
  { label: 'Call webhook', kind: 'action', action: 'webhook.http', category: 'success', icon: 'globe' },
  { label: 'Notify Telegram', kind: 'action', action: 'notify.telegram', category: 'trigger', icon: 'send' },
  { label: 'Notify Slack', kind: 'action', action: 'notify.slack', category: 'flow', icon: 'message-square' },
  { label: 'EVM contract call', kind: 'action', action: 'evm.call', category: 'warn', icon: 'layers' },
  { label: 'Write receipt', kind: 'action', action: 'arkiv.receipt', category: 'success', icon: 'receipt' },
];
