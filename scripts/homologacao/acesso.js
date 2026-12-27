const form = document.getElementById('login');
const links = document.getElementById('links');
const status = document.getElementById('status');
const submit = form.querySelector('button');
const logout = document.getElementById('logout');
const retry = document.getElementById('retry');

async function request(action, data) {
  const response = await fetch('/api/account/' + action, data ? {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  } : {});
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Acesso indisponível. Tente novamente.');
  return result;
}

async function refresh() {
  retry.hidden = true;
  try {
    const { account } = await request('session');
    form.hidden = Boolean(account);
    links.hidden = !account;
    return Boolean(account);
  } catch (error) {
    retry.hidden = false;
    throw error;
  }
}

async function checkSession() {
  status.textContent = 'Verificando sessão…';
  try {
    status.textContent = await refresh() ? 'Sessão ativa.' : '';
  } catch {
    status.textContent = 'Não foi possível verificar sua sessão.';
  }
}

retry.addEventListener('click', checkSession);
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  submit.disabled = true;
  status.textContent = 'Entrando…';
  try {
    await request('login', Object.fromEntries(new FormData(form)));
    form.reset();
    status.textContent = await refresh() ? 'Sessão ativa.' : 'Não foi possível abrir a sessão.';
    if (!links.hidden) links.querySelector('a').focus();
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Não foi possível entrar.';
  } finally {
    submit.disabled = false;
  }
});

logout.addEventListener('click', async () => {
  logout.disabled = true;
  try {
    await request('logout', {});
    await refresh();
    status.textContent = 'Sessão encerrada.';
    form.elements.namedItem('email').focus();
  } catch {
    status.textContent = 'Não foi possível confirmar o encerramento da sessão.';
  } finally {
    logout.disabled = false;
  }
});

void checkSession();
