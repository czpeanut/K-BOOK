#!/usr/bin/env python3
"""把標題字型（Chiron GoRound TC，OFL 授權）裁成只含介面用字的 woff2。
介面文字有新增時重跑：npm run font -- <ChironGoRoundTC[wght].ttf 路徑>
來源：https://github.com/google/fonts/tree/main/ofl/chirongoroundtc"""
import glob, io, sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

chars = set(map(chr, range(32, 127)))
for pat in ('app/**/*.ts*', 'components/**/*.ts*', 'lib/**/*.ts'):
    for f in glob.glob(pat, recursive=True):
        chars |= set(open(f, encoding='utf8').read())
chars = {c for c in chars if ord(c) >= 32}
opt = subset.Options(layout_features=['kern', 'locl'], notdef_outline=True)
f = subset.load_font(sys.argv[1], opt); s = subset.Subsetter(opt); s.populate(unicodes=[ord(c) for c in chars]); s.subset(f)
buf = io.BytesIO(); f.save(buf); buf.seek(0)
f = instancer.instantiateVariableFont(TTFont(buf), {'wght': 700})
f.flavor = 'woff2'; f.save('public/fonts/display.woff2')
print(len(chars), '字')
