// Modal for adding a reusable Connection (Slack, Discord, PagerDuty, HTTPS Webhook, S3/IPFS, EVM RPC).
// Secrets are sealed client-side with sealed:v2 AAD before leaving the browser.
import { useState } from 'react';
import { I } from '../ui/icons.jsx';
import { Field, Modal, Select, toast } from '../ui/kit.jsx';
import { saveConnection, useStore } from '../lib/store.js';
import { short } from '../lib/format.js';

const KIND_LABELS = {
  slack: 'Slack webhook URL',
  discord: 'Discord webhook URL',
  pagerduty: 'PagerDuty routing key',
  webhook: 'HTTPS endpoint URL',
  ipfs: 'IPFS pinning endpoint',
  s3: 'S3 / R2 bucket URL',
  evm: 'EVM L2 RPC URL',
};

export function ConnectionModal({ initialKind = 'slack', onClose }) {
  const workers = useStore(s => s.workers).filter(w => w.online && w.sealKey);
  const [kind, setKind] = useState(initialKind);
  const [name, setName] = useState('');
  const [secret, setSecret] = useState('');
  const [worker, setWorker] = useState(workers[0]?.worker || '');
  const [err, setErr] = useState('');

  const isEndpointOnly = kind === 'evm' || kind === 'webhook' || kind === 'ipfs' || kind === 's3';

  const save = () => {
    const cleanName = name.trim();
    const cleanVal = secret.trim();
    if (!cleanName) return setErr('Give this connection a short name.');
    if (!cleanVal) return setErr(`Enter the ${KIND_LABELS[kind]}.`);
    const w = workers.find(x => x.worker === worker);
    saveConnection({
      kind,
      name: cleanName,
      endpoint: isEndpointOnly ? cleanVal : '',
      secret: !isEndpointOnly ? cleanVal : undefined,
      worker: w?.worker || '',
      workerSealKey: w?.sealKey || '',
      hint: isEndpointOnly ? cleanVal.replace(/^https?:\/\//, '').slice(0, 28) : `•••• ${cleanVal.slice(-4)}`,
    });
    toast(`Saved ${cleanName} to Connections.`);
    onClose();
  };

  return (
    <Modal
      title="Add connection"
      sub="Configure once and reuse across any Action node in Studio Canvas."
      onClose={onClose}
      footer={
        <>
          <span className="sp" />
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={save}>
            Save connection
          </button>
        </>
      }
    >
      <Field label="Type">
        <Select
          value={kind}
          onChange={v => {
            setKind(v);
            setErr('');
          }}
          options={[
            { value: 'slack', label: 'Slack (sealed webhook)' },
            { value: 'discord', label: 'Discord (sealed webhook)' },
            { value: 'pagerduty', label: 'PagerDuty (routing key)' },
            { value: 'webhook', label: 'HTTPS Webhook (Svix v2 signed)' },
            { value: 'ipfs', label: 'IPFS Archive (Pinata / web3.storage)' },
            { value: 's3', label: 'S3 / R2 Archive Bucket' },
            { value: 'evm', label: 'EVM L2 RPC (Base / Arbitrum / Optimism)' },
          ]}
        />
      </Field>
      <Field label="Connection name" htmlFor="conn-name">
        <input id="conn-name" className="input" placeholder="e.g. Ops Alerts" value={name} onChange={e => (setName(e.target.value), setErr(''))} autoFocus />
      </Field>
      <Field label={KIND_LABELS[kind]} htmlFor="conn-secret" err={err}>
        <input
          id="conn-secret"
          className="input mono"
          type={!isEndpointOnly ? 'password' : 'text'}
          placeholder={isEndpointOnly ? 'https://…' : 'Paste secret'}
          value={secret}
          onChange={e => (setSecret(e.target.value), setErr(''))}
        />
      </Field>
      {!isEndpointOnly && workers.length > 0 && (
        <Field label="Seal to worker" hint="Encrypted locally with sealed:v2 AAD before storing.">
          <Select value={worker} onChange={setWorker} options={workers.map(w => ({ value: w.worker, label: `Worker ${short(w.worker)}` }))} />
        </Field>
      )}
      <div className="alert info">
        <I n="shield-check" s={15} />
        <span>Secrets never go on Arkiv in plain text. Only sealed ciphertext or off-chain references are used by workers.</span>
      </div>
    </Modal>
  );
}
