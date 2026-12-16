export const SUBMISSIONS_UPDATED_EVENT = 'submission-store:submissions-updated';
export const PENDING_PRODUCT_UPDATED_EVENT = 'submission-store:pending-product-updated';

function dispatchStoreEvent(eventName: string, userId: string) {
  if (typeof window === 'undefined') return;

  window.dispatchEvent(new CustomEvent(eventName, {
    detail: { userId },
  }));
}

export function notifySubmissionsUpdated(userId: string) {
  dispatchStoreEvent(SUBMISSIONS_UPDATED_EVENT, userId);
}

export function notifyPendingProductUpdated(userId: string) {
  dispatchStoreEvent(PENDING_PRODUCT_UPDATED_EVENT, userId);
}