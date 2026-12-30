import { SONG } from '../scripts/song'
import { gloss } from '../lib/words'
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import { Run, type Item } from '@/lib/adaptive'
import { careless, prOf, report, stuckPoints } from '@/lib/analysis'
import { evaluate, format, solveQuadratic, toFraction } from '@/lib/calc'
import { check, LEVELS, sheet } from '@/lib/kumon'
import { compute, unitKey } from '@/lib/mastery'
import { googleEvent, googleLink, makePlan, toIcs } from '@/lib/plan'
import { EMPTY, exportData, getState, importData, update, type Attempt } from '@/lib/store'
import { MENU } from '@/lib/menu'
import { SLUG, type Shard, type Unit } from '@/lib/bank'

const pool: Item[] = Array.from({ length: 6 }, (_, k) => Array.from({ length: 16 }, (_, i) => ({ i: `${k}-${i}`, k: `k${k}`, d: i % 4 + 1 }))).flat()
const at = (o: Partial<Attempt>): Attempt => ({ t: Date.now(), q: 'q', k: 'k', u: '1-2', s: '數學', b: '7-1', d: 2, ok: true, ms: 30000, m: 'target', ...o })
const run = (f: (r: Run<Item>) => boolean) => { const r = new Run(pool, { mastery: () => null, rnd: () => 0.3 }); let n = 0; while (r.now && n++ < 200) { r.answer(f(r)); r.next() } return r }

describe('靶向卷 → 淬鍊 → 再淬鍊', () => {
  it('答對會變難、答錯會變簡單', () => { const r = new Run(pool, { mastery: () => null, start: 2 }); r.answer(true); expect(r.level).toBe(3); r.next(); r.answer(false); expect(r.level).toBe(2) })
  it('全對不用淬鍊，直接再淬鍊並通過', () => { const r = run(() => true); expect(r.stage).toBe('done'); expect(r.result.forge.n).toBe(0); expect(r.result.pass).toBe(true); expect(r.result.target.n).toBe(8) })
  it('每個錯的題型都要連對 2 題', () => { const r = run(x => x.stage !== 'target'); expect(r.missed.length).toBeGreaterThan(0); expect(r.forge.every(f => f.streak === 2 && f.n === 2)).toBe(true); expect(r.result.pass).toBe(true) })
  it('全錯也會結束，而且不通過', () => { const r = run(() => false); expect(r.stage).toBe('done'); expect(r.result.pass).toBe(false); expect(r.forge.every(f => f.n <= 6)).toBe(true) })
  it('同一份不會重複出題', () => { const r = run(x => x.log.length % 3 !== 0); expect(new Set(r.log.map(l => l.q)).size).toBe(r.log.length) })
})
describe('學情', () => {
  const now = Date.now()
  it('連續答對會掌握，久沒練會變淡', () => { const l = Array.from({ length: 6 }, (_, i) => at({ t: now - (6 - i) * 1000, d: 3 })), m = compute(l, now); expect(m.status).toBe('mastered'); expect(compute(l, now + 90 * 864e5).eff).toBeLessThan(m.eff) })
  it('考試範圍內的弱點排前面，並往前追前置單元', () => {
    const date = new Date(now + 9 * 864e5).toLocaleDateString('sv'), a = [at({ k: 'x', u: '2-1', ok: false }), at({ k: 'y', ok: false })]
    const s = stuckPoints({ attempts: a, level: {}, exams: [{ id: '1', name: '月考', date, seq: 1, sem: 1, scope: { 數學: [unitKey('數學', '7-1', '1-2')] } }] }, now + 1000)
    expect(s[0].skill).toBe('y'); expect(s[0].base?.key).toBe('數學|7-1|1-1')
  })
  it('粗心：自己標的一定算，觀念不清不算', () => expect(careless([at({ ok: false, cause: '粗心' }), at({ ok: false, cause: '觀念不清' }), at({})]).length).toBe(1))
  it('PR：有實際值用實際值，缺資料不硬猜', () => { const b = { id: '', exam: '', date: '', s: '', score: 80 }; expect(prOf(b)).toBeNull(); expect(prOf({ ...b, avg: 80, sd: 10 })).toEqual({ pr: 50, est: true }); expect(prOf({ ...b, avg: 70, sd: 10 })!.pr).toBe(84); expect(prOf({ ...b, avg: 80, sd: 10, pr: 91 })).toEqual({ pr: 91, est: false }) })
  it('日報只算今天，和昨天分開', () => { const r = report({ attempts: [at({ t: now }), at({ t: now - 864e5, ok: false })], sessions: [] }, 'day', now); expect(r.cur.n).toBe(1); expect(r.prev.n).toBe(1); expect(r.cur.acc).toBe(100) })
})
describe('讀書計畫', () => {
  const u = [{ key: '數學|7-1|1-1', name: 'A', s: '數學', weak: 80 }, { key: '英語|7-1|L1', name: 'B', s: '英語', weak: 20 }], h = { ...EMPTY.habits, days: [true, true, true, true, true, false, false] }
  const p = makePlan(u, '2027-01-18', h, '2027-01-04')
  it('只排讀書日、不排到考試當天、不超過每日時間', () => { expect(p.every(b => b.date < '2027-01-18' && ![0, 6].includes(new Date(b.date + 'T00:00').getDay()))).toBe(true); const d = p.filter(b => b.date === p[0].date); expect(d.length * h.focus).toBeLessThanOrEqual(h.daily); expect(p.at(-1)!.kind).toBe('sweep') })
  it('考試已到就排不出來', () => expect(makePlan(u, '2027-01-04', h, '2027-01-04')).toEqual([]))
  it('跨午夜的時段，日期會進到隔天', () => { const b = { ...p[0], date: '2027-01-31', start: '23:50', min: 25, title: '讀：a,b' }; const s = toIcs([b], 'x'); expect(s).toContain('DTSTART;TZID=Asia/Taipei:20270131T235000'); expect(s).toContain('DTEND;TZID=Asia/Taipei:20270201T001500'); expect(s).toContain('a\\,b'); expect(googleLink(b)).toContain('20270131T235000%2F20270201T001500'); expect(googleEvent(b).end.dateTime).toBe('2027-02-01T00:15:00'); expect(googleEvent(b).id).toMatch(/^[a-v0-9]{5,}$/) })
})
describe('計算機', () => {
  it.each([['1+2×3', 7], ['-2^2', -4], ['(-2)^2', 4], ['2^3^2', 512], ['sin30', 0.5], ['3sin(30)', 1.5], ['2π', 2 * Math.PI], ['5!', 120], ['50%', 0.5], ['√(16)+1', 5], ['1÷2×4', 2], ['2^-1', 0.5]])('%s', (s, v) => expect(evaluate(s)).toBeCloseTo(v, 10))
  it.each(['1÷0', 'tan(90)', '√(-1)', '1+', ')', 'foo', 'log(0)'])('%s 會說明錯誤', s => expect(() => evaluate(s)).toThrow())
  it('分數與方程式', () => { expect(toFraction(0.375)).toEqual([3, 8]); expect(toFraction(-1.5)).toEqual([-3, 2]); expect(toFraction(Math.PI)).toBeNull(); expect(format(0.1 + 0.2)).toBe('0.3'); expect(solveQuadratic(1, -5, 6)).toContain('x = 3 或 x = 2'); expect(solveQuadratic(0, 2, -4)).toBe('x = 2'); expect(solveQuadratic(1, 0, 1)).toContain('沒有實數解') })
})
describe('公文式', () => {
  it('每級都出得了 10 題，標準答案會被判對、鍵盤打得出來', () => LEVELS.forEach((l, i) => { for (let k = 0; k < 40; k++) { const s = sheet(i); expect(s.length).toBe(10); for (const x of s) { expect(check(x.a, x.a)).toBe(true); expect(x.a).toMatch(/^[^N]+$/); for (const c of x.a) expect('0123456789' + (l.keys ?? '')).toContain(c) } } }))
  it('答案真的正確（數字題用計算機重算）', () => [0, 1, 2, 3, 4, 5, 6, 7, 8].forEach(i => { for (let k = 0; k < 30; k++) for (const x of sheet(i)) { const e = x.q.replace(/\\frac\{(\d+)\}\{(\d+)\}/g, '($1/$2)').replace(/\\times/g, '×').replace(/\\div/g, '÷'), [n, d] = x.a.split('/'); expect(evaluate(e), x.q).toBeCloseTo(+n / +(d ?? 1), 9) } }))
  it('方程式代回去成立', () => { for (let k = 0; k < 60; k++) for (const i of [10, 12]) for (const s of sheet(i)) for (const v of s.a.split(',')) { const [l, r] = s.q.replace(/x/g, `(${v})`).split('='); expect(evaluate(l), s.q).toBeCloseTo(evaluate(r), 9) } })
  it('化簡與展開代入數字相等', () => { for (let k = 0; k < 60; k++) for (const i of [9, 11]) for (const s of sheet(i)) { const f = (t: string) => evaluate(t.replace(/x/g, '(7)')); expect(f(s.a), s.q).toBeCloseTo(f(s.q), 6) } })
  it('接受換順序的寫法', () => { expect(check('3, -2', '-2,3')).toBe(true); expect(check('4+3x', '3x+4')).toBe(true); expect(check('2/4', '1/2')).toBe(false) })
})
describe('備份與題庫', () => {
  beforeEach(() => { update(() => EMPTY) })
  it('匯出再匯入一樣；壞檔案不動資料', () => { update(() => ({ name: '小可' })); const s = exportData(); update(() => ({ name: '' })); expect(importData(s)).toBe(true); expect(getState().name).toBe('小可'); expect(importData('{"v":2}')).toBe(false); expect(getState().name).toBe('小可') })
  it('選單 5 區 15 頁，網址不重複', () => { const l = MENU.flatMap(m => m.subs.map(s => s.href)); expect(MENU.length).toBe(5); expect(new Set(l).size).toBe(l.length) })
  it('題庫每題都有出處、選項和合法答案', () => {
    const c = JSON.parse(readFileSync('public/bank/catalog.json', 'utf8')); let n = 0; const bad: string[] = [], ids = new Set<string>()
    for (const [s, bs] of Object.entries(c.subjects as Record<string, Record<string, Unit[]>>)) for (const [b, us] of Object.entries(bs)) {
      const units = new Set(us.map(u => u.id))
      for (const q of (JSON.parse(readFileSync(`public/bank/${SLUG[s]}-${b}.json`, 'utf8')) as Shard).questions) { n++; ids.add(q.i); if (!q.c || !q.s || q.o.length < 2 || q.o.some(o => !o) || !(q.a >= 0 && q.a < q.o.length) || !units.has(q.u)) bad.push(q.i) }
    }
    expect(bad).toEqual([]); expect(n).toBe(c.total); expect(ids.size).toBeGreaterThan(40000)
  })
})

describe('小字典', () => {
  it('逐字對照：基本字、變化形、縮寫都查得到', () => {
    const g = Object.fromEntries(gloss("She stopped running because it wasn't hot").map(x => [x.w, x.z]))
    expect(g).toMatchObject({ She: '她', stopped: '停止', running: '跑', hot: '熱的', "wasn't": '不／沒有' })
  })
})

describe('背景音樂', () => {
  it('32 小節，每小節剛好八個八分音符，旋律都在好聽的音域', () => {
    expect(SONG).toHaveLength(32)
    for (const b of SONG) { expect(b.sum).toBe(8); expect(b.chord).toHaveLength(4); for (const n of b.tune) { expect(n.m).toBeGreaterThanOrEqual(69); expect(n.m).toBeLessThanOrEqual(83) } }
  })
})
