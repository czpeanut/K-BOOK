'use client'
import { useState } from 'react'
import { subjectsOf, loadShard, useCatalog, useLoad } from '@/lib/bank'
import { careless, prOf, report, streak, stuckPoints, subjectModel, type Range } from '@/lib/analysis'
import { STATUS, byKey, unitKey } from '@/lib/mastery'
import { useStore } from '@/lib/store'
import { md } from '@/lib/date'
import { Card, Chips, Empty, Meter, nameOf, skillName, useGo, Wait } from '../ui'
import { Bars, DayBars, ScoreLine } from '../charts'
import MathText from '../MathText'

function Tip({ s, b, k }: { s: string; b: string; k: string }) {
  const { data } = useLoad(() => loadShard(s, b), `${s}${b}`), d = data?.desc[k]
  return d ? <p className="tip"><b>這個題型在考：</b><MathText>{d}</MathText></p> : null
}

export function StuckPage() {
  const st = useStore(), go = useGo(), cat = useCatalog(), [all, setAll] = useState(false)
  if (!cat.data) return <Wait err={cat.err} />
  const c = cat.data, list = stuckPoints(st), model = subjectModel(st, subjectsOf(st.grade || 7)), unitsOf = (s: string) => [...new Set(st.attempts.filter(a => a.s === s).map(a => unitKey(a.s, a.b, a.u)))]
  const next = (m: (typeof model)[number]) => m.eff === null ? (m.self && m.self <= 2 ? '你覺得弱，先練一份靶向卷確認' : '還沒練過') : m.eff < 40 ? '先回去讀觀念，再練基礎題' : m.eff < 70 ? '用靶向卷往上推一級' : m.score !== null && m.score < 70 ? '練習不錯但考試偏低，加強計時' : '維持手感，考前掃雷即可'
  return <div className="stack">
    <Card title="關鍵卡點" note={list.length ? `共 ${list.length} 個，由最急的排起` : undefined} tone="navy">
      {list.length ? <ol className="stuck">{(all ? list : list.slice(0, 5)).map((x, i) => { const [, b] = x.key.split('|'); return <li key={x.skill}>
        <div><span className="tag">{x.s}</span><h3>{skillName(c, x.key, x.skill)}</h3><p>{nameOf(c, x.key)}</p><p className="why">{x.why.join('・')}</p>
          {i < 3 && <Tip s={x.s} b={b} k={x.skill} />}
          {x.base && <p className="base">先補 <button className="link" onClick={() => go('/study/practice', [x.base!.key])}>{nameOf(c, x.base.key)}</button>{x.base.why && `：${x.base.why}`}</p>}</div>
        <div className="side"><b>{x.m.eff}</b><Meter v={x.m.eff} label="熟練度" /><small>{STATUS[x.m.status]}</small><button className="btn red small" onClick={() => go('/study/practice', [x.key])}>去突破</button></div>
      </li> })}</ol> : <Empty action={<button className="btn red" onClick={() => go('/study/practice')}>做一份靶向卷</button>}>{st.attempts.length ? '目前沒有卡點，太好了！換個範圍再試試。' : '還沒有作答紀錄。做完一份靶向卷，就能找出你的卡點。'}</Empty>}
      {list.length > 5 && <button className="btn ghost small" onClick={() => setAll(!all)}>{all ? '只看前 5 個' : `看全部 ${list.length} 個`}</button>}
    </Card>
    <Card title="學科建模" note="熟練度會隨時間淡掉，練習會補回來"><div className="scroll"><table className="model"><thead><tr><th>科目</th><th>熟練度</th><th>答對率</th><th>最近成績</th><th>建議</th><th /></tr></thead><tbody>{model.map(m => <tr key={m.s}><td><b>{m.s}</b><small>{m.n ? `${m.n} 題・${m.skills} 個題型` : '無紀錄'}</small></td><td><Meter v={m.eff} label={`${m.s}熟練度`} /><span className="n">{m.eff ?? '—'}</span></td><td className="n">{m.acc === null ? '—' : `${m.acc}%`}</td><td className="n">{m.score ?? '—'}{m.score !== null && m.prev !== null && <small>{m.score === m.prev ? '持平' : m.score > m.prev ? `進步 ${m.score - m.prev}` : `退步 ${m.prev - m.score}`}</small>}</td><td>{next(m)}</td><td><button className="btn ghost small" onClick={() => go('/study/practice', unitsOf(m.s))}>練習</button></td></tr>)}</tbody></table></div></Card>
  </div>
}

export function History() {
  const st = useStore(), cat = useCatalog(), go = useGo(), [r, setR] = useState<Range>('week'), subs = subjectsOf(st.grade || 7), withScore = subs.filter(s => st.scores.some(x => x.s === s)), [s0, setS] = useState<string | null>(null)
  const p = report(st, r), name = { day: '今天', week: '近 7 天', month: '近 30 天' }[r], prev = { day: '昨天', week: '前 7 天', month: '前 30 天' }[r]
  const cc = careless(p.cur.at).length, wrong = p.cur.n - p.cur.ok, s = s0 ?? withScore[0], sc = st.scores.filter(x => x.s === s).sort((a, b) => a.date.localeCompare(b.date)), pr = sc.length ? prOf(sc.at(-1)!) : null
  const diff = (a: number, b: number, u: string) => a === b ? `和${prev}一樣` : `比${prev}${a > b ? '多' : '少'} ${Math.abs(a - b)}${u}`
  const units = [...byKey(st.attempts, a => unitKey(a.s, a.b, a.u))].sort((a, b) => a[1].right / a[1].n - b[1].right / b[1].n)
  if (!st.attempts.length && !st.sessions.length && !st.scores.length) return <Card><Empty action={<button className="btn red" onClick={() => go('/study/practice')}>開始第一次練習</button>}>你的學習歷程會從第一題開始累積。</Empty></Card>
  return <div className="stack">
    <Chips label="期間" items={[['day', '日報'], ['week', '週報'], ['month', '月報']] as const} value={r} onPick={setR} />
    <div className="stats">
      <div><span>作答</span><b>{p.cur.n}<i>題</i></b><small>{diff(p.cur.n, p.prev.n, ' 題')}</small></div>
      <div><span>答對率</span><b>{p.cur.acc ?? '—'}{p.cur.acc !== null && <i>%</i>}</b><small>{p.cur.acc !== null && p.prev.acc !== null ? diff(p.cur.acc, p.prev.acc, ' 個百分點') : `${prev}沒有資料`}</small></div>
      <div><span>學習時間</span><b>{p.cur.min}<i>分</i></b><small>{diff(p.cur.min, p.prev.min, ' 分')}</small></div>
      <div><span>連續學習</span><b>{streak(st)}<i>天</i></b><small>{st.sessions.length} 次番茄鐘</small></div>
    </div>
    <div className="grid2">
      {r !== 'day' && <Card title="每天的練習量" note={name}><DayBars days={p.days} /></Card>}
      <Card title="錯因統計" note={`${name}錯 ${wrong} 題`}>{wrong ? <><Bars unit=" 題" rows={p.causes.filter(x => x.n).sort((a, b) => b.n - a.n).map(x => ({ k: x.c, v: x.n }))} /><p className="note">答錯時選一下原因，這裡就會越來越準。</p></> : <Empty>這段期間沒有錯題。</Empty>}</Card>
      <Card title="粗心與答題效率" note={name}><dl className="pair"><dt>粗心錯題</dt><dd>{wrong ? `${cc} 題，占錯題 ${Math.round(cc / wrong * 100)}%` : '沒有錯題'}</dd><dt>每題中位時間</dt><dd>{p.sec ? `${p.sec} 秒` : '—'}</dd><dt>每分鐘答對</dt><dd>{p.cur.n ? `${(p.cur.ok / Math.max(0.1, p.cur.at.reduce((a, x) => a + x.ms, 0) / 60000)).toFixed(1)} 題` : '—'}</dd></dl><p className="note">{wrong && cc / wrong >= 0.3 ? '粗心占了三成以上：選答案前，再把題目最後一句讀一次。' : '粗心＝你自己標記，或已熟練的題型卻答得特別快又錯。'}</p></Card>
    </div>
    <Card title="月考成績紀錄">{s ? <><Chips label="科目" items={withScore.map(x => [x, x] as const)} value={s} onPick={setS} /><ScoreLine scores={sc} />
      <p className="pr">{pr ? <>最近一次 PR 值 <b>{pr.pr}</b>{pr.est && <span>（由平均與標準差估算，假設成績呈常態分布）</span>}</> : '要看 PR 值，請在成績裡填上平均與標準差，或直接填成績單上的 PR。'}</p></> : <Empty action={<button className="btn navy" onClick={() => go('/setup/scores')}>去登錄成績</button>}>還沒有月考成績。</Empty>}</Card>
    <Card title="各知識點得分率" note="全部紀錄，由低到高">{units.length && cat.data ? <Bars max={100} unit="%" rows={units.slice(0, 12).map(([k, m]) => ({ k: `${k.split('|')[0]} ${nameOf(cat.data, k)}`, v: Math.round(m.right / m.n * 100), sub: `${m.right}／${m.n} 題` }))} /> : <Empty>練習之後就會出現。</Empty>}</Card>
    {p.cur.at.length > 0 && <Card title="最近作答" note="最新 20 題"><div className="scroll"><table><thead><tr><th>日期</th><th>知識點</th><th>結果</th><th>時間</th><th>錯因</th></tr></thead><tbody>{p.cur.at.slice(-20).reverse().map(a => <tr key={a.t}><td>{md(new Date(a.t).toLocaleDateString('sv'))}</td><td>{a.s} {skillName(cat.data, unitKey(a.s, a.b, a.u), a.k)}</td><td>{a.ok ? '答對' : '答錯'}</td><td className="n">{Math.round(a.ms / 1000)} 秒</td><td>{a.cause ?? '—'}</td></tr>)}</tbody></table></div></Card>}
  </div>
}
