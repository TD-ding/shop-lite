const CART_KEY = 'shop-lite-cart';

const state = {
  products: [],
  cart: loadCart(),
};

const els = {
  productList: document.getElementById('product-list'),
  cartItems: document.getElementById('cart-items'),
  cartCount: document.getElementById('cart-count'),
  cartTotal: document.getElementById('cart-total'),
  checkoutBtn: document.getElementById('checkout-btn'),
  toast: document.getElementById('toast'),
};

function loadCart() {
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCart() {
  localStorage.setItem(CART_KEY, JSON.stringify(state.cart));
}

function fmt(n) { return '¥' + n.toFixed(0); }

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => els.toast.classList.remove('show'), 1800);
}

async function loadProducts() {
  const res = await fetch('/api/products');
  if (!res.ok) {
    els.productList.innerHTML = '<p style="color:#c2410c">商品加载失败</p>';
    return;
  }
  state.products = await res.json();
  renderProducts();
}

function renderProducts() {
  els.productList.innerHTML = state.products.map((p) => `
    <article class="product-card">
      <div class="product-emoji">${p.emoji || '📦'}</div>
      <h3 class="product-name">${escapeHtml(p.name)}</h3>
      <p class="product-desc">${escapeHtml(p.description)}</p>
      <div class="product-bottom">
        <span class="product-price">${fmt(p.price)}</span>
        <button class="btn-add" data-id="${p.id}">加入购物车</button>
      </div>
    </article>
  `).join('');

  els.productList.querySelectorAll('.btn-add').forEach((btn) => {
    btn.addEventListener('click', () => addToCart(btn.dataset.id));
  });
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
  els.cartTotal.textContent = fmt(total);
  els.checkoutBtn.disabled = rows.length === 0;

  if (rows.length === 0) {
    els.cartItems.innerHTML = '<div class="cart-empty">购物车是空的</div>';
    return;
  }

  els.cartItems.innerHTML = rows.map((r) => `
    <div class="cart-row">
      <div>
        <div class="cart-row-name">${escapeHtml(r.product.name)}</div>
        <div class="cart-row-meta">${fmt(r.product.price)} × ${r.qty} = ${fmt(r.lineTotal)}</div>
      </div>
      <div class="qty-ctrl">
        <button class="qty-btn" data-act="dec" data-id="${r.id}">−</button>
        <span class="qty-num">${r.qty}</span>
        <button class="qty-btn" data-act="inc" data-id="${r.id}">+</button>
        <button class="btn-remove" data-act="del" data-id="${r.id}">删除</button>
      </div>
    </div>
  `).join('');

  els.cartItems.querySelectorAll('[data-act]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      if (btn.dataset.act === 'inc') changeQty(id, 1);
      else if (btn.dataset.act === 'dec') changeQty(id, -1);
      else if (btn.dataset.act === 'del') removeFromCart(id);
    });
  });
}

async function checkout() {
  if (state.cart.length === 0) return;
  els.checkoutBtn.disabled = true;
  els.checkoutBtn.textContent = '提交中…';

  try {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: state.cart.map((it) => ({ id: it.id, qty: it.qty })),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast('下单失败：' + (data.error || '未知错误'));
      return;
    }
    state.cart = [];
    saveCart();
    renderCart();
    showToast(`下单成功！订单号 ${data.id}，合计 ${fmt(data.total)}`);
  } catch (err) {
    showToast('网络错误，请重试');
    console.error(err);
  } finally {
    els.checkoutBtn.textContent = '下单';
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

els.checkoutBtn.addEventListener('click', checkout);

(async function init() {
  await loadProducts();
  renderCart();
})();
