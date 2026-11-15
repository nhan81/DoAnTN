export type ProblemImage = string

export const PROBLEM_DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'] as const
export type ProblemDifficulty = (typeof PROBLEM_DIFFICULTIES)[number]

export const PROBLEM_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const
export type ProblemStatus = (typeof PROBLEM_STATUSES)[number]

export type ProblemTestCaseInput = {
    input: string
    expected: string
    isHidden: boolean
    image?: ProblemImage | null
}

export type ProblemStarterCode = Record<string, string>

export type CreateProblemInput = {
    title: string
    description: string
    difficulty: ProblemDifficulty
    status?: ProblemStatus
    isVip?: boolean
    companyIds?: string[]
    image?: ProblemImage | null
    tags?: string[]
    topics?: string[]
    starterCode?: ProblemStarterCode | null
    testcases: ProblemTestCaseInput[]
}

export type UpdateProblemInput = {
    title?: string
    description?: string
    difficulty?: ProblemDifficulty
    status?: ProblemStatus
    isVip?: boolean
    companyIds?: string[]
    image?: ProblemImage | null
    tags?: string[]
    topics?: string[]
    starterCode?: ProblemStarterCode | null
    testcases?: ProblemTestCaseInput[]
}
