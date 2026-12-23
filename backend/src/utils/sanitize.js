function cleanValue(val) {
  if (typeof val === 'string') {
    return val.replace(/<\s*script[^>]*>.*?<\s*\/\s*script\s*>/gis, '').trim();
  }
  if (Array.isArray(val)) {
    return val.map(cleanValue);
  }
  if (val && typeof val === 'object') {
    const cleaned = {};
    for (const [k, v] of Object.entries(val)) {
      if (k.startsWith('$') || k.includes('.')) {
        continue; // strip NoSQL operator keys
      }
      cleaned[k] = cleanValue(v);
    }
    return cleaned;
  }
  return val;
}

function cleanObjectInPlace(target) {
  if (!target || typeof target !== 'object') return;
  for (const key of Object.keys(target)) {
    if (key.startsWith('$') || key.includes('.')) {
      delete target[key];
      continue;
    }
    target[key] = cleanValue(target[key]);
  }
}

export function sanitizeRequest(req, _res, next) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    req.body = cleanValue(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    cleanObjectInPlace(req.query);
  }
  if (req.params && typeof req.params === 'object') {
    cleanObjectInPlace(req.params);
  }
  next();
}
