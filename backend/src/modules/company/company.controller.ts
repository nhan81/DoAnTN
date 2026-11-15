import { Router } from 'express'
import type { Request, Response } from 'express'
import { Prisma } from '../../generated/prisma/client.js'
import { prisma } from '../../shared/db.js'
import { getErrorMessage } from '../../shared/utils.js'
import { requireAdmin, requireAuth } from '../auth/auth.middleware.js'
import * as problemService from '../problem/problem.service.js'

const router: Router = Router()

router.get('/admin', requireAuth, requireAdmin, async (_req: Request, res: Response) => {
    try {
        res.json(await prisma.company.findMany({ orderBy: { name: 'asc' } }))
    } catch (error) {
        res.status(500).json({ error: getErrorMessage(error) })
    }
})

router.post('/admin', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
        const input = readCompanyInput(req.body, true)
        res.status(201).json(await prisma.company.create({ data: input }))
    } catch (error) {
        respondToCompanyError(res, error)
    }
})

router.put('/admin/:id', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
        const id = readPathParam(req.params.id)
        if (!id) {
            res.status(400).json({ error: 'Company id is invalid' })
            return
        }
        const input = readCompanyInput(req.body, false)
        if (Object.keys(input).length === 0) {
            res.status(400).json({ error: 'At least one company field is required' })
            return
        }
        res.json(await prisma.company.update({ where: { id }, data: input }))
    } catch (error) {
        respondToCompanyError(res, error)
    }
})

router.delete('/admin/:id', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
        const id = readPathParam(req.params.id)
        if (!id) {
            res.status(400).json({ error: 'Company id is invalid' })
            return
        }
        await prisma.company.delete({ where: { id } })
        res.status(204).end()
    } catch (error) {
        respondToCompanyError(res, error)
    }
})

router.get('/', async (_req: Request, res: Response) => {
    try {
        res.json(await prisma.company.findMany({
            orderBy: { name: 'asc' },
            select: { id: true, name: true, slug: true, description: true, logoUrl: true },
        }))
    } catch (error) {
        res.status(500).json({ error: getErrorMessage(error) })
    }
})

router.get('/:slug/problems', async (req: Request, res: Response) => {
    try {
        const page = readPage(req.query.page, 1)
        const limit = readPage(req.query.limit, 20)
        if (page === null || limit === null || limit > 100) {
            res.status(400).json({ error: 'page must be positive and limit must be between 1 and 100' })
            return
        }
        const slug = readPathParam(req.params.slug)
        if (!slug) {
            res.status(400).json({ error: 'Company slug is invalid' })
            return
        }
        const company = await prisma.company.findUnique({ where: { slug } })
        if (!company) {
            res.status(404).json({ error: 'Company not found' })
            return
        }
        res.json({
            company: { id: company.id, name: company.name, slug: company.slug, description: company.description, logoUrl: company.logoUrl },
            ...(await problemService.getProblemPage({ companySlug: company.slug, page, limit })),
        })
    } catch (error) {
        res.status(500).json({ error: getErrorMessage(error) })
    }
})

function readCompanyInput(value: unknown, required: true): { name: string; slug: string; description?: string | null; logoUrl?: string | null }
function readCompanyInput(value: unknown, required: false): { name?: string; slug?: string; description?: string | null; logoUrl?: string | null }
function readCompanyInput(value: unknown, required: boolean) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new CompanyInputError('Company payload must be an object')
    }
    const body = value as Record<string, unknown>
    const result: { name?: string; slug?: string; description?: string | null; logoUrl?: string | null } = {}
    if (required || Object.hasOwn(body, 'name')) {
        const name = typeof body.name === 'string' ? body.name.trim() : ''
        if (!name || name.length > 100) throw new CompanyInputError('name must be between 1 and 100 characters')
        result.name = name
    }
    if (required || Object.hasOwn(body, 'slug')) {
        const slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : ''
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 100) {
            throw new CompanyInputError('slug must contain lowercase letters, numbers, and single hyphens')
        }
        result.slug = slug
    }
    for (const field of ['description', 'logoUrl'] as const) {
        if (!Object.hasOwn(body, field)) continue
        const fieldValue = body[field]
        if (fieldValue === null || fieldValue === '') {
            result[field] = null
            continue
        }
        if (typeof fieldValue !== 'string' || fieldValue.length > (field === 'logoUrl' ? 500 : 1000)) {
            throw new CompanyInputError(`${field} must be a string within the allowed length`)
        }
        result[field] = fieldValue.trim()
    }
    return result
}

function readPage(value: unknown, fallback: number): number | null {
    if (value === undefined) return fallback
    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null
    const number = Number(value)
    return Number.isSafeInteger(number) ? number : null
}

function readPathParam(value: string | string[] | undefined): string | null {
    return typeof value === 'string' && value.length > 0 ? value : null
}

function respondToCompanyError(res: Response, error: unknown): void {
    if (error instanceof CompanyInputError) {
        res.status(400).json({ error: error.message })
        return
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
        const knownError = error as Prisma.PrismaClientKnownRequestError
        if (knownError.code === 'P2002') {
            res.status(409).json({ error: 'A company with that slug already exists' })
            return
        }
        if (knownError.code === 'P2025') {
            res.status(404).json({ error: 'Company not found' })
            return
        }
    }
    res.status(500).json({ error: getErrorMessage(error) })
}

class CompanyInputError extends Error {}

export default router
