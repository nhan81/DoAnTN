import { beforeEach, describe, expect, it, vi } from 'vitest'

const prismaMock = vi.hoisted(() => ({
    problem: {
        findMany: vi.fn(),
        count: vi.fn(),
    },
    submission: {
        groupBy: vi.fn(),
    },
}))

vi.mock('../../src/shared/db.js', () => ({
    prisma: prismaMock,
}))

import { getProblemPage } from '../../src/modules/problem/problem.repo.js'
import { SubmissionStatus } from '../../src/generated/prisma/client.js'

describe('problem.repo getProblemPage()', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        prismaMock.problem.findMany.mockResolvedValue([
            {
                id: 'problem-1',
                title: 'Two Sum',
                difficulty: 'EASY',
                image: null,
                tags: ['Array'],
                topics: [],
                starterCode: null,
            },
        ])
        prismaMock.problem.count.mockResolvedValue(21)
        prismaMock.submission.groupBy.mockResolvedValue([
            { problemId: 'problem-1', status: SubmissionStatus.ACCEPTED, _count: { _all: 2 } },
            { problemId: 'problem-1', status: SubmissionStatus.WRONG_ANSWER, _count: { _all: 3 } },
        ])
    })

    it('applies server filters and page bounds, returning totals and acceptance rates', async () => {
        const result = await getProblemPage({
            search: 'sum',
            difficulty: 'EASY',
            tag: 'Array',
            page: 2,
            limit: 20,
        })

        expect(prismaMock.problem.findMany).toHaveBeenCalledWith(expect.objectContaining({
            where: {
                status: 'PUBLISHED',
                title: { contains: 'sum', mode: 'insensitive' },
                difficulty: 'EASY',
                tags: { has: 'Array' },
            },
            skip: 20,
            take: 20,
            orderBy: { title: 'asc' },
        }))
        expect(result).toMatchObject({
            page: 2,
            limit: 20,
            total: 21,
            items: [{ id: 'problem-1', acceptanceRate: 40 }],
        })
    })

    it('does not count pending or running submissions in acceptance rates', async () => {
        await getProblemPage({ page: 1, limit: 20 })

        expect(prismaMock.submission.groupBy).toHaveBeenCalledWith(expect.objectContaining({
            where: {
                problemId: { in: ['problem-1'] },
                status: {
                    notIn: [
                        SubmissionStatus.PENDING,
                        SubmissionStatus.RUNNING,
                        SubmissionStatus.SYSTEM_ERROR,
                    ],
                },
            },
        }))
    })

    it('returns no acceptance rate when a problem has no eligible submissions', async () => {
        prismaMock.submission.groupBy.mockResolvedValue([])

        const result = await getProblemPage({ page: 1, limit: 20 })

        expect(result.items[0]?.acceptanceRate).toBeNull()
    })
})
