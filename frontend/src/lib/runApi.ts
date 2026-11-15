import { apiRequest } from './api'

export type RunTestCaseResult = {
  testCaseNumber: number
  input: string
  expected: string | null
  actualOutput: string
  stderr: string
  passed: boolean | null
  status: 'FINISHED' | 'TIME_LIMIT_EXCEEDED' | 'RUNTIME_ERROR' | 'OUTPUT_LIMIT_EXCEEDED'
  runtimeMs: number
}

export type RunResult = {
  status: RunTestCaseResult['status']
  runtimeMs: number
  testResults: RunTestCaseResult[]
}

export async function runProblemCode(
  accessToken: string,
  problemId: string,
  language: string,
  code: string,
  testCases: { input: string; expected?: string }[],
): Promise<RunResult> {
  return apiRequest<RunResult>(`/api/problems/${encodeURIComponent(problemId)}/run`, {
    method: 'POST',
    body: JSON.stringify({ language, code, testCases }),
  }, accessToken)
}
