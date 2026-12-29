import { useMemo } from 'react'
import katex from 'katex'

// 題目文字 → HTML：$…$ LaTeX、Markdown 表格、<u> 畫線、換行。其他 HTML 一律跳脫。
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const plain = (s: string) => esc(s).replace(/&lt;u(?: class="dbl")?&gt;/g, '<u>').replace(/&lt;\/u&gt;/g, '</u>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
const tex = (t: string, d: boolean) => katex.renderToString(t, { displayMode: d, throwOnError: false, strict: false, trust: false })
function inline(raw: string) {
  const s = raw.replace(/\\\$/g, '\uE000').replace(/(?<=[A-Za-z])\$(?=\s?\d)/g, '\uE000')
  return s.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\])/).map((x, i) => i % 2 === 0 ? plain(x).replace(/\n/g, '<br>') : x.startsWith('$$') || x.startsWith('\\[') ? tex(x.slice(2, -2), true) : tex(x.startsWith('$') ? x.slice(1, -1) : x.slice(2, -2), false)).join('').replace(/\uE000/g, '$')
}
const isRow = (l: string) => /^\s*\|.*\|\s*$/.test(l), isSep = (l: string) => /^\s*\|[\s:\-|]+\|\s*$/.test(l)
export function toHtml(raw: string) {
  const lines = raw.split('\n'); let out = '', buf: string[] = []
  const flush = () => { if (buf.length) out += inline(buf.join('\n')); buf = [] }
  for (let i = 0; i < lines.length; i++) {
    if (isRow(lines[i]) && lines[i + 1] && isRow(lines[i + 1])) {
      flush(); const rows: string[] = []; while (i < lines.length && isRow(lines[i])) rows.push(lines[i++]); i--
      out += `<div class="scroll"><table>${rows.filter(r => !isSep(r)).map((r, k) => `<tr>${r.trim().replace(/^\||\|$/g, '').split('|').map(c => k ? `<td>${inline(c.trim())}</td>` : `<th>${inline(c.trim())}</th>`).join('')}</tr>`).join('')}</table></div>`
    } else buf.push(lines[i])
  }
  flush(); return out
}
export default function MathText({ children, block }: { children: string; block?: boolean }) {
  const h = useMemo(() => toHtml(children), [children])
  return block || h.includes('<table>') ? <div className="mt" dangerouslySetInnerHTML={{ __html: h }} /> : <span className="mt" dangerouslySetInnerHTML={{ __html: h }} />
}
