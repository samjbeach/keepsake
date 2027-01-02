import { haptic, useApp } from '@/app/state';
import { Icon } from './icons';

/** Copies something in one tap, to search for or send on. */
export function Copy({ text, label, done }: { text: string; label: string; done: string }) {
  const { say } = useApp();
  const copy = async () => { try { await navigator.clipboard.writeText(text); haptic(6); say(done); } catch { say('This browser didn’t allow copying'); } };
  return <button type="button" className="ib cp" aria-label={label} onClick={() => void copy()}><Icon name="copy"/></button>;
}
