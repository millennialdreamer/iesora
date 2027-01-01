"""Cut the two display typefaces down to the characters this project uses.
Usage: python3 scripts/fonts.py [<NotoSansSC variable .ttf> <NotoSerifSC variable .ttf>]
Without arguments it reads .local/font-sources/NotoSansSC-Variable.ttf and NotoSerifSC-Variable.ttf.
On a new computer get both from https://github.com/google/fonts (ofl/notosanssc and ofl/notoserifsc). Needs: pip install fonttools brotli
Both are SIL Open Font License 1.1. The website gets .woff2 in apps/web/public/fonts, the app .ttf in apps/mobile/assets/fonts."""
import re, sys, pathlib
from concurrent.futures import ThreadPoolExecutor
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools import subset

root = pathlib.Path(__file__).resolve().parent.parent
text = set(map(chr, range(32, 127))) | set('¥　、。，！？：；（）「」『』《》·…—–～・％²→←↑↓“”‘’〜ー')
for folder in ('packages/shared/src', 'apps/web/src', 'apps/mobile/src', 'apps/api/prisma'):
    for f in (root / folder).rglob('*'):
        if f.suffix in ('.ts', '.tsx') and f.name not in ('railData.ts', 'placeNames.ts') and not f.name.endswith('.data.ts'):
            text |= set(re.findall(r'[\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]', f.read_text('utf8')))
out = root / 'apps/web/public/fonts'
app = root / 'apps/mobile/assets/fonts'
for folder in (out, app):
    folder.mkdir(parents=True, exist_ok=True)
def make(job):
    source, weight, name = job
    font = TTFont(source, recalcTimestamp=False)
    options = subset.Options(layout_features=['kern', 'vert', 'vrt2', 'palt', 'tnum'], hinting=False)
    cut = subset.Subsetter(options)
    cut.populate(text=''.join(text))
    cut.subset(font)
    font = instantiateVariableFont(font, {'wght': weight})
    font.save(app / (name + '.ttf'))
    font.flavor = 'woff2'
    font.save(out / (name + '.woff2'))
    print(name, len(text), 'characters', (out / (name + '.woff2')).stat().st_size // 1024, 'KB')

if __name__ == '__main__':
    kept = root / '.local/font-sources'
    sans, serif = sys.argv[1:3] if len(sys.argv) > 2 else (kept / 'NotoSansSC-Variable.ttf', kept / 'NotoSerifSC-Variable.ttf')
    with ThreadPoolExecutor() as pool:
        list(pool.map(make, ((sans, 900, 'sans-black'), (serif, 700, 'serif-bold'))))
