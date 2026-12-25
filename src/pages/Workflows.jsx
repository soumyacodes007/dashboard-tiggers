// Workflows: unified list of v2 workflows, v2 monitors, normalized legacy v1 rules, and studio drafts.
// Clicking any row opens the Studio Canvas directly (#/workflows/:key).
import { useState } from 'react';
import { normalizeRuleToWorkflow } from 'arkiv-triggers';
import { I } from '../ui/icons.jsx';
import { Empty, Panel, Seg, StateIcon, cx } from '../ui/kit.jsx';
import { dropStudioDraft, useStore } from '../lib/store.js';
import { go, href } from '../lib/router.js';
import { ago, short } from '../lib/format.js';
import { STUDIO_TEMPLATES } from '../studio/templates.js';

function classifyWorkflow(wf) {
  const kind = wf.trigger?.kind || wf.watch?.kind || '';
  if (kind.startsWith('monitor.')) return 'monitors';
  if (kind === 'collection.expiring' || Object.values(wf.steps || {}).some(s => s.action === 'arkiv.extend')) return 'keepalive';
  if (kind.startsWith('schedule.')) return 'scheduled';
  return 'workflow';
}

export function Workflows() {
  const { wallet, workflows, monitors, rules, studioDrafts } = useStore();
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');

  const items = [
    ...workflows.map(w => ({
      id: w.key,
      name: w.name || w.slug,
      subtitle: w.trigger?.kind || 'workflow',
      tag: w.shadow ? 'Shadow' : w.paused ? 'Paused' : 'Live',
      state: w.paused ? 'draft' : w.shadow ? 'waiting' : 'active',
      kind: classifyWorkflow(w),
      shadow: !!w.shadow,
      legacy: false,
      key: w.key,
    })),
    ...monitors.map(m => ({
      id: m.key,
      name: m.name || m.slug,
      subtitle: m.watch?.kind || 'monitor',
      tag: m.severity || 'info',
      state: m.paused ? 'draft' : 'active',
      kind: 'monitors',
      shadow: !!m.shadow,
      legacy: false,
      key: m.key,
    })),
    ...rules.map(r => {
      const n = normalizeRuleToWorkflow(r);
      return {
        id: r.key,
        name: n.name || short(r.key),
        subtitle: `${n.trigger.kind} · v1`,
        tag: 'v1 Rule',
        state: 'active',
        kind: classifyWorkflow(n),
        shadow: false,
        legacy: true,
        key: r.key,
      };
    }),
  ];

  const counts = {
    all: items.length,
    monitors: items.filter(i => i.kind === 'monitors').length,
    keepalive: items.filter(i => i.kind === 'keepalive').length,
    scheduled: items.filter(i => i.kind === 'scheduled').length,
    shadow: items.filter(i => i.shadow).length,
    drafts: studioDrafts.length,
  };

  const match = x => !q || `${x.name} ${x.subtitle} ${x.id}`.toLowerCase().includes(q.toLowerCase());
  const filtered =
    filter === 'drafts'
      ? []
      : items.filter(i => {
          if (filter === 'shadow') return i.shadow;
          if (filter === 'all') return true;
          return i.kind === filter;
        }).filter(match);

  const openTemplate = id => {
    sessionStorage.setItem('trg.template', id);
    go('workflows/new');
  };

  return (
    <div className="page">
      <div className="ph">
        <div>
          <h1>Workflows</h1>
          <p>Unified list of workflows, monitors, and legacy v1 rules on Arkiv Rabdi. Click any row to open Studio Canvas.</p>
        </div>
        <div className="acts">
          <a className="btn btn-primary" href={href('workflows/new')}>
            <I n="plus" s={14} />
            New workflow
          </a>
        </div>
      </div>

      {/* Starter template row */}
      <div className="grid2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, marginBottom: 16 }}>
        {STUDIO_TEMPLATES.map(t => (
          <button
            key={t.id}
            type="button"
            className="panel"
            style={{ textAlign: 'left', padding: '12px 14px', cursor: 'pointer' }}
            onClick={() => openTemplate(t.id)}
          >
            <div className="row" style={{ gap: 6, marginBottom: 4 }}>
              <span style={{ fontWeight: 600, fontSize: 13 }}>{t.workflow.name}</span>
              <span className="sp" />
              <span className="badge" style={{ fontSize: 10.5 }}>{t.category}</span>
            </div>
            <div className="faint" style={{ fontSize: 12, lineHeight: 1.4 }}>{t.description}</div>
          </button>
        ))}
      </div>

      <div className="row" style={{ gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <Seg
          value={filter}
          onChange={setFilter}
          label="Filter workflows"
          options={[
            ['all', 'All', counts.all],
            ['monitors', 'Monitors', counts.monitors || ''],
            ['keepalive', 'Keep-Alives', counts.keepalive || ''],
            ['scheduled', 'Scheduled', counts.scheduled || ''],
            ['shadow', 'Shadow', counts.shadow || ''],
            ['drafts', 'Drafts', counts.drafts || ''],
          ]}
        />
        <span className="sp" />
        <div className="inwrap" style={{ width: 240 }}>
          <I n="search" s={13} />
          <input className="input" placeholder="Search workflows" value={q} onChange={e => setQ(e.target.value)} aria-label="Search workflows" />
        </div>
      </div>

      {filter === 'drafts' ? (
        <Panel body={false}>
          {studioDrafts.length ? (
            <div className="rlist">
              {studioDrafts.map(d => (
                <div key={d.id} className="rrow" onClick={() => go(`workflows/${d.id}`)}>
                  <StateIcon state="draft" s={16} />
                  <div style={{ minWidth: 0 }}>
                    <div className="t trunc">{d.name || d.slug}</div>
                    <div className="s trunc">Local draft · saved {ago(d.updatedAt)} · {d.trigger?.kind || 'workflow'}</div>
                  </div>
                  <div className="hide-sm" />
                  <div className="hide-sm" />
                  <div className="hide-sm" />
                  <button
                    type="button"
                    className="ibtn ibtn-sm"
                    aria-label="Delete draft"
                    onClick={e => {
                      e.stopPropagation();
                      dropStudioDraft(d.id);
                    }}
                  >
                    <I n="trash-2" s={14} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="panel-b">
              <Empty icon="pencil" title="No drafts yet" text="Workflows you save locally before publishing appear here." />
            </div>
          )}
        </Panel>
      ) : filtered.length ? (
        <Panel body={false} className="rlist">
          {filtered.map(item => (
            <div key={item.id} className="rrow" onClick={() => go(`workflows/${item.key}`)}>
              <StateIcon state={item.state} s={16} />
              <div style={{ minWidth: 0 }}>
                <div className="t trunc">{item.name}</div>
                <div className="s trunc mono" style={{ fontSize: 11.5 }}>{item.subtitle}</div>
              </div>
              <div className="hide-sm">
                <span className={cx('badge', item.shadow && 'amber', item.legacy && 'muted')}>{item.tag}</span>
              </div>
              <div className="hide-sm mono faint" style={{ fontSize: 11.5 }}>{short(item.key)}</div>
              <div className="hide-sm" />
              <I n="chevron-right" s={15} className="faint" />
            </div>
          ))}
        </Panel>
      ) : (
        <Panel>
          <Empty
            icon="zap"
            title={wallet ? 'No workflows match yet' : 'Start building in Studio Canvas'}
            text={wallet ? 'Pick a template above or create a new workflow from scratch.' : 'You can design, dry-run, and export opentrigger.json in Studio Canvas right now — connect a wallet only when publishing.'}
          >
            <button type="button" className="btn btn-primary btn-sm" onClick={() => openTemplate('escrow-settlement-saga')}>
              <I n="plus" s={13} />
              Open Studio Canvas
            </button>
          </Empty>
        </Panel>
      )}
    </div>
  );
}
