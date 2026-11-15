import { Prisma, ProblemStatus } from '../../generated/prisma/client.js'
import { ProblemRequestError } from './problem.request.errors.js'
import * as problemRepo from './problem.repo.js'
import { getVipStatus } from '../vip/vip.service.js'
import type { CreateProblemInput, UpdateProblemInput } from './problem.schema.js'

export async function getProblemDetail(id: string) {
    const problem = await problemRepo.getProblemById(id)
    if (!problem || problem.status !== ProblemStatus.PUBLISHED) {
        throw new Error('Problem not found')
    }
    return addAcceptanceRate(problem)
}

export async function getProblemDetailForUser(id: string, userId?: string) {
    const problem = await getProblemDetail(id)
    if (problem.isVip && (!userId || !(await hasActiveVip(userId)))) {
        throw new ProblemRequestError('Active VIP membership is required to view this problem', 403, 'VIP_REQUIRED')
    }
    return problem
}

export async function getProblemForManagement(id: string) {
    const problem = await problemRepo.getProblemByIdWithAllTestcases(id)
    if (!problem) {
        throw new Error('Problem not found')
    }
    return problem
}

export async function publishProblem(id: string) {
    const problem = await problemRepo.getProblemByIdWithAllTestcases(id)
    if (!problem) {
        throw new Error('Problem not found')
    }

    validatePublishableProblem(problem)
    return updateProblem(id, { status: ProblemStatus.PUBLISHED })
}

export async function updateProblemStatus(id: string, status: ProblemStatus) {
    if (status === ProblemStatus.PUBLISHED) {
        return publishProblem(id)
    }
    return updateProblem(id, { status })
}

export async function getAllProblems() {
    const problems = await problemRepo.getAllProblems()
    const acceptanceRates = await problemRepo.getAcceptanceRates(problems.map((problem) => problem.id))
    return problems.map((problem) => ({
        ...problem,
        acceptanceRate: acceptanceRates.get(problem.id) ?? null,
    }))
}

export async function getProblemPage(query: problemRepo.ProblemPageQuery) {
    return problemRepo.getProblemPage(query)
}

export async function createProblem(data: CreateProblemInput) {
    await validateCompanyIds(data.companyIds)
    return problemRepo.createProblem(data)
}

export async function updateProblem(id: string, data: UpdateProblemInput) {
    await validateCompanyIds(data.companyIds)
    try {
        return await problemRepo.updateProblem(id, data)
    } catch (error) {
        throw mapProblemWriteError(error)
    }
}

async function validateCompanyIds(companyIds?: string[]): Promise<void> {
    if (!companyIds) return
    const uniqueIds = [...new Set(companyIds)]
    if (uniqueIds.length !== companyIds.length) {
        throw new ProblemRequestError('companyIds cannot contain duplicates')
    }
    if ((await problemRepo.getCompaniesByIds(uniqueIds)).length !== uniqueIds.length) {
        throw new ProblemRequestError('One or more selected companies do not exist')
    }
}

async function hasActiveVip(userId: string): Promise<boolean> {
    const status = await getVipStatus(userId)
    return status.active
}

export async function deleteProblem(id: string) {
    try {
        return await problemRepo.deleteProblem(id)
    } catch (error) {
        throw mapProblemWriteError(error)
    }
}

function validatePublishableProblem(problem: {
    title: string
    description: string
    starterCode: unknown
    testcases: { isHidden: boolean; input: string; expected: string }[]
}): void {
    if (!problem.title.trim() || !problem.description.trim()) {
        throw new ProblemRequestError('A title and description are required before publishing')
    }

    const starterCode = problem.starterCode
    const hasSupportedStarterCode = starterCode !== null &&
        typeof starterCode === 'object' &&
        ['javascript', 'python', 'cpp'].some((language) => {
            const code = (starterCode as Record<string, unknown>)[language]
            return typeof code === 'string' && code.trim().length > 0
        })
    if (!hasSupportedStarterCode) {
        throw new ProblemRequestError('At least one supported language starter template is required before publishing')
    }
    if (problem.testcases.length === 0) {
        throw new ProblemRequestError('At least one testcase is required before publishing')
    }
    if (!problem.testcases.some((testcase) => !testcase.isHidden && testcase.input.length > 0 && testcase.expected.length > 0)) {
        throw new ProblemRequestError('At least one valid public sample testcase is required before publishing')
    }
}

function mapProblemWriteError(error: unknown): Error {
    if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        (error as Prisma.PrismaClientKnownRequestError).code === 'P2025'
    ) {
        return new Error('Problem not found')
    }

    return error instanceof Error ? error : new Error('Unexpected problem write error')
}

async function addAcceptanceRate<T extends { id: string }>(problem: T) {
    const acceptanceRates = await problemRepo.getAcceptanceRates([problem.id])
    return { ...problem, acceptanceRate: acceptanceRates.get(problem.id) ?? null }
}
