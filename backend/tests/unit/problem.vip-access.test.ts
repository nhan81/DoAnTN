import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
    getProblemById: vi.fn(),
    getAcceptanceRates: vi.fn(),
    getVipStatus: vi.fn(),
}))

vi.mock('../../src/modules/problem/problem.repo.js', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../../src/modules/problem/problem.repo.js')>()),
    getProblemById: mocks.getProblemById,
    getAcceptanceRates: mocks.getAcceptanceRates,
}))

vi.mock('../../src/modules/vip/vip.service.js', () => ({
    getVipStatus: mocks.getVipStatus,
}))

import { ProblemStatus } from '../../src/generated/prisma/client.js'
import { getProblemDetailForUser } from '../../src/modules/problem/problem.service.js'

const vipProblem = {
    id: 'problem-1',
    status: ProblemStatus.PUBLISHED,
    isVip: true,
    description: 'Premium statement',
    testcases: [],
}

describe('VIP problem detail access', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        mocks.getProblemById.mockResolvedValue(vipProblem)
        mocks.getAcceptanceRates.mockResolvedValue(new Map([['problem-1', 42]]))
        mocks.getVipStatus.mockResolvedValue({ active: false, expiresAt: null })
    })

    it('does not disclose VIP problem content to a guest', async () => {
        await expect(getProblemDetailForUser('problem-1')).rejects.toMatchObject({
            statusCode: 403,
            code: 'VIP_REQUIRED',
        })
        expect(mocks.getVipStatus).not.toHaveBeenCalled()
    })

    it('does not disclose VIP problem content when membership has expired', async () => {
        await expect(getProblemDetailForUser('problem-1', 'user-1')).rejects.toMatchObject({
            statusCode: 403,
            code: 'VIP_REQUIRED',
        })
    })

    it('returns the problem to a user with active VIP membership', async () => {
        mocks.getVipStatus.mockResolvedValue({ active: true, expiresAt: '2026-12-01T00:00:00.000Z' })
        await expect(getProblemDetailForUser('problem-1', 'user-1')).resolves.toMatchObject({
            description: 'Premium statement',
            acceptanceRate: 42,
        })
    })
})
