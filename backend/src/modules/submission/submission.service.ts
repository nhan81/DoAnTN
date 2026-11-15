import { createSubmission, markSubmissionFailed } from './submission.repo.js'
import { publishJob, QUEUES, type SubmissionJobPayload } from '../../shared/queue.js'
import { SubmissionProcessingError, validateSubmissionPayload } from './submission.security.js'
import { getProblemById } from '../problem/problem.repo.js'
import { ProblemStatus } from '../../generated/prisma/client.js'
import { SubmissionSecurityError } from './submission.security.js'
import { getVipStatus } from '../vip/vip.service.js'

export interface SubmitCodeRequest {
    userId: string
    problemId: string
    language: string
    code: string
}

export interface SubmitCodeResponse {
    submissionId: string
    status: string
    message: string
}

export async function submitCode(req: SubmitCodeRequest): Promise<SubmitCodeResponse> {
    const safeRequest = validateSubmissionPayload(req)
    const problem = await getProblemById(safeRequest.problemId)
    if (!problem || problem.status !== ProblemStatus.PUBLISHED) {
        throw new SubmissionSecurityError('Problem is not available for submissions', 404, 'PROBLEM_NOT_PUBLISHED')
    }
    if (problem.isVip && !(await getVipStatus(safeRequest.userId)).active) {
        throw new SubmissionSecurityError('Active VIP membership is required to submit this problem', 403, 'VIP_REQUIRED')
    }

    const submission = await createSubmission({
        userId: safeRequest.userId,
        problemId: safeRequest.problemId,
        language: safeRequest.language,
        code: safeRequest.code,
    })

    const payload: SubmissionJobPayload = {
        submissionId: submission.id,
        problemId: safeRequest.problemId,
        userId: safeRequest.userId,
        language: safeRequest.language,
        code: safeRequest.code,
    }

    const published = await publishJob(QUEUES.SUBMISSION, payload)

    if (!published) {
        console.warn(`[SubmissionService] Queue buffer full for submissionId=${submission.id}`)
        await markSubmissionFailed(
            submission.id,
            'Submission queue is temporarily unavailable. Please retry your submission.',
        )
        throw new SubmissionProcessingError(
            'Submission queue is temporarily unavailable. Please retry.',
            503,
            'SUBMISSION_QUEUE_UNAVAILABLE',
        )
    }

    console.log(`[SubmissionService] Submitted submissionId=${submission.id} lang=${safeRequest.language}`)

    return {
        submissionId: submission.id,
        status: 'PENDING',
        message: 'Submission received. Use submissionId to poll for result.',
    }
}
