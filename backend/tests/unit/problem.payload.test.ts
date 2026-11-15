import { describe, expect, it } from 'vitest'
import type { Request } from 'express'
import {
    buildCreateProblemInput,
    buildUpdateProblemInput,
} from '../../src/modules/problem/problem.payload.service.js'

function requestWithBody(body: Record<string, unknown>): Request {
    return { body, files: undefined } as unknown as Request
}

const createPayload = {
    title: 'Two Sum',
    description: 'Find two values whose sum matches the target.',
    difficulty: 'easy',
    testcases: [{ input: '1 2', expected: '3', isHidden: false }],
}

describe('problem payload status validation', () => {
    it('defaults new problems to drafts and normalizes a provided status', () => {
        expect(buildCreateProblemInput(requestWithBody(createPayload)).status).toBe('DRAFT')
        expect(buildCreateProblemInput(requestWithBody({
            ...createPayload,
            status: 'published',
        })).status).toBe('PUBLISHED')
    })

    describe('VIP and company problem fields', () => {
        it('defaults VIP access off and parses VIP flag and company associations', () => {
            expect(buildCreateProblemInput(requestWithBody(createPayload)).isVip).toBe(false)
            expect(buildCreateProblemInput(requestWithBody({
                ...createPayload,
                isVip: 'true',
                companyIds: '["company-1","company-2"]',
            }))).toMatchObject({
                isVip: true,
                companyIds: ['company-1', 'company-2'],
            })
        })

        it('allows admins to explicitly remove VIP access and all company associations', () => {
            expect(buildUpdateProblemInput(requestWithBody({
                isVip: 'false',
                companyIds: '[]',
            }))).toEqual({ isVip: false, companyIds: [] })
        })

        it('rejects invalid VIP flags', () => {
            expect(() => buildUpdateProblemInput(requestWithBody({ isVip: 'maybe' }))).toThrow('isVip must be a boolean')
        })
    })

    it('rejects invalid create and empty update statuses', () => {
        expect(() => buildCreateProblemInput(requestWithBody({
            ...createPayload,
            status: 'INVALID',
        }))).toThrow('status must be one of')
        expect(() => buildUpdateProblemInput(requestWithBody({ status: '' }))).toThrow('status is required')
    })
})
