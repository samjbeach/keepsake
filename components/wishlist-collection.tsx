import { useEffect, useState } from 'react';
import { Archive, Bookmark, LayoutGrid, List, Pencil, Search, X, ChevronDown, ArrowUpDown, Folder, FolderPlus, Plus, Check, SlidersHorizontal, ArrowUp, ArrowDown } from 'lucide-react';
import { ProductImage } from '@/components/product-image';
import { PinButton } from '@/components/pin-button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { type Item, type Project, latest } from '@/lib/model';
import { filterItems, recordedAt, sortItems, type SortKey } from '@/lib/collection';
import { aud, bestPrice, type Rates } from '@/lib/pricing';

type Props = {
  items: Item[]; projects: Project[]; rates: Rates; pinning: string[]; onPin: (item: Item) => void;
  onOpen: (id: string) => void; onEdit: (item: Item) => void;
  onNewProject: () => void; onEditProject: (project: Project) => void; onAdd: (projectId: string | null) => void;
  onMove: (ids: string[], projectId: string | null) => Promise<void>;
  onCreateProject: (name: string, id?: string) => Promise<Project>;
};
export function WishlistCollection({ items, projects, rates, pinning, onPin, onOpen, onEdit, onNewProject, onEditProject, onAdd, onMove, onCreateProject }: Props) {
  const [query, setQuery] = useState(''), [tag, setTag] = useState('all');
  const [scope, setScope] = useState<'all' | 'saved' | 'projects' | 'archive'>('all');
  const [sort, setSort] = useState<{ key: SortKey; direction: 'asc' | 'desc' }>({ key: 'default', direction: 'asc' });
  const [view, setView] = useState<'table' | 'cards'>('table'), [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [filtersOpen, setFiltersOpen] = useState(false), [selecting, setSelecting] = useState(false), [selected, setSelected] = useState<string[]>([]);
  const [moving, setMoving] = useState(false), [target, setTarget] = useState('saved'), [newName, setNewName] = useState(''), [newProjectId, setNewProjectId] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => {
    try {
      const prefs = JSON.parse(localStorage.getItem('keepsake.collection.v2') || '{}');
      if (prefs.view === 'table' || prefs.view === 'cards') setView(prefs.view);
      if (prefs.expanded && typeof prefs.expanded === 'object' && !Array.isArray(prefs.expanded)) setExpanded(prefs.expanded);
    } catch { /* Device preferences are optional. */ }
  }, []);
  useEffect(() => { setSelected(old => old.filter(id => items.some(i => i.id === id))); }, [items]);
  function remember(nextView: typeof view, nextExpanded: typeof expanded) {
    setView(nextView); setExpanded(nextExpanded);
    try { localStorage.setItem('keepsake.collection.v2', JSON.stringify({ view: nextView, expanded: nextExpanded })); } catch { /* Storage may be disabled. */ }
  }
  const tags = [...new Set(items.flatMap(i => i.tags ?? []))].sort();
  const searching = !!query.trim() || tag !== 'all';
  const visible = sortItems(filterItems(items, query, tag, projects, scope), sort.key, sort.direction, rates);
  const archived = scope === 'archive';
  const active = items.filter(i => !i.archivedAt);
  const archiveMatches = searching && !archived ? filterItems(items, query, tag, projects, 'archive').length : 0;
  function switchScope(next: typeof scope) {
    setSelected([]); setSelecting(false); setScope(next);
  }
  const standalone = archived ? visible : visible.filter(i => !projects.some(p => p.id === i.projectId));
  const standaloneCount = active.filter(i => !projects.some(p => p.id === i.projectId)).length;
  const shownProjects = archived || scope === 'saved' ? [] : projects.filter(p => !searching || visible.some(i => i.projectId === p.id) || (tag === 'all' && p.name.toLowerCase().includes(query.trim().toLowerCase())));
  const toggleSelection = (id: string) => setSelected(old => old.includes(id) ? old.filter(x => x !== id) : [...old, id]);
  function sortColumn(key: SortKey) { setSort(s => ({ key, direction: s.key === key ? s.direction === 'asc' ? 'desc' : 'asc' : key === 'recorded' ? 'desc' : 'asc' })); }
  function tagChips(i: Item) { return <div className="tag-list">{(i.tags ?? []).map(t => <button key={t} className="tag-chip" onClick={() => { setTag('tag:' + t); setFiltersOpen(true); }}>{t}</button>)}</div>; }
  function price(i: Item) {
    const p = bestPrice(i, rates), hasPrice = i.offers.some(o => latest(o));
    return p ? <span className="price-pair" title={`${p.estimated ? 'Estimated ' : ''}AUD. Best saved total at ${p.shop}, including entered shipping.`}><strong>{p.estimated && <span className="approx">≈ </span>}{aud(p.price)}</strong><span className="price-total">({aud(p.total)}<span className="mobile-total-label"> total</span>)</span></span> : <span className="no-price">{hasPrice ? 'AUD rate needed' : 'No price yet'}</span>;
  }
  const columns: { key: SortKey; label: string }[] = [{ key: 'name', label: 'Product' }, { key: 'tags', label: 'Tags' }, { key: 'offers', label: 'Shops' }, { key: 'price', label: 'Price (total) · AUD' }, { key: 'recorded', label: 'Recorded' }];
  function pinControl(i: Item, className = '') { return selecting ? null : <PinButton item={i} busy={pinning.includes(i.id)} onToggle={onPin} className={className}/>; }
  function products(group: Item[]) {
    if (!group.length) return null;
    return <>
      <div className={`desktop-products ${view === 'cards' ? 'is-grid' : ''}`}>
        {view === 'table' ? <table className="wishlist-table"><thead><tr>{selecting && <th className="select-cell"><span className="sr-only">Select</span></th>}{columns.map(c => <th key={c.key} aria-sort={sort.key === c.key ? sort.direction === 'asc' ? 'ascending' : 'descending' : 'none'}><button className="sort-heading" onClick={() => sortColumn(c.key)}>{c.label}{sort.key === c.key ? sort.direction === 'asc' ? <ArrowUp size={13}/> : <ArrowDown size={13}/> : <ArrowUpDown size={13}/>}</button></th>)}<th className="action-cell"><span className="sr-only">Pin and edit</span></th></tr></thead><tbody>{group.map(i => <tr key={i.id} className={selected.includes(i.id) ? 'is-selected' : ''}>
          {selecting && <td className="select-cell"><input type="checkbox" aria-label={`Select ${i.name}`} checked={selected.includes(i.id)} onChange={() => toggleSelection(i.id)}/></td>}
          <td><button className="table-product" onClick={() => selecting ? toggleSelection(i.id) : onOpen(i.id)}><span className="table-image"><ProductImage src={i.image} name=""/></span><span>{i.name}<small>{i.offers.length === 1 ? i.offers[0].shop : i.offers.length ? `${i.offers.length} shops saved` : 'Just bookmarked'}</small></span></button></td>
          <td>{tagChips(i)}</td><td><button className="offer-count" onClick={() => onOpen(i.id)} aria-label={`View ${i.offers.length} shops for ${i.name}`}>{i.offers.length || '—'}</button></td><td>{price(i)}</td>
          <td className="recorded">{recordedAt(i) ? <time dateTime={recordedAt(i)}>{new Date(recordedAt(i)).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}</time> : '—'}</td><td className="action-cell"><div className="item-actions">{pinControl(i)}<button className="icon-btn" aria-label={`Edit ${i.name}`} onClick={() => onEdit(i)}><Pencil size={16}/></button></div></td>
        </tr>)}</tbody></table> : <div className="product-grid">{group.map(i => <article key={i.id} className={`product-card ${selected.includes(i.id) ? 'is-selected' : ''}`}>
          {pinControl(i, 'card-pin')}
          {selecting && <label className="card-select"><input type="checkbox" checked={selected.includes(i.id)} onChange={() => toggleSelection(i.id)} aria-label={`Select ${i.name}`}/></label>}
          <button className="card-open" onClick={() => selecting ? toggleSelection(i.id) : onOpen(i.id)}><div className="product-image"><ProductImage src={i.image} name=""/></div><div className="card-content"><span className="card-shop">{i.offers.length === 1 ? i.offers[0].shop : `${i.offers.length} shops saved`}</span><h3>{i.name}</h3>{price(i)}</div></button><div className="card-tags">{tagChips(i)}</div>
        </article>)}</div>}
      </div>
      <div className="mobile-products">{group.map(i => <article className={`mobile-product ${selected.includes(i.id) ? 'is-selected' : ''}`} key={i.id}>
        {pinControl(i, 'mobile-pin')}
        {selecting && <input className="mobile-check" type="checkbox" checked={selected.includes(i.id)} onChange={() => toggleSelection(i.id)} aria-label={`Select ${i.name}`}/>}
        <button className="mobile-product-open" onClick={() => selecting ? toggleSelection(i.id) : onOpen(i.id)}><span className="mobile-image"><ProductImage src={i.image} name=""/></span><span className="mobile-product-info"><span className="mobile-product-name">{i.name}</span><span className="mobile-shop">{i.offers.length === 1 ? i.offers[0].shop : i.offers.length ? `${i.offers.length} shops saved` : 'Just bookmarked'}</span>{price(i)}</span></button>
        <div className="mobile-tags">{tagChips(i)}</div>
      </article>)}</div>
    </>;
  }
  async function move() {
    setBusy(true); setError('');
    try {
      let destination = target === 'saved' ? null : target;
      if (target === 'new') { const p = await onCreateProject(newName, newProjectId); destination = p.id; setTarget(p.id); }
      await onMove(selected, destination);
      setMoving(false); setSelected([]); setSelecting(false);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  return <section className="collection" aria-label="Saved products">
    <div className="collection-nav"><div className="scope-tabs" aria-label="Show products">{([{ id: 'all', name: 'Wishlist', count: active.length }, { id: 'saved', name: 'Saved for later', count: standaloneCount }, { id: 'projects', name: 'Projects', count: projects.length }, { id: 'archive', name: 'Archive', count: items.length - active.length }] as const).map(t => <button key={t.id} aria-pressed={scope === t.id} className={scope === t.id ? 'active' : ''} onClick={() => switchScope(t.id)}>{t.name}<span>{t.count}</span></button>)}</div><button className="btn secondary small new-project" aria-label="New project" onClick={onNewProject}><FolderPlus size={16}/><span>New project</span></button></div>
    <div className="collection-toolbar"><div className="search-field"><Search size={17}/><input aria-label="Search saved products and projects" type="search" placeholder={archived ? "Search purchased products…" : "Search products, shops, tags…"} value={query} onChange={e => setQuery(e.target.value)}/>{query && <button className="icon-btn" aria-label="Clear search" onClick={() => setQuery('')}><X size={16}/></button>}</div>
      <button className={`icon-btn mobile-filter-toggle ${tag !== 'all' ? 'active' : ''}`} aria-label="Filter and sort" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}><SlidersHorizontal size={18}/></button>
      <div className={`filter-controls ${filtersOpen ? 'is-open' : ''}`}><select aria-label="Filter by tag" value={tag} onChange={e => setTag(e.target.value)}><option value="all">All tags</option><option value="untagged">Untagged</option>{tags.map(t => <option key={t} value={'tag:' + t}>{t}</option>)}</select><select aria-label="Sort products" value={`${sort.key}:${sort.direction}`} onChange={e => { const [key, direction] = e.target.value.split(':'); setSort({ key: key as SortKey, direction: direction as 'asc' | 'desc' }); }}><option value="default:asc">Default · pinned first</option><option value="name:asc">Name A–Z</option><option value="name:desc">Name Z–A</option><option value="price:asc">Total: low to high</option><option value="price:desc">Total: high to low</option><option value="recorded:desc">Recently recorded</option><option value="recorded:asc">Oldest recorded</option><option value="offers:desc">Most shops</option><option value="offers:asc">Fewest shops</option><option value="tags:asc">Tags A–Z</option><option value="tags:desc">Tags Z–A</option></select></div>
      <div className="view-switch" aria-label="Desktop layout"><button aria-label="Table view" aria-pressed={view === 'table'} onClick={() => remember('table', expanded)}><List size={18}/></button><button aria-label="Card view" aria-pressed={view === 'cards'} onClick={() => remember('cards', expanded)}><LayoutGrid size={17}/></button></div>
      <button className={`btn secondary small select-toggle ${selecting ? 'active' : ''}`} onClick={() => { setSelecting(!selecting); setSelected([]); }}>{selecting ? 'Done' : 'Select'}</button>
    </div>
    {searching && <div className="search-summary" role="status"><span>{visible.length} matching {visible.length === 1 ? 'product' : 'products'}{tag !== 'all' && ` · ${tag === 'untagged' ? 'Untagged' : tag.slice(4)}`}</span><button onClick={() => { setQuery(''); setTag('all'); }}>Clear filters</button></div>}
    {archiveMatches > 0 && <button className="text-button archive-match" onClick={() => switchScope('archive')}><Archive size={15}/>View {archiveMatches} {archiveMatches === 1 ? 'match' : 'matches'} in Archive</button>}
    {selecting && <div className="selection-bar"><span aria-live="polite">{selected.length} selected</span><button className="text-button" onClick={() => setSelected(visible.slice(0, 200).map(i => i.id))}>Select results{visible.length > 200 ? ' (first 200)' : ''}</button><button className="btn primary small" disabled={!selected.length} onClick={() => { setMoving(true); setError(''); setTarget('saved'); setNewName(''); setNewProjectId(crypto.randomUUID()); }}><Folder size={15}/>Move to…</button></div>}
    {archived && !searching && !visible.length && <div className="collection-empty"><Archive size={28}/><h2>No purchases archived yet</h2><p>Open a wishlist product and choose “Mark as purchased” to keep it here.</p><button className="btn secondary" onClick={() => switchScope('all')}>View wishlist</button></div>}
    {(!archived || searching) && !standalone.length && !shownProjects.length && <div className="collection-empty"><Bookmark size={28}/><h2>{searching ? 'No matching finds' : scope === 'projects' ? 'Give your next decision a home.' : 'Keep a good find for later.'}</h2><p>{searching ? 'Try another name, shop or tag.' : scope === 'projects' ? 'Group your options in a project, then fold it away when you’re done browsing.' : 'Save a link above or add a product by hand.'}</p><button className="btn secondary" onClick={() => searching ? (setQuery(''), setTag('all')) : scope === 'projects' ? onNewProject() : onAdd(null)}>{searching ? 'Clear filters' : scope === 'projects' ? 'Create a project' : 'Add a product'}</button></div>}
    {!!standalone.length && <section className="saved-section"><div className="group-label"><h2>{archived ? <><Archive size={15}/>Purchased</> : <><Bookmark size={15}/>Saved for later</>}<span>{standalone.length}</span></h2>{scope === 'all' && <span className="group-hint">The finds you want to keep close</span>}</div><div className="saved-surface">{products(standalone)}</div></section>}
    {!!shownProjects.length && <div className="projects-section">{scope === 'all' && <div className="group-label"><h2><Folder size={15}/>Shopping projects<span>{shownProjects.length}</span></h2><span className="group-hint">Compare options. Fold away the rest.</span></div>}{shownProjects.map(project => {
      const group = visible.filter(i => i.projectId === project.id), all = active.filter(i => i.projectId === project.id), open = searching || expanded[project.id] === true;
      return <section className={`project-section ${open ? 'is-open' : ''}`} key={project.id}><div className="project-header"><button className="project-disclosure" aria-expanded={open} aria-controls={`project-${project.id}`} onClick={() => remember(view, { ...expanded, [project.id]: !open })} disabled={searching}><span className="folder-mark"><Folder size={20}/></span><span className="project-heading"><strong>{project.name}</strong><span>{searching ? `${group.length} of ` : ''}{all.length} {all.length === 1 ? 'option' : 'options'}<span className="project-status"> · {open ? 'Comparing' : 'Tap to compare'}</span></span></span><ChevronDown className="project-chevron" size={18}/></button><button className="icon-btn" aria-label={`Manage project ${project.name}`} onClick={() => onEditProject(project)}><Pencil size={16}/></button></div>
        <div id={`project-${project.id}`} hidden={!open}>{products(group)}{!group.length && <p className="project-empty">{searching ? 'No matching products in this project.' : 'Add your options here, or use Select to move existing products.'}</p>}<div className="project-footer"><button className="text-button" onClick={() => onAdd(project.id)}><Plus size={15}/>Add an option</button><span>Collapse this project to keep your list tidy.</span></div></div>
      </section>;
    })}</div>}
    {items.length > 0 && <p className="collection-footnote">All prices in AUD · Brackets include entered shipping · Price sorting uses totals</p>}
    <Dialog open={moving} onOpenChange={value => { if (!busy) setMoving(value); }}><DialogContent className="editor-modal" showCloseButton={!busy}><DialogTitle>Move {selected.length} {selected.length === 1 ? 'product' : 'products'}</DialogTitle><DialogDescription>Keep individual finds in Saved for later, or collect your options in a project.</DialogDescription><form className="editor-form" onSubmit={e => { e.preventDefault(); void move(); }}><fieldset disabled={busy}><label htmlFor="move-project">Destination</label><select id="move-project" value={target} onChange={e => setTarget(e.target.value)}><option value="saved">Saved for later</option>{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}<option value="new">＋ Create a new project</option></select>{target === 'new' && <><label htmlFor="move-new-name">Project name</label><input id="move-new-name" placeholder="e.g. Choosing a camp mattress" required maxLength={80} value={newName} onChange={e => setNewName(e.target.value)}/></>}</fieldset>{error && <p className="form-error" role="alert">{error}</p>}<div className="editor-footer"><button type="button" className="btn secondary" disabled={busy} onClick={() => setMoving(false)}>Cancel</button><button className="btn primary" disabled={busy || !selected.length} type="submit"><Check size={17}/>{busy ? 'Moving…' : 'Move products'}</button></div></form></DialogContent></Dialog>
  </section>;
}
