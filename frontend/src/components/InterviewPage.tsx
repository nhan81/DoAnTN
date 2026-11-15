import { useEffect, useState } from 'react'
import { createVipPayment, getVipStatus, type VipStatus } from '../lib/vipApi'
import { listCompanies, listCompanyProblems } from '../lib/companiesApi'
import { localize, type Locale } from '../lib/i18n'
import type { Company, Problem } from '../types'

type Props = {
  accessToken: string
  locale: Locale
  paymentNotice: string
  onRequireSignIn: () => void
  onSelectProblem: (problem: Problem) => void
}

export function InterviewPage({ accessToken, locale, paymentNotice, onRequireSignIn, onSelectProblem }: Props) {
  const [companies, setCompanies] = useState<Company[]>([])
  const [selectedSlug, setSelectedSlug] = useState('')
  const [problems, setProblems] = useState<Problem[]>([])
  const [total, setTotal] = useState(0)
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null)
  const [page, setPage] = useState(1)
  const [vipStatus, setVipStatus] = useState<VipStatus>({ active: false, expiresAt: null })
  const [error, setError] = useState('')
  const [loadedPageKey, setLoadedPageKey] = useState('')
  const [isPaying, setIsPaying] = useState(false)
  const isLoading = Boolean(selectedSlug && loadedPageKey !== `${selectedSlug}:${page}`)

  useEffect(() => {
    let isMounted = true
    void listCompanies().then((items) => {
      if (!isMounted) return
      setCompanies(items)
      setSelectedSlug((current) => current || items[0]?.slug || '')
    }).catch((loadError: unknown) => {
      if (isMounted) setError(loadError instanceof Error ? loadError.message : localize(locale, 'Could not load companies.', 'Không thể tải công ty.'))
    })
    return () => { isMounted = false }
  }, [locale])

  useEffect(() => {
    let isMounted = true
    if (!accessToken) {
      return () => { isMounted = false }
    }
    void getVipStatus(accessToken).then((status) => {
      if (isMounted) setVipStatus(status)
    }).catch((statusError: unknown) => {
      if (isMounted) setError(statusError instanceof Error ? statusError.message : localize(locale, 'Could not load membership status.', 'Không thể tải trạng thái thành viên.'))
    })
    return () => { isMounted = false }
  }, [accessToken, locale])

  useEffect(() => {
    if (!selectedSlug) {
      return
    }
    let isMounted = true
    const pageKey = `${selectedSlug}:${page}`
    void listCompanyProblems(selectedSlug, page).then((result) => {
      if (!isMounted) return
      setSelectedCompany(result.company)
      setProblems(result.items)
      setTotal(result.total)
    }).catch((loadError: unknown) => {
      if (isMounted) setError(loadError instanceof Error ? loadError.message : localize(locale, 'Could not load interview problems.', 'Không thể tải bài phỏng vấn.'))
    }).finally(() => {
      if (isMounted) setLoadedPageKey(pageKey)
    })
    return () => { isMounted = false }
  }, [locale, page, selectedSlug])

  async function handleBuyVip() {
    if (!accessToken) {
      onRequireSignIn()
      return
    }
    setError('')
    setIsPaying(true)
    try {
      const payment = await createVipPayment(accessToken)
      window.location.assign(payment.paymentUrl)
    } catch (paymentError) {
      setError(paymentError instanceof Error ? paymentError.message : localize(locale, 'Could not start VNPAY checkout.', 'Không thể bắt đầu thanh toán VNPAY.'))
      setIsPaying(false)
    }
  }

  function openProblem(problem: Problem) {
    if (problem.isVip && !vipStatus.active) {
      setError(localize(locale, 'An active VIP membership is required to open this problem.', 'Cần có gói VIP còn hiệu lực để mở bài này.'))
      return
    }
    onSelectProblem(problem)
  }

  return <main className="portal-main interview-main" id="interviews">
    <div className="portal-heading">
      <div>
        <p className="eyebrow">{localize(locale, 'Company interview sets', 'Bộ đề phỏng vấn theo công ty')}</p>
        <h1>{localize(locale, 'Interview problems', 'Bài phỏng vấn')}</h1>
        <p>{localize(locale, 'Practice questions curated for interviews at leading technology companies.', 'Luyện tập câu hỏi phỏng vấn tại các tập đoàn công nghệ hàng đầu.')}</p>
      </div>
      <div className="vip-membership-card">
        <div><strong>{vipStatus.active ? localize(locale, 'VIP active', 'VIP đang hoạt động') : localize(locale, 'VIP membership', 'Gói thành viên VIP')}</strong><span>{vipStatus.active && vipStatus.expiresAt ? `${localize(locale, 'Expires', 'Hết hạn')} ${new Date(vipStatus.expiresAt).toLocaleDateString(locale === 'vi' ? 'vi-VN' : 'en-US')}` : '30,000 VND / month'}</span></div>
        {!vipStatus.active && <button className="portal-primary" type="button" onClick={() => void handleBuyVip()} disabled={isPaying}>{isPaying ? localize(locale, 'Redirecting...', 'Đang chuyển hướng...') : localize(locale, 'Get VIP', 'Đăng ký VIP')}</button>}
      </div>
    </div>
    {paymentNotice && <p className="payment-notice" role="status">{paymentNotice}</p>}
    {error && <p className="portal-error" role="alert">{error}</p>}
    <div className="interview-layout">
      <nav className="company-picker" aria-label={localize(locale, 'Companies', 'Công ty')}>
        {companies.map((company) => <button key={company.id} type="button" className={selectedSlug === company.slug ? 'company-option active' : 'company-option'} onClick={() => { setError(''); setSelectedSlug(company.slug); setPage(1) }}><strong>{company.name}</strong><span>{company.slug}</span></button>)}
        {companies.length === 0 && !error && <p className="portal-empty">{localize(locale, 'No interview companies have been added yet.', 'Chưa có công ty phỏng vấn nào.')}</p>}
      </nav>
      <section className="interview-problems">
        {selectedCompany && <div className="interview-company-heading"><div><h2>{selectedCompany.name}</h2><p>{selectedCompany.description || localize(locale, 'Company interview question set.', 'Bộ câu hỏi phỏng vấn của công ty.')}</p></div><span>{total} {localize(locale, 'problems', 'bài tập')}</span></div>}
        {isLoading && <p className="portal-empty">{localize(locale, 'Loading interview questions...', 'Đang tải câu hỏi phỏng vấn...')}</p>}
        {!isLoading && problems.map((problem, index) => <button className="interview-problem-row" type="button" key={problem.id} onClick={() => openProblem(problem)}>
          <span className="interview-index">{String(index + 1).padStart(2, '0')}</span>
          <span className="interview-problem-copy"><strong>{problem.title}</strong><small>{problem.tags.slice(0, 3).join(' · ') || localize(locale, 'Interview practice', 'Luyện phỏng vấn')}</small></span>
          <span className={`difficulty ${problem.difficulty.toLowerCase()}`}>{localize(locale, problem.difficulty, problem.difficulty === 'Easy' ? 'Dễ' : problem.difficulty === 'Medium' ? 'Trung bình' : 'Khó')}</span>
          {problem.isVip && <span className={vipStatus.active ? 'vip-badge unlocked' : 'vip-badge'}>{vipStatus.active ? 'VIP' : '🔒 VIP'}</span>}
          <span className="interview-open">→</span>
        </button>)}
        {!isLoading && selectedCompany && problems.length === 0 && <p className="portal-empty">{localize(locale, 'No published interview problems for this company yet.', 'Công ty này chưa có bài phỏng vấn nào được xuất bản.')}</p>}
        {total > 20 && <div className="interview-pagination"><button type="button" disabled={page <= 1 || isLoading} onClick={() => setPage((current) => current - 1)}>{localize(locale, 'Previous', 'Trước')}</button><span>{localize(locale, 'Page', 'Trang')} {page} / {Math.ceil(total / 20)}</span><button type="button" disabled={page >= Math.ceil(total / 20) || isLoading} onClick={() => setPage((current) => current + 1)}>{localize(locale, 'Next', 'Tiếp')}</button></div>}
      </section>
    </div>
  </main>
}
