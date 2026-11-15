import { useEffect, useState } from 'react'
import { searchProblems } from '../lib/problemApi'
import { localize, type Locale } from '../lib/i18n'
import type { Difficulty, Problem } from '../types'

type ProblemBrowserProps = { problems: Problem[]; activeId: string; onSelect: (problem: Problem) => void; locale: Locale }

export function ProblemBrowser({ problems, activeId, onSelect, locale }: ProblemBrowserProps) {
  const [query, setQuery] = useState('')
  const [difficulty, setDifficulty] = useState<'All' | Difficulty>('All')
  const [page, setPage] = useState(1)
  const [items, setItems] = useState(problems)
  const [total, setTotal] = useState(problems.length)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const pageSize = 20

  useEffect(() => {
    let isMounted = true
    const timer = window.setTimeout(() => {
      setIsLoading(true)
      setError('')
      void searchProblems({
        q: query.trim() || undefined,
        difficulty: difficulty === 'All' ? undefined : difficulty,
        page,
        limit: pageSize,
      }).then((result) => {
        if (!isMounted) return
        setItems(result.items)
        setTotal(result.total)
      }).catch((loadError: unknown) => {
        if (!isMounted) return
        setError(loadError instanceof Error ? loadError.message : localize(locale, 'Unable to load problems.', 'Không thể tải bài tập.'))
      }).finally(() => {
        if (isMounted) setIsLoading(false)
      })
    }, 250)

    return () => {
      isMounted = false
      window.clearTimeout(timer)
    }
  }, [difficulty, locale, page, problems, query])

  function changeDifficulty(nextDifficulty: 'All' | Difficulty) {
    setDifficulty(nextDifficulty)
    setPage(1)
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  return <aside className="problem-browser" id="problems">
    <div className="browser-heading"><div><p className="eyebrow">{localize(locale, 'Practice room', 'Không gian luyện tập')}</p><h1>{localize(locale, 'Problems', 'Bài tập')}</h1></div><button className="small-icon-button" aria-label={localize(locale, 'More problem options', 'Tùy chọn bài tập khác')}>•••</button></div>
    <div className="progress-card"><div className="progress-ring"><strong>API</strong></div><div><strong>{localize(locale, 'Problem catalog', 'Danh mục bài tập')}</strong><p>{localize(locale, 'Live problem data', 'Dữ liệu trực tiếp')}</p></div><span className="progress-arrow">→</span></div>
    <label className="search-box"><span>⌕</span><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} placeholder={localize(locale, 'Search problems', 'Tìm bài tập')} /><kbd>/</kbd></label>
    <div className="filter-row" aria-label={localize(locale, 'Filter by difficulty', 'Lọc theo độ khó')}>{(['All', 'Easy', 'Medium', 'Hard'] as const).map((item) => <button key={item} className={difficulty === item ? 'filter active' : 'filter'} onClick={() => changeDifficulty(item)} type="button">{localize(locale, item, item === 'All' ? 'Tất cả' : item === 'Easy' ? 'Dễ' : item === 'Medium' ? 'Trung bình' : 'Khó')}</button>)}</div>
    <div className="list-header"><span>{total} {localize(locale, 'problems', 'bài tập')}</span><span>{localize(locale, 'Page', 'Trang')} {page} / {totalPages}</span></div>
    {error && <p className="problem-load-error" role="alert">{error}</p>}
    <div className="problem-list" aria-busy={isLoading}>{items.map((problem, index) => <button key={problem.id} className={activeId === problem.id ? 'problem-row selected' : 'problem-row'} onClick={() => onSelect(problem)} type="button"><span className="status">{(page - 1) * pageSize + index + 1}</span><span className="problem-copy"><strong>{problem.title} {problem.isVip && <span className="vip-badge">VIP</span>}</strong><small>{problem.tags.slice(0, 2).join(' · ')}</small></span><span className={`difficulty ${problem.difficulty.toLowerCase()}`}>{localize(locale, problem.difficulty, problem.difficulty === 'Easy' ? 'Dễ' : problem.difficulty === 'Medium' ? 'Trung bình' : 'Khó')}</span></button>)}{!isLoading && items.length === 0 && <p className="empty-state">{localize(locale, 'No problems match your search.', 'Không tìm thấy bài tập phù hợp.')}</p>}{isLoading && <p className="empty-state">{localize(locale, 'Loading problems...', 'Đang tải bài tập...')}</p>}</div>
    <div className="problem-pagination"><button type="button" disabled={page <= 1 || isLoading} onClick={() => setPage((current) => current - 1)}>{localize(locale, 'Previous', 'Trước')}</button><button type="button" disabled={page >= totalPages || isLoading} onClick={() => setPage((current) => current + 1)}>{localize(locale, 'Next', 'Tiếp')}</button></div>
  </aside>
}
