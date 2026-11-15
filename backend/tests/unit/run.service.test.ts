import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../src/modules/problem/problem.repo.js', () => ({
    getProblemById: vi.fn(),
}))

vi.mock('../../src/modules/execution/executor.js', () => ({
    executeCode: vi.fn(),
}))

vi.mock('../../src/modules/vip/vip.service.js', () => ({
    getVipStatus: vi.fn().mockResolvedValue({ active: false, expiresAt: null }),
}))

import * as problemRepo from '../../src/modules/problem/problem.repo.js'
import * as executor from '../../src/modules/execution/executor.js'
import { getVipStatus } from '../../src/modules/vip/vip.service.js'
import { runProblemCode } from '../../src/modules/execution/run.service.js'
import { ProblemStatus } from '../../src/generated/prisma/client.js'

const getProblemById = vi.mocked(problemRepo.getProblemById)
const executeCode = vi.mocked(executor.executeCode)

describe('runProblemCode()', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        getProblemById.mockResolvedValue({
            status: ProblemStatus.PUBLISHED,
            isVip: false,
            testcases: [{ id: 'public-1', input: '1', expected: 'ok', isHidden: false }],
        } as never)
        executeCode.mockImplementation(async (language, _code, testCases) => ({
            language: language as 'javascript' | 'python' | 'cpp',
            testResults: testCases.map((testCase, index) => ({
                testCaseId: testCase.id,
                passed: testCase.expected === 'ok',
                stdout: 'ok',
                stderr: '',
                expected: testCase.expected,
                exitCode: 0,
                timedOut: false,
                securityViolation: null,
                runtimeMs: index + 1,
            })),
            passedCount: testCases.filter((testCase) => testCase.expected === 'ok').length,
            totalCount: testCases.length,
            allPassed: testCases.every((testCase) => testCase.expected === 'ok'),
            totalRuntimeMs: testCases.length,
        }))
    })

    it('runs only public samples when no custom cases are supplied', async () => {
        const result = await runProblemCode('problem-id', 'javascript', 'console.log("ok")')

        expect(executeCode).toHaveBeenCalledWith('javascript', 'console.log("ok")', [
            { id: 'run-1', input: '1', expected: 'ok', isHidden: false },
        ])
        expect(result.testResults[0]?.expected).toBe('ok')
        expect(result.testResults[0]?.passed).toBe(true)
    })

    it('does not claim a pass when a custom testcase has no expected output', async () => {
        const result = await runProblemCode('problem-id', 'python', 'print("ok")', [{ input: 'custom' }])

        expect(result.testResults[0]?.expected).toBeNull()
        expect(result.testResults[0]?.passed).toBeNull()
        expect(result.testResults[0]?.actualOutput).toBe('ok')
    })

    it('rejects invalid custom testcase sets', async () => {
        await expect(runProblemCode('problem-id', 'cpp', 'int main() {}', [])).rejects.toMatchObject({
            statusCode: 400,
            code: 'INVALID_RUN_TESTCASES',
        })
        expect(executeCode).not.toHaveBeenCalled()
    })

    it('rejects unknown problems', async () => {
        getProblemById.mockResolvedValue(null)

        await expect(runProblemCode('problem-id', 'javascript', 'console.log(1)')).rejects.toMatchObject({
            statusCode: 404,
            code: 'PROBLEM_NOT_FOUND',
        })
    })

    it('blocks running VIP problems without membership and allows active members', async () => {
        getProblemById.mockResolvedValue({
            status: ProblemStatus.PUBLISHED,
            isVip: true,
            testcases: [{ id: 'public-1', input: '1', expected: 'ok', isHidden: false }],
        } as never)
        await expect(runProblemCode('problem-id', 'javascript', 'console.log("ok")', undefined, 'user-1'))
            .rejects.toMatchObject({ statusCode: 403, code: 'VIP_REQUIRED' })
        expect(executeCode).not.toHaveBeenCalled()

        vi.mocked(getVipStatus).mockResolvedValue({ active: true, expiresAt: null })
        await expect(runProblemCode('problem-id', 'javascript', 'console.log("ok")', undefined, 'user-1'))
            .resolves.toMatchObject({ status: 'FINISHED' })
    })
})
