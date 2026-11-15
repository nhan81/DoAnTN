import { apiRequest } from './api'
import type { Company, Problem } from '../types'
import { normalizeProblem, type ProblemSummaryResponse } from './problemApi'

export async function listCompanies(): Promise<Company[]> {
  return apiRequest<Company[]>('/api/companies')
}

export async function listCompanyProblems(slug: string, page = 1): Promise<{ company: Company; items: Problem[]; total: number; page: number; limit: number }> {
  const result = await apiRequest<{ company: Company; items: ProblemSummaryResponse[]; total: number; page: number; limit: number }>(`/api/companies/${encodeURIComponent(slug)}/problems?page=${page}&limit=20`)
  return {
    company: result.company,
    items: result.items.map(normalizeProblem),
    total: result.total,
    page: result.page,
    limit: result.limit,
  }
}

export type ManagedCompany = Company

export async function listManagedCompanies(accessToken: string): Promise<ManagedCompany[]> {
  return apiRequest<ManagedCompany[]>('/api/companies/admin', {}, accessToken)
}

export async function saveCompany(accessToken: string, company: Partial<Company> & Pick<Company, 'name' | 'slug'>, id?: string): Promise<Company> {
  return apiRequest<Company>(id ? `/api/companies/admin/${encodeURIComponent(id)}` : '/api/companies/admin', {
    method: id ? 'PUT' : 'POST',
    body: JSON.stringify(company),
  }, accessToken)
}

export async function deleteCompany(accessToken: string, id: string): Promise<void> {
  await apiRequest<void>(`/api/companies/admin/${encodeURIComponent(id)}`, { method: 'DELETE' }, accessToken)
}
