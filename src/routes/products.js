const express = require('express');
const { readJson } = require('../lib/jsonStore');

function createProductsRouter({ productsFile }) {
  const router = express.Router();

  router.get('/', async (req, res, next) => {
    try {
      const products = await readJson(productsFile);
      res.json(products);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { createProductsRouter };
