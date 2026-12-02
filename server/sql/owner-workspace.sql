-- KKJ Express owner workspace schema extension
ALTER TABLE products ADD COLUMN IF NOT EXISTS minimum_stock INTEGER NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS expenses (
 id BIGSERIAL PRIMARY KEY, expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
 category VARCHAR(80) NOT NULL, name VARCHAR(180) NOT NULL,
 amount INTEGER NOT NULL CHECK(amount>0), payment_method VARCHAR(40) NOT NULL,
 note TEXT, created_by BIGINT REFERENCES users(id), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS cart_inventory (
 id BIGSERIAL PRIMARY KEY, cart_id BIGINT NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
 ingredient_id BIGINT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
 quantity NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK(quantity>=0),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE(cart_id,ingredient_id)
);
CREATE TABLE IF NOT EXISTS stock_requests (
 id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id),
 cart_id BIGINT NOT NULL REFERENCES carts(id), ingredient_id BIGINT NOT NULL REFERENCES ingredients(id),
 quantity NUMERIC(12,2) NOT NULL CHECK(quantity>0), note TEXT,
 status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 review_note TEXT, reviewed_by BIGINT REFERENCES users(id), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 reviewed_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS product_recipes (
 id BIGSERIAL PRIMARY KEY, product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
 ingredient_id BIGINT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
 quantity_per_unit NUMERIC(12,3) NOT NULL CHECK(quantity_per_unit>0),
 UNIQUE(product_id,ingredient_id)
);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date);
CREATE INDEX IF NOT EXISTS idx_stock_requests_created ON stock_requests(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_operational_sessions_started ON operational_sessions(started_at DESC);
