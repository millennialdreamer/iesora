import { phrases, pick } from '@iesora/shared'
import { useShell } from '../state'

/** One tap writes a common question. The Japanese the agent would read is shown under it. */
export function QuickQuestions({ message, set }: { message: string; set: (v: string) => void }) {
  const { lang } = useShell()
  const known = phrases(lang).find((q) => q.show === message.trim())
  return (
    <div className="lk-quick">
      <div>
        {phrases(lang).map((q) => (
          <button
            type="button"
            className="chip"
            key={q.show}
            aria-pressed={q === known}
            onClick={() => set(q.show)}
          >
            {q.show}
          </button>
        ))}
      </div>
      {known && lang !== 'ja' && (
        <p>
          <small>{pick(lang)('中介看到的日文', '', 'What the agent reads')}</small>
          <span lang="ja">{known.send.split('\n')[0]}</span>
        </p>
      )}
    </div>
  )
}
