import type { SequencerStatus } from '../../../../shared/types.js';

interface StatusPanelProps {
  status: SequencerStatus;
}

const STATUS_ITEMS: { key: keyof SequencerStatus; label: string }[] = [
  { key: 'isReceivingSignal', label: 'isReceivingSignal' },
  { key: 'isSequencing', label: 'isSequencing' },
  { key: 'isPlaying', label: 'isPlaying' },
  { key: 'isSyncWithStrudel', label: 'isSyncWithStrudel' },
  { key: 'isSendingToStrudel', label: 'isSendingToStrudel' },
];

export function StatusPanel({ status }: StatusPanelProps) {
  return (
    <section className="status-panel">
      <h2 className="section-heading">Status</h2>
      <ul className="status-list">
        {STATUS_ITEMS.map(({ key, label }) => {
          const active = status[key];
          return (
            <li key={key} className="status-item">
              <span className="status-label">{label}</span>
              <span
                className={`status-led${active ? ' on' : ''}`}
                aria-label={`${label}: ${active ? 'on' : 'off'}`}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
