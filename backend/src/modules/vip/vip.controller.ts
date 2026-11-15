import { Router } from 'express'
import type { Request, Response } from 'express'
import { requireAuth } from '../auth/auth.middleware.js'
import { getErrorMessage } from '../../shared/utils.js'
import {
    createVipPayment,
    getVipPaymentStatus,
    getVipStatus,
    processVnpayIpn,
    VipPaymentError,
} from './vip.service.js'

const router: Router = Router()

router.get('/status', requireAuth, async (req: Request, res: Response) => {
    try {
        res.json(await getVipStatus(req.auth!.userId))
    } catch (error) {
        res.status(500).json({ error: getErrorMessage(error) })
    }
})

router.post('/payments', requireAuth, async (req: Request, res: Response) => {
    try {
        const ipAddress = req.ip || req.socket.remoteAddress || '127.0.0.1'
        res.status(201).json(await createVipPayment(req.auth!.userId, ipAddress))
    } catch (error) {
        const statusCode = error instanceof VipPaymentError ? error.statusCode : 500
        res.status(statusCode).json({ error: getErrorMessage(error), ...(error instanceof VipPaymentError ? { code: error.code } : {}) })
    }
})

router.get('/payments/:txnRef', requireAuth, async (req: Request, res: Response) => {
    try {
        const txnRef = typeof req.params.txnRef === 'string' ? req.params.txnRef : ''
        if (!txnRef) {
            res.status(400).json({ error: 'Transaction reference is invalid' })
            return
        }
        res.json(await getVipPaymentStatus(req.auth!.userId, txnRef))
    } catch (error) {
        const statusCode = error instanceof VipPaymentError ? error.statusCode : 500
        res.status(statusCode).json({ error: getErrorMessage(error), ...(error instanceof VipPaymentError ? { code: error.code } : {}) })
    }
})

export default router

