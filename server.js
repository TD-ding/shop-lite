const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

const PRODUCTS_FILE = path.join(__dirname, 'data', 'products.json');
const ORDERS_FILE = path.join(__dirname, 'data', 'orders.json');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function readJson(file) {
  const raw = fs.readFileSync(file, 'utf-8');
  return JSON.parse(raw);
}

function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8');
}

app.get('/api/products', (req, res) => {
  try {
    const products = readJson(PRODUCTS_FILE);
    res.json(products);
  } catch (err) {
    console.error('read products failed:', err);
    res.status(500).json({ error: 'failed to load products' });
  }
});

app.post('/api/orders', (req, res) => {
  const { items } = req.body || {};
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'items must be a non-empty array' });
  }

  let products;
  try {
    products = readJson(PRODUCTS_FILE);
  } catch (err) {
    console.error('read products failed:', err);
    return res.status(500).json({ error: 'failed to load products' });
  }

  const productMap = new Map(products.map((p) => [p.id, p]));
  const orderItems = [];
  let total = 0;

  for (const item of items) {
    if (!item || typeof item.id !== 'string') {
      return res.status(400).json({ error: 'invalid item entry' });
    }
    const qty = Number(item.qty);
    if (!Number.isInteger(qty) || qty <= 0) {
      return res.status(400).json({ error: `invalid qty for ${item.id}` });
    }
    const product = productMap.get(item.id);
    if (!product) {
      return res.status(400).json({ error: `unknown product ${item.id}` });
    }
    const lineTotal = product.price * qty;
    total += lineTotal;
    orderItems.push({
      id: product.id,
      name: product.name,
      price: product.price,
      qty,
      lineTotal,
    });
  }

  let orders;
  try {
    orders = readJson(ORDERS_FILE);
  } catch (err) {
    console.error('read orders failed:', err);
    orders = [];
  }

  const orderId = 'ORD' + Date.now().toString(36).toUpperCase();
  const order = {
    id: orderId,
    createdAt: new Date().toISOString(),
    items: orderItems,
    total,
  };
  orders.push(order);

  try {
    writeJson(ORDERS_FILE, orders);
  } catch (err) {
    console.error('write orders failed:', err);
    return res.status(500).json({ error: 'failed to save order' });
  }

  res.json({ id: orderId, total });
});

app.listen(PORT, () => {
  console.log(`shop-lite running on http://localhost:${PORT}`);
});
