import { Row } from '@/components/row';
import { aud } from '@/lib/pricing';
import { sales, type Sale } from '@/lib/sales';
import { useApp } from '../state';

export const saleTitle = (rare: boolean) => rare ? 'Rarely this cheap' : 'Cheaper than before';
/** "Usually" is only said when there's enough to go by. */
export const wasPrice = (s: Sale) => `${s.rare ? 'usually' : 'was'} ${aud(s.was)}`;
export const SaleRow = ({ sale: s }: { sale: Sale }) => <Row thing={s.thing} plain note={wasPrice(s).replace(/^./, c => c.toUpperCase())}/>;

/** Everything behind a banner on Finds, when there's more than it has room for. */
export function SalesSheet({ rare, ids }: { rare: boolean; ids: string[] }) {
  const { world, rates } = useApp(), list = sales(world, rates).filter(s => ids.includes(s.id));
  return <div className="sb"><h2>{saleTitle(rare)}</h2>
    {list.map(s => <SaleRow key={s.id} sale={s}/>)}
    {!list.length && <p className="emp">Nothing here now.</p>}
  </div>;
}
