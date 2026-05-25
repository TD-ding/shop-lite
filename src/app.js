const express = require('express');
const path = require('path');

const { createProductsRouter } = require('./routes/products');
const { createOrdersRouter } = require('./routes/orders');
const { createWriteQueue } = require('./lib/jsonStore');
const { notFoundHandler, errorHandler } = require('./lib/errors');

function createApp(options = {}) {
  const rootDir = options.rootDir || path.join(__dirname, '..');
  const productsFile = options.productsFile
    || path.join(rootDir, 'data', 'products.json');
  const ordersFile = options.ordersFile
    || path.join(rootDir, 'data', 'orders.json');
  const publicDir = options.publicDir
    || path.join(rootDir, 'public');

  // 单进程内同名文件写入串行化,防止并发下单丢单
  const writeQueue = createWriteQueue();

  const app = express();
  app.use(express.json());
  app.use(express.static(publicDir));

  app.use('/api/products', createProductsRouter({ productsFile }));
  app.use('/api/orders', createOrdersRouter({ productsFile, ordersFile, writeQueue }));

  // /api/* 路径下未匹配 -> 统一 404 JSON
  app.use('/api', notFoundHandler);
  // 全局错误中间件,所有 next(err) 最终汇聚到这里
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
