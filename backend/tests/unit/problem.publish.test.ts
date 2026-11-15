import { beforeEach, describe, expect, it, vi } from 'vitest'

const repoMock = vi.hoisted(() => ({
    getProblemByIdWithAllTestcases: vi.fn(),
    updateProblem: vi.fn(),
}))

vi.mock('../../src/modules/problem/problem.repo.js', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../../src/modules/problem/problem.repo.js')>()),
    getProblemByIdWithAllTestcases: repoMock.getProblemByIdWithAllTestcases,
    updateProblem: repoMock.updateProblem,
}))

import { ProblemStatus } from '../../src/generated/prisma/client.js'
import { publishProblem } from '../../src/modules/problem/problem.service.js'

const validDraft = {
    title: 'Two Sum',
    description: 'Find two values whose sum matches the target.',
    starterCode: { javascript: 'function solve() {}' },
    testcases: [
        { id: 'sample-1', input: '1 2', expected: '3', isHidden: false },
        { id: 'hidden-1', input: '4 5', expected: '9', isHidden: true },
    ],
}

describe('problem.service publishProblem()', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        repoMock.getProblemByIdWithAllTestcases.mockResolvedValue(validDraft)
        repoMock.updateProblem.mockResolvedValue({
            ...validDraft,
            status: ProblemStatus.PUBLISHED,
        })
    })

    it('publishes a problem with a starter template and public sample', async () => {
        await expect(publishProblem('problem-1')).resolves.toMatchObject({
            status: ProblemStatus.PUBLISHED,
        })
        expect(repoMock.updateProblem).toHaveBeenCalledWith('problem-1', {
            status: ProblemStatus.PUBLISHED,
        })
    })

    it('keeps an invalid draft unpublished', async () => {
        repoMock.getProblemByIdWithAllTestcases.mockResolvedValue({
            ...validDraft,
            starterCode: {},
            testcases: [{ id: 'hidden-1', input: '1', expected: '1', isHidden: true }],
        })

        await expect(publishProblem('problem-1')).rejects.toThrow('starter template')
        expect(repoMock.updateProblem).not.toHaveBeenCalled()
    })

    it('returns not found for an unknown problem', async () => {
        repoMock.getProblemByIdWithAllTestcases.mockResolvedValue(null)

        await expect(publishProblem('missing')).rejects.toThrow('Problem not found')
    })
})
