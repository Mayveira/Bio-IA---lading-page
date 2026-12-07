const orderReference = 'bio-ia:order-reference';

export function rememberOrder(id: string) {
  try {
    sessionStorage.setItem(orderReference, id);
  } catch {
    // The order remains accessible with the code and e-mail if storage is unavailable.
  }
}

export function recentOrder() {
  try {
    return sessionStorage.getItem(orderReference) ?? '';
  } catch {
    return '';
  }
}
