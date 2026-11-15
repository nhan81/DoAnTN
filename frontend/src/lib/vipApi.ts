import { apiRequest } from './api'

export type VipStatus = { active: boolean; expiresAt: string | null }
export type VipPaymentStatus = { txnRef: string; amount: number; status: 'PENDING' | 'PAID' | 'FAILED'; createdAt: string }

export function getVipStatus(accessToken: string): Promise<VipStatus> {
  return apiRequest<VipStatus>('/api/vip/status', {}, accessToken)
}

export function createVipPayment(accessToken: string): Promise<{ paymentId: string; paymentUrl: string; txnRef: string }> {
  return apiRequest('/api/vip/payments', { method: 'POST' }, accessToken)
}

export function getVipPaymentStatus(accessToken: string, txnRef: string): Promise<VipPaymentStatus> {
  return apiRequest<VipPaymentStatus>(`/api/vip/payments/${encodeURIComponent(txnRef)}`, {}, accessToken)
}
