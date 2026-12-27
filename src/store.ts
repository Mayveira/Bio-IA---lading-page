import { bookProduct, isProduct, products } from './commerce-catalog';
import { rememberOrder } from './order-reference';

interface Offer {
  amount: number | null;
  displayPrice: string | null;
  termsVersion?: string;
  privacyVersion?: string;
  pix: boolean;
  card: boolean;
  interest: boolean;
  sandbox: boolean;
  gift?: boolean;
}

interface OrderResult {
  id: string;
  status: string;
  value?: string;
  key?: string;
  code?: string;
  qr?: string;
  redirect?: string;
  sandbox?: boolean;
}

async function api<T>(path: string, data?: unknown): Promise<T> {
  const response = await fetch(
    path,
    data === undefined
      ? undefined
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        },
  );
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Serviço indisponível.');
  return result as T;
}

function read<T extends HTMLElement>(id: string) {
  return document.getElementById(id) as T;
}

function report(element: HTMLElement, error: unknown) {
  element.textContent =
    error instanceof Error && !(error instanceof SyntaxError) && !(error instanceof TypeError)
      ? error.message
      : 'Serviço indisponível. Tente novamente em alguns instantes.';
}

function updateOfferLinks(text: string, target = '/livro#oferta') {
  for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-offer-cta]')) {
    const label = link.querySelector('[data-offer-label]');
    if (label) label.textContent = text;
    link.href = target;
  }
}

async function init() {
  const orderForm = read<HTMLFormElement>('order-form');
  const interestForm = read<HTMLFormElement>('interest-form');
  const orderMessage = read('order-message');
  const interestMessage = read('interest-message');
  const pixDetails = read('pix-details');
  const copyKey = read<HTMLButtonElement>('copy-pix');
  const copyCode = read<HTMLButtonElement>('copy-code');
  const selected = new URLSearchParams(location.search).get('produto');
  const product = orderForm && isProduct(selected) ? selected : bookProduct;
  const productPage = product !== bookProduct;
  const target = productPage ? '/livro?produto=' + encodeURIComponent(product) + '#oferta' : '/livro#oferta';
  const beneficiary = orderForm?.querySelector<HTMLSelectElement>('select[name=beneficiary]');
  if (beneficiary) {
    beneficiary.disabled = productPage;
    read('beneficiary-option').hidden = productPage;
  }
  if (productPage) {
    read('offer-title').textContent = products[product].name;
    read('offer-kind').textContent = 'Oferta BIO-IA™';
    read('offer-label').textContent = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
      .format(products[product].amount / 100);
  }
  let offer: Offer;
  try {
    offer = await api<Offer>(productPage ? '/api/offer?produto=' + encodeURIComponent(product) : '/api/offer');
  } catch {
    return;
  }

  if (offer.pix || offer.card) {
    updateOfferLinks(productPage ? 'Comprar ' + products[product].name : 'Comprar o livro', target);
    const journeyPrice = document.querySelector<HTMLElement>('[data-journey-price]');
    if (journeyPrice && offer.displayPrice) {
      journeyPrice.textContent = offer.sandbox
        ? `${offer.displayPrice} (valor de teste)`
        : offer.displayPrice;
      journeyPrice.hidden = false;
    }
  } else if (offer.interest) {
    updateOfferLinks('Receber novidades', '/livro#novidades');
  }
  if (!orderForm || !interestForm) return;
  const buttons = Array.from(orderForm.querySelectorAll<HTMLButtonElement>('button[name=method]'));

  if (offer.pix || offer.card) {
    orderForm.hidden = false;
    read('prelaunch-actions').hidden = true;
    read('offer-label').textContent = offer.sandbox
      ? `Homologação · ${offer.displayPrice} (valor de teste)`
      : offer.displayPrice;
    buttons.forEach((button) => {
      button.disabled = button.value === 'pix' ? !offer.pix : !offer.card;
    });
  }

  if (offer.gift && !productPage && (offer.pix || offer.card)) {
    const giftOption = read('gift-option');
    const giftFields = read<HTMLFieldSetElement>('gift-fields');
    const asGift = orderForm.querySelector<HTMLInputElement>('input[name=asGift]');
    if (giftOption && giftFields && asGift) {
      giftOption.hidden = false;
      asGift.checked = new URLSearchParams(location.search).get('modo') === 'presente';
      const toggleGift = () => {
        giftFields.hidden = !asGift.checked;
        giftFields.disabled = !asGift.checked;
      };
      toggleGift();
      asGift.addEventListener('change', toggleGift);
    }
  }

  let attempt: { signature: string; id: string } | undefined;
  let submitting = false;
  orderForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = event.submitter as HTMLButtonElement | null;
    const method = button?.value;
    if (submitting || !button || (method !== 'pix' && method !== 'card') || !offer[method]) return;
    const fields = new FormData(orderForm);
    const data = {
      name: fields.get('name'),
      email: fields.get('email'),
      method,
      terms: fields.has('terms'),
      termsVersion: offer.termsVersion,
      privacyVersion: offer.privacyVersion,
      amount: offer.amount,
      ...(productPage ? { product } : { beneficiary: fields.get('beneficiary') }),
      ...(offer.gift && fields.has('asGift') ? { gift: {
        recipient: fields.get('giftRecipient'), email: fields.get('giftEmail'), message: fields.get('giftMessage'),
      } } : {}),
      source: new URLSearchParams(location.search).get('origem') === 'discover' ? 'discover' : undefined,
    };
    const signature = JSON.stringify(data);
    if (attempt?.signature !== signature) attempt = { signature, id: crypto.randomUUID() };
    submitting = true;
    pixDetails.hidden = true;
    buttons.forEach((item) => {
      item.disabled = true;
    });
    orderMessage.textContent = 'Criando pedido…';
    try {
      const result = await api<OrderResult>('/api/orders', { ...data, id: attempt.id });
      rememberOrder(result.id);
      if (result.redirect) {
        window.location.assign(result.redirect);
        return;
      }
      read('pix-id').textContent = result.id;
      read('pix-value').textContent = result.value ?? '';
      read('pix-key').textContent = result.key ?? 'Indisponível em homologação';
      copyKey.hidden = !result.key;
      copyCode.hidden = !result.code;
      read('pix-instructions').hidden = !!result.sandbox;
      const qr = read<HTMLImageElement>('pix-qr');
      qr.hidden = !result.qr;
      if (result.qr) qr.src = result.qr;
      for (const [control, value] of [
        [copyKey, result.key],
        [copyCode, result.code],
      ] as const) {
        control.onclick = async () => {
          if (!value) return;
          try {
            await navigator.clipboard.writeText(value);
            orderMessage.textContent = 'Copiado.';
          } catch {
            orderMessage.textContent = 'Selecione a chave para copiá-la manualmente.';
          }
        };
      }
      pixDetails.hidden = false;
      orderMessage.textContent = result.sandbox
        ? 'Pix de teste pendente. Nenhum pagamento deve ser efetuado.'
        : 'Pedido criado. Pagamento pendente.';
    } catch (error) {
      report(orderMessage, error);
    } finally {
      submitting = false;
      buttons.forEach((item) => {
        item.disabled = item.value === 'pix' ? !offer.pix : !offer.card;
      });
    }
  });

  if (offer.interest) {
    interestForm.hidden = false;
    interestMessage.textContent = '';
  }
  interestForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const fields = new FormData(interestForm);
    const button = interestForm.querySelector('button')!;
    button.disabled = true;
    interestMessage.textContent = 'Enviando cadastro…';
    try {
      await api('/api/interest', {
        email: fields.get('email'),
        consent: fields.has('consent'),
        privacyVersion: offer.privacyVersion,
      });
      interestMessage.textContent = 'Cadastro concluído. Você poderá sair da lista a qualquer momento.';
      interestForm.reset();
    } catch (error) {
      report(interestMessage, error);
    } finally {
      button.disabled = false;
    }
  });
}

void init();
