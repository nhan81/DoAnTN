import { Router } from 'express'
import type { Request, Response } from 'express'
import { processVnpayIpn } from './vip.service.js'

const router: Router = Router()

router.get('/vnpay/ipn', async (req: Request, res: Response) => {
    const params: Record<string, string> = {}
    for (const [key, value] of Object.entries(req.query)) {
        if (typeof value === 'string') params[key] = value
    }

    try {
        res.json(await processVnpayIpn(params))
    } catch (error) {
        console.error('[VNPAY] IPN processing failed:', error)
        res.status(500).json({ RspCode: '99', Message: 'Internal error' })
    }
})

export default router
