import { apiRequest } from './api'
import type { Company } from '../types'

export type NewProblem = {
  id: string
  title: string
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'
}

export type ManagedProblemSummary = {
  id: string
  title: string
  difficulty: string
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'
  isVip: boolean
}

export type ManagedProblem = ManagedProblemSummary & {
  description: string
  tags: string[]
  topics: string[]
  starterCode: Record<string, string> | null
  testcases: { id: string; input: string; expected: string; isHidden: boolean }[]
  isVip: boolean
  companyProblems: { company: Pick<Company, 'id' | 'name' | 'slug'> }[]
}

export async function checkAdminAccess(accessToken: string): Promise<boolean> {
  const result = await apiRequest<{ allowed: boolean }>('/api/problems/admin/access', {}, accessToken)
  return result.allowed
}

export async function createProblem(accessToken: string, formData: FormData): Promise<NewProblem> {
  return apiRequest<NewProblem>('/api/problems', {
    method: 'POST',
    body: formData,
  }, accessToken)
}

export async function listManagedProblems(accessToken: string): Promise<ManagedProblemSummary[]> {
  return apiRequest<ManagedProblemSummary[]>('/api/problems/admin/list', {}, accessToken)
}

export async function getManagedProblem(accessToken: string, problemId: string): Promise<ManagedProblem> {
  return apiRequest<ManagedProblem>(`/api/problems/admin/${encodeURIComponent(problemId)}`, {}, accessToken)
}

export async function updateProblem(accessToken: string, problemId: string, formData: FormData): Promise<ManagedProblem> {
  return apiRequest<ManagedProblem>(`/api/problems/${encodeURIComponent(problemId)}`, {
    method: 'PUT',
    body: formData,
  }, accessToken)
}

export async function updateProblemStatus(
  accessToken: string,
  problemId: string,
  status: ManagedProblemSummary['status'],
): Promise<ManagedProblem> {
  return apiRequest<ManagedProblem>(`/api/problems/${encodeURIComponent(problemId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  }, accessToken)
}

export async function deleteManagedProblem(accessToken: string, problemId: string): Promise<void> {
  await apiRequest<void>(`/api/problems/${encodeURIComponent(problemId)}`, {
    method: 'DELETE',
  }, accessToken)
}