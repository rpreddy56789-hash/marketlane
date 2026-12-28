require('dotenv').config();
const crypto = require('node:crypto');
const path = require('node:path');
const express = require('express');
const pool = require('./db');

const app = express();
const port = Number(process.env.PORT || 3000);
const freeShippingThreshold = 5000;
const standardShipping = 599;

app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

function productShape(row) {
  return {
    id: row.id, sku: row.sku, name: row.name, category: row.category,
    brand: row.brand, price: row.price_cents / 100, currency: row.currency.trim(),
    stock: row.stock_quantity, rating: Number(row.rating), reviews: row.review_count,
    tag: row.tag, image: row.image_key
  };
}

const productColumns = 'id, sku, name, category, brand, price_cents, currency, stock_quantity, image_key, rating, review_count, tag, is_active';
const productCategories = new Set(['Electronics', 'Home', 'Kitchen', 'Fashion', 'Sports', 'Beauty']);

function requireAdmin(req, res, next) {
  const expected = process.env.ADMIN_API_KEY || '';
  if (expected.length < 32) {
    return res.status(503).json({ error: 'Product admin is not configured. Set ADMIN_API_KEY and restart the server.' });
  }
  const authorization = req.get('authorization') || '';
  const supplied = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  const expectedBytes = Buffer.from(expected);
  const suppliedBytes = Buffer.from(supplied);
  if (expectedBytes.length !== suppliedBytes.length || !crypto.timingSafeEqual(expectedBytes, suppliedBytes)) {
    return res.status(401).json({ error: 'Admin key is invalid.' });
  }
  next();
}

function validateProductInput(body) {
  if (!body || typeof body !== 'object') return 'Product details are required.';
  const sku = typeof body.sku === 'string' ? body.sku.trim().toUpperCase() : '';
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const category = typeof body.category === 'string' ? body.category.trim() : '';
  const brand = typeof body.brand === 'string' ? body.brand.trim() : '';
  const tag = typeof body.tag === 'string' ? body.tag.trim().toUpperCase() : '';
  const imageKey = typeof body.imageKey === 'string' ? body.imageKey.trim() : '';
  const price = Number(body.price);
  const stock = Number(body.stock);
  if (!/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(sku)) return 'SKU must be 2 to 40 letters, numbers, dashes, or underscores.';
  if (name.length < 2 || name.length > 120) return 'Product name must be 2 to 120 characters.';
  if (!productCategories.has(category)) return 'Choose a supported product category.';
  if (brand.length < 1 || brand.length > 80) return 'Brand must be 1 to 80 characters.';
  if (!Number.isFinite(price) || price < 0 || price > 999999.99) return 'Enter a valid price.';
  if (!Number.isInteger(stock) || stock < 0 || stock > 1000000) return 'Stock must be a whole number from 0 to 1,000,000.';
  if (imageKey && !/^photo-[A-Za-z0-9-]{3,100}$/.test(imageKey)) return 'Enter an Unsplash photo ID beginning with photo-.';
  if (tag.length < 1 || tag.length > 32) return 'Product badge must be 1 to 32 characters.';
  return { sku, name, category, brand, priceCents: Math.round(price * 100), stock, imageKey, tag };
}

function adminProductShape(row) {
  return { ...productShape(row), isActive: row.is_active };
}

app.get('/api/v1/health', async (req, res, next) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch (error) { next(error); }
});

app.get('/api/v1/products', async (req, res, next) => {
  try {
    const values = [];
    const conditions = ['is_active = TRUE'];
    if (typeof req.query.category === 'string' && req.query.category.trim()) {
      values.push(req.query.category.trim());
      conditions.push('category = $' + values.length);
    }
    if (typeof req.query.q === 'string' && req.query.q.trim()) {
      values.push('%' + req.query.q.trim().slice(0, 100) + '%');
      conditions.push('(name ILIKE $' + values.length + ' OR brand ILIKE $' + values.length + ' OR sku ILIKE $' + values.length + ')');
    }
    const sortBy = {
      featured: 'created_at ASC, id ASC', rating: 'rating DESC, review_count DESC',
      'price-low': 'price_cents ASC, id ASC', 'price-high': 'price_cents DESC, id ASC',
      name: 'name ASC'
    }[req.query.sort] || 'created_at ASC, id ASC';
    const result = await pool.query(
      'SELECT id, sku, name, category, brand, price_cents, currency, stock_quantity, image_key, rating, review_count, tag FROM products WHERE ' +
      conditions.join(' AND ') + ' ORDER BY ' + sortBy,
      values
    );
    res.json({ products: result.rows.map(productShape) });
  } catch (error) { next(error); }
});

app.get('/api/v1/products/:productId', async (req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT id, sku, name, category, brand, price_cents, currency, stock_quantity, image_key, rating, review_count, tag FROM products WHERE id = $1 AND is_active = TRUE',
      [req.params.productId]
    );
    if (!result.rowCount) return res.status(404).json({ error: 'Product not found.' });
    res.json({ product: productShape(result.rows[0]) });
  } catch (error) { next(error); }
});

app.get('/api/v1/admin/products', requireAdmin, async (req, res, next) => {
  try {
    const result = await pool.query('SELECT ' + productColumns + ' FROM products ORDER BY updated_at DESC, name ASC');
    res.json({ products: result.rows.map(adminProductShape) });
  } catch (error) { next(error); }
});

app.post('/api/v1/admin/products', requireAdmin, async (req, res, next) => {
  const product = validateProductInput(req.body);
  if (typeof product === 'string') return res.status(400).json({ error: product });
  try {
    const id = 'ML-' + crypto.randomUUID().toUpperCase();
    const result = await pool.query(
      'INSERT INTO products (id, sku, name, category, brand, price_cents, stock_quantity, image_key, tag) ' +
      'VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING ' + productColumns,
      [id, product.sku, product.name, product.category, product.brand, product.priceCents, product.stock, product.imageKey, product.tag]
    );
    res.status(201).json({ product: adminProductShape(result.rows[0]) });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'That SKU is already in use.' });
    next(error);
  }
});

app.put('/api/v1/admin/products/:productId', requireAdmin, async (req, res, next) => {
  const product = validateProductInput(req.body);
  if (typeof product === 'string') return res.status(400).json({ error: product });
  try {
    const result = await pool.query(
      'UPDATE products SET sku = $2, name = $3, category = $4, brand = $5, price_cents = $6, ' +
      'stock_quantity = $7, image_key = $8, tag = $9, updated_at = now() WHERE id = $1 RETURNING ' + productColumns,
      [req.params.productId, product.sku, product.name, product.category, product.brand, product.priceCents, product.stock, product.imageKey, product.tag]
    );
    if (!result.rowCount) return res.status(404).json({ error: 'Product not found.' });
    res.json({ product: adminProductShape(result.rows[0]) });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'That SKU is already in use.' });
    next(error);
  }
});

app.patch('/api/v1/admin/products/:productId/status', requireAdmin, async (req, res, next) => {
  if (!req.body || typeof req.body.isActive !== 'boolean') {
    return res.status(400).json({ error: 'Product status must be active or inactive.' });
  }
  try {
    const result = await pool.query(
      'UPDATE products SET is_active = $2, updated_at = now() WHERE id = $1 RETURNING ' + productColumns,
      [req.params.productId, req.body.isActive]
    );
    if (!result.rowCount) return res.status(404).json({ error: 'Product not found.' });
    res.json({ product: adminProductShape(result.rows[0]) });
  } catch (error) { next(error); }
});

function hashCartToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function readCartToken(req) {
  const token = req.get('x-cart-token') || '';
  return /^[A-Za-z0-9_-]{40,100}$/.test(token) ? token : null;
}

app.get('/api/v1/cart', async (req, res, next) => {
  try {
    let token = readCartToken(req);
    let cartId = null;
    if (token) {
      const result = await pool.query('SELECT id FROM carts WHERE token_hash = $1', [hashCartToken(token)]);
      cartId = result.rows[0]?.id || null;
    }
    let isNew = false;
    if (!cartId) {
      token = crypto.randomBytes(32).toString('base64url');
      cartId = crypto.randomUUID();
      await pool.query('INSERT INTO carts (id, token_hash) VALUES ($1, $2)', [cartId, hashCartToken(token)]);
      isNew = true;
    }
    const result = await pool.query(
      'SELECT ci.product_id, ci.quantity FROM cart_items ci JOIN products p ON p.id = ci.product_id ' +
      'WHERE ci.cart_id = $1 AND p.is_active = TRUE ORDER BY ci.created_at',
      [cartId]
    );
    res.json({ items: result.rows.map(row => ({ productId: row.product_id, quantity: row.quantity })), ...(isNew ? { cartToken: token } : {}) });
  } catch (error) { next(error); }
});

app.put('/api/v1/cart', async (req, res, next) => {
  const token = readCartToken(req);
  if (!token) return res.status(401).json({ error: 'A valid cart token is required.' });
  if (!req.body || !Array.isArray(req.body.items) || req.body.items.length > 50) {
    return res.status(400).json({ error: 'Cart items must be an array with at most 50 products.' });
  }
  const quantities = new Map();
  for (const item of req.body.items) {
    if (!item || typeof item.productId !== 'string' || !/^[A-Za-z0-9-]{1,80}$/.test(item.productId) ||
        !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99) {
      return res.status(400).json({ error: 'Cart products and quantities are invalid.' });
    }
    quantities.set(item.productId, (quantities.get(item.productId) || 0) + item.quantity);
    if (quantities.get(item.productId) > 99) return res.status(400).json({ error: 'The maximum quantity for a product is 99.' });
  }
  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    const cartResult = await client.query('SELECT id FROM carts WHERE token_hash = $1 FOR UPDATE', [hashCartToken(token)]);
    if (!cartResult.rowCount) {
      await client.query('ROLLBACK');
      return res.status(401).json({ error: 'This cart token is no longer valid. Reload the storefront.' });
    }
    const cartId = cartResult.rows[0].id;
    const productIds = [...quantities.keys()].sort();
    if (productIds.length) {
      const productResult = await client.query(
        'SELECT id, name, stock_quantity, is_active FROM products WHERE id = ANY($1::text[]) ORDER BY id FOR UPDATE',
        [productIds]
      );
      if (productResult.rowCount !== productIds.length || productResult.rows.some(product => !product.is_active)) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'A product in your cart is no longer available.' });
      }
      for (const product of productResult.rows) {
        if (quantities.get(product.id) > product.stock_quantity) {
          await client.query('ROLLBACK');
          return res.status(409).json({ error: 'There is not enough stock for ' + product.name + '.' });
        }
      }
    }
    await client.query('DELETE FROM cart_items WHERE cart_id = $1', [cartId]);
    for (const [productId, quantity] of quantities) {
      await client.query(
        'INSERT INTO cart_items (cart_id, product_id, quantity) VALUES ($1, $2, $3)',
        [cartId, productId, quantity]
      );
    }
    await client.query('UPDATE carts SET updated_at = now() WHERE id = $1', [cartId]);
    await client.query('COMMIT');
    res.json({ items: [...quantities].map(([productId, quantity]) => ({ productId, quantity })) });
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally {
    if (client) client.release();
  }
});

function validateOrder(body) {
  if (!body || typeof body !== 'object') return 'Order details are required.';
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const address = typeof body.address === 'string' ? body.address.trim() : '';
  if (name.length < 1 || name.length > 120) return 'Enter a name of 1 to 120 characters.';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Enter a valid email address.';
  if (address.length < 5 || address.length > 500) return 'Enter a shipping address of 5 to 500 characters.';
  return { name, email, address };
}

app.post('/api/v1/orders', async (req, res, next) => {
  const validated = validateOrder(req.body);
  if (typeof validated === 'string') return res.status(400).json({ error: validated });
  const { name, email, address } = validated;
  const cartToken = readCartToken(req);
  if (!cartToken) return res.status(401).json({ error: 'A valid cart token is required for checkout.' });
  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    const cartResult = await client.query(
      'SELECT id FROM carts WHERE token_hash = $1 FOR UPDATE',
      [hashCartToken(cartToken)]
    );
    if (!cartResult.rowCount) {
      await client.query('ROLLBACK');
      return res.status(401).json({ error: 'Your cart session expired. Reload the storefront and try again.' });
    }
    const cartId = cartResult.rows[0].id;
    const cartItemsResult = await client.query(
      'SELECT product_id, quantity FROM cart_items WHERE cart_id = $1 ORDER BY product_id',
      [cartId]
    );
    if (!cartItemsResult.rowCount) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Your cart is empty.' });
    }
    const quantities = new Map(cartItemsResult.rows.map(item => [item.product_id, item.quantity]));
    const productIds = [...quantities.keys()].sort();
    const productResult = await client.query(
      'SELECT id, sku, name, price_cents, stock_quantity, is_active FROM products WHERE id = ANY($1::text[]) ORDER BY id FOR UPDATE',
      [productIds]
    );
    if (productResult.rowCount !== productIds.length || productResult.rows.some(product => !product.is_active)) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'A product in your cart is no longer available. Refresh the catalog and try again.' });
    }
    const productById = new Map(productResult.rows.map(product => [product.id, product]));
    for (const [id, quantity] of quantities) {
      if (productById.get(id).stock_quantity < quantity) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'There is not enough stock for ' + productById.get(id).name + '.' });
      }
    }

    const customerId = crypto.randomUUID();
    const customerResult = await client.query(
      'INSERT INTO customers (id, name, email, email_normalized) VALUES ($1, $2, $3, $4) ' +
      'ON CONFLICT (email_normalized) DO UPDATE SET name = EXCLUDED.name, updated_at = now() ' +
      'RETURNING id, name, email, created_at',
      [customerId, name, email, email]
    );
    const customer = customerResult.rows[0];
    const items = [...quantities].map(([id, quantity]) => {
      const product = productById.get(id);
      return { product, quantity, lineTotal: product.price_cents * quantity };
    });
    const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
    const shipping = subtotal >= freeShippingThreshold ? 0 : standardShipping;
    const total = subtotal + shipping;
    const orderId = 'ML-' + new Date().getUTCFullYear() + '-' + crypto.randomBytes(6).toString('hex').toUpperCase();
    const createdAt = new Date().toISOString();
    await client.query(
      'INSERT INTO orders (id, customer_id, subtotal_cents, shipping_cents, total_cents, shipping_address) ' +
      'VALUES ($1, $2, $3, $4, $5, $6::jsonb)',
      [orderId, customer.id, subtotal, shipping, total, JSON.stringify({ address })]
    );
    for (const item of items) {
      await client.query(
        'INSERT INTO order_items (id, order_id, product_id, sku_snapshot, name_snapshot, unit_price_cents, quantity, line_total_cents) ' +
        'VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
        [crypto.randomUUID(), orderId, item.product.id, item.product.sku, item.product.name, item.product.price_cents, item.quantity, item.lineTotal]
      );
      await client.query('UPDATE products SET stock_quantity = stock_quantity - $2, updated_at = now() WHERE id = $1', [item.product.id, item.quantity]);
    }
    await client.query('DELETE FROM cart_items WHERE cart_id = $1', [cartId]);
    const accessToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = crypto.createHash('sha256').update(accessToken).digest('hex');
    await client.query('INSERT INTO customer_access_tokens (token_hash, customer_id) VALUES ($1, $2)', [tokenHash, customer.id]);
    await client.query('COMMIT');
    res.status(201).json({
      customer: { id: customer.id, name: customer.name, email: customer.email, createdAt: customer.created_at },
      order: {
        id: orderId, customerId: customer.id, status: 'Placed',
        items: items.map(item => ({ productId: item.product.id, sku: item.product.sku, name: item.product.name, unitPrice: item.product.price_cents / 100, quantity: item.quantity })),
        subtotal: subtotal / 100, shipping: shipping / 100, total: total / 100,
        shippingAddress: address, createdAt
      },
      accessToken
    });
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally {
    if (client) client.release();
  }
});

app.get('/api/v1/orders', async (req, res, next) => {
  try {
    const header = req.get('authorization') || '';
    const match = header.match(/^Bearer ([A-Za-z0-9_-]{40,100})$/);
    const email = typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : '';
    if (!match || !email) return res.status(401).json({ error: 'Use the order access token saved by this browser.' });
    const tokenHash = crypto.createHash('sha256').update(match[1]).digest('hex');
    const customerResult = await pool.query(
      'SELECT c.id FROM customer_access_tokens t JOIN customers c ON c.id = t.customer_id ' +
      'WHERE t.token_hash = $1 AND c.email_normalized = $2',
      [tokenHash, email]
    );
    if (!customerResult.rowCount) return res.status(401).json({ error: 'No order access for that email in this browser.' });
    const ordersResult = await pool.query(
      'SELECT id, status, subtotal_cents, shipping_cents, tax_cents, total_cents, shipping_address, created_at ' +
      'FROM orders WHERE customer_id = $1 ORDER BY created_at DESC',
      [customerResult.rows[0].id]
    );
    const orderIds = ordersResult.rows.map(order => order.id);
    const itemsResult = orderIds.length
      ? await pool.query('SELECT order_id, product_id, sku_snapshot, name_snapshot, unit_price_cents, quantity FROM order_items WHERE order_id = ANY($1::text[]) ORDER BY created_at', [orderIds])
      : { rows: [] };
    const itemsByOrder = new Map();
    for (const item of itemsResult.rows) {
      if (!itemsByOrder.has(item.order_id)) itemsByOrder.set(item.order_id, []);
      itemsByOrder.get(item.order_id).push({ productId: item.product_id, sku: item.sku_snapshot, name: item.name_snapshot, unitPrice: item.unit_price_cents / 100, quantity: item.quantity });
    }
    res.json({ orders: ordersResult.rows.map(order => ({
      id: order.id, status: order.status, subtotal: order.subtotal_cents / 100,
      shipping: order.shipping_cents / 100, tax: order.tax_cents / 100, total: order.total_cents / 100,
      shippingAddress: order.shipping_address?.address || '', createdAt: order.created_at,
      items: itemsByOrder.get(order.id) || []
    })) });
  } catch (error) { next(error); }
});

app.use(express.static(path.join(__dirname, '..', 'storefront')));
app.use((req, res) => res.status(404).json({ error: 'Route not found.' }));
app.use((error, req, res, next) => {
  console.error('Request failed:', error.message);
  if (res.headersSent) return next(error);
  res.status(500).json({ error: 'The server could not complete that request.' });
});

const server = app.listen(port, () => console.log('Marketlane listening on http://localhost:' + port));
async function shutdown() {
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
