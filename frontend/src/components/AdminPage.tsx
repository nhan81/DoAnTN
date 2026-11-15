import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  createProblem,
  deleteManagedProblem,
  getManagedProblem,
  listManagedProblems,
  updateProblem,
  updateProblemStatus,
  type ManagedProblemSummary,
} from '../lib/adminApi'
import { localize, type Locale } from '../lib/i18n'
import { listManagedCompanies, type ManagedCompany } from '../lib/companiesApi'
import { CompanyAdminPanel } from './CompanyAdminPanel'

type AdminPageProps = {
  accessToken: string
  locale: Locale
  onProblemCreated: (problemId: string) => Promise<void>
  onOpenProblem: (problemId: string) => void
}

const spreadsheetTemplate = 'input,expected,isHidden\n"[2,7,11,15], 9","[0,1]",false\n"[3,2,4], 6","[1,2]",true\n'

type ProblemStatusFilter = 'ALL' | ManagedProblemSummary['status']

const problemStatusFilters: { value: ProblemStatusFilter; english: string; vietnamese: string }[] = [
  { value: 'ALL', english: 'All', vietnamese: 'Tất cả' },
  { value: 'DRAFT', english: 'Drafts', vietnamese: 'Bản nháp' },
  { value: 'PUBLISHED', english: 'Published', vietnamese: 'Đã xuất bản' },
  { value: 'ARCHIVED', english: 'Archived', vietnamese: 'Đã lưu trữ' },
]

function getStatusLabel(locale: Locale, status: ManagedProblemSummary['status']): string {
  switch (status) {
    case 'DRAFT':
      return localize(locale, 'Draft', 'Bản nháp')
    case 'PUBLISHED':
      return localize(locale, 'Published', 'Đã xuất bản')
    case 'ARCHIVED':
      return localize(locale, 'Archived', 'Đã lưu trữ')
  }
}

export function AdminPage({ accessToken, locale, onProblemCreated, onOpenProblem }: AdminPageProps) {
  const [problems, setProblems] = useState<ManagedProblemSummary[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [problemQuery, setProblemQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<ProblemStatusFilter>('ALL')
  const [status, setStatus] = useState<ManagedProblemSummary['status']>('DRAFT')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [difficulty, setDifficulty] = useState('EASY')
  const [isVip, setIsVip] = useState(false)
  const [selectedCompanyIds, setSelectedCompanyIds] = useState<string[]>([])
  const [companies, setCompanies] = useState<ManagedCompany[]>([])
  const [tags, setTags] = useState('')
  const [topics, setTopics] = useState('')
  const [starterCode, setStarterCode] = useState<Record<string, string>>({ javascript: '', python: '', cpp: '' })
  const [problemImage, setProblemImage] = useState<File | null>(null)
  const [testcaseFile, setTestcaseFile] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [isChangingStatus, setIsChangingStatus] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const imageInput = useRef<HTMLInputElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const filteredProblems = problems.filter((problem) => {
    const matchesStatus = statusFilter === 'ALL' || problem.status === statusFilter
    const matchesQuery = problem.title.toLocaleLowerCase().includes(problemQuery.trim().toLocaleLowerCase())
    return matchesStatus && matchesQuery
  })
  const draftCount = problems.filter((problem) => problem.status === 'DRAFT').length
  const publishedCount = problems.filter((problem) => problem.status === 'PUBLISHED').length
  const vipCount = problems.filter((problem) => problem.isVip).length

  useEffect(() => {
    let isMounted = true
    void listManagedProblems(accessToken)
      .then((result) => {
        if (isMounted) {
          setProblems(result)
          setError('')
        }
      })
      .catch((loadError: unknown) => {
        if (isMounted) {
          setError(loadError instanceof Error ? loadError.message : localize(locale, 'Could not load problems.', 'Không thể tải bài tập.'))
        }
      })
      .finally(() => {
        if (isMounted) setIsLoading(false)
      })
    return () => { isMounted = false }
  }, [accessToken, locale])

  useEffect(() => {
    let isMounted = true
    void listManagedCompanies(accessToken).then((result) => {
      if (isMounted) setCompanies(result)
    }).catch((loadError: unknown) => {
      if (isMounted) setError(loadError instanceof Error ? loadError.message : localize(locale, 'Could not load companies.', 'Không thể tải công ty.'))
    })
    return () => { isMounted = false }
  }, [accessToken, locale])

  async function reloadProblems() {
    setIsLoading(true)
    try {
      setProblems(await listManagedProblems(accessToken))
      setError('')
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : localize(locale, 'Could not load problems.', 'Không thể tải bài tập.'))
    } finally {
      setIsLoading(false)
    }
  }

  async function reloadCompanies() {
    try {
      const nextCompanies = await listManagedCompanies(accessToken)
      setCompanies(nextCompanies)
      setSelectedCompanyIds((current) => current.filter((id) => nextCompanies.some((company) => company.id === id)))
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : localize(locale, 'Could not reload companies.', 'Không thể tải lại công ty.'))
    }
  }

  function clearForm() {
    setTitle('')
    setDescription('')
    setDifficulty('EASY')
    setIsVip(false)
    setSelectedCompanyIds([])
    setTags('')
    setTopics('')
    setStarterCode({ javascript: '', python: '', cpp: '' })
    setProblemImage(null)
    setTestcaseFile(null)
    if (imageInput.current) imageInput.current.value = ''
    if (fileInput.current) fileInput.current.value = ''
  }

  function startNewProblem() {
    setSelectedId('')
    setStatus('DRAFT')
    setError('')
    clearForm()
  }

  async function selectProblem(problemId: string) {
    setError('')
    setIsLoading(true)
    try {
      const problem = await getManagedProblem(accessToken, problemId)
      setSelectedId(problem.id)
      setStatus(problem.status)
      setTitle(problem.title)
      setDescription(problem.description)
      setDifficulty(problem.difficulty)
      setIsVip(problem.isVip)
      setSelectedCompanyIds(problem.companyProblems.map(({ company }) => company.id))
      setTags(problem.tags.join(', '))
      setTopics(problem.topics.join(', '))
      setStarterCode({
        javascript: problem.starterCode?.javascript ?? '',
        python: problem.starterCode?.python ?? '',
        cpp: problem.starterCode?.cpp ?? '',
      })
      setTestcaseFile(null)
      if (fileInput.current) fileInput.current.value = ''
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : localize(locale, 'Could not load this problem.', 'Không thể tải bài tập này.'))
    } finally {
      setIsLoading(false)
    }
  }

  function downloadTemplate() {
    const file = new Blob([spreadsheetTemplate], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = 'testcases-template.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  function buildFormData(): FormData {
    const formData = new FormData()
    formData.append('title', title.trim())
    formData.append('description', description.trim())
    formData.append('difficulty', difficulty)
    formData.append('tags', tags)
    formData.append('topics', topics)
    formData.append('starterCode', JSON.stringify(starterCode))
    formData.append('isVip', String(isVip))
    formData.append('companyIds', JSON.stringify(selectedCompanyIds))
    if (!selectedId) formData.append('status', 'DRAFT')
    if (testcaseFile) formData.append('testcasesFile', testcaseFile)
    if (problemImage) formData.append('problemImage', problemImage)
    return formData
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (!selectedId && !testcaseFile) {
      setError(localize(locale, 'Choose a spreadsheet with at least one testcase.', 'Hãy chọn file có ít nhất một testcase.'))
      return
    }
    if (testcaseFile && testcaseFile.size > 5 * 1024 * 1024) {
      setError(localize(locale, 'The spreadsheet must be 5 MB or smaller.', 'File testcase phải nhỏ hơn hoặc bằng 5 MB.'))
      return
    }
    if (problemImage && problemImage.size > 5 * 1024 * 1024) {
      setError(localize(locale, 'The problem image must be 5 MB or smaller.', 'Ảnh bài tập phải nhỏ hơn hoặc bằng 5 MB.'))
      return
    }

    setIsSaving(true)
    try {
      const result = selectedId
        ? await updateProblem(accessToken, selectedId, buildFormData())
        : await createProblem(accessToken, buildFormData())
      setSelectedId(result.id)
      setStatus(result.status)
      await reloadProblems()
      await selectProblem(result.id)
      if (result.status === 'PUBLISHED') await onProblemCreated(result.id)
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : localize(locale, 'Could not save the problem.', 'Không thể lưu bài tập.'))
    } finally {
      setIsSaving(false)
    }
  }

  async function changeStatus(nextStatus: ManagedProblemSummary['status']) {
    if (!selectedId) return
    setError('')
    setIsChangingStatus(true)
    try {
      if (nextStatus === 'PUBLISHED') {
        await updateProblem(accessToken, selectedId, buildFormData())
      }
      const updated = await updateProblemStatus(accessToken, selectedId, nextStatus)
      setStatus(updated.status)
      await reloadProblems()
      if (updated.status === 'PUBLISHED') await onProblemCreated(updated.id)
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : localize(locale, 'Could not update problem status.', 'Không thể cập nhật trạng thái bài tập.'))
    } finally {
      setIsChangingStatus(false)
    }
  }

  async function deleteSelectedProblem() {
    if (!selectedId) return
    if (!window.confirm(localize(locale, 'Delete this problem and its submissions and community solutions? This cannot be undone.', 'Xóa bài tập cùng bài nộp và lời giải cộng đồng? Thao tác này không thể hoàn tác.'))) return
    const deletedId = selectedId
    setError('')
    setIsDeleting(true)
    try {
      await deleteManagedProblem(accessToken, deletedId)
      setSelectedId('')
      setStatus('DRAFT')
      clearForm()
      await reloadProblems()
      await onProblemCreated(deletedId)
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : localize(locale, 'Could not delete the problem.', 'Không thể xóa bài tập.'))
    } finally {
      setIsDeleting(false)
    }
  }

  return <main className="portal-main admin-main" id="admin">
    <div className="portal-heading">
      <div>
        <p className="eyebrow">{localize(locale, 'Problem management', 'Quản lý bài tập')}</p>
        <h1>{localize(locale, 'Admin', 'Quản trị')}</h1>
        <p>{localize(locale, 'Manage problem content, visibility, VIP access, and interview company associations.', 'Quản lý nội dung, trạng thái hiển thị, quyền VIP và công ty liên kết với bài tập.')}</p>
      </div>
      <button className="template-button" type="button" onClick={downloadTemplate}>↓ {localize(locale, 'Download CSV template', 'Tải file CSV mẫu')}</button>
    </div>

    <section className="admin-overview" aria-label={localize(locale, 'Problem overview', 'Tổng quan bài tập')}>
      <div><strong>{problems.length}</strong><span>{localize(locale, 'Total problems', 'Tổng bài tập')}</span></div>
      <div><strong>{draftCount}</strong><span>{localize(locale, 'Drafts', 'Bản nháp')}</span></div>
      <div><strong>{publishedCount}</strong><span>{localize(locale, 'Published', 'Đã xuất bản')}</span></div>
      <div><strong>{vipCount}</strong><span>{localize(locale, 'VIP problems', 'Bài tập VIP')}</span></div>
    </section>

    <section className="admin-problem-manager">
      <aside className="admin-problem-sidebar">
        <div className="admin-list-heading">
          <div>
            <h2>{localize(locale, 'Problem library', 'Danh sách bài tập')}</h2>
            <span>{localize(locale, `${filteredProblems.length} of ${problems.length} shown`, `Đang hiển thị ${filteredProblems.length}/${problems.length} bài`)}</span>
          </div>
          <button className="portal-primary" type="button" onClick={startNewProblem}>+ {localize(locale, 'New problem', 'Tạo bài')}</button>
        </div>
        <label className="admin-list-search">
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            value={problemQuery}
            onChange={(event) => setProblemQuery(event.target.value)}
            placeholder={localize(locale, 'Search problems', 'Tìm bài tập')}
            aria-label={localize(locale, 'Search problems', 'Tìm bài tập')}
          />
        </label>
        <div className="admin-status-filters" role="group" aria-label={localize(locale, 'Filter by status', 'Lọc theo trạng thái')}>
          {problemStatusFilters.map((filter) => {
            const count = filter.value === 'ALL'
              ? problems.length
              : problems.filter((problem) => problem.status === filter.value).length
            return <button
              key={filter.value}
              className={statusFilter === filter.value ? 'active' : ''}
              type="button"
              aria-pressed={statusFilter === filter.value}
              onClick={() => setStatusFilter(filter.value)}
            >
              {localize(locale, filter.english, filter.vietnamese)} <span>{count}</span>
            </button>
          })}
        </div>
        {isLoading && <p className="admin-list-message">{localize(locale, 'Loading problems...', 'Đang tải bài tập...')}</p>}
        {!isLoading && filteredProblems.length === 0 && <p className="admin-list-message">{localize(locale, 'No problems match these filters.', 'Không có bài tập phù hợp với bộ lọc.')}</p>}
        {filteredProblems.map((problem) => <button
          className={problem.id === selectedId ? 'admin-problem-option active' : 'admin-problem-option'}
          key={problem.id}
          type="button"
          onClick={() => void selectProblem(problem.id)}
          aria-current={problem.id === selectedId ? 'true' : undefined}
        >
          <span className="admin-problem-option-title">{problem.title}</span>
          <span className="admin-problem-option-meta">
            <span>{problem.difficulty}</span>
            <span className={`admin-status-pill status-${problem.status.toLowerCase()}`}>{getStatusLabel(locale, problem.status)}</span>
            {problem.isVip && <span className="admin-vip-pill">VIP</span>}
          </span>
        </button>)}
      </aside>

      <form className="admin-form" onSubmit={(event) => void handleSubmit(event)}>
        <div className="admin-editor-heading">
          <div>
            <p className="eyebrow">{localize(locale, selectedId ? 'Edit problem' : 'Create problem', selectedId ? 'Chỉnh sửa bài tập' : 'Tạo bài tập')}</p>
            <h2>{title || localize(locale, 'Untitled problem', 'Bài tập chưa có tiêu đề')}</h2>
            <p>{localize(locale, selectedId ? 'Review the settings below, then save your changes.' : 'Complete each section and save the problem as a draft before publishing.', selectedId ? 'Kiểm tra các mục bên dưới rồi lưu thay đổi.' : 'Hoàn thành từng mục và lưu bản nháp trước khi xuất bản.')}</p>
          </div>
          <div className="admin-editor-badges">
            <span className={`admin-status-pill status-${status.toLowerCase()}`}>{getStatusLabel(locale, status)}</span>
            {isVip && <span className="admin-vip-pill">VIP</span>}
          </div>
        </div>
        <section className="admin-form-section">
          <div className="admin-section-heading"><span>01</span><div><h2>{localize(locale, 'Basic information', 'Thông tin cơ bản')}</h2><p>{localize(locale, 'Set the title and organize the problem by difficulty and topic.', 'Đặt tiêu đề và phân loại bài theo độ khó, chủ đề.')}</p></div></div>
          <label className="admin-field">{localize(locale, 'Title', 'Tiêu đề')}<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} required /></label>
          <div className="admin-field-grid">
            <label className="admin-field">{localize(locale, 'Difficulty', 'Độ khó')}<select value={difficulty} onChange={(event) => setDifficulty(event.target.value)}><option value="EASY">Easy</option><option value="MEDIUM">Medium</option><option value="HARD">Hard</option></select></label>
            <label className="admin-field">{localize(locale, 'Tags', 'Thẻ')}<input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="Array, Hash Table" /></label>
          </div>
          <label className="admin-field">{localize(locale, 'Topics', 'Chủ đề')}<input value={topics} onChange={(event) => setTopics(event.target.value)} placeholder="Algorithms, Data Structures" /></label>
        </section>

        <section className="admin-form-section">
          <div className="admin-section-heading"><span>02</span><div><h2>{localize(locale, 'Access & interview', 'Quyền truy cập & phỏng vấn')}</h2><p>{localize(locale, 'Choose who can access this problem and which company interview lists include it.', 'Chọn quyền truy cập và công ty sẽ hiển thị bài tập trong danh sách phỏng vấn.')}</p></div></div>
          <label className="admin-vip-toggle"><input type="checkbox" checked={isVip} onChange={(event) => setIsVip(event.target.checked)} /><span><strong>{localize(locale, 'VIP problem', 'Bài tập VIP')}</strong><small>{localize(locale, 'Requires an active monthly membership to view, run, or submit.', 'Cần gói thành viên tháng còn hiệu lực để xem, chạy hoặc nộp bài.')}</small></span></label>
          <fieldset className="admin-company-field"><legend>{localize(locale, 'Interview companies', 'Công ty phỏng vấn')}</legend>{companies.length === 0 && <small>{localize(locale, 'Create companies below to associate interview questions.', 'Tạo công ty bên dưới để liên kết câu hỏi phỏng vấn.')}</small>}{companies.map((company) => <label key={company.id}><input type="checkbox" checked={selectedCompanyIds.includes(company.id)} onChange={(event) => setSelectedCompanyIds((current) => event.target.checked ? [...current, company.id] : current.filter((id) => id !== company.id))} /><span>{company.name}</span></label>)}</fieldset>
        </section>

        <section className="admin-form-section">
          <div className="admin-section-heading"><span>03</span><div><h2>{localize(locale, 'Problem content', 'Nội dung bài tập')}</h2><p>{localize(locale, 'Write the statement and provide optional starter code for each supported language.', 'Soạn đề bài và cung cấp mã khởi tạo tùy chọn cho từng ngôn ngữ.')}</p></div></div>
          <label className="admin-field">{localize(locale, 'Description', 'Mô tả')}<textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={7} required /></label>
          <div className="admin-starter-code">
            <h3>{localize(locale, 'Starter code', 'Mã khởi tạo')}</h3>
            {(['javascript', 'python', 'cpp'] as const).map((language) => <label className="admin-field" key={language}>{language}<textarea value={starterCode[language]} onChange={(event) => setStarterCode((current) => ({ ...current, [language]: event.target.value }))} rows={4} spellCheck="false" /></label>)}
          </div>
          <label className="admin-field admin-image-field">{localize(locale, 'Problem image', 'Ảnh minh họa bài tập')}<input ref={imageInput} type="file" accept="image/*" onChange={(event) => setProblemImage(event.target.files?.[0] ?? null)} /><small>{problemImage?.name ?? localize(locale, 'Optional image · 5 MB maximum', 'Không bắt buộc · tối đa 5 MB')}</small></label>
        </section>

        <section className="admin-form-section testcase-import-section">
          <div className="admin-section-heading"><span>04</span><div><h2>{localize(locale, 'Test cases', 'Bộ kiểm thử')}</h2><p>{selectedId ? localize(locale, 'Upload a file to replace the current testcase set.', 'Tải file lên để thay bộ testcase hiện tại.') : localize(locale, 'At least one testcase is required before this draft can be created.', 'Cần ít nhất một testcase để tạo bản nháp.')}</p></div></div>
          <div className="spreadsheet-columns"><code>input</code><span>→</span><code>expected</code><span className="spreadsheet-optional">isHidden</span></div>
          <label className={testcaseFile ? 'spreadsheet-drop has-file' : 'spreadsheet-drop'}><input ref={fileInput} type="file" accept=".xlsx,.xls,.csv" onChange={(event) => setTestcaseFile(event.target.files?.[0] ?? null)} /><span className="spreadsheet-icon">⇧</span><strong>{testcaseFile?.name ?? localize(locale, selectedId ? 'Optional testcase replacement' : 'Choose an Excel or CSV file', selectedId ? 'Thay testcase (không bắt buộc)' : 'Chọn file Excel hoặc CSV')}</strong><small>{testcaseFile ? `${(testcaseFile.size / 1024).toFixed(1)} KB` : '.xlsx, .xls, .csv · 5 MB'}</small></label>
        </section>

        {error && <p className="admin-error" role="alert">{error}</p>}
        {selectedId && <div className="admin-status-actions">
          <span>{localize(locale, 'Publishing controls', 'Điều khiển xuất bản')} <strong>{getStatusLabel(locale, status)}</strong></span>
          {status !== 'PUBLISHED' && <button type="button" disabled={isChangingStatus || isSaving} onClick={() => void changeStatus('PUBLISHED')}>{localize(locale, 'Publish', 'Xuất bản')}</button>}
          {status === 'PUBLISHED' && <button type="button" disabled={isChangingStatus || isSaving} onClick={() => void changeStatus('DRAFT')}>{localize(locale, 'Unpublish to draft', 'Gỡ xuất bản')}</button>}
          {status !== 'ARCHIVED' && <button type="button" disabled={isChangingStatus || isSaving} onClick={() => void changeStatus('ARCHIVED')}>{localize(locale, 'Archive', 'Lưu trữ')}</button>}
          {status === 'PUBLISHED' && <button type="button" onClick={() => onOpenProblem(selectedId)}>{localize(locale, 'Open problem', 'Mở bài tập')} →</button>}
          <button type="button" disabled={isDeleting || isSaving || isChangingStatus} onClick={() => void deleteSelectedProblem()}>{isDeleting ? localize(locale, 'Deleting...', 'Đang xóa...') : localize(locale, 'Delete problem', 'Xóa bài tập')}</button>
        </div>}
        <div className="admin-submit-row">
          <span>{localize(locale, 'Saving stores your changes. Publishing separately validates the problem template and public samples.', 'Lưu để ghi nhận thay đổi. Xuất bản là thao tác riêng và sẽ kiểm tra template cùng testcase mẫu.')}</span>
          <button className="portal-primary" type="submit" disabled={isSaving}>{isSaving ? localize(locale, 'Saving...', 'Đang lưu...') : localize(locale, selectedId ? 'Save changes' : 'Create draft', selectedId ? 'Lưu thay đổi' : 'Tạo bản nháp')}</button>
        </div>
      </form>
    </section>
    <CompanyAdminPanel accessToken={accessToken} locale={locale} onCompaniesChanged={() => { void reloadCompanies() }} />
  </main>
}
