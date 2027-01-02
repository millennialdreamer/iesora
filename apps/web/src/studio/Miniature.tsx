import type { PieceKind } from '@iesora/shared'
/** Small original isometric line drawings. No product artwork or remote thumbnails. */
export function Miniature({ kind: k }: { kind: PieceKind }) {
  const oak = '#c39264',
    pale = '#e2c3a0',
    forest = '#56877a',
    cloth = '#94bcaa',
    paper = '#fffdf1',
    iron = '#43514d',
    white = '#ebede7',
    coral = '#da8060'
  let count = 0
  const pt = (x: number, y: number, z: number) =>
    [42 + (x - z) * 1.17, 47 + (x + z) * 0.55 - y * 1.31].join(',')
  const cuboid = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    top: string,
    side = top,
  ) => {
    const a = x - w / 2,
      b = x + w / 2,
      f = z + d / 2,
      t = z - d / 2,
      u = y + h
    const front = [pt(a, y, f), pt(b, y, f), pt(b, u, f), pt(a, u, f)].join(' ')
    const end = [pt(b, y, f), pt(b, y, t), pt(b, u, t), pt(b, u, f)].join(' ')
    return (
      <g key={count++}>
        <polygon fill={side} points={front} />
        <polygon fill={side} points={end} />
        <polygon fill="#273c3829" points={end} stroke="none" />
        <polygon fill={top} points={[pt(a, u, f), pt(b, u, f), pt(b, u, t), pt(a, u, t)].join(' ')} />
      </g>
    )
  }
  const legs = (d: number, h: number, w: number) =>
    [-1, 1].flatMap((i) => [-1, 1].map((j) => cuboid(i * w, 0, j * d, 1.5, h, 1.5, iron)))
  return (
    <svg viewBox="0 0 84 68" className="st-mini" aria-hidden="true">
      <ellipse cx="42" cy="49" rx="26" ry="8" fill="#68421c16" />
      <g stroke="#354a4166" strokeWidth=".67" strokeLinejoin="round">
        {k === 'bed' && (
          <>
            {legs(10, 6, 6)}
            {cuboid(0, 2, 0, 18, 4, 29, pale, oak)}
            {cuboid(0, 3, -13, 18, 11, 2, oak)}
            {cuboid(0, 6, 1, 17.5, 3.8, 26, paper)}
            {cuboid(0, 8, -8, 12, 3, 5, paper)}
            {cuboid(0, 8, 5, 18, 3.1, 19, cloth, forest)}
            {cuboid(0, 11, -1, 17.8, 0.65, 3, '#d8e4ca')}
          </>
        )}
        {(k === 'desk' || k === 'table') && (
          <>
            {legs(5, k === 'desk' ? 15 : 7.5, 11)}
            {cuboid(0, k === 'desk' ? 15 : 7.5, 0, 28, 2.5, 14, pale, oak)}
            {cuboid(5, k === 'desk' ? 17.5 : 10, 0, 7, 1.3, 5, forest)}
            {k === 'desk' && cuboid(-6, 11, 0, 11, 4, 12, oak)}
          </>
        )}
        {k === 'chair' && (
          <>
            {legs(5, 10, 5)}
            {cuboid(0, 10, 0, 13, 2.5, 13, pale, oak)}
            {cuboid(0, 12, -5, 13, 11, 2, forest)}
          </>
        )}
        {k === 'sofa' && (
          <>
            {legs(6, 5, 11)}
            {cuboid(0, 4, 0, 28, 6, 15, forest)}
            {cuboid(0, 7, -6, 28, 10, 4, forest)}
            {cuboid(0, 8, 2, 25, 3, 11, cloth)}
            {cuboid(-12, 6, 1, 4, 8, 15, forest)}
            {cuboid(12, 6, 1, 4, 8, 15, forest)}
            {cuboid(6, 10, 0, 6, 6, 3, '#f6c987')}
          </>
        )}
        {(k === 'fridge' || k === 'washer') && (
          <>
            {cuboid(0, 0, 0, 14, k === 'fridge' ? 29 : 20, 15, paper, white)}
            {k === 'fridge' ? (
              <>
                {cuboid(0, 9, 0, 14.5, 0.75, 15.5, iron)}
                {cuboid(-4, 23, 8, 1.3, 4, 0.6, iron)}
              </>
            ) : (
              <>
                <ellipse
                  cx={33}
                  cy={38}
                  rx={6.5}
                  ry={8}
                  fill="#73919b"
                  stroke="#ffffff"
                  strokeWidth="2"
                  transform="rotate(-18 33 38)"
                />
                {cuboid(0, 15, 8, 9, 2, 1, iron)}
              </>
            )}
          </>
        )}
        {(k === 'cabinet' || k === 'shelf' || k === 'nightstand') && (
          <>
            {cuboid(0, 0, 0, 18, k === 'nightstand' ? 14 : 27, 11, pale, oak)}
            {k === 'shelf'
              ? [2, 10, 18].map((i) => cuboid(0, i, 5.8, 15, 6.5, 0.8, '#866442'))
              : k === 'nightstand'
                ? cuboid(0, 8, 6, 5, 1, 1, iron)
                : cuboid(0, 0, 5.5, 0.7, 26, 0.8, iron)}
            {k === 'shelf' &&
              [0, 1, 2].map((i) => cuboid(4 + i * 2, 11, 6, 2, 5, 1, i === 1 ? forest : coral))}
          </>
        )}
        {(k === 'poster' || k === 'art' || k === 'mirror' || k === 'television') && (
          <>
            {k === 'television' && cuboid(0, 0, 0, 11, 3, 5, iron)}
            {cuboid(
              0,
              3,
              0,
              k === 'television' ? 29 : 18,
              k === 'television' ? 17 : 27,
              2,
              k === 'television' ? iron : pale,
            )}
            {cuboid(
              0,
              4,
              1,
              k === 'television' ? 27 : 16,
              k === 'television' ? 15 : 25,
              1,
              k === 'television' ? '#32404e' : k === 'mirror' ? '#b9d5df' : paper,
            )}
            {(k === 'art' || k === 'poster') && (
              <>
                <circle cx={36} cy={20} r={4} fill={coral} />
                <path fill={k === 'poster' ? coral : forest} d="M31 36v-9q6-10 10-2l8-1v21Z" />
              </>
            )}
          </>
        )}
        {k === 'strip' && (
          <>
            <path fill="none" stroke={iron} strokeWidth="1.75" d="M31 41Q9 31 27 23T51 27" />
            {cuboid(0, 0, 0, 30, 5, 8, paper, white)}
            {[-10, -3, 4, 11].map((x) => cuboid(x, 5, 0, 2, 0.1, 3, iron))}
          </>
        )}
        {k === 'plant' && (
          <>
            <path fill="#b46546" d="M32 35h20l-4 15q-6 3-12 0Z" />
            {[0, 1, 2, 3, 4].map((i) => (
              <ellipse
                key={i}
                cx={42}
                cy={20}
                rx={5}
                ry={13}
                fill={i % 2 ? forest : '#91b65b'}
                transform={'rotate(' + (i - 2) * 34 + ' 42 34)'}
              />
            ))}
          </>
        )}
        {k === 'rug' && (
          <>
            {cuboid(0, 0, 0, 30, 1, 20, coral)}
            {cuboid(0, 1, 0, 26, 0.3, 16, '#e3b788')}
          </>
        )}
        {(k === 'lamp' || k === 'standing') && (
          <>
            <ellipse cx="42" cy="49" rx="11" ry="3" fill={iron} />
            <path d="M42 49V20" stroke={iron} strokeWidth="2.4" />
            <g transform={k === 'lamp' ? 'translate(0 8)' : ''}>
              <path d="M29 24l5-15h16l5 15q-11 6-26 0Z" fill="#f4b659" />
              <ellipse cx="42" cy="24" rx="13" ry="3" fill="#fff3b5" />
            </g>
          </>
        )}
      </g>
    </svg>
  )
}
