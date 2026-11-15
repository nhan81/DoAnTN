import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { VipPaymentStatus } from '../../generated/prisma/client.js'
import { prisma } from '../../shared/db.js'

export const VIP_MONTHLY_PRICE_VND = 30_000
const VNPAY_PAYMENT_URL_DEFAULT = 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html'

export class VipPaymentError extends Error {
    readonly statusCode: number
    readonly code: string

    constructor(message: string, statusCode = 400, code = 'VIP_PAYMENT_ERROR') {
        super(message)
        this.name = 'VipPaymentError'
        this.statusCode = statusCode
        this.code = code
    }
}

type VnpayParams = Record<string, string>

export async function getVipStatus(userId: string) {
    const membership = await prisma.vipMembership.findUnique({ where: { userId } })
    return {
        active: Boolean(membership && membership.expiresAt > new Date()),
        expiresAt: membership?.expiresAt.toISOString() ?? null,
    }
}

export async function createVipPayment(userId: string, ipAddress: string) {
    const config = getVnpayConfig()
    const now = new Date()
    const txnRef = `${Date.now()}${randomUUID().replaceAll('-', '')}`
    const payment = await prisma.vipPayment.create({
        data: { userId, txnRef, amount: VIP_MONTHLY_PRICE_VND },
    })

    const params: VnpayParams = {
        vnp_Version: '2.1.0',
        vnp_Command: 'pay',
        vnp_TmnCode: config.tmnCode,
        vnp_Amount: String(VIP_MONTHLY_PRICE_VND * 100),
        vnp_CurrCode: 'VND',
        vnp_TxnRef: txnRef,
        vnp_OrderInfo: 'VIP_MEMBERSHIP',
        vnp_OrderType: 'other',
        vnp_Locale: 'vn',
        vnp_ReturnUrl: config.returnUrl,
        vnp_IpAddr: normalizeIpAddress(ipAddress),
        vnp_CreateDate: formatVnpayDate(now),
        vnp_ExpireDate: formatVnpayDate(new Date(now.getTime() + 15 * 60_000)),
    }
    const secureHash = signVnpayParams(params, config.hashSecret)
    const paymentUrl = new URL(config.paymentUrl)
    for (const [key, value] of Object.entries(params)) paymentUrl.searchParams.set(key, value)
    paymentUrl.searchParams.set('vnp_SecureHash', secureHash)

    return { paymentId: payment.id, paymentUrl: paymentUrl.toString(), txnRef }
}

export async function getVipPaymentStatus(userId: string, txnRef: string) {
    const payment = await prisma.vipPayment.findFirst({
        where: { userId, txnRef },
        select: { txnRef: true, amount: true, status: true, createdAt: true },
    })
    if (!payment) throw new VipPaymentError('Payment not found', 404, 'PAYMENT_NOT_FOUND')
    return payment
}

export function processVnpayIpn(params: VnpayParams): Promise<{ RspCode: string; Message: string }> {
    const secret = process.env.VNPAY_HASH_SECRET
    const tmnCode = process.env.VNPAY_TMN_CODE
    if (!secret || !tmnCode) return Promise.resolve({ RspCode: '99', Message: 'Configuration error' })

    const suppliedHash = params.vnp_SecureHash
    if (!suppliedHash || !safeHashEquals(signVnpayParams(params, secret), suppliedHash)) {
        return Promise.resolve({ RspCode: '97', Message: 'Invalid signature' })
    }
    if (params.vnp_TmnCode !== tmnCode) return Promise.resolve({ RspCode: '97', Message: 'Invalid merchant' })
    if (!params.vnp_TxnRef) return Promise.resolve({ RspCode: '01', Message: 'Order not found' })

    return completePayment(params)
}

export function signVnpayParams(params: VnpayParams, secret: string): string {
    const canonical = Object.entries(params)
        .filter(([key]) => key.startsWith('vnp_') && key !== 'vnp_SecureHash' && key !== 'vnp_SecureHashType')
        .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
        .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value).replace(/%20/g, '+')}`)
        .join('&')
    return createHmac('sha512', secret).update(canonical, 'utf8').digest('hex')
}

function getVnpayConfig() {
    const tmnCode = process.env.VNPAY_TMN_CODE
    const hashSecret = process.env.VNPAY_HASH_SECRET
    const returnUrl = process.env.VNPAY_RETURN_URL
    const paymentUrl = process.env.VNPAY_PAYMENT_URL || VNPAY_PAYMENT_URL_DEFAULT
    if (!tmnCode || !hashSecret || !returnUrl) {
        throw new VipPaymentError('VNPAY is not configured. Set its server-side environment variables.', 503, 'VNPAY_NOT_CONFIGURED')
    }

    try {
        const parsedReturnUrl = new URL(returnUrl)
        const parsedPaymentUrl = new URL(paymentUrl)
        if (!['http:', 'https:'].includes(parsedReturnUrl.protocol) || !['http:', 'https:'].includes(parsedPaymentUrl.protocol)) {
            throw new Error('Unsupported URL protocol')
        }
    } catch {
        throw new VipPaymentError('VNPAY return or payment URL is invalid.', 503, 'VNPAY_INVALID_CONFIGURATION')
    }

    return { tmnCode, hashSecret, returnUrl, paymentUrl }
}

function normalizeIpAddress(value: string): string {
    const address = value.trim().replace(/^::ffff:/i, '')
    return address && address.length <= 45 ? address : '127.0.0.1'
}

function formatVnpayDate(date: Date): string {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(date)
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
    return `${values.year}${values.month}${values.day}${values.hour}${values.minute}${values.second}`
}

function safeHashEquals(expected: string, supplied: string): boolean {
    const expectedBuffer = Buffer.from(expected.toLowerCase(), 'utf8')
    const suppliedBuffer = Buffer.from(supplied.toLowerCase(), 'utf8')
    return expectedBuffer.length === suppliedBuffer.length && timingSafeEqual(expectedBuffer, suppliedBuffer)
}

async function completePayment(params: VnpayParams): Promise<{ RspCode: string; Message: string }> {
    const payment = await prisma.vipPayment.findUnique({ where: { txnRef: params.vnp_TxnRef } })
    if (!payment) return { RspCode: '01', Message: 'Order not found' }
    if (params.vnp_TmnCode !== process.env.VNPAY_TMN_CODE) return { RspCode: '97', Message: 'Invalid merchant' }
    if (Number(params.vnp_Amount) !== payment.amount * 100) return { RspCode: '04', Message: 'Invalid amount' }
    if (payment.status === VipPaymentStatus.PAID) return { RspCode: '00', Message: 'Confirm Success' }
    if (payment.status === VipPaymentStatus.FAILED) return { RspCode: '00', Message: 'Confirm Success' }

    const succeeded = params.vnp_ResponseCode === '00' && params.vnp_TransactionStatus === '00'
    await prisma.$transaction(async (tx) => {
        const update = await tx.vipPayment.updateMany({
            where: { id: payment.id, status: VipPaymentStatus.PENDING },
            data: {
                status: succeeded ? VipPaymentStatus.PAID : VipPaymentStatus.FAILED,
                responseCode: params.vnp_ResponseCode ?? 'UNKNOWN',
                vnpTransactionNo: params.vnp_TransactionNo ?? null,
            },
        })
        if (update.count === 0 || !succeeded) return

        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${payment.userId} FOR UPDATE`
        const now = new Date()
        const membership = await tx.vipMembership.findUnique({ where: { userId: payment.userId } })
        const startsAt = membership && membership.expiresAt > now ? membership.expiresAt : now
        const expiresAt = addCalendarMonth(startsAt)
        await tx.vipMembership.upsert({
            where: { userId: payment.userId },
            create: { userId: payment.userId, expiresAt },
            update: { expiresAt },
        })
    })

    return { RspCode: '00', Message: 'Confirm Success' }
}

function addCalendarMonth(date: Date): Date {
    const result = new Date(date)
    const day = result.getUTCDate()
    result.setUTCDate(1)
    result.setUTCMonth(result.getUTCMonth() + 1)
    const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate()
    result.setUTCDate(Math.min(day, lastDay))
    return result
}
