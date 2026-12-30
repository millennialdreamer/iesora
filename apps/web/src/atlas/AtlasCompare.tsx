import { SiteLink, sitePath } from '../sitePaths'
import { tabStorage } from '../tabStorage'
import { useState } from 'react'
import { ArrowLeft, Link2, X, ChevronRight, Footprints } from 'lucide-react'
import {
  comparisonText,
  compareDifferences,
  commute,
  localized,
  knownInitial,
  yen,
  safeReturnTo,
  type Property,
  type School,
} from '@iesora/shared'
import { go, Loading, useShell, useData, Empty } from '../state'
import { atlasCopy } from './copy'
import { comparison, compareUrl, compareKey } from './query'
import { PreviewArt, FeesPreview } from './AtlasCard'
export function AtlasCompare({ query }: { query: string }) {
  const { t, lang, toast } = useShell()
  const c = atlasCopy(lang)
  const params = new URLSearchParams(query)
  const ids = comparison(params.get('ids'))
  const schoolId = comparison(params.get('schoolId'))[0]
  const [opened, set] = useState<string>()
  const [fallback, show] = useState<string>()
  const link = location.origin + sitePath(compareUrl(ids, schoolId))
  const back = safeReturnTo(tabStorage.getItem('iesora.browse') || '/rent')
  const resource = useData('comparison/' + schoolId, async (api) => {
    const [rows, schools] = await Promise.all([
      api.properties({ limit: 50 }),
      schoolId ? api.all<School>('/schools?limit=50') : Promise.resolve([]),
    ])
    return { rows, school: schools.find((p) => p.id === schoolId) }
  })
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast(
        text === link ? c.copied : c.l('已复制房源对比文字', '比較内容をコピーしました', 'Summary copied'),
      )
      show(undefined)
    } catch {
      show(text)
    }
  }
  const forget = (id: string) => {
    const rest = ids.filter((v) => v !== id)
    const saved = comparison(tabStorage.getItem(compareKey)).filter((v) => v !== id)
    tabStorage.setItem(compareKey, saved.join(','))
    go(rest.length ? compareUrl(rest, schoolId) : back, true)
  }
  const school = resource.data?.school
  const rows = ids
    .map((id) => resource.data?.rows.find((p) => p.id === id))
    .filter((p): p is Property => !!p)
  const description = comparisonText(rows, school, lang)
  const local =
    import.meta.env.MODE !== 'experience' &&
    ['127.0.0.1', 'localhost', '[::1]', '10.0.2.2'].includes(location.hostname)
  const target = resource.data?.rows.find((p) => opened === p.id)
  return (
    <section className="at-review">
      <SiteLink href={back} className="at-return">
        <ArrowLeft size={17} />
        {c.back}
      </SiteLink>
      <div className="at-review-header">
        <h1>{c.compareTitle}</h1>
        {ids.length > 0 && (
          <div className="at-share-actions">
            <button type="button" className="at-plain" onClick={() => void copy(link)}>
              <Link2 size={16} />
              {c.l('复制链接', 'リンクをコピー', 'Copy link')}
            </button>
            <button
              type="button"
              disabled={rows.length !== ids.length}
              className="at-cta"
              onClick={() => void copy(description)}
            >
              {c.l('复制对比文字', '比較メモをコピー', 'Copy summary')}
            </button>
          </div>
        )}
      </div>
      {ids.length > 0 && (
        <p>
          {local
            ? c.l(
                '本地链接仅供本机预览，给家人看可复制对比文字。',
                'ローカルで閲覧中です。共有には比較メモをご利用ください。',
                'Local preview link. Copy the summary to share with others.',
              )
            : c.shareNote}
        </p>
      )}
      {fallback && (
        <label>
          {fallback === link
            ? c.l('选中并复制链接', 'リンクを選択してコピー', 'Select and copy this link')
            : c.l('选中并复制对比文字', '比較内容を選択してコピー', 'Select and copy this summary')}
          <textarea
            rows={fallback === link ? 2 : 5}
            readOnly
            autoFocus
            onFocus={(e) => e.target.select()}
            value={fallback}
          />
        </label>
      )}
      {school && (
        <p className="at-destination">
          <Footprints size={17} />
          {localized(school, lang)} · {c.l('步行时间为估算', '徒歩時間は目安です', 'Estimated walk only')}
        </p>
      )}
      {compareDifferences(rows, school, lang).map((text, i) => (
        <p key={i} className="at-diff">
          {text}
        </p>
      ))}
      {!ids.length ? (
        <Empty>{c.unlisted}</Empty>
      ) : !resource.data ? (
        <Loading {...resource} />
      ) : (
        <div className="at-compare-grid">
          {ids.map((id) => {
            const p = resource.data!.rows.find((r) => r.id === id)
            const total = p ? knownInitial(p) : undefined
            return (
              <article key={id}>
                <button
                  type="button"
                  className="at-dismiss"
                  onClick={() => forget(id)}
                  aria-label={c.compareOff + ' · ' + (p?.title ?? '')}
                >
                  <X size={16} />
                </button>
                {!p ? (
                  <Empty>{c.unlisted}</Empty>
                ) : (
                  <>
                    <SiteLink href={'/rent/' + p.id}>
                      <PreviewArt p={p} />
                      <h2>
                        {p.title}
                        <ChevronRight size={17} />
                      </h2>
                    </SiteLink>
                    <p>
                      {p.layout} · {p.sizeSqm} m²
                    </p>
                    <dl>
                      <dt>
                        {c.monthly} · {c.mgmt}
                      </dt>
                      <dd>{yen(p.monthly)}</dd>
                      <dt>
                        {c.total} · {c.first}
                      </dt>
                      <dd>{total === undefined ? c.pending : yen(total)}</dd>
                      {school && (
                        <>
                          <dt>{c.campus}</dt>
                          <dd>
                            {commute(p, school).walkMin}
                            {c.min}
                          </dd>
                        </>
                      )}
                      <dt>
                        {t('station')} ·{' '}
                        {p.stations[0]?.station ? localized(p.stations[0].station, lang) : p.nearestStation}
                      </dt>
                      <dd>
                        {p.walkMin}
                        {c.min}
                      </dd>
                      <dt>{t('agent')}</dt>
                      <dd>{p.agent.company}</dd>
                    </dl>
                    <button type="button" className="at-cta" onClick={() => set(p.id)}>
                      {c.see}
                    </button>
                  </>
                )}
              </article>
            )
          })}
        </div>
      )}
      {target && <FeesPreview p={target} close={() => set(undefined)} />}
    </section>
  )
}
