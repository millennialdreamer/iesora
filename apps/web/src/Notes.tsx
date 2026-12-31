import { useEffect, useRef, useState } from 'react'
import { Camera, NotebookPen, Star, X } from 'lucide-react'
import { markText, noteMarks, pick, type Property } from '@iesora/shared'
import { saveDevice, useDeviceStore, type Note } from './device'
import { useShell } from './state'

/** Photos are too big for localStorage; they stay in this browser's own database. */
const open = () =>
  new Promise<IDBDatabase>((done, fail) => {
    const r = indexedDB.open('iesora.notes', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('photos')
    r.onsuccess = () => done(r.result)
    r.onerror = () => fail(r.error)
  })
async function photos(id: string, next?: Blob[]) {
  const db = await open()
  try {
    return await new Promise<Blob[]>((done, fail) => {
      const store = db.transaction('photos', next ? 'readwrite' : 'readonly').objectStore('photos')
      const r = next ? store.put(next, id) : store.get(id)
      r.onsuccess = () => done(next ?? (r.result as Blob[] | undefined) ?? [])
      r.onerror = () => fail(r.error)
    })
  } finally {
    db.close()
  }
}
async function shrink(file: File) {
  const image = await createImageBitmap(file)
  const scale = Math.min(1, 1280 / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise<Blob>((done, fail) =>
    canvas.toBlob((b) => (b ? done(b) : fail(Error('image'))), 'image/jpeg', 0.82),
  )
}
function Picture({ blob, remove }: { blob: Blob; remove: () => void }) {
  const { lang } = useShell()
  const [src, set] = useState<string>()
  useEffect(() => {
    const url = URL.createObjectURL(blob)
    set(url)
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return (
    <span className="note-photo">
      <img src={src} alt="" />
      <button type="button" onClick={remove} aria-label={pick(lang)('删掉这张', '削除', 'Remove photo')}>
        <X size={14} />
      </button>
    </span>
  )
}
export function Stars({ value, set, label }: { value: number; set?: (n: number) => void; label: string }) {
  return (
    <span className="stars" role={set ? 'group' : 'img'} aria-label={label + ' ' + value + '/5'}>
      {[1, 2, 3, 4, 5].map((n) =>
        set ? (
          <button
            type="button"
            key={n}
            aria-label={label + ' ' + n}
            aria-pressed={value === n}
            onClick={() => set(n)}
          >
            <Star size={24} fill={n <= value ? 'currentColor' : 'none'} />
          </button>
        ) : (
          <Star key={n} size={14} fill={n <= value ? 'currentColor' : 'none'} />
        ),
      )}
    </span>
  )
}
const blank: Note = { text: '', stars: 0, marks: {}, at: '' }
export function HomeNotes({ p }: { p: Property }) {
  const { lang, toast } = useShell()
  const l = pick(lang)
  const note = useDeviceStore().notes[p.id] ?? blank
  const [list, setList] = useState<Blob[]>([])
  const asked = new URLSearchParams(location.search).has('note')
  const box = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (typeof indexedDB === 'undefined') return
    let live = true
    photos(p.id).then(
      (x) => live && setList(x),
      () => {},
    )
    return () => {
      live = false
    }
  }, [p.id])
  useEffect(() => {
    if (asked) box.current?.scrollIntoView?.({ block: 'center' })
  }, [asked])
  const save = (patch: Partial<Note>) =>
    saveDevice((d) => ({
      notes: { ...d.notes, [p.id]: { ...blank, ...d.notes[p.id], ...patch, at: new Date().toISOString() } },
    }))
  const keep = (next: Blob[]) =>
    photos(p.id, next).then(setList, () =>
      toast(l('这台设备存不下照片了', '写真を保存できませんでした', 'Could not store the photo')),
    )
  const used = note.stars > 0 || !!note.text || list.length > 0
  return (
    <details className="notes" ref={box} open={asked || used || undefined}>
      <summary>
        <NotebookPen size={19} />
        <b>{l('我的看房笔记', '内見メモ', 'My viewing notes')}</b>
        <small>{l('只有你看得到', '自分だけに表示', 'Only you can see this')}</small>
      </summary>
      <Stars
        value={note.stars}
        set={(n) => save({ stars: n === note.stars ? 0 : n })}
        label={l('打分', '評価', 'Rating')}
      />
      <div className="note-marks">
        {noteMarks.map((m) => (
          <button
            type="button"
            key={m}
            aria-pressed={!!note.marks[m]}
            onClick={() => save({ marks: { ...note.marks, [m]: !note.marks[m] } })}
          >
            {markText(m, lang)}
          </button>
        ))}
      </div>
      <textarea
        aria-label={l('笔记', 'メモ', 'Notes')}
        placeholder={l(
          '比如：隔壁在施工，热水要等一分钟',
          '例：隣が工事中、お湯が出るまで1分',
          'e.g. building work next door, hot water takes a minute',
        )}
        rows={3}
        maxLength={1000}
        value={note.text}
        onChange={(e) => save({ text: e.target.value })}
      />
      <div className="note-photos">
        {list.map((b, i) => (
          <Picture key={i} blob={b} remove={() => void keep(list.filter((_, n) => n !== i))} />
        ))}
        {list.length < 12 && (
          <label className="soft">
            <Camera size={18} />
            {l('加照片', '写真を追加', 'Add photos')}
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []).slice(0, 12 - list.length)
                e.target.value = ''
                void Promise.all(files.map(shrink)).then(
                  (added) => keep([...list, ...added]),
                  () => toast(l('这张图打不开', '画像を開けません', 'Could not open that image')),
                )
              }}
            />
          </label>
        )}
      </div>
    </details>
  )
}
