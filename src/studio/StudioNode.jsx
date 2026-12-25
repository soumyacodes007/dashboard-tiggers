// StudioNode: crisp 248px DAG card faithful to stitch-canvas-v3.png.
// At rest: only icon badge, 1-line title, and 1-line mono summary well.
// On hover / focus / selected: reveals quick actions + precision dark tooltip (dismissible via Escape).
import { useState } from 'react';
import { Handle, Position } from '@xyflow/react';
import { I } from '../ui/icons.jsx';
import { cx } from '../ui/kit.jsx';
import { CATEGORY_STYLE } from './layout.js';

export function StudioNode({ data }) {
  const [hovered, setHovered] = useState(false);
  const [tipDismissed, setTipDismissed] = useState(false);
  const st = CATEGORY_STYLE[data.category] || CATEGORY_STYLE.flow;
  const showTip = (hovered || data.selected) && !tipDismissed && !!data.tooltip;
  const showActions = hovered || data.selected;

  const onKeyDown = e => {
    if (e.key === 'Escape' && showTip) {
      e.stopPropagation();
      setTipDismissed(true);
    }
  };

  return (
    <div
      className={cx(
        'sn-card',
        data.selected && 'is-selected',
        data.testStatus === 'ok' && 'is-test-ok',
        data.testStatus === 'err' && 'is-test-err',
      )}
      onMouseEnter={() => {
        setHovered(true);
        setTipDismissed(false);
      }}
      onMouseLeave={() => {
        setHovered(false);
        setTipDismissed(false);
      }}
      onFocus={() => setTipDismissed(false)}
      onKeyDown={onKeyDown}
    >
      {!data.isTrigger && <Handle type="target" position={Position.Top} className="sn-handle" />}

      <div className="sn-head">
        <span className="sn-ico" style={{ color: st.color, background: st.bg }}>
          <I n={data.icon} s={12} />
        </span>
        <span className="sn-title trunc">{data.title}</span>

        <div className={cx('sn-quick nodrag', showActions && 'show')}>
          <button
            type="button"
            className="sn-qbtn"
            aria-label={`Test ${data.title}`}
            title="Test step"
            onClick={e => {
              e.stopPropagation();
              data.onTestStep?.(data.id);
            }}
          >
            <I n="play" s={11} />
          </button>
          <button
            type="button"
            className="sn-qbtn"
            aria-label={`Options for ${data.title}`}
            title="Add child step"
            onClick={e => {
              e.stopPropagation();
              data.onQuickAdd?.(data.id);
            }}
          >
            <I n="ellipsis" s={12} />
          </button>
        </div>
      </div>

      <div className="sn-well trunc">
        {data.codePrefix && <span className="sn-pfx">{data.codePrefix}</span>}
        <span>{data.summary}</span>
      </div>

      <Handle type="source" position={Position.Bottom} className="sn-handle" />

      {showTip && (
        <div
          className="sn-tooltip"
          role="tooltip"
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
        >
          <span className="sn-tip-dot" style={{ background: st.dot }} />
          <span>{data.tooltip}</span>
        </div>
      )}
    </div>
  );
}
