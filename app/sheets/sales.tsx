import { Row } from '@/components/row';
import { aud } from '@/lib/pricing';
import { sales } from '@/lib/sales';
import { useApp } from '../state';

/** Everything behind the mention on Finds, when it's more than one thing. */
export function SalesSheet({ ids }: { ids: string[] }) {
  const { world, rates } = useApp(), list = sales(world, rates).filter(s => ids.includes(s.id));
  return <div className="sb"><h2>Cheaper than usual</h2>
    {list.map(s => <Row key={s.id} thing={s.thing} plain note={`${s.thing.best!.offer.shop}, usually ${aud(s.usually)}`}/>)}
    {!list.length && <p className="emp">Nothing here now.</p>}
  </div>;
}
