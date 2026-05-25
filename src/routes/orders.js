const express = require('express');
const { readJson, writeJsonAtomic } = require('../lib/jsonStore');
const { badRequest } = require('../lib/errors');

// --- 入参校验 ---
// items 必须为非空数组,每条 { id: string, qty: positive integer }
function validateItems(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw badRequest('items must be a non-empty array', 'INVALID_ITEMS');
  }
  const cleaned = [];
  for (const item of rawItems) {
    if (!item || typeof item.id !== 'string') {
      throw badRequest('invalid item entry', 'INVALID_ITEM');
    }
    const qty = Number(item.qty);
    if (!Number.isInteger(qty) || qty <= 0) {
      throw badRequest(`invalid qty for ${item.id}`, 'INVALID_QTY');
    }
    cleaned.push({ id: item.id, qty });
  }
  return cleaned;
}

// --- 价格计算 ---
// 价格永远从服务端 productMap 读取(防前端篡改)
function buildOrder(items, productMap) {
  const orderItems = [];
  let total = 0;
  for (const item of items) {
    const product = productMap.get(item.id);
    if (!product) {
      throw badRequest(`unknown product ${item.id}`, 'UNKNOWN_PRODUCT');
    }
    const lineTotal = product.price * item.qty;
    total += lineTotal;
    orderItems.push({
      id: product.id,
      name: product.name,
      price: product.price,
      qty: item.qty,
      lineTotal,
    });
  }
  return { items: orderItems, total };
}

// 时间戳 + 4 位随机后缀,避免同毫秒并发下重复
function generateOrderId() {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.floor(Math.random() * 36 ** 4)
    .toString(36)
    .toUpperCase()
    .padStart(4, '0');
  return `ORD${ts}${rand}`;
}

function createOrdersRouter({ productsFile, ordersFile, writeQueue }) {
  const router = express.Router();

  router.post('/', async (req, res, next) => {
    try {
      const items = validateItems(req.body && req.body.items);

      const products = await readJson(productsFile);
      const productMap = new Map(products.map((p) => [p.id, p]));
      const { items: orderItems, total } = buildOrder(items, productMap);

      const order = {
        id: generateOrderId(),
        createdAt: new Date().toISOString(),
        items: orderItems,
        total,
      };

      // 串行化追加写,保证并发下不丢单
      await writeQueue(ordersFile, async () => {
        const orders = await readJson(ordersFile, { defaultIfMissing: [] });
        if (!Array.isArray(orders)) {
          throw new Error(
            `orders file is corrupt: expected array, got ${typeof orders}`
          );
        }
        orders.push(order);
        await writeJsonAtomic(ordersFile, orders);
      });

      res.json({ id: order.id, total: order.total });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { createOrdersRouter, validateItems, buildOrder, generateOrderId };
