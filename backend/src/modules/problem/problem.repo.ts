import { prisma } from '../../shared/db.js'
import type { Prisma } from '../../generated/prisma/client.js'
import { SubmissionStatus } from '../../generated/prisma/client.js'
import { ProblemStatus } from '../../generated/prisma/client.js'
import type { CreateProblemInput, UpdateProblemInput } from './problem.schema.js'

export async function getProblemById(id: string) {
    return prisma.problem.findUnique({
        where: { id },
        include: {
            testcases: {
                where: { isHidden: false } // Chỉ lấy public testcases cho client
            },
            companyProblems: { include: { company: { select: { id: true, name: true, slug: true } } } },
        }
    })
}

export async function getAllProblems() {
    return prisma.problem.findMany({
        select: {
            id: true,
            title: true,
            difficulty: true,
            status: true,
            image: true,
            tags: true,
            topics: true,
            starterCode: true,
            isVip: true,
            companyProblems: { include: { company: { select: { id: true, name: true, slug: true } } } },
        }
    })
}

export interface ProblemPageQuery {
    search?: string
    difficulty?: string
    tag?: string
    page: number
    limit: number
    companySlug?: string
}

export async function getProblemPage(query: ProblemPageQuery) {
    const where: Prisma.ProblemWhereInput = {}
    where.status = ProblemStatus.PUBLISHED
    if (query.search) {
        where.title = { contains: query.search, mode: 'insensitive' }
    }
    if (query.difficulty) {
        where.difficulty = query.difficulty
    }
    if (query.tag) {
        where.tags = { has: query.tag }
    }
    if (query.companySlug) {
        where.companyProblems = { some: { company: { slug: query.companySlug } } }
    }

    const [items, total] = await Promise.all([
        prisma.problem.findMany({
            where,
            skip: (query.page - 1) * query.limit,
            take: query.limit,
            orderBy: { title: 'asc' },
            select: {
                id: true,
                title: true,
                difficulty: true,
                tags: true,
                topics: true,
                isVip: true,
                companyProblems: { include: { company: { select: { id: true, name: true, slug: true } } } },
            },
        }),
        prisma.problem.count({ where }),
    ])
    const acceptanceRates = await getAcceptanceRates(items.map((problem) => problem.id))

    return {
        items: items.map((problem) => ({
            ...problem,
            acceptanceRate: acceptanceRates.get(problem.id) ?? null,
        })),
        page: query.page,
        limit: query.limit,
        total,
    }
}

export async function getProblemByIdWithAllTestcases(id: string) {
    return prisma.problem.findUnique({
        where: { id },
        include: {
            testcases: true,
            companyProblems: { include: { company: { select: { id: true, name: true, slug: true } } } },
        }
    })
}

export async function getCompaniesByIds(ids: string[]) {
    if (ids.length === 0) return []
    return prisma.company.findMany({ where: { id: { in: ids } }, select: { id: true } })
}


export async function createProblem(data: CreateProblemInput) {
    const createData: Prisma.ProblemCreateInput = {
        title: data.title,
        description: data.description,
        difficulty: data.difficulty,
        ...(data.status ? { status: data.status } : {}),
        isVip: data.isVip ?? false,
        testcases: {
            create: data.testcases
        },
        ...(data.companyIds ? {
            companyProblems: {
                create: data.companyIds.map((companyId) => ({ company: { connect: { id: companyId } } })),
            },
        } : {}),
    }

    if (data.image !== undefined) {
        createData.image = data.image
    }

    if (data.tags !== undefined) {
        createData.tags = data.tags
    }

    if (data.topics !== undefined) {
        createData.topics = data.topics
    }

    if (data.starterCode !== undefined) {
        createData.starterCode = data.starterCode as Prisma.InputJsonValue
    }

    return prisma.problem.create({
        data: createData,
        include: { testcases: true }
    })
}

export async function updateProblem(id: string, data: UpdateProblemInput) {
    return prisma.$transaction(async (tx) => {
        let updateData: Prisma.ProblemUpdateInput = {}

        if (data.title !== undefined) {
            updateData.title = data.title
        }

        if (data.description !== undefined) {
            updateData.description = data.description
        }

        if (data.difficulty !== undefined) {
            updateData.difficulty = data.difficulty
        }

        if (data.status !== undefined) {
            updateData.status = data.status
        }
        if (data.isVip !== undefined) {
            updateData.isVip = data.isVip
        }
        if (data.image !== undefined) {
            updateData.image = data.image
        }

        if (data.tags !== undefined) {
            updateData.tags = data.tags
        }

        if (data.topics !== undefined) {
            updateData.topics = data.topics
        }

        if (data.starterCode !== undefined) {
            updateData.starterCode = data.starterCode as Prisma.InputJsonValue
        }

        if (data.companyIds !== undefined) {
            updateData.companyProblems = {
                deleteMany: {},
                create: data.companyIds.map((companyId) => ({ company: { connect: { id: companyId } } })),
            }
        }

        // If testcases are provided, delete dependent logs before replacing them.
        if (data.testcases) {
            await tx.executionLog.deleteMany({
                where: { testcase: { problemId: id } }
            })
            await tx.testCase.deleteMany({
                where: { problemId: id }
            })
            updateData.testcases = {
                create: data.testcases
            }
        }

        return tx.problem.update({
            where: { id },
            data: updateData,
            include: { testcases: true }
        })
    })
}

export async function deleteProblem(id: string) {
    return prisma.$transaction(async (tx) => {
        await tx.executionLog.deleteMany({
            where: { testcase: { problemId: id } }
        })
        await tx.testCase.deleteMany({
            where: { problemId: id }
        })
        await tx.submission.deleteMany({
            where: { problemId: id }
        })
        await tx.communitySolution.deleteMany({
            where: { problemId: id }
        })
        return tx.problem.delete({
            where: { id }
        })
    })
}

export async function getAcceptanceRates(problemIds: string[]): Promise<Map<string, number>> {
    if (problemIds.length === 0) {
        return new Map()
    }

    const grouped = await prisma.submission.groupBy({
        by: ['problemId', 'status'],
        where: {
            problemId: { in: problemIds },
            status: {
                notIn: [
                    SubmissionStatus.PENDING,
                    SubmissionStatus.RUNNING,
                    SubmissionStatus.SYSTEM_ERROR,
                ],
            },
        },
        _count: { _all: true },
    })
    const totals = new Map<string, { accepted: number; total: number }>()

    for (const row of grouped) {
        const current = totals.get(row.problemId) ?? { accepted: 0, total: 0 }
        current.total += row._count._all
        if (row.status === SubmissionStatus.ACCEPTED) current.accepted += row._count._all
        totals.set(row.problemId, current)
    }

    return new Map([...totals].map(([problemId, stats]) => [
        problemId,
        stats.total === 0 ? 0 : Number(((stats.accepted / stats.total) * 100).toFixed(1)),
    ]))
}
