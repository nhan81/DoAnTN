import { beforeEach, describe, expect, it, vi } from 'vitest'

const prismaMock = vi.hoisted(() => ({
    submission: { updateMany: vi.fn() },
    $transaction: vi.fn(),
}))

vi.mock('../../src/shared/db.js', () => ({
    prisma: prismaMock,
}))

import { SubmissionStatus } from '../../src/generated/prisma/client.js'
import {
    markSubmissionFailed,
    markSubmissionRunning,
    saveSubmissionResult,
} from '../../src/modules/submission/submission.repo.js'
import type { JudgeResult } from '../../src/modules/execution/judge.js'

describe('submission status transitions', () => {
    const tx = {
        submission: { updateMany: vi.fn() },
        executionLog: { createMany: vi.fn() },
    }

    beforeEach(() => {
        vi.clearAllMocks()
        prismaMock.$transaction.mockImplementation(async (callback) => callback(tx))
    })

    it('claims only a PENDING submission for execution', async () => {
        prismaMock.submission.updateMany.mockResolvedValue({ count: 1 })

        await expect(markSubmissionRunning('submission-1')).resolves.toBe(true)
        expect(prismaMock.submission.updateMany).toHaveBeenCalledWith({
            where: { id: 'submission-1', status: SubmissionStatus.PENDING },
            data: { status: SubmissionStatus.RUNNING },
        })
    })

    it('does not replace the result of a submission that is no longer RUNNING', async () => {
        tx.submission.updateMany.mockResolvedValue({ count: 0 })

        await expect(saveSubmissionResult('submission-1', makeJudgeResult())).resolves.toBe(false)
        expect(tx.executionLog.createMany).not.toHaveBeenCalled()
    })

    it('persists results and logs only after a conditional final transition', async () => {
        tx.submission.updateMany.mockResolvedValue({ count: 1 })
        const judgeResult = makeJudgeResult({
            detail: [{
                testCaseId: 'case-1',
                passed: true,
                isHidden: false,
                stdout: 'ok',
                stderr: '',
                expected: 'ok',
                runtimeMs: 4,
                timedOut: false,
            }],
        })

        await expect(saveSubmissionResult('submission-1', judgeResult)).resolves.toBe(true)
        expect(tx.submission.updateMany).toHaveBeenCalledWith({
            where: { id: 'submission-1', status: SubmissionStatus.RUNNING },
            data: {
                status: SubmissionStatus.ACCEPTED,
                score: 100,
                result: judgeResult.detail,
            },
        })
        expect(tx.executionLog.createMany).toHaveBeenCalledWith({
            data: [{
                submissionId: 'submission-1',
                testcaseId: 'case-1',
                status: 'PASSED',
                runtime: 4,
                memory: null,
            }],
        })
    })

    it('marks failures only while a submission is pending or running', async () => {
        prismaMock.submission.updateMany.mockResolvedValue({ count: 0 })

        await expect(markSubmissionFailed('submission-1', 'safe error')).resolves.toBe(false)
        expect(prismaMock.submission.updateMany).toHaveBeenCalledWith({
            where: {
                id: 'submission-1',
                status: { in: [SubmissionStatus.PENDING, SubmissionStatus.RUNNING] },
            },
            data: {
                status: SubmissionStatus.SYSTEM_ERROR,
                result: { error: 'safe error' },
            },
        })
    })
})

function makeJudgeResult(overrides: Partial<JudgeResult> = {}): JudgeResult {
    return {
        status: SubmissionStatus.ACCEPTED,
        score: 100,
        passedCount: 0,
        totalCount: 0,
        totalRuntimeMs: 0,
        detail: [],
        ...overrides,
    }
}
