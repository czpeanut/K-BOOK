#!/usr/bin/env node
// 從 OLE-QS 匯出檔（唯讀）產生 K-BOOK 題庫分片：
//   public/bank/catalog.json        科目 → 冊 → 單元 → 題型（名稱、題數）
//   public/bank/scopes.json         各校歷屆段考範圍（只有單元代號，不含題目）
//   public/bank/<代號>.json         題目分片（科目 × 冊）
// 用法：node scripts/build-bank.mjs <OLE-QS 資料夾>（預設 ../OLE-QS，或環境變數 OLEQS_DIR）
//
// 收錄條件（寧缺勿濫）：未剔除、不在版權／附圖停用清單、答案可靠（原卷答案或雙模型一致）、
// 單選且答案對得上選項、不需要附圖、不是題組小題、有單元；內容相同只留一題；每個題型每級難度最多 CAP 題。
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import readline from 'node:readline'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC = path.resolve(process.argv[2] ?? process.env.OLEQS_DIR ?? path.join(ROOT, '..', 'OLE-QS'))
const OUT = path.join(ROOT, 'public', 'bank')
const CAP = 4
const RELIABLE = new Set(['answer_key', 'answer_key_vlm', 'source_answer_key', 'ai:gemini+qwen', 'agent_original'])
const FIGURE = /如圖|下圖|右圖|左圖|附圖|上圖|圖中|此圖|圖\s*[(（]?[一二三四五六七八九十\d]|附表|下表|右表|如表|表\s*[(（]?[一二三四五六七八九十]/
const CONTEXT = /上文|本文|這首詩中|前文|承上題|呈上題|題組/
const SLUG = { 數學: 'math', 國文: 'zh', 英語: 'en', 理化: 'sci', 生物: 'bio', 地科: 'earth', 歷史: 'hist', 地理: 'geo', 公民: 'civ', 物理: 'phy', 化學: 'chem' }
/** 各版本節次對齊的科目：單元不分版本 */
const ALIGNED = new Set(['數學', '理化', '生物', '地科', '英語'])
const readJson = p => JSON.parse(fs.readFileSync(p, 'utf8'))
const blocked = new Set([...readJson(path.join(SRC, 'web/lib/data/copyright_blocked.json')), ...readJson(path.join(SRC, 'web/lib/data/figure_blocked.json'))])
const inc = (m, k, n = 1) => m.set(k, (m.get(k) ?? 0) + n)
const top = m => [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]

const CN = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }
const cn = t => t.includes('十') ? (CN[t.split('十')[0]] ?? 1) * 10 + (CN[t.split('十')[1]] ?? 0) : CN[t] ?? 0
const order = id => {
  const c = id.split('/').pop(), m = c.match(/第([一二三四五六七八九十]+)課/)
  return m ? '1' + String(cn(m[1])).padStart(3, '0') : (/^\D*\d/.test(c) ? '0' : '2') + c.replace(/\d+/g, d => d.padStart(3, '0'))
}

async function* read(dir) {
  const rl = readline.createInterface({ input: fs.createReadStream(path.join(SRC, 'data', dir, 'questions.jsonl.gz')).pipe(zlib.createGunzip()) })
  for await (const l of rl) if (l.trim()) yield JSON.parse(l)
}

const units = new Map()   // subj|unitId → { title, ch, books: Map, skills: Map(key → {name, qs: Map(diff → [])}) }
const papers = new Map()
const seen = new Set()
const skipped = new Map()
const desc = {}
for (const [d, f] of [['export', 'math_patterns.json'], ['export_senior', 'patterns.json']])
  for (const [k, v] of Object.entries(readJson(path.join(SRC, 'data', d, 'taxonomy', f)))) for (const t of v.types ?? []) desc[`${k}:${t.code}`] = t.desc ?? ''

for (const dir of ['export', 'export_senior']) {
  for await (const q of read(dir)) {
    if (q.status === 'rejected' || q.status === 'held') continue
    let subj = q.sub_subject || q.subject
    if (subj === '公民與社會') subj = '公民'
    if (!SLUG[subj] || !q.unit?.code) continue
    const book = `${q.grade}-${q.semester}`, pub = q.unit.publisher
    const uid = ALIGNED.has(subj) || !pub || pub === '標準' ? q.unit.code : `${pub}/${q.unit.code}`
    const uk = `${subj}|${dir === 'export' ? book : 'S'}|${uid}`
    if (!units.has(uk)) units.set(uk, { subj, uid, title: q.unit.title || q.unit.code, ch: q.unit.chapter ?? '', books: new Map(), skills: new Map() })
    const U = units.get(uk); inc(U.books, book)
    if (dir === 'export') {
      let p = papers.get(q.paper_id)
      if (!p) papers.set(q.paper_id, p = { subj, school: `${q.city}|${q.school_short}`, slot: `${subj}|${q.grade}|${q.semester}|${q.exam_seq}`, pubs: new Map(), units: new Map(), n: 0, ok: !!q.exam_seq })
      inc(p.units, uid); if (!ALIGNED.has(subj) && pub) inc(p.pubs, pub); p.n++
    }
    const skip = w => inc(skipped, w)
    if (blocked.has(q.id)) { skip('停用清單'); continue }
    if (q.answer_status === 'disputed' || !RELIABLE.has(q.answer_source)) { skip('答案不夠可靠'); continue }
    if (q.images?.length || q.shared_images?.length || q.options?.some(o => o.image)) { skip('需要附圖'); continue }
    if (q.group_id || q.group_stem || q.shared_text) { skip('題組'); continue }
    const stem = (q.stem ?? '').trim(), opts = (q.options ?? []).map(o => String(o.text ?? '').trim())
    if (FIGURE.test(stem) || CONTEXT.test(stem)) { skip('題幹提到圖表或上文'); continue }
    const labels = (q.options ?? []).map(o => String(o.label).trim())
    const a = q.answer?.length === 1 ? labels.indexOf(String(q.answer[0]).trim()) : -1
    if (a < 0 || opts.length < 3 || opts.length > 5 || opts.some(o => !o) || new Set(opts).size < opts.length || stem.length < 5) { skip('不是可自動批改的單選'); continue }
    const h = crypto.createHash('sha1').update([stem, ...opts].join('|').replace(/\s+/g, '')).digest('base64')
    if (seen.has(h)) { skip('重複'); continue }
    seen.add(h)
    const key = q.pattern?.key ?? `${dir === 'export' ? book + '_' : ''}${uid}:U`
    const name = q.pattern?.name ?? `${q.unit.title || q.unit.code}（綜合）`
    if (!U.skills.has(key)) U.skills.set(key, { name, qs: new Map() })
    const d = Math.min(4, q.difficulty ?? 2), S = U.skills.get(key).qs
    if (!S.has(d)) S.set(d, [])
    const ai = q.origin === 'AI原創'
    const rec = { i: q.id, k: key, d, s: stem, o: opts, a, c: ai ? 'AI 原創題' : [q.city, q.school_short, q.year].filter(Boolean).join(' ') }
    if (q.explanation && q.explanation.length < 600) rec.e = q.explanation
    S.get(d).push([q.answer_source.includes('answer_key') ? 0 : 1, h, rec])
  }
  console.log('讀完', dir)
}

fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true })
const catalog = {}, shards = new Map()
let total = 0
for (const U of units.values()) {
  const book = top(U.books), skills = []
  for (const [k, s] of U.skills) {
    // 沒標題型的綜合題多給一些，不然整個單元會太少
    const cap = k.endsWith(':U') ? CAP * 4 : CAP
    const qs = [...s.qs.values()].flatMap(l => l.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1)).slice(0, cap).map(x => x[2]))
    if (qs.length < 3) continue
    skills.push({ k, n: s.name, c: qs.length })
    const sk = `${SLUG[U.subj]}-${book}`
    if (!shards.has(sk)) shards.set(sk, { desc: {}, questions: [] })
    const sh = shards.get(sk); sh.questions.push(...qs.map(q => ({ ...q, u: U.uid }))); if (desc[k]) sh.desc[k] = desc[k]
    total += qs.length
  }
  if (!skills.length) continue
  skills.sort((a, b) => a.k < b.k ? -1 : 1)
  ;((catalog[U.subj] ??= {})[book] ??= []).push({ id: U.uid, t: U.title, ch: U.ch, s: skills })
}
for (const s of Object.values(catalog)) for (const b of Object.keys(s)) s[b].sort((x, y) => order(x.id) < order(y.id) ? -1 : order(x.id) > order(y.id) ? 1 : x.id.localeCompare(y.id))
for (const [k, v] of shards) fs.writeFileSync(path.join(OUT, `${k}.json`), JSON.stringify(v))
const exportedAt = readJson(path.join(SRC, 'data/export/manifest.json')).exported_at
fs.writeFileSync(path.join(OUT, 'catalog.json'), JSON.stringify({ source: `OLE-QS @ ${exportedAt}`, total, subjects: catalog }))

// ── 段考範圍：某校（或全台同版本）某次段考，一半以上的考卷有考的單元 ──
const groups = new Map(), schools = new Map()
for (const p of papers.values()) {
  if (p.n < 5 || !p.ok) continue
  const own = [...p.units].filter(([, c]) => c >= 2 || c / p.n >= 0.05).map(([u]) => u), pub = top(p.pubs) ?? ''
  for (const lv of [p.school, `*${pub}`]) { const k = `${lv}#${p.slot}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(own) }
  if (!schools.has(p.school)) schools.set(p.school, {})
  if (pub) schools.get(p.school)[p.subj] = pub
}
const slots = {}
for (const [k, docs] of groups) {
  const m = new Map(); for (const d of docs) for (const u of d) inc(m, u)
  const us = [...m].filter(([, c]) => c / docs.length >= 0.5).map(([u]) => u).sort((a, b) => order(a) < order(b) ? -1 : 1)
  const [lv, slot] = k.split('#'); if (us.length) (slots[lv] ??= {})[slot] = us
}
fs.writeFileSync(path.join(OUT, 'scopes.json'), JSON.stringify({ schools: Object.fromEntries([...schools].sort()), slots }))
console.log(`共 ${total} 題、${shards.size} 個分片、${schools.size} 所學校`)
for (const [k, v] of [...skipped].sort((a, b) => b[1] - a[1])) console.log(`  排除 ${v}：${k}`)
