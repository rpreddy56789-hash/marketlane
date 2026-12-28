CREATE TABLE products (
  id TEXT PRIMARY KEY,
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  brand TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  image_key TEXT NOT NULL,
  rating NUMERIC(2,1) NOT NULL DEFAULT 0 CHECK (rating >= 0 AND rating <= 5),
  review_count INTEGER NOT NULL DEFAULT 0 CHECK (review_count >= 0),
  tag TEXT NOT NULL DEFAULT 'POPULAR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX products_category_active_idx ON products (category, is_active);
CREATE INDEX products_name_search_idx ON products USING GIN (to_tsvector('english', name || ' ' || brand || ' ' || sku));

CREATE TABLE customers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  email TEXT NOT NULL,
  email_normalized TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'placed' CHECK (status IN ('placed', 'processing', 'shipped', 'delivered', 'cancelled')),
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  subtotal_cents INTEGER NOT NULL CHECK (subtotal_cents >= 0),
  shipping_cents INTEGER NOT NULL CHECK (shipping_cents >= 0),
  tax_cents INTEGER NOT NULL DEFAULT 0 CHECK (tax_cents >= 0),
  total_cents INTEGER NOT NULL CHECK (total_cents = subtotal_cents + shipping_cents + tax_cents),
  shipping_address JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX orders_customer_created_idx ON orders (customer_id, created_at DESC);

CREATE TABLE order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  sku_snapshot TEXT NOT NULL,
  name_snapshot TEXT NOT NULL,
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  line_total_cents INTEGER NOT NULL CHECK (line_total_cents = unit_price_cents * quantity),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX order_items_order_idx ON order_items (order_id);

-- Guest order-history access tokens are random bearer credentials. Only their
-- SHA-256 hashes are kept in PostgreSQL; the browser receives the raw token.
CREATE TABLE customer_access_tokens (
  token_hash TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX customer_access_tokens_customer_idx ON customer_access_tokens (customer_id);

INSERT INTO products (id, sku, name, category, brand, price_cents, stock_quantity, image_key, rating, review_count, tag) VALUES
('ML-1001','EL-1001','Noise Cancelling Wireless Headphones','Electronics','Soundwell',7999,32,'photo-1505740420928-5e560c06d30e',4.6,1284,'BEST SELLER'),
('ML-1002','HM-1002','Soft Knit Throw Blanket','Home','Hearth & Home',4250,48,'photo-1600210492486-724fe5c67fb0',4.8,643,'TOP RATED'),
('ML-1003','KT-1003','Everyday Stoneware Mug Set, 4 Pack','Kitchen','Tablecraft',2499,74,'photo-1514228742587-6b1558fcca3d',4.7,852,'GREAT VALUE'),
('ML-1004','EL-1004','Portable Bluetooth Speaker','Electronics','Soundwell',3495,21,'photo-1608043152269-423dbba4e7e1',4.5,2091,'POPULAR'),
('ML-1005','HM-1005','Minimal Ceramic Table Lamp','Home','Northlight',5800,16,'photo-1507473885765-e6ed057f782c',4.4,327,'NEW FIND'),
('ML-1006','FA-1006','Everyday Canvas Tote Bag','Fashion','Good Things Co.',1999,90,'photo-1590874103328-eac38a683ce7',4.6,415,'CUSTOMER PICK'),
('ML-1007','SP-1007','Insulated Stainless Steel Bottle','Sports','Trailmark',2750,56,'photo-1602143407151-7111542de6e8',4.8,1103,'BEST SELLER'),
('ML-1008','KT-1008','Acacia Wood Serving Board','Kitchen','Tablecraft',3600,27,'photo-1603199506016-b9a594b593c0',4.5,298,'SMALL BATCH'),
('ML-1009','BE-1009','Daily Ritual Skincare Set','Beauty','Kindred Skin',4900,39,'photo-1608248543803-ba4f8c70ae0b',4.7,734,'BUNDLE & SAVE'),
('ML-1010','HM-1010','Woven Storage Basket, Large','Home','Hearth & Home',3199,43,'photo-1595428774223-ef52624120d2',4.6,508,'CUSTOMER PICK'),
('ML-1011','SP-1011','Lightweight Daypack','Sports','Trailmark',6495,18,'photo-1553062407-98eeb64c6a62',4.4,376,'READY TO GO'),
('ML-1012','FA-1012','Classic Everyday Sunglasses','Fashion','Good Things Co.',4500,29,'photo-1511499767150-a48a237f0083',4.3,917,'TRENDING')
ON CONFLICT (id) DO UPDATE SET
  sku = EXCLUDED.sku,
  name = EXCLUDED.name,
  category = EXCLUDED.category,
  brand = EXCLUDED.brand,
  price_cents = EXCLUDED.price_cents,
  stock_quantity = EXCLUDED.stock_quantity,
  image_key = EXCLUDED.image_key,
  rating = EXCLUDED.rating,
  review_count = EXCLUDED.review_count,
  tag = EXCLUDED.tag,
  updated_at = now();
