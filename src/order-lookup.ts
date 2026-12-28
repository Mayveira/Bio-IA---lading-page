import { recentOrder } from './order-reference';

const returnMessages = {
  sucesso: 'Você voltou do checkout. Consulte abaixo se o Asaas já confirmou o pagamento.',
  cancelado: 'Você voltou da tela de cancelamento. Confira se houve cobrança antes de fazer outro pedido.',
  expirado: 'Você voltou da tela de expiração. Confira se houve cobrança antes de fazer outro pedido.',
};
const paymentMessages = {
  pending: 'Aguardando confirmação.',
  paid: 'Confirmado.',
  canceled: 'Cancelado ou expirado.',
  refunded: 'Pagamento estornado.',
  disputed: 'Pagamento em análise.',
};
const deliveryMessages = {
  waiting: 'O link será enviado após a confirmação do pagamento.',
  queued: 'O link está na fila de envio.',
  sent: 'O envio foi processado. Confira sua caixa de entrada e a pasta de spam.',
  failed: 'Não foi possível enviar o link. Consulte o suporte.',
  revoked: 'O acesso deste pedido foi revogado.',
};
const returnType = new URLSearchParams(location.search).get('retorno');
const returnMessage = document.querySelector<HTMLElement>('#checkout-message')!;
if (returnType === 'sucesso' || returnType === 'cancelado' || returnType === 'expirado') {
  returnMessage.textContent = returnMessages[returnType];
  returnMessage.hidden = false;
}

const form = document.querySelector<HTMLFormElement>('#order-lookup')!;
const orderId = form.querySelector<HTMLInputElement>('[name=id]')!;
const button = form.querySelector('button')!;
const progress = document.querySelector<HTMLElement>('#lookup-progress')!;
const result = document.querySelector<HTMLElement>('#lookup-result')!;
const payment = document.querySelector<HTMLElement>('#lookup-payment')!;
const delivery = document.querySelector<HTMLElement>('#lookup-delivery')!;
orderId.value = recentOrder();

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (button.disabled) return;
  button.disabled = true;
  result.hidden = true;
  progress.textContent = 'Consultando pedido…';
  const fields = new FormData(form);
  try {
    const response = await fetch('/api/orders/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: String(fields.get('id') ?? '').trim(),
        email: String(fields.get('email') ?? '').trim(),
      }),
    });
    const data = (await response.json()) as {
      error?: string;
      method: 'pix' | 'card';
      payment_status: keyof typeof paymentMessages;
      delivery_status: keyof typeof deliveryMessages;
    };
    if (!response.ok) {
      progress.textContent = data.error ?? 'Não foi possível consultar o pedido.';
      return;
    }
    payment.textContent =
      data.payment_status === 'pending' && data.method === 'pix'
        ? 'Aguardando conferência bancária.'
        : paymentMessages[data.payment_status];
    delivery.textContent = deliveryMessages[data.delivery_status];
    progress.textContent = '';
    result.hidden = false;
  } catch {
    progress.textContent = 'Serviço indisponível. Tente novamente em alguns instantes.';
  } finally {
    button.disabled = false;
  }
});

form.hidden = false;
