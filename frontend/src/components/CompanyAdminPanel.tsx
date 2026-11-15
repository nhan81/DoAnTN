import { useEffect, useState, type FormEvent } from 'react'
import { deleteCompany, listManagedCompanies, saveCompany, type ManagedCompany } from '../lib/companiesApi'
import { localize, type Locale } from '../lib/i18n'

type Props = {
  accessToken: string
  locale: Locale
  onCompaniesChanged: () => void
}

export function CompanyAdminPanel({ accessToken, locale, onCompaniesChanged }: Props) {
  const [companies, setCompanies] = useState<ManagedCompany[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [description, setDescription] = useState('')
  const [logoUrl, setLogoUrl] = useState('')
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    let isMounted = true
    void listManagedCompanies(accessToken).then((result) => {
      if (isMounted) setCompanies(result)
    }).catch((loadError: unknown) => {
      if (isMounted) setError(loadError instanceof Error ? loadError.message : 'Could not load companies.')
    })
    return () => { isMounted = false }
  }, [accessToken])

  function resetForm() {
    setSelectedId('')
    setName('')
    setSlug('')
    setDescription('')
    setLogoUrl('')
    setError('')
  }

  function selectCompany(company: ManagedCompany) {
    setSelectedId(company.id)
    setName(company.name)
    setSlug(company.slug)
    setDescription(company.description ?? '')
    setLogoUrl(company.logoUrl ?? '')
    setError('')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setIsSaving(true)
    try {
      const saved = await saveCompany(accessToken, {
        name: name.trim(),
        slug: slug.trim().toLowerCase(),
        description: description.trim() || null,
        logoUrl: logoUrl.trim() || null,
      }, selectedId || undefined)
      setCompanies((current) => selectedId
        ? current.map((company) => company.id === saved.id ? saved : company).sort((a, b) => a.name.localeCompare(b.name))
        : [...current, saved].sort((a, b) => a.name.localeCompare(b.name)))
      selectCompany(saved)
      onCompaniesChanged()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : localize(locale, 'Could not save company.', 'Không thể lưu công ty.'))
    } finally {
      setIsSaving(false)
    }
  }

  async function handleDelete() {
    if (!selectedId) return
    const confirmed = window.confirm(localize(locale, 'Delete this company and remove its interview associations?', 'Xóa công ty và các liên kết bài phỏng vấn?'))
    if (!confirmed) return
    setError('')
    try {
      await deleteCompany(accessToken, selectedId)
      setCompanies((current) => current.filter((company) => company.id !== selectedId))
      resetForm()
      onCompaniesChanged()
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : localize(locale, 'Could not delete company.', 'Không thể xóa công ty.'))
    }
  }

  return <section className="company-admin-panel">
    <div className="admin-section-heading"><span>05</span><div><h2>{localize(locale, 'Interview companies', 'Công ty phỏng vấn')}</h2><p>{localize(locale, 'Create, edit, or remove companies used to group interview problems.', 'Tạo, sửa hoặc xóa công ty dùng để nhóm bài phỏng vấn.')}</p></div></div>
    <div className="company-admin-grid">
      <aside className="company-admin-list">
        <button type="button" className="portal-primary" onClick={resetForm}>+ {localize(locale, 'New company', 'Thêm công ty')}</button>
        {companies.map((company) => <button key={company.id} type="button" className={company.id === selectedId ? 'admin-problem-option active' : 'admin-problem-option'} onClick={() => selectCompany(company)}><strong>{company.name}</strong><span>/{company.slug}</span></button>)}
      </aside>
      <form className="company-admin-form" onSubmit={(event) => void handleSubmit(event)}>
        <label className="admin-field">{localize(locale, 'Company name', 'Tên công ty')}<input value={name} onChange={(event) => setName(event.target.value)} maxLength={100} required /></label>
        <label className="admin-field">{localize(locale, 'URL slug', 'Đường dẫn slug')}<input value={slug} onChange={(event) => setSlug(event.target.value)} maxLength={100} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" required placeholder="example-corp" /></label>
        <label className="admin-field">{localize(locale, 'Description', 'Mô tả')}<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={1000} rows={3} /></label>
        <label className="admin-field">{localize(locale, 'Logo URL', 'Đường dẫn logo')}<input value={logoUrl} onChange={(event) => setLogoUrl(event.target.value)} maxLength={500} type="url" /></label>
        {error && <p className="admin-error" role="alert">{error}</p>}
        <div className="company-admin-actions"><button className="portal-primary" type="submit" disabled={isSaving}>{isSaving ? localize(locale, 'Saving...', 'Đang lưu...') : selectedId ? localize(locale, 'Save company', 'Lưu công ty') : localize(locale, 'Create company', 'Tạo công ty')}</button>{selectedId && <button className="template-button" type="button" onClick={() => void handleDelete()}>{localize(locale, 'Delete', 'Xóa')}</button>}</div>
      </form>
    </div>
  </section>
}
