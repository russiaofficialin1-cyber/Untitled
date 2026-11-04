-- =============================================================
-- KRYOFALCON migration 007: delivery zones, rates, shipments
-- Hub city: Aligarh. All zones/rates admin-defined, no paid maps API.
-- =============================================================

CREATE TABLE IF NOT EXISTS delivery_zones (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(120) NOT NULL,
  slug        VARCHAR(140) NOT NULL,
  description VARCHAR(400) NULL,
  distance_min_km DECIMAL(6,1) NOT NULL DEFAULT 0,
  distance_max_km DECIMAL(6,1) NOT NULL DEFAULT 0,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  sort_order  INT NOT NULL DEFAULT 0,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_zone_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS delivery_cities (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  zone_id     INT UNSIGNED NULL,
  name        VARCHAR(120) NOT NULL,
  slug        VARCHAR(140) NOT NULL,
  state       VARCHAR(120) NOT NULL DEFAULT 'Uttar Pradesh',
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  is_remote   TINYINT(1) NOT NULL DEFAULT 0,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_city_slug (slug),
  KEY idx_city_zone (zone_id),
  CONSTRAINT fk_city_zone FOREIGN KEY (zone_id) REFERENCES delivery_zones(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS delivery_pincodes (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  city_id    INT UNSIGNED NOT NULL,
  pincode    VARCHAR(6) NOT NULL,
  is_active  TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pincode (pincode),
  KEY idx_pin_city (city_id),
  CONSTRAINT fk_pin_city FOREIGN KEY (city_id) REFERENCES delivery_cities(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS delivery_rates (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  zone_id        INT UNSIGNED NOT NULL,
  transport_type VARCHAR(30) NOT NULL DEFAULT 'standard',  -- standard | dedicated | premium
  base_charge    DECIMAL(10,2) NOT NULL DEFAULT 0,
  per_carton_charge DECIMAL(10,2) NOT NULL DEFAULT 0,
  per_kg_charge  DECIMAL(10,2) NOT NULL DEFAULT 0,
  free_cartons_from INT UNSIGNED NULL,
  min_charge     DECIMAL(10,2) NOT NULL DEFAULT 0,
  remote_surcharge DECIMAL(10,2) NOT NULL DEFAULT 0,
  urgent_surcharge_pct DECIMAL(5,2) NOT NULL DEFAULT 0,
  loading_unloading_per_carton DECIMAL(10,2) NOT NULL DEFAULT 0,
  eta_days_min   INT NOT NULL DEFAULT 1,
  eta_days_max   INT NOT NULL DEFAULT 3,
  is_active      TINYINT(1) NOT NULL DEFAULT 1,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_zone_transport (zone_id, transport_type),
  CONSTRAINT fk_rate_zone FOREIGN KEY (zone_id) REFERENCES delivery_zones(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS shipments (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  shipment_number VARCHAR(40) NOT NULL,
  order_id       BIGINT UNSIGNED NOT NULL,
  zone_id        INT UNSIGNED NULL,
  status         VARCHAR(30) NOT NULL DEFAULT 'dispatch_ready',
                 -- dispatch_ready | dispatched | in_transit | out_for_delivery | delivered | returned
  transport_type VARCHAR(30) NULL,
  vehicle_no     VARCHAR(40) NULL,
  driver_name    VARCHAR(120) NULL,
  driver_phone   VARCHAR(25) NULL,
  courier_name   VARCHAR(120) NULL,
  tracking_ref   VARCHAR(120) NULL,
  total_cartons  INT UNSIGNED NOT NULL DEFAULT 0,
  total_weight_kg DECIMAL(10,2) NULL,
  dispatched_at  DATETIME NULL,
  delivered_at   DATETIME NULL,
  notes          TEXT NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_shipment_number (shipment_number),
  KEY idx_ship_order (order_id),
  CONSTRAINT fk_ship_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_ship_zone FOREIGN KEY (zone_id) REFERENCES delivery_zones(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS shipment_items (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  shipment_id BIGINT UNSIGNED NOT NULL,
  order_item_id BIGINT UNSIGNED NULL,
  description VARCHAR(255) NOT NULL,
  cartons     INT UNSIGNED NOT NULL DEFAULT 0,
  units       INT UNSIGNED NOT NULL DEFAULT 0,
  weight_kg   DECIMAL(10,2) NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_si_shipment (shipment_id),
  CONSTRAINT fk_si_shipment FOREIGN KEY (shipment_id) REFERENCES shipments(id) ON DELETE CASCADE,
  CONSTRAINT fk_si_order_item FOREIGN KEY (order_item_id) REFERENCES order_items(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS delivery_status_history (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  shipment_id BIGINT UNSIGNED NOT NULL,
  from_status VARCHAR(30) NULL,
  to_status   VARCHAR(30) NOT NULL,
  location    VARCHAR(190) NULL,
  note        VARCHAR(400) NULL,
  actor_type  VARCHAR(20) NOT NULL DEFAULT 'admin',
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_dsh_shipment (shipment_id),
  CONSTRAINT fk_dsh_shipment FOREIGN KEY (shipment_id) REFERENCES shipments(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
