import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createHmac } from 'node:crypto'

const mocks = vi.hoisted(() => {
    const tx = {
        vipPayment: { updateMany: vi.fn() },
        $queryRaw: vi.fn(),
        vipMembership: { findUnique: vi.fn(), upsert: vi.fn() },
    }
    return {
        tx,
        prisma: {
            vipPayment: { create: vi.fn(), findUnique: vi.fn() },
            $transaction: vi.fn(),
        },
    }
})

vi.mock('../../src/shared/db.js', () => ({ prisma: mocks.prisma }))

import {
    createVipPayment,
    processVnpayIpn,
    signVnpayParams,
} from '../../src/modules/vip/vip.service.js'
import { VipPaymentStatus } from '../../src/generated/prisma/client.js'

const originalEnv = {
    tmnCode: process.env.VNPAY_TMN_CODE,
    hashSecret: process.env.VNPAY_HASH_SECRET,
    returnUrl: process.env.VNPAY_RETURN_URL,
    paymentUrl: process.env.VNPAY_PAYMENT_URL,
}

function makeIpnParams(overrides: Record<string, string> = {}): Record<string, string> {
    const params: Record<string, string> = {
        vnp_TmnCode: 'test-merchant',
        vnp_TxnRef: 'txn-1',
        vnp_Amount: '3000000',
        vnp_ResponseCode: '00',
        vnp_TransactionStatus: '00',
        vnp_TransactionNo: 'gateway-1',
        ...overrides,
    }
    params.vnp_SecureHash = signVnpayParams(params, 'test-secret')
    return params
}

describe('VIP VNPAY service', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        process.env.VNPAY_TMN_CODE = 'test-merchant'
        process.env.VNPAY_HASH_SECRET = 'test-secret'
        process.env.VNPAY_RETURN_URL = 'http://localhost:5173/'
        delete process.env.VNPAY_PAYMENT_URL
        mocks.prisma.$transaction.mockImplementation((callback: (tx: typeof mocks.tx) => Promise<unknown>) => callback(mocks.tx))
        mocks.tx.vipPayment.updateMany.mockResolvedValue({ count: 1 })
        mocks.tx.vipMembership.findUnique.mockResolvedValue(null)
        mocks.tx.vipMembership.upsert.mockResolvedValue({})
    })

    afterEach(() => {
        restoreEnv('VNPAY_TMN_CODE', originalEnv.tmnCode)
        restoreEnv('VNPAY_HASH_SECRET', originalEnv.hashSecret)
        restoreEnv('VNPAY_RETURN_URL', originalEnv.returnUrl)
        restoreEnv('VNPAY_PAYMENT_URL', originalEnv.paymentUrl)
    })

    it('signs parameters in stable order and omits the signature fields', () => {
        const first = { vnp_TmnCode: 'merchant', vnp_Amount: '3000000' }
        expect(signVnpayParams(first, 'secret')).toBe(signVnpayParams({
            vnp_SecureHashType: 'HMAC-SHA512',
            vnp_Amount: '3000000',
            vnp_TmnCode: 'merchant',
            vnp_SecureHash: 'ignored',
        }, 'secret'))
    })

    it('uses VNPAY URL encoding when signing values containing spaces and reserved characters', () => {
        const params = {
            vnp_TxnRef: 'txn-1',
            vnp_OrderInfo: 'VIP membership',
            vnp_ReturnUrl: 'https://example.test/return?source=app',
        }
        const canonical = 'vnp_OrderInfo=VIP+membership&vnp_ReturnUrl=https%3A%2F%2Fexample.test%2Freturn%3Fsource%3Dapp&vnp_TxnRef=txn-1'
        const expected = createHmac('sha512', 'test-secret').update(canonical, 'utf8').digest('hex')
        expect(signVnpayParams(params, 'test-secret')).toBe(expected)
    })

    it('creates a VNPAY checkout URL using the configured monthly VND price', async () => {
        mocks.prisma.vipPayment.create.mockResolvedValue({ id: 'payment-1' })
        const result = await createVipPayment('user-1', '127.0.0.1')
        const url = new URL(result.paymentUrl)
        expect(url.searchParams.get('vnp_Amount')).toBe('3000000')
        expect(url.searchParams.get('vnp_TxnRef')).toBe(result.txnRef)
        expect(url.searchParams.get('vnp_SecureHash')).toBeTruthy()
        expect(mocks.prisma.vipPayment.create).toHaveBeenCalledWith({
            data: { userId: 'user-1', txnRef: result.txnRef, amount: 30_000 },
        })
    })

    it('does not create an order when required gateway configuration is missing', async () => {
        delete process.env.VNPAY_HASH_SECRET
        await expect(createVipPayment('user-1', '127.0.0.1')).rejects.toMatchObject({
            statusCode: 503,
            code: 'VNPAY_NOT_CONFIGURED',
        })
        expect(mocks.prisma.vipPayment.create).not.toHaveBeenCalled()
    })

    it('rejects invalid signatures before loading or changing an order', async () => {
        const result = await processVnpayIpn({ ...makeIpnParams(), vnp_SecureHash: 'invalid' })
        expect(result.RspCode).toBe('97')
        expect(mocks.prisma.vipPayment.findUnique).not.toHaveBeenCalled()
    })

    it('rejects a correctly signed callback with an amount different from the order', async () => {
        mocks.prisma.vipPayment.findUnique.mockResolvedValue({
            id: 'payment-1',
            userId: 'user-1',
            txnRef: 'txn-1',
            amount: 30_000,
            status: VipPaymentStatus.PENDING,
        })
        const result = await processVnpayIpn(makeIpnParams({ vnp_Amount: '3000001' }))
        expect(result.RspCode).toBe('04')
        expect(mocks.prisma.$transaction).not.toHaveBeenCalled()
    })

    it('activates membership only once for a successful, correctly signed callback', async () => {
        mocks.prisma.vipPayment.findUnique.mockResolvedValue({
            id: 'payment-1',
            userId: 'user-1',
            txnRef: 'txn-1',
            amount: 30_000,
            status: VipPaymentStatus.PENDING,
        })
        const result = await processVnpayIpn(makeIpnParams())
        expect(result.RspCode).toBe('00')
        expect(mocks.tx.vipPayment.updateMany).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: 'payment-1', status: VipPaymentStatus.PENDING },
            data: expect.objectContaining({ status: VipPaymentStatus.PAID }),
        }))
        expect(mocks.tx.vipMembership.upsert).toHaveBeenCalledWith(expect.objectContaining({
            where: { userId: 'user-1' },
            create: expect.objectContaining({ userId: 'user-1', expiresAt: expect.any(Date) }),
        }))
    })

    it('acknowledges a duplicate successful callback without extending membership twice', async () => {
        mocks.prisma.vipPayment.findUnique.mockResolvedValue({
            id: 'payment-1',
            userId: 'user-1',
            txnRef: 'txn-1',
            amount: 30_000,
            status: VipPaymentStatus.PAID,
        })
        const result = await processVnpayIpn(makeIpnParams())
        expect(result.RspCode).toBe('00')
        expect(mocks.prisma.$transaction).not.toHaveBeenCalled()
    })

    it('marks a gateway-declined payment failed without granting VIP', async () => {
        mocks.prisma.vipPayment.findUnique.mockResolvedValue({
            id: 'payment-1',
            userId: 'user-1',
            txnRef: 'txn-1',
            amount: 30_000,
            status: VipPaymentStatus.PENDING,
        })
        await processVnpayIpn(makeIpnParams({ vnp_ResponseCode: '24', vnp_TransactionStatus: '02' }))
        expect(mocks.tx.vipPayment.updateMany).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({ status: VipPaymentStatus.FAILED }),
        }))
        expect(mocks.tx.vipMembership.upsert).not.toHaveBeenCalled()
    })
})

function restoreEnv(name: string, value: string | undefined): void {
    if (value === undefined) delete process.env[name]
    else process.env[name] = value
}
