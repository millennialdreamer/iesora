import { ArrowUpRight } from 'lucide-react'
import { pick, suumoSearch } from '@iesora/shared'
import { useShell } from './state'

/** Opens other sites' own search pages. We link to them and never copy their listings. */
export function OutsideSearch({ city, max }: { city?: string | null; max?: number }) {
  const { lang } = useShell()
  const l = pick(lang)
  const suumo = suumoSearch(city, max)
  const where = suumo.city ?? l('东京', '東京都', 'Tokyo')
  const links = [
    {
      url: 'https://www.homes.co.jp/chintai/ltag/5453/list/',
      title: l(
        "去 HOME'S 看外国人可租的房",
        "LIFULL HOME'Sで外国籍フレンドリーの物件を見る",
        "See homes open to foreign tenants on HOME'S",
      ),
      note: l(
        '全国房源，打开后选东京',
        '全国の一覧です。開いてから東京都を選択',
        'Nationwide list. Choose Tokyo there',
      ),
    },
    {
      url: suumo.url,
      title: l(
        '去 SUUMO 看' + where + '在租的房',
        'SUUMOで' + (suumo.city ? '同じ市区' : where) + 'の募集中物件を見る',
        'See homes for rent on SUUMO',
      ),
      note: l(
        '没有「外国人可」筛选，咨询时先问一句',
        '「外国人可」の絞り込みはないため、問い合わせ時にご確認ください',
        'No filter for foreign tenants, so ask the agent first',
      ),
    },
  ]
  return (
    <div className="outsides">
      {links.map((x) => (
        <a className="outside" key={x.url} href={x.url} target="_blank" rel="noopener noreferrer">
          <span>
            <b>{x.title}</b>
            <small>{x.note}</small>
          </span>
          <ArrowUpRight size={18} />
        </a>
      ))}
    </div>
  )
}
