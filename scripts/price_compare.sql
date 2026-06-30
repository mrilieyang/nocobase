-- ============================================================
-- 商品价格比对 Skill
-- 用法: 每次将新采集数据写入 taobao_products_staging 后，调用此过程
--
-- 1. CREATE staging 表（首次执行，之后跳过）
-- 2. 你导入新数据到 staging
-- 3. CALL price_compare('batch-20260618')
-- ============================================================

-- 创建 staging 表（与 shop_db.taobao_products 结构一致）
CREATE TABLE IF NOT EXISTS taobao_products_staging LIKE shop_db.taobao_products;
ALTER TABLE taobao_products_staging ADD COLUMN IF NOT EXISTS batch_id VARCHAR(50);

DELIMITER $$

DROP PROCEDURE IF EXISTS price_compare$$

CREATE PROCEDURE price_compare(IN p_batch_id VARCHAR(50))
BEGIN
  DECLARE v_new_count INT DEFAULT 0;
  DECLARE v_update_count INT DEFAULT 0;
  DECLARE v_total INT DEFAULT 0;

  -- 统计总数
  SELECT COUNT(*) INTO v_total FROM taobao_products_staging WHERE batch_id = p_batch_id;

  -- ===== 新品：staging 中有但主表没有的 → 直接插入 =====
  INSERT INTO taobao_products_data (id, keyword_title, product_desc, media_urls, price, product_url, shop_name, fetch_date, sort_order, similarity_score, created_at, updated_at)
  SELECT s.id, s.keyword_title, s.product_desc, s.media_urls, s.price, s.product_url, s.shop_name, s.fetch_date, s.sort_order, s.similarity_score, NOW(), NOW()
  FROM taobao_products_staging s
  WHERE s.batch_id = p_batch_id
    AND NOT EXISTS (SELECT 1 FROM taobao_products_data m WHERE m.id = s.id);

  SET v_new_count = ROW_COUNT();

  -- ===== 旧品：staging 和主表都有的 → 旧价移到 previous_price，更新新价 =====
  UPDATE taobao_products_data m
  JOIN taobao_products_staging s ON m.id = s.id AND s.batch_id = p_batch_id
  SET
    m.previous_price = m.price,
    m.price = s.price,
    m.keyword_title = s.keyword_title,
    m.product_desc = s.product_desc,
    m.media_urls = s.media_urls,
    m.product_url = s.product_url,
    m.shop_name = s.shop_name,
    m.fetch_date = s.fetch_date,
    m.sort_order = s.sort_order,
    m.similarity_score = s.similarity_score,
    m.updated_at = NOW()
  WHERE m.price != s.price;  -- 只更新价格有变化的

  SET v_update_count = ROW_COUNT();

  -- ===== 清理该批次 staging 数据 =====
  DELETE FROM taobao_products_staging WHERE batch_id = p_batch_id;

  -- ===== 输出结果 =====
  SELECT
    p_batch_id AS batch,
    v_total AS total_staging,
    v_new_count AS new_products,
    v_update_count AS price_changed;
END$$

DELIMITER ;
