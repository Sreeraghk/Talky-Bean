-- ============================================================================
-- TALKYBEAN REFERRAL, DYNAMIC DISCOUNT, BILLING & NOTIFICATION SCHEMA (SQL)
-- Target Engine: PostgreSQL 15+ (Strict ACID Transactions & Row-Level Locking)
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- Shared updated_at trigger helper
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ----------------------------------------------------------------------------
-- 1. USERS
-- Stores immutable unique non-sequential referral codes and parent attribution
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id                       VARCHAR(128) PRIMARY KEY,
  email                    VARCHAR(320) NOT NULL,
  normalized_email         VARCHAR(320) NOT NULL,
  display_name             VARCHAR(160),
  referral_code            VARCHAR(24)  NOT NULL UNIQUE,
  referred_by_user_id      VARCHAR(128) REFERENCES users(id) ON DELETE SET NULL,
  base_discount_pct        INTEGER      NOT NULL DEFAULT 0 CHECK (base_discount_pct IN (0, 10)),
  device_fingerprint_hash  VARCHAR(128),
  payment_instrument_hash  VARCHAR(128),
  created_at               TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_users_no_self_referral CHECK (referred_by_user_id IS NULL OR referred_by_user_id <> id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_referral_code ON users (referral_code);
CREATE INDEX IF NOT EXISTS idx_users_normalized_email ON users (normalized_email);
CREATE INDEX IF NOT EXISTS idx_users_referred_by ON users (referred_by_user_id) WHERE referred_by_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_device_fp ON users (device_fingerprint_hash) WHERE device_fingerprint_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_payment_hash ON users (payment_instrument_hash) WHERE payment_instrument_hash IS NOT NULL;

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- ----------------------------------------------------------------------------
-- 2. REFERRALS
-- Tracks parent (A) -> child (B) referral lifecycle. Rewards are strictly
-- payment-gated: only status = 'ACTIVE' contributes +30% to parent's discount.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS referrals (
  id                         UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id                VARCHAR(128) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  referred_user_id           VARCHAR(128) NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  status                     VARCHAR(24)  NOT NULL DEFAULT 'PENDING_PAYMENT'
                             CHECK (status IN ('PENDING_PAYMENT', 'ACTIVE', 'CANCELED', 'PAYMENT_FAILED')),
  discount_contribution_pct  INTEGER      NOT NULL DEFAULT 30 CHECK (discount_contribution_pct = 30),
  attribution_source         VARCHAR(32)  NOT NULL DEFAULT 'DEEP_LINK'
                             CHECK (attribution_source IN ('DEEP_LINK', 'CHECKOUT_CODE')),
  activated_at               TIMESTAMPTZ,
  deactivated_at             TIMESTAMPTZ,
  created_at                 TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at                 TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_referrals_not_self CHECK (referrer_id <> referred_user_id)
);

CREATE INDEX IF NOT EXISTS idx_referrals_referrer_id ON referrals (referrer_id);
CREATE INDEX IF NOT EXISTS idx_referrals_referrer_active ON referrals (referrer_id, status) WHERE status = 'ACTIVE';

CREATE TRIGGER trg_referrals_updated_at
  BEFORE UPDATE ON referrals
  FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- ----------------------------------------------------------------------------
-- 3. USER BILLING STATE
-- Authoritative next-cycle billing breakdown locked via SELECT ... FOR UPDATE
-- during every webhook transition so concurrent events remain strictly ACID.
-- Tax rule: GST/tax is computed on full gross plan_base_amount while discount
-- percentage deducts from plan_base_amount (capped at 100%).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_billing_state (
  user_id                    VARCHAR(128)  PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  provider                   VARCHAR(24)   NOT NULL DEFAULT 'DODO'
                             CHECK (provider IN ('DODO', 'APPLE_IAP', 'GOOGLE_PLAY')),
  provider_subscription_id   VARCHAR(191),
  currency                   VARCHAR(8)    NOT NULL DEFAULT 'INR',
  plan_id                    VARCHAR(64)   NOT NULL DEFAULT 'pro_monthly',
  plan_base_amount           NUMERIC(12,2) NOT NULL DEFAULT 500.00 CHECK (plan_base_amount >= 0),
  active_referral_count      INTEGER       NOT NULL DEFAULT 0 CHECK (active_referral_count >= 0),
  effective_discount_pct     INTEGER       NOT NULL DEFAULT 0 CHECK (effective_discount_pct BETWEEN 0 AND 100),
  next_cycle_discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (next_cycle_discount_amount >= 0),
  next_cycle_discounted_base NUMERIC(12,2) NOT NULL DEFAULT 500.00 CHECK (next_cycle_discounted_base >= 0),
  tax_rate_pct               NUMERIC(5,2)  NOT NULL DEFAULT 18.00 CHECK (tax_rate_pct >= 0),
  next_cycle_tax_amount      NUMERIC(12,2) NOT NULL DEFAULT 90.00 CHECK (next_cycle_tax_amount >= 0),
  platform_fee               NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (platform_fee >= 0),
  next_cycle_payable_amount  NUMERIC(12,2) NOT NULL DEFAULT 590.00 CHECK (next_cycle_payable_amount >= 0),
  next_billing_date          TIMESTAMPTZ,
  updated_at                 TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_billing_provider_sub
  ON user_billing_state (provider, provider_subscription_id)
  WHERE provider_subscription_id IS NOT NULL;

CREATE TRIGGER trg_user_billing_state_updated_at
  BEFORE UPDATE ON user_billing_state
  FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- ----------------------------------------------------------------------------
-- 4. BILLING INVOICES / LINE-ITEM LEDGER
-- Immutable line-item financial breakdown per billing calculation & invoice
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS billing_invoices (
  id                     UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                VARCHAR(128)  NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider               VARCHAR(24)   NOT NULL CHECK (provider IN ('DODO', 'APPLE_IAP', 'GOOGLE_PLAY')),
  provider_invoice_id    VARCHAR(191),
  currency               VARCHAR(8)    NOT NULL DEFAULT 'INR',
  base_amount            NUMERIC(12,2) NOT NULL CHECK (base_amount >= 0),
  discount_pct           INTEGER       NOT NULL CHECK (discount_pct BETWEEN 0 AND 100),
  discount_amount        NUMERIC(12,2) NOT NULL CHECK (discount_amount >= 0),
  discounted_base        NUMERIC(12,2) NOT NULL CHECK (discounted_base >= 0),
  tax_rate_pct           NUMERIC(5,2)  NOT NULL DEFAULT 18.00,
  tax_amount             NUMERIC(12,2) NOT NULL CHECK (tax_amount >= 0),
  platform_fee           NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (platform_fee >= 0),
  net_payable            NUMERIC(12,2) NOT NULL CHECK (net_payable >= 0),
  status                 VARCHAR(24)   NOT NULL DEFAULT 'PREVIEW'
                         CHECK (status IN ('PREVIEW', 'PAID', 'FAILED', 'REFUNDED')),
  created_at             TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_billing_invoices_user_created
  ON billing_invoices (user_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 5. DISCOUNT AUDIT LOGS
-- Full immutable audit trail of every referral discount recalculation
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS discount_audit_logs (
  id                      UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 VARCHAR(128)  NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  trigger_referral_id     UUID          REFERENCES referrals(id) ON DELETE SET NULL,
  event_reason            VARCHAR(32)   NOT NULL
                          CHECK (event_reason IN (
                            'REFERRAL_ACTIVATED',
                            'REFERRAL_CANCELED',
                            'REFERRAL_PAYMENT_FAILED',
                            'REFERRAL_REACTIVATED'
                          )),
  previous_discount_pct   INTEGER       NOT NULL CHECK (previous_discount_pct BETWEEN 0 AND 100),
  new_discount_pct        INTEGER       NOT NULL CHECK (new_discount_pct BETWEEN 0 AND 100),
  previous_payable_amount NUMERIC(12,2),
  new_payable_amount      NUMERIC(12,2),
  created_at              TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_discount_audit_user_created
  ON discount_audit_logs (user_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 6. NOTIFICATIONS
-- Unified in-app inbox for Settings -> Notifications (Referrals, Payments, Support)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
  id            UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       VARCHAR(128) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category      VARCHAR(24)  NOT NULL CHECK (category IN ('REFERRAL', 'PAYMENT', 'SUPPORT')),
  event_type    VARCHAR(36)  NOT NULL CHECK (event_type IN (
                  'REFERRAL_SIGNED_UP',
                  'REFERRAL_PAID',
                  'DISCOUNT_INCREASED',
                  'DISCOUNT_REVOKED',
                  'PAYMENT_CONFIRMED',
                  'PAYMENT_FAILED',
                  'COMPLAINT_REGISTERED',
                  'COMPLAINT_RESOLVED'
                )),
  title         VARCHAR(180) NOT NULL,
  message       TEXT         NOT NULL,
  metadata_json JSONB        NOT NULL DEFAULT '{}'::jsonb,
  is_read       BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON notifications (user_id, is_read)
  WHERE is_read = FALSE;

-- ----------------------------------------------------------------------------
-- 7. WEBHOOK EVENTS (IDEMPOTENCY REGISTRY)
-- Insert event_id first inside transaction; duplicate PK immediately skips
-- re-processing so retried Dodo / RevenueCat webhooks never double-apply/revoke.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS webhook_events (
  event_id     VARCHAR(191) PRIMARY KEY,
  provider     VARCHAR(24)  NOT NULL CHECK (provider IN ('DODO', 'REVENUECAT')),
  event_type   VARCHAR(64)  NOT NULL,
  payload_json JSONB        NOT NULL DEFAULT '{}'::jsonb,
  status       VARCHAR(24)  NOT NULL DEFAULT 'PROCESSED' CHECK (status IN ('PROCESSED', 'IGNORED')),
  processed_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_webhook_events_provider_processed
  ON webhook_events (provider, processed_at DESC);

COMMIT;
