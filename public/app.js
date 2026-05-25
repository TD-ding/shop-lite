const CART_KEY = 'shop-lite-cart';

const state = {
  products: [],
  cart: loadCart(),
};

const els = {
  productList: document.getElementById('product-list'),
  cartItems:   document.getElementById('cart-items'),
  cartCount:   document.getElementById('cart-count'),
  cartTotal:   document.getElementById('cart-total'),
  checkoutBtn: document.getElementById('checkout-btn'),
  toast:       document.getElementById('toast'),
};

function loadCart() {
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

function saveCart() {
  localStorage.setItem(CART_KEY, JSON.stringify(state.cart));
}

// 服务端价格存"分",展示时转元
function fmtCents(cents) {
  return '¥' + (cents / 100).toFixed(2);
}

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => els.toast.classList.remove('show'), 2200);
}

// 统一的 fetch 包装:网络错误 + HTTP 错误都抛出可读 message
async function apiFetch(url, options) {
  let res;
  try {
    res = await fetch(url, options);
  } catch (err) {
    throw new Error('网络错误，请检查连接');
  }
  let data = null;
  try { data = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) {
    const msg = data && data.error && data.error.message
      ? data.error.message
      : `请求失败 (HTTP ${res.status})`;
    throw new Error(msg);
  }
  return data;
}

async function loadProducts() {
  try {
    state.products = await apiFetch('/api/products');
    renderProducts();
  } catch (err) {
    els.productList.innerHTML =
      `<p style="color:#c2410c">商品加载失败：${escapeHtml(err.message)}</p>`;
  }
}

function renderProducts() {
  els.productList.innerHTML = state.products.map((p) => `
    <article class="product-card">
      <div class="product-emoji">${p.emoji || '📦'}</div>
      <h3 class="product-name">${escapeHtml(p.name)}</h3>
      <p class="product-desc">${escapeHtml(p.description)}</p>
      <div class="product-bottom">
        <span class="product-price">${fmtCents(p.price)}</span>
        <button class="btn-add" data-id="${p.id}">加入购物车</button>
      </div>
    </article>
  `).join('');
}

function addToCart(id) {
  const product = state.products.find((p) => p.id === id);
  if (!product) return;
  const existing = state.cart.find((it) => it.id === id);
  if (existing) existing.qty += 1;
  else state.cart.push({ id, qty: 1 });
  saveCart();
  renderCart();
  showToast(`已加入：${product.name}`);
}

function changeQty(id, delta) {
  const item = state.cart.find((it) => it.id === id);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) { removeFromCart(id); return; }
  saveCart();
  renderCart();
}

function removeFromCart(id) {
  state.cart = state.cart.filter((it) => it.id !== id);
  saveCart();
  renderCart();
}

function getCartView() {
  const rows = [];
  let total = 0, count = 0;
  for (const item of state.cart) {
    const product = state.products.find((p) => p.id === item.id);
    if (!product) continue;
    const lineTotal = product.price * item.qty;
    total += lineTotal;
    count += item.qty;
    rows.push({ ...item, product, lineTotal });
  }
  return { rows, total, count };
}

function renderCart() {
  const { rows, total, count } = getCartView();
  els.cartCount.textContent = count;
  els.cartTotal.textContent = fmtCents(total);
  els.checkoutBtn.disabled = rows.length === 0;

  if (rows.length === 0) {
    els.cartItems.innerHTML = '<div class="cart-empty">购物车是空的</div>';
    return;
  }

  els.cartItems.innerHTML = rows.map((r) => `
    <div class="cart-row">
      <div>
        <div class="cart-row-name">${escapeHtml(r.product.name)}</div>
        <div class="cart-row-meta">${fmtCents(r.product.price)} × ${r.qty} = ${fmtCents(r.lineTotal)}</div>
      </div>
      <div class="qty-ctrl">
        <button class="qty-btn" data-act="dec" data-id="${r.id}">−</button>
        <span class="qty-num">${r.qty}</span>
        <button class="qty-btn" data-act="inc" data-id="${r.id}">+</button>
        <button class="btn-remove" data-act="del" data-id="${r.id}">删除</button>
      </div>
    </div>
  `).join('');
}

async function checkout() {
  if (state.cart.length === 0) return;
  els.checkoutBtn.disabled = true;
  const originalText = els.checkoutBtn.textContent;
  els.checkoutBtn.textContent = '提交中…';

  try {
    const data = await apiFetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: state.cart.map((it) => ({ id: it.id, qty: it.qty })),
      }),
    });
    state.cart = [];
    saveCart();
    renderCart();
    showToast(`下单成功！订单号 ${data.id}，合计 ${fmtCents(data.total)}`);
  } catch (err) {
    showToast('下单失败：' + err.message);
    els.checkoutBtn.disabled = state.cart.length === 0;
  } finally {
    els.checkoutBtn.textContent = originalText;
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

// 事件委托:容器上绑一次,renderXxx 重写 innerHTML 不会留下游离监听器
els.productList.addEventListener('click', (e) => {
  const btn = e.target.closest('.btn-add');
  if (!btn) return;
  addToCart(btn.dataset.id);
});

els.cartItems.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const id = btn.dataset.id;
  const act = btn.dataset.act;
  if (act === 'inc') changeQty(id, 1);
  else if (act === 'dec') changeQty(id, -1);
  else if (act === 'del') removeFromCart(id);
});

els.checkoutBtn.addEventListener('click', checkout);

(async function init() {
  await loadProducts();
  renderCart();
})();
