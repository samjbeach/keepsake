// Links kept with a thing: reviews, mostly on YouTube.
import { importSettings, nameFromLink, pageTitle } from './importer.ts';
import { webUrl, type Link } from './model.ts';

/** The video a YouTube address points to, however it was copied, or ''. */
export function videoId(url: string): string {
  const u = new URL(url), host = u.hostname.replace(/^(www|m|music)\./, ''), [, first, second] = u.pathname.split('/');
  const id = host === 'youtu.be' ? first : host === 'youtube.com' ? first === 'watch' ? u.searchParams.get('v') : ['shorts', 'live', 'embed'].includes(first) ? second : '' : '';
  return id && /^[\w-]{11}$/.test(id) ? id : '';
}
/** One address per video, without playlists or tracking. A start time is kept, because someone chose it. */
export function tidyLink(raw: string): string {
  const url = webUrl(raw), id = videoId(url), from = new URL(url).searchParams.get('t');
  return id ? `https://www.youtube.com/watch?v=${id}${from ? `&t=${encodeURIComponent(from)}` : ''}` : url;
}
export const thumbnail = (url: string) => { const id = videoId(url); return id && `https://i.ytimg.com/vi/${id}/mqdefault.jpg`; };

const host = (url: string) => new URL(url).hostname.replace(/^www\./, '');
/** What to call it until its real title is known. */
export const linkTitle = (link: Link) => link.title || (videoId(link.url) ? 'YouTube video' : nameFromLink(link.url) || host(link.url));
export const linkSource = (link: Link) => videoId(link.url) ? link.by || 'YouTube' : host(link.url);

/** Asks YouTube itself for a video's title and channel. Any other page goes through your relay, if there is one. */
export async function readLink(url: string): Promise<{ title: string; by: string } | null> {
  if (!videoId(url)) return importSettings() ? { title: await pageTitle(url), by: '' } : null;
  const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) return null;
  const { title, author_name: by } = await res.json();
  return { title: String(title ?? '').trim().slice(0, 200), by: String(by ?? '').trim().slice(0, 120) };
}

/** A search for what other people thought of something. */
export const reviewsOn = (where: 'YouTube' | 'Google', name: string) => `https://www.${where === 'YouTube' ? 'youtube.com/results?search_query' : 'google.com/search?q'}=${encodeURIComponent(`${name} review`)}`;
