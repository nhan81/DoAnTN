import { Router } from 'express'
import type { Request, Response } from 'express'
import * as problemRequestService from './problem.request.service.js'
import * as problemService from './problem.service.js'
import { optionalAuth, requireAdmin, requireAuth } from '../auth/auth.middleware.js'
import { assertUuid, ProblemRequestError } from './problem.request.errors.js'
import { ProblemStatus } from '../../generated/prisma/client.js'
import { PROBLEM_STATUSES } from './problem.schema.js'
import { getErrorMessage } from '../../shared/utils.js'
import { enrichProblemResponseWithImageUrls } from './problem.response.service.js'
import { runProblemCode } from '../execution/run.service.js'
import {
    consumeSubmissionRateLimitToken,
    validateSubmissionRequestBody,
} from '../submission/submission.security.js'

const router: Router = Router()

router.get('/admin/access', requireAuth, requireAdmin, (_req: Request, res: Response) => {
    res.json({ allowed: true })
})

router.get('/admin/list', requireAuth, requireAdmin, async (_req: Request, res: Response) => {
    try {
        res.json(await problemService.getAllProblems())
    } catch (error) {
        res.status(500).json({ error: getErrorMessage(error) })
    }
})

router.get('/admin/:id', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
        const id = assertUuid(req.params.id, 'problemId')
        const problem = await problemService.getProblemForManagement(id)
        res.json(enrichProblemResponseWithImageUrls(problem))
    } catch (error) {
        res.status(problemRequestService.resolveProblemRequestErrorStatusCode(error)).json({ error: getErrorMessage(error) })
    }
})

router.patch('/:id/status', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
        const id = assertUuid(req.params.id, 'problemId')
        const status = typeof req.body?.status === 'string' ? req.body.status.toUpperCase() : ''
        if (!PROBLEM_STATUSES.includes(status as (typeof PROBLEM_STATUSES)[number])) {
            throw new ProblemRequestError(`status must be one of: ${PROBLEM_STATUSES.join(', ')}`)
        }

        const problem = await problemService.updateProblemStatus(id, status as ProblemStatus)
        res.json(enrichProblemResponseWithImageUrls(problem))
    } catch (error) {
        res.status(problemRequestService.resolveProblemRequestErrorStatusCode(error))
            .json({ error: getErrorMessage(error) })
    }
})

/**
 * @openapi
 * /api/problems:
 *   get:
 *     summary: Lay danh sach tat ca bai toan
 *     tags: [Problems]
 *     responses:
 *       200:
 *         description: Tra ve danh sach bai toan.
 */
router.get('/', async (req: Request, res: Response) => {
    try {
        const page = readPositiveIntegerQuery(req.query.page, 1)
        const limit = readPositiveIntegerQuery(req.query.limit, 20)
        const difficulty = readStringQuery(req.query.difficulty)?.toUpperCase()
        const search = readStringQuery(req.query.q)?.trim()
        const tag = readStringQuery(req.query.tag)?.trim()

        if (page === null || limit === null || limit > 100) {
            res.status(400).json({ error: 'page must be positive and limit must be between 1 and 100' })
            return
        }
        if (difficulty && !['EASY', 'MEDIUM', 'HARD'].includes(difficulty)) {
            res.status(400).json({ error: 'difficulty must be EASY, MEDIUM, or HARD' })
            return
        }
        if ((search?.length ?? 0) > 120 || (tag?.length ?? 0) > 80) {
            res.status(400).json({ error: 'q must be at most 120 characters and tag at most 80 characters' })
            return
        }

        res.json(await problemService.getProblemPage({
            page,
            limit,
            ...(search ? { search } : {}),
            ...(difficulty ? { difficulty } : {}),
            ...(tag ? { tag } : {}),
        }))
    } catch (err: unknown) {
        res.status(500).json({ error: getErrorMessage(err) })
    }
})

/**
 * @openapi
 * /api/problems/images/url:
 *   get:
 *     summary: Lay public URL cho anh trong MinIO
 *     tags: [Problems]
 *     parameters:
 *       - in: query
 *         name: objectKey
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Tra ve public URL de doc anh.
 */
router.get('/images/url', async (req: Request, res: Response) => {
    try {
        const objectKey = typeof req.query.objectKey === 'string' ? req.query.objectKey : ''

        const response = problemRequestService.getProblemImagePublicUrl(objectKey)
        res.json(response)
    } catch (err: unknown) {
        res.status(problemRequestService.resolveProblemRequestErrorStatusCode(err)).json({ error: getErrorMessage(err) })
    }
})

/**
 * @openapi
 * /api/problems/{id}:
 *   get:
 *     summary: Lay chi tiet bai toan
 *     tags: [Problems]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Tra ve thong tin bai toan va danh sach public testcases.
 */
router.get('/:id', optionalAuth, async (req: Request, res: Response) => {
    try {
        const id = assertUuid(req.params.id, 'problemId')
        const problem = await problemService.getProblemDetailForUser(id, req.auth?.userId)
        res.json(enrichProblemResponseWithImageUrls(problem))
    } catch (err: unknown) {
        res.status(problemRequestService.resolveProblemRequestErrorStatusCode(err)).json({
            error: getErrorMessage(err),
            ...(err instanceof ProblemRequestError ? { code: err.code } : {}),
        })
    }
})

router.post('/:id/run', requireAuth, async (req: Request, res: Response, next) => {
    try {
        if (!req.is(['application/json', 'application/*+json'])) {
            res.status(415).json({ error: 'Content-Type must be application/json', code: 'UNSUPPORTED_MEDIA_TYPE' })
            return
        }

        const problemId = assertUuid(req.params.id, 'problemId')
        const request = validateSubmissionRequestBody({
            problemId,
            language: req.body?.language,
            code: req.body?.code,
        })

        let decision: { allowed: boolean; retryAfterSeconds: number }
        try {
            const forwardedFor = req.get('x-forwarded-for')
            const clientIp = forwardedFor?.split(',')[0]?.trim() || req.ip || req.socket.remoteAddress || 'unknown'
            decision = await consumeSubmissionRateLimitToken(`${clientIp}:${req.auth!.userId}`)
        } catch (error) {
            console.error('[RunCode] Rate limiter unavailable:', error)
            res.status(503).json({ error: 'Run Code is temporarily unavailable. Please retry.', code: 'RUN_RATE_LIMITER_UNAVAILABLE' })
            return
        }

        if (!decision.allowed) {
            res.setHeader('Retry-After', String(decision.retryAfterSeconds))
            res.status(429).json({
                error: `Too many executions. Please retry in ${decision.retryAfterSeconds} seconds.`,
                code: 'RUN_RATE_LIMITED',
            })
            return
        }

        const result = await runProblemCode(
            problemId,
            request.language,
            request.code,
            req.body?.testCases,
            req.auth!.userId,
        )
        res.json(result)
    } catch (error) {
        next(error)
    }
})

/**
 * @openapi
 * /api/problems:
 *   post:
 *     summary: Tao moi bai toan
 *     tags: [Problems]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required:
 *               - title
 *               - description
 *               - difficulty
 *             properties:
 *               title:
 *                 type: string
 *               description:
 *                 type: string
 *               difficulty:
 *                 type: string
 *               tags:
 *                 type: string
 *                 description: JSON array string hoac chuoi phan tach bang dau phay.
 *               topics:
 *                 type: string
 *                 description: JSON array string hoac chuoi phan tach bang dau phay.
 *               image:
 *                 type: string
 *                 description: Object key co san trong MinIO.
 *               testcases:
 *                 type: string
 *                 description: JSON array testcase. Khong dung dong thoi voi testcasesFile.
 *               testcasesFile:
 *                 type: string
 *                 format: binary
 *                 description: File .xlsx, .xls, hoac .csv chua testcase.
 *               problemImage:
 *                 type: string
 *                 format: binary
 *               testcaseImages[0]:
 *                 type: string
 *                 format: binary
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       201:
 *         description: Tra ve thong tin bai toan da tao.
 */
router.post('/', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
        const problem = await problemRequestService.createProblemFromRequest(req, res)
        res.status(201).json(problem)
    } catch (err: unknown) {
        res.status(problemRequestService.resolveProblemRequestErrorStatusCode(err)).json({ error: getErrorMessage(err) })
    }
})

/**
 * @openapi
 * /api/problems/{id}:
 *   put:
 *     summary: Cap nhat chi tiet bai toan
 *     tags: [Problems]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               title:
 *                 type: string
 *               description:
 *                 type: string
 *               difficulty:
 *                 type: string
 *               tags:
 *                 type: string
 *                 description: JSON array string hoac chuoi phan tach bang dau phay.
 *               topics:
 *                 type: string
 *                 description: JSON array string hoac chuoi phan tach bang dau phay.
 *               image:
 *                 type: string
 *                 description: Dat "null" de xoa anh problem hien tai, hoac truyen object key co san.
 *               testcases:
 *                 type: string
 *                 description: JSON array testcase moi. Khong dung dong thoi voi testcasesFile.
 *               testcasesFile:
 *                 type: string
 *                 format: binary
 *                 description: File .xlsx, .xls, hoac .csv de thay the testcase.
 *               problemImage:
 *                 type: string
 *                 format: binary
 *               testcaseImages[0]:
 *                 type: string
 *                 format: binary
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Tra ve thong tin bai toan sau cap nhat.
 */
router.put('/:id', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
        const id = assertUuid(req.params.id, 'problemId')
        const problem = await problemRequestService.updateProblemFromRequest(id, req, res)
        res.json(problem)
    } catch (err: unknown) {
        res.status(problemRequestService.resolveProblemRequestErrorStatusCode(err)).json({ error: getErrorMessage(err) })
    }
})

/**
 * @openapi
 * /api/problems/{id}:
 *   delete:
 *     summary: Xoa bai toan
 *     tags: [Problems]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Tra ve trang thai xoa.
 */
router.delete('/:id', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
        const id = assertUuid(req.params.id, 'problemId')
        await problemRequestService.deleteProblemWithAssets(id)
        res.json({ message: 'Problem deleted successfully' })
    } catch (err: unknown) {
        res.status(problemRequestService.resolveProblemRequestErrorStatusCode(err)).json({ error: getErrorMessage(err) })
    }
})

export default router

function readStringQuery(value: unknown): string | undefined {
    return typeof value === 'string' ? value : undefined
}

function readPositiveIntegerQuery(value: unknown, fallback: number): number | null {
    if (value === undefined) return fallback
    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null
    const parsed = Number(value)
    return Number.isSafeInteger(parsed) ? parsed : null
}
