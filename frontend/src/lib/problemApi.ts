import { apiRequest } from './api'
import type { Difficulty, Problem } from '../types'

export type ProblemSummaryResponse = {
  id: string
  title: string
  difficulty: string
  image?: string | null
  tags: string[]
  topics: string[]
  acceptanceRate: number | null
  starterCode?: Record<string, string> | null
  isVip: boolean
  companyProblems: { company: { id: string; name: string; slug: string } }[]
}

export type ProblemDetailResponse = ProblemSummaryResponse & {
  description: string
  imageUrl?: string | null
  testcases: { id: string; input: string; expected: string; isHidden: boolean }[]
}

export type ProblemPage = {
  items: ProblemSummaryResponse[]
  page: number
  limit: number
  total: number
}

export type ProblemSearch = {
  q?: string
  difficulty?: Difficulty
  tag?: string
  page?: number
  limit?: number
}

export function normalizeProblem(problem: ProblemSummaryResponse | ProblemDetailResponse): Problem {
  const detail = 'description' in problem ? problem : undefined
  const difficulty = problem.difficulty.toLowerCase() as Problem['difficulty']
  return {
    id: problem.id,
    title: problem.title,
    difficulty: difficulty.charAt(0).toUpperCase() + difficulty.slice(1) as Problem['difficulty'],
    acceptance: problem.acceptanceRate,
    tags: problem.tags.length > 0 ? problem.tags : problem.topics,
    starterCode: problem.starterCode ?? {},
    description: detail?.description ?? 'Open this problem to see its full description.',
    imageUrl: detail?.imageUrl ?? null,
    examples: detail?.testcases?.filter((testcase) => !testcase.isHidden).map((testcase) => ({ input: testcase.input, output: testcase.expected })) ?? [],
    isVip: problem.isVip,
    companies: problem.companyProblems.map(({ company }) => company),
  }
}

export async function searchProblems(search: ProblemSearch = {}): Promise<{ items: Problem[]; page: number; limit: number; total: number }> {
  const params = new URLSearchParams()
  if (search.q) params.set('q', search.q)
  if (search.difficulty) params.set('difficulty', search.difficulty.toUpperCase())
  if (search.tag) params.set('tag', search.tag)
  if (search.page !== undefined) params.set('page', String(search.page))
  if (search.limit !== undefined) params.set('limit', String(search.limit))
  const query = params.size > 0 ? `?${params.toString()}` : ''
  const result = await apiRequest<ProblemPage>(`/api/problems${query}`)
  return { ...result, items: result.items.map(normalizeProblem) }
}

export async function listProblems(): Promise<Problem[]> {
  const result = await searchProblems({ limit: 100 })
  return result.items
}

export async function getProblem(id: string, accessToken?: string): Promise<Problem> {
  const result = await apiRequest<ProblemDetailResponse>(`/api/problems/${id}`, {}, accessToken)
  return normalizeProblem(result)
}
