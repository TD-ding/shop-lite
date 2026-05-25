const { createApp } = require('./src/app');

const app = createApp();

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`shop-lite running on http://localhost:${PORT}`);
  });
}

module.exports = app;
