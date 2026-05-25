const fs = require('fs').promises;
const path = require('path');

// 读 JSON;ENOENT 时按需返回 default,JSON 解析失败必须抛错
// Why: 静默 fallback 会让坏文件下次写入时被覆盖,导致历史数据丢失
async function readJson(file, { defaultIfMissing } = {}) {
  let raw;
  try {
    raw = await fs.readFile(file, 'utf-8');
  } catch (err) {
    if (err.code === 'ENOENT' && defaultIfMissing !== undefined) {
      return defaultIfMissing;
    }
    throw err;
  }
  try {
    return JSON.parse(raw);
  } catch (err) {
    const e = new Error(`failed to parse JSON at ${file}: ${err.message}`);
    e.cause = err;
    throw e;
  }
}

// 原子写:写到临时文件再 rename(同 FS 上原子),避免半截文件
async function writeJsonAtomic(file, data) {
  const dir = path.dirname(file);
  const tmp = path.join(
    dir,
    `.${path.basename(file)}.${process.pid}.${Date.now()}.tmp`
  );
  const payload = JSON.stringify(data, null, 2);
  await fs.writeFile(tmp, payload, 'utf-8');
  try {
    await fs.rename(tmp, file);
  } catch (err) {
    await fs.unlink(tmp).catch(() => {});
    throw err;
  }
}

// 单进程内同名文件串行写队列;防并发 read-modify-write 丢数据
function createWriteQueue() {
  const chains = new Map();
  return function enqueue(file, task) {
    const prev = chains.get(file) || Promise.resolve();
    const next = prev.then(task, task);
    chains.set(file, next.catch(() => {}));
    return next;
  };
}

module.exports = { readJson, writeJsonAtomic, createWriteQueue };
