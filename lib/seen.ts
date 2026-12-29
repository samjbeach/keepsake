// Which price drops you've already looked at. Kept by the id of the recorded price,
// so a further drop, or a new sale at the same price, counts as news again.
const KEY = 'keepsake.seenDrops';

export function seenDrops(): string[] { try { const ids = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(ids) ? ids : []; } catch { return []; } }
export function markSeen(id: string) {
  const ids = seenDrops();
  if (!ids.includes(id)) try { localStorage.setItem(KEY, JSON.stringify([...ids, id].slice(-300))); } catch { /* The banner just stays big. */ }
}
