import * as problemRepo from '../problem/problem.repo.js'
import { executeCode, type TestCase } from './executor.js'
import { ProblemStatus } from '../../generated/prisma/client.js'
import { SubmissionSecurityError, validateSubmissionRequestBody } from '../submission/submission.security.js'
import { getVipStatus } from '../vip/vip.service.js'

export interface RunTestCaseInput {
    input: string
    expected?: string
}

export interface RunCodeResult {
    status: 'FINISHED' | 'TIME_LIMIT_EXCEEDED' | 'RUNTIME_ERROR' | 'OUTPUT_LIMIT_EXCEEDED'
    runtimeMs: number
    testResults: {
        testCaseNumber: number
        input: string
        expected: string | null
        actualOutput: string
        stderr: string
        passed: boolean | null
        status: 'FINISHED' | 'TIME_LIMIT_EXCEEDED' | 'RUNTIME_ERROR' | 'OUTPUT_LIMIT_EXCEEDED'
        runtimeMs: number
    }[]
}

const MAX_RUN_TEST_CASES = 10
const MAX_TEST_CASE_FIELD_LENGTH = 16_000

export async function runProblemCode(
    problemId: string,
    language: string,
    code: string,
    requestedTestCases?: unknown,
    userId?: string,
): Promise<RunCodeResult> {
    const validated = validateSubmissionRequestBody({ problemId, language, code })
    const problem = await problemRepo.getProblemById(validated.problemId)
    if (!problem || problem.status !== ProblemStatus.PUBLISHED) {
        throw new SubmissionSecurityError('Problem not found', 404, 'PROBLEM_NOT_FOUND')
    }
    if (problem.isVip && (!userId || !(await getVipStatus(userId)).active)) {
        throw new SubmissionSecurityError('Active VIP membership is required to run this problem', 403, 'VIP_REQUIRED')
    }

    const testCases = requestedTestCases === undefined
        ? problem.testcases.map(({ input, expected }) => ({ input, expected }))
        : readRunTestCases(requestedTestCases)

    if (testCases.length === 0) {
        throw new SubmissionSecurityError('At least one public or custom testcase is required', 400, 'RUN_TESTCASES_REQUIRED')
    }

    const executionCases: TestCase[] = testCases.map((testCase, index) => ({
        id: `run-${index + 1}`,
        input: testCase.input,
        expected: testCase.expected ?? '',
        isHidden: false,
    }))
    const execution = await executeCode(validated.language, validated.code, executionCases)
    const testResults = execution.testResults.map((result, index) => {
        const expected = testCases[index]?.expected
        const status = getTestCaseStatus(result)
        return {
            testCaseNumber: index + 1,
            input: testCases[index]!.input,
            expected: expected ?? null,
            actualOutput: result.stdout,
            stderr: result.stderr.slice(0, MAX_TEST_CASE_FIELD_LENGTH),
            passed: expected === undefined || status !== 'FINISHED' ? null : result.passed,
            status,
            runtimeMs: result.runtimeMs,
        }
    })

    return {
        status: getOverallStatus(testResults.map((result) => result.status)),
        runtimeMs: execution.totalRuntimeMs,
        testResults,
    }
}

function readRunTestCases(value: unknown): RunTestCaseInput[] {
    if (!Array.isArray(value) || value.length === 0 || value.length > MAX_RUN_TEST_CASES) {
        throw new SubmissionSecurityError(
            `testCases must contain between 1 and ${MAX_RUN_TEST_CASES} cases`,
            400,
            'INVALID_RUN_TESTCASES',
        )
    }

    return value.map((raw, index) => {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
            throw new SubmissionSecurityError(`testCases[${index}] must be an object`, 400, 'INVALID_RUN_TESTCASES')
        }

        const testCase = raw as Record<string, unknown>
        if (typeof testCase.input !== 'string' || testCase.input.length > MAX_TEST_CASE_FIELD_LENGTH) {
            throw new SubmissionSecurityError(
                `testCases[${index}].input must be a string no longer than ${MAX_TEST_CASE_FIELD_LENGTH} characters`,
                400,
                'INVALID_RUN_TESTCASES',
            )
        }

        if (testCase.expected !== undefined &&
            (typeof testCase.expected !== 'string' || testCase.expected.length > MAX_TEST_CASE_FIELD_LENGTH)) {
            throw new SubmissionSecurityError(
                `testCases[${index}].expected must be a string no longer than ${MAX_TEST_CASE_FIELD_LENGTH} characters`,
                400,
                'INVALID_RUN_TESTCASES',
            )
        }

        return {
            input: testCase.input,
            ...(typeof testCase.expected === 'string' ? { expected: testCase.expected } : {}),
        }
    })
}

function getTestCaseStatus(result: {
    timedOut: boolean
    securityViolation: string | null
    exitCode: number
}): RunCodeResult['status'] {
    if (result.timedOut) return 'TIME_LIMIT_EXCEEDED'
    if (result.securityViolation?.includes('Output limit exceeded')) return 'OUTPUT_LIMIT_EXCEEDED'
    if (result.exitCode !== 0 || result.securityViolation) return 'RUNTIME_ERROR'
    return 'FINISHED'
}

function getOverallStatus(statuses: RunCodeResult['status'][]): RunCodeResult['status'] {
    if (statuses.includes('OUTPUT_LIMIT_EXCEEDED')) return 'OUTPUT_LIMIT_EXCEEDED'
    if (statuses.includes('TIME_LIMIT_EXCEEDED')) return 'TIME_LIMIT_EXCEEDED'
    if (statuses.includes('RUNTIME_ERROR')) return 'RUNTIME_ERROR'
    return 'FINISHED'
}
