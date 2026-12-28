import { Loader2, Pin } from 'lucide-react';
import type { Item } from '@/lib/model';

export function PinButton({ item, busy, onToggle, className = '', showLabel = false }: {
  item: Item; busy: boolean; onToggle: (item: Item) => void; className?: string; showLabel?: boolean;
}) {
  const action = item.pinned ? 'Unpin' : 'Pin to top';
  return <button type="button" className={`${showLabel ? 'btn secondary small' : 'icon-btn'} pin-button ${item.pinned ? 'is-pinned' : ''} ${className}`}
    aria-label={`${action}: ${item.name}`} aria-pressed={!!item.pinned} title={action}
    disabled={busy} onClick={() => onToggle(item)}>
    {busy ? <Loader2 size={16} className="spin"/> : <Pin size={16} fill={item.pinned ? 'currentColor' : 'none'}/>}
    {showLabel && <span>{action}</span>}
  </button>;
}
