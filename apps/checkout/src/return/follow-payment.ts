import {
  POLL_INTERVAL_MS,
  watchPayment,
  type PaymentWatch,
  type RealtimeSettings,
} from '../realtime/payment-watch';
import {
  checkoutApi,
  CheckoutUnavailableError,
  failureReason,
  type CheckoutApi,
  type CheckoutPayment,
  type PaymentStatus,
} from '../shared/api';
import {
  forwardTarget,
  outcomeOf,
  returnTargetsOf,
  type ReturnLink,
  type ReturnOutcome,
} from './return-context';

// What the return page does once it knows its Payment: reads the status from
// the API (never from the gateway's query parameters), reports what there is
// to show, and forwards the Customer to the success or cancel URL, or back to
// the host page they started from. Next.js compiles this file.

const LOG_PREFIX = '[PayBridge]';
/** How long the page keeps asking before it stops and says so. */
const POLL_FOR_MS = 5 * 60_000;
/** How long the outcome shows before the Customer is forwarded. */
const FORWARD_AFTER_MS = 2_500;

type Ended = Exclude<ReturnOutcome, 'processing'>;

export type ReturnView =
  | { readonly kind: 'loading' }
  /** `back`: the way to the host page, offered once the page has stopped asking. */
  | {
      readonly kind: 'processing';
      readonly gaveUp: boolean;
      readonly back: string | null;
    }
  | {
      readonly kind: 'finished';
      readonly status: PaymentStatus;
      readonly outcome: Ended;
      /** Where the Customer is being sent (null: nowhere). */
      readonly target: string | null;
    }
  | { readonly kind: 'unavailable' };

export interface FollowInput extends RealtimeSettings {
  readonly link: ReturnLink;
  /** The API's origin as browsers reach it. */
  readonly apiUrl: string;
  readonly show: (view: ReturnView) => void;
  /** Aborted when the page goes away: nothing more is asked, shown or forwarded. */
  readonly signal: AbortSignal;
}

export async function followPayment({
  link,
  apiUrl,
  show,
  signal,
  realtimeUrl,
  startRealtime,
}: FollowInput): Promise<void> {
  const api = checkoutApi({
    apiUrl,
    publishableKey: link.publishableKey,
    hostOrigin: link.hostOrigin,
  });
  const report = (view: ReturnView) => {
    if (!signal.aborted) show(view);
  };
  // Started once there is something to wait for.
  let watch: PaymentWatch | undefined;
  const stopWatching = () => watch?.stop();
  signal.addEventListener('abort', stopWatching);
  try {
    const [first, allowedOrigins] = await Promise.all([
      api.payment(link.paymentId),
      api.frameAncestors(),
    ]);
    let payment = first;
    let requeried = false;
    const startedAt = Date.now();
    while (!signal.aborted) {
      const outcome = outcomeOf(payment);
      if (outcome !== 'processing') {
        const target = forwardTarget({
          outcome,
          targets: returnTargetsOf(link, payment.returnContext),
          plan: payment.returnUrls,
          allowedOrigins,
          paymentId: link.paymentId,
        });
        report({ kind: 'finished', status: payment.status, outcome, target });
        if (target) forwardLater(target, signal);
        return;
      }
      if (!requeried && payment.attempt) {
        requeried = true;
        requery(apiUrl, payment.id, payment.attempt.id);
      }
      if (Date.now() - startedAt > POLL_FOR_MS) {
        report({
          kind: 'processing',
          gaveUp: true,
          back: hostPage(link, payment, allowedOrigins),
        });
        return;
      }
      report({ kind: 'processing', gaveUp: false, back: null });
      watch ??= watchPayment({
        realtimeUrl,
        startRealtime,
        payment,
        read: () => api.payment(link.paymentId),
      });
      // A long wait is cut short, so that the page gives up on time.
      await watch.due(startedAt + POLL_FOR_MS + POLL_INTERVAL_MS - Date.now());
      if (signal.aborted) return;
      payment = await nextRead(api, payment);
    }
  } catch (error) {
    if (signal.aborted) return;
    const reason = failureReason(error);
    console.warn(`${LOG_PREFIX} Could not read the Payment. Reason: ${reason}`);
    report({ kind: 'unavailable' });
  } finally {
    stopWatching();
  }
}

/** The Payment as it is now, or as it was after a transient failure. */
async function nextRead(
  api: CheckoutApi,
  last: CheckoutPayment,
): Promise<CheckoutPayment> {
  try {
    return await api.payment(last.id);
  } catch (error) {
    if (error instanceof CheckoutUnavailableError) throw error;
    return last;
  }
}

function forwardLater(target: string, signal: AbortSignal): void {
  const timer = setTimeout(
    () => window.location.replace(target),
    FORWARD_AFTER_MS,
  );
  signal.addEventListener('abort', () => clearTimeout(timer));
}

/**
 * Asks Payment Core, once, to query the gateway for the attempt (its
 * browser-return route), so a missed callback does not leave the Customer
 * waiting. The answer is not read; the status is polled as usual.
 */
function requery(apiUrl: string, paymentId: string, attemptId: string): void {
  const url = new URL(
    `/api/payments/${encodeURIComponent(paymentId)}/return`,
    apiUrl,
  );
  url.searchParams.set('attemptId', attemptId);
  void fetch(url, { mode: 'no-cors', credentials: 'omit' }).catch(
    () => undefined,
  );
}

function hostPage(
  link: ReturnLink,
  payment: CheckoutPayment,
  allowedOrigins: readonly string[],
): string | null {
  const url = returnTargetsOf(link, payment.returnContext).hostPageUrl;
  return URL.canParse(url) && allowedOrigins.includes(new URL(url).origin)
    ? url
    : null;
}
