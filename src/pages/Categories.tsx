import { useEffect, useRef, useState } from 'react'
import { useData } from '../lib/data'
import { useI18n, catName } from '../lib/i18n'
import { autoStyle, COLOR_CHOICES } from '../lib/catStyle'
import { PIC_GROUPS } from '../lib/catPics'
import { squareImage } from '../lib/image'
import type { Category } from '../lib/types'
import { Card, CatIcon, EmojiPic, Field, Icon, ICONS } from '../components/ui'

type Kind = 'expense' | 'income'

export default function Categories() {
  const { categories, me } = useData()
  const { t, lang } = useI18n()
  const [editing, setEditing] = useState<Category | 'new' | null>(null)
  const canEdit = me?.role !== 'viewer'
  const shown = categories.filter((c) => !c.archived)
  const groups: [string, Category[]][] = [
    [t('expenses'), shown.filter((c) => c.kind !== 'income')],
    [t('income'), shown.filter((c) => c.kind === 'income')],
    [t('hiddenCats'), categories.filter((c) => c.archived)],
  ]
  const open = (c: Category | 'new') => { setEditing(c); window.scrollTo({ top: 0, behavior: 'smooth' }) }

  return (
    <div className="page">
      <header className="page-head">
        <h1>{t('categoriesT')}</h1>
        {canEdit && <button type="button" className="icon-btn primary" aria-label={t('newCategory')} onClick={() => open('new')}><Icon d={ICONS.plus} /></button>}
      </header>
      {editing && <CategoryForm key={editing === 'new' ? 'new' : editing.id} initial={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      {groups.map(([title, list], gi) => list.length > 0 && (
        <section key={title}>
          <div className="section-title"><h2>{title}</h2><span className="muted small">{list.length}</span></div>
          {gi === 2 && <p className="muted small" style={{ margin: '0 2px' }}>{t('hiddenHint')}</p>}
          <Card className="list-card">
            {list.map((c) => (
              <button key={c.id} type="button" className="tx-row receipt-row" disabled={!canEdit} onClick={() => open(c)}>
                <CatIcon category={c} />
                <div className="grow">
                  <div className="strong ellipsis">{catName(c, lang)}</div>
                  <div className="small muted ellipsis">{lang === 'ru' ? c.name_en : c.name_ru}</div>
                </div>
                {canEdit && <span className="muted"><Icon d={ICONS.chev} size={18} /></span>}
              </button>
            ))}
          </Card>
        </section>
      ))}
    </div>
  )
}

function CategoryForm({ initial, onDone }: { initial: Category | null; onDone: () => void }) {
  const { store, refresh, categories } = useData()
  const { t, lang } = useI18n()
  const fileRef = useRef<HTMLInputElement>(null)
  const camRef = useRef<HTMLInputElement>(null)
  const [nameEn, setNameEn] = useState(initial?.name_en ?? '')
  const [nameRu, setNameRu] = useState(initial?.name_ru ?? '')
  const [kind, setKind] = useState<Kind>(initial?.kind === 'income' ? 'income' : 'expense')
  const [icon, setIcon] = useState<string | null>(initial?.icon ?? null)
  const [color, setColor] = useState<string | null>(initial?.color ?? null)
  const [imagePath, setImagePath] = useState<string | null>(initial?.image_path ?? null)
  const [imageUrl, setImageUrl] = useState<string | null>(initial?.image_url ?? null)
  const [tab, setTab] = useState<'emoji' | 'photo'>(initial?.image_path ? 'photo' : 'emoji')
  // Opens on the theme that holds the current picture.
  const [group, setGroup] = useState(() => { const now = initial?.icon ?? autoStyle(initial?.name_en ?? '').icon; return Math.max(0, initial ? PIC_GROUPS.findIndex((g) => g.items.includes(now)) : 0) })
  // Keep the chosen theme visible in the scrolling row (without moving the page).
  const groupsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const row = groupsRef.current, chip = row?.children[group] as HTMLElement | undefined
    if (row && chip) row.scrollLeft = chip.offsetLeft - row.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2
  }, [group, tab])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const previewName = (lang === 'ru' ? nameRu || nameEn : nameEn || nameRu) || t('newCategory')
  const auto = autoStyle(nameEn || nameRu)
  const preview = { name_en: nameEn || nameRu, icon, color, image_url: tab === 'photo' ? imageUrl : null }
  const msg = (e: unknown) => (e instanceof Error && e.message === 'needs_migration_5' ? t('needsMigration5') : t('error', { e: e instanceof Error ? e.message : String(e) }))

  async function onFile(f: File | undefined) {
    if (!f) return
    setBusy(true); setErr(null)
    try {
      const blob = await squareImage(f)
      const path = await store.uploadCategoryImage(blob)
      setImagePath(path); setImageUrl(URL.createObjectURL(blob))
    } catch (e) { setErr(msg(e)) } finally { setBusy(false) }
  }

  async function save(archived = initial?.archived ?? false) {
    const en = nameEn.trim(), ru = nameRu.trim()
    if (!en && !ru) { setErr(t('nameNeeded')); return }
    setBusy(true); setErr(null)
    const pic = tab === 'photo' ? imagePath : null
    const base = { name_en: en || ru, name_ru: ru || en, color, archived }
    const extra = { icon, image_path: pic }
    const needExtra = !!(icon || pic || initial?.icon || initial?.image_path)
    try {
      if (initial) {
        await store.updateCategory(initial.id, needExtra ? { ...base, ...extra } : base)
      } else {
        const maxSort = Math.max(0, ...categories.filter((c) => (kind === 'income') === (c.kind === 'income')).map((c) => c.sort))
        await store.addCategory({ ...base, ...(needExtra ? extra : {}), kind, sort: Math.min(maxSort + 1, kind === 'income' ? 399 : 199), archived: false })
      }
      await refresh()
      onDone()
    } catch (e) { setErr(msg(e)) } finally { setBusy(false) }
  }

  return (
    <Card className="form cat-form">
      <div className="row-between">
        <h2 className="h-sm" style={{ margin: 0 }}>{initial ? t('editCategory') : t('newCategory')}</h2>
        <button type="button" className="link strong small" onClick={onDone}>{t('cancel')}</button>
      </div>
      <div className="cat-preview">
        <CatIcon category={preview} size="lg" />
        <div className="strong">{previewName}</div>
      </div>
      {!initial && (
        <div className="segmented">
          <button type="button" className={kind === 'expense' ? 'on' : ''} onClick={() => setKind('expense')}>{t('expense')}</button>
          <button type="button" className={kind === 'income' ? 'on' : ''} onClick={() => setKind('income')}>{t('incomeF')}</button>
        </div>
      )}
      <Field label={t('nameEn')}><input value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder="Fishing" maxLength={40} /></Field>
      <Field label={t('nameRu')}><input value={nameRu} onChange={(e) => setNameRu(e.target.value)} placeholder="Рыбалка" maxLength={40} /></Field>

      <div className="field-label">{t('picture')}</div>
      <div className="segmented">
        <button type="button" className={tab === 'emoji' ? 'on' : ''} onClick={() => setTab('emoji')}>{t('emojiTab')}</button>
        <button type="button" className={tab === 'photo' ? 'on' : ''} onClick={() => setTab('photo')}>{t('photoTab')}</button>
      </div>
      {tab === 'emoji' ? (
        <>
          <div ref={groupsRef} className="pic-groups">
            {PIC_GROUPS.map((g, i) => <button key={g.key} type="button" aria-pressed={group === i} className={`pic-group ${group === i ? 'on' : ''}`} onClick={() => setGroup(i)}>{t(g.key)}</button>)}
          </div>
          <div key={group} className="emoji-grid pic-grid" role="listbox" aria-label={t('emojiTab')}>
            <button type="button" role="option" aria-selected={!icon} className={`emoji-opt auto ${!icon ? 'on' : ''}`} onClick={() => setIcon(null)}><EmojiPic emoji={auto.icon} /><small>{t('autoPick')}</small></button>
            {PIC_GROUPS[group].items.map((e) => <button key={e} type="button" role="option" aria-label={e} aria-selected={icon === e} className={`emoji-opt ${icon === e ? 'on' : ''}`} onClick={() => setIcon(e)}><EmojiPic emoji={e} /></button>)}
          </div>
          <Field label={t('ownEmoji')}><input value={icon ?? ''} onChange={(e) => setIcon(e.target.value.trim().slice(0, 8) || null)} placeholder="🎣" style={{ fontSize: 22 }} /></Field>
        </>
      ) : (
        <div className="photo-pick">
          <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onFile(e.target.files?.[0])} />
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
          <button type="button" className="btn" disabled={busy} onClick={() => camRef.current?.click()}><Icon d={ICONS.camera} size={18} /> {t('takeCatPhoto')}</button>
          <button type="button" className="btn" disabled={busy} onClick={() => fileRef.current?.click()}>{t('uploadPhoto')}</button>
          {imagePath && <button type="button" className="btn ghost" disabled={busy} onClick={() => { setImagePath(null); setImageUrl(null) }}>{t('removePhoto')}</button>}
        </div>
      )}

      <div className="field-label">{t('colour')}</div>
      <div className="color-row">
        <button type="button" className={`swatch auto ${!color ? 'on' : ''}`} style={{ background: auto.color }} aria-label={t('autoPick')} onClick={() => setColor(null)}>A</button>
        {COLOR_CHOICES.map((c) => <button key={c} type="button" className={`swatch ${color === c ? 'on' : ''}`} style={{ background: c }} aria-label={c} onClick={() => setColor(c)} />)}
      </div>

      {err && <p className="error" role="alert">{err}</p>}
      <button type="button" className="btn primary lg" disabled={busy} onClick={() => save()}>{busy ? '…' : t('save')}</button>
      {initial && (
        <button type="button" className="btn ghost" disabled={busy} onClick={() => save(!initial.archived)}>{initial.archived ? t('showCategory') : t('hideCategory')}</button>
      )}
    </Card>
  )
}
