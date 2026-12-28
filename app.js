const $ = (id) => document.getElementById(id);
const amount = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EUR' });
let next = null;
let current = null;
let commentId = null;
let latest = 0;

async function api(path, method = 'GET', body) {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body && { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const answer = await response.json();
  // the session has ended, or there is none yet
  if (response.status === 401) show(null);
  if (!response.ok) throw Object.assign(new Error(answer.message), { status: response.status });
  return answer;
}

/** Shows the sign-in form, or the application of the signed-in user. */
function show(user) {
  $('signin').hidden = Boolean(user);
  $('app').hidden = !user;
  $('who').textContent = user ?? '';
}

/** Runs an action and shows its error, if it has one. */
async function run(action) {
  $('message').textContent = '';
  try {
    await action();
  } catch (error) {
    $('message').textContent = error.status ? error.message : 'The application does not answer.';
  }
}

async function loadOrders(cursor) {
  const request = ++latest;
  const query = new URLSearchParams(new FormData($('filter')));
  if (cursor) query.set('cursor', cursor);
  let page;
  try {
    page = await api(`/orders?${query}`);
  } catch (error) {
    if (error.status !== 410) throw error;
    await loadOrders();
    throw error;
  }
  // an answer to an older filter comes too late
  if (request !== latest) return;
  if (!cursor) $('orders').replaceChildren();
  for (const order of page.orders) $('orders').append(row(order));
  if (!cursor && !page.orders.length) $('message').textContent = 'No order matches the filter.';
  next = page.next;
  $('more').hidden = !next;
}

function row(order) {
  const line = document.createElement('tr');
  const link = document.createElement('button');
  link.textContent = order.order_id;
  link.onclick = () => run(() => openOrder(order.order_id));
  const texts = [new Date(order.ordered_at).toLocaleString(), order.country, order.status, amount.format(order.amount)];
  for (const content of [link, ...texts]) line.insertCell().append(content);
  line.lastChild.className = 'number';
  return line;
}

async function openOrder(orderId) {
  const { order, comments } = await api(`/orders/${orderId}`);
  showOrder(order);
  showComments(comments);
  $('detail').hidden = false;
  $('message').scrollIntoView();
}

function showOrder(order) {
  current = order;
  $('title').textContent = `Order ${order.order_id}`;
  $('status').elements.to.value = order.status;
}

function showComments(comments) {
  commentId = crypto.randomUUID();
  $('comments').replaceChildren(...comments.map((comment) => {
    const item = document.createElement('li');
    item.textContent = `${comment.author}, ${new Date(comment.created_at).toLocaleString()}: ${comment.text}`;
    return item;
  }));
}

$('filter').onchange = () => run(() => loadOrders());
$('more').onclick = () => run(() => loadOrders(next));

$('status').onsubmit = (event) => {
  event.preventDefault();
  run(async () => {
    const to = $('status').elements.to.value;
    try {
      const { order } = await api(`/orders/${current.order_id}/status`, 'PUT', { from: current.status, to });
      showOrder(order);
      await loadOrders();
    } catch (error) {
      if (error.status === 409) await openOrder(current.order_id);
      throw error;
    }
  });
};

$('comment').onsubmit = (event) => {
  event.preventDefault();
  run(async () => {
    const text = $('comment').elements.text.value;
    const { comments } = await api(`/orders/${current.order_id}/comments`, 'POST', { id: commentId, text });
    showComments(comments);
    $('comment').reset();
  });
};

$('signin').onsubmit = (event) => {
  event.preventDefault();
  run(async () => {
    const { user, password } = $('signin').elements;
    try {
      await api('/sign-in', 'POST', { user: user.value, password: password.value });
    } finally {
      password.value = '';
    }
    // a new page: nothing of an earlier user stays on it
    location.reload();
  });
};

$('signout').onclick = () => run(async () => {
  await api('/sign-out', 'POST', {});
  location.reload();
});

run(async () => {
  // without a session there is only the sign-in form, which api has shown already: nothing went wrong
  const session = await api('/session').catch((error) => { if (error.status !== 401) throw error; });
  if (!session) return;
  show(session.user);
  await loadOrders();
});
