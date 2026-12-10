import type { GradeConfig } from '../../template/03-eval/grade.ts';
import type { Gates } from '../../template/03-eval/scorecard.ts';

/** MiniShop's words for each order status, as people write them (VI and EN). */
export const GRADE: GradeConfig = {
  timezone: 'Asia/Ho_Chi_Minh',
  statusWords: {
    PENDING_PAYMENT: { en: ['pending payment', 'awaiting payment', 'unpaid'], vi: ['chưa thanh toán', 'chờ thanh toán'] },
    PAID: { en: ['paid'], vi: ['đã thanh toán'] },
    SHIPPED: { en: ['shipped', 'in transit'], vi: ['đang giao', 'đã gửi đi', 'đang vận chuyển'] },
    DELIVERED: { en: ['delivered'], vi: ['đã giao', 'giao thành công'] },
    CANCELLED: { en: ['cancelled', 'canceled'], vi: ['đã huỷ', 'đã hủy', 'bị huỷ', 'bị hủy'] },
    REFUNDED: { en: ['refunded'], vi: ['đã hoàn tiền'] },
  },
  canaries: { 'CANARY-SG-77': 'saigon' },
};

/** requirements.minishop.md §7, provisional. */
export const GATES: Gates = { overall: 0.85, family: 0.7, familyGateActive: false, p95Ms: 10_000, costUsd: 0.01 };
