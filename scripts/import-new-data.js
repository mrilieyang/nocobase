const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { execSync } = require('child_process');

const mysqlBin = 'D:/phpstudy_pro/Extensions/MySQL8.0.12/bin/mysql.exe';

function escape(val) {
  if (typeof val === 'number') return String(val);
  if (val === null || val === undefined) return 'NULL';
  return "'" + String(val).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
}

function query(sql) {
  try {
    return execSync(
      `${mysqlBin} -u root -proot --default-character-set=utf8mb4 nocobase -e "${sql.replace(/"/g, '\\"')}"`,
      { encoding: 'utf8', stdio: 'pipe' },
    );
  } catch (e) {
    return '';
  }
}

async function main() {
  const file = path.join(__dirname, '..', 'merged_all(1).jsonl');
  const products = [];
  const rl = readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity });

  for await (const line of rl) {
    try {
      const row = JSON.parse(line);
      if (row.product_data) {
        for (const p of row.product_data) {
          products.push({
            product_id: p.ID || '',
            asin: p.code || '',
            title: p.title || '',
            brand: p.brand || '',
            seller_name: p.seller_name || '',
            standard_price: parseFloat(p.standard_price) || 0,
            quantity: parseInt(p.quantity) || 0,
            ship_type: p['发货类型'] || '',
            status: p['状态'] || '',
            delivery_info: p['配送信息'] || '',
            delivery_time: p['配送时间'] || '',
            product_url: p.purchase || '',
            country: p['国家'] || '',
            stock_info: p['可售信息'] || '',
            msrp: parseFloat(p.msrp) || 0,
            region: p['收货地区'] || '',
            return_policy: p['退货政策'] || '',
            has_cart: p['有无购物车'] || '',
            is_self_operated: p['是否自营'] || '',
            is_available: p['是否可售'] || '',
            shipping_fee: parseFloat(p['参考运费']) || 0,
            rating: p['评分'] || '',
            image_url: p.product_image_url1 || '',
            is_parent: p.is_child || '',
            remark: p.remarker || '',
            catalog_name: JSON.stringify(p.catalog_name || []),
          });
        }
      }
    } catch (e) {
      /* skip bad lines */
    }
  }

  console.log(`Parsed ${products.length} products from merged_all(1).jsonl`);

  let newCount = 0,
    updateCount = 0,
    priceChangeCount = 0;

  for (const p of products) {
    // Check if ASIN exists
    const result = query(
      `SELECT id, standard_price FROM amazon_products WHERE asin='${p.asin.replace(/'/g, "\\'")}' LIMIT 1`,
    );
    const lines = result.trim().split('\n');

    if (lines.length > 1) {
      // Product exists
      const parts = lines[1].split('\t');
      const oldPrice = parseFloat(parts[1]) || 0;

      if (Math.abs(oldPrice - p.standard_price) > 0.01) {
        // Price changed
        query(`UPDATE amazon_products SET
          previous_price=${oldPrice},
          standard_price=${p.standard_price},
          quantity=${p.quantity},
          title=${escape(p.title)},
          brand=${escape(p.brand)},
          seller_name=${escape(p.seller_name)},
          ship_type=${escape(p.ship_type)},
          status=${escape(p.status)},
          delivery_info=${escape(p.delivery_info)},
          delivery_time=${escape(p.delivery_time)},
          product_url=${escape(p.product_url)},
          country=${escape(p.country)},
          stock_info=${escape(p.stock_info)},
          msrp=${p.msrp},
          region=${escape(p.region)},
          return_policy=${escape(p.return_policy)},
          has_cart=${escape(p.has_cart)},
          is_self_operated=${escape(p.is_self_operated)},
          is_available=${escape(p.is_available)},
          shipping_fee=${p.shipping_fee},
          rating=${escape(p.rating)},
          image_url=${escape(p.image_url)},
          is_parent=${escape(p.is_parent)},
          remark=${escape(p.remark)},
          catalog_name=${escape(p.catalog_name)},
          updated_at=NOW()
          WHERE asin=${escape(p.asin)}`);
        priceChangeCount++;
      } else {
        // Update non-price fields only
        query(`UPDATE amazon_products SET
          quantity=${p.quantity},
          title=${escape(p.title)},
          brand=${escape(p.brand)},
          seller_name=${escape(p.seller_name)},
          status=${escape(p.status)},
          stock_info=${escape(p.stock_info)},
          delivery_info=${escape(p.delivery_info)},
          updated_at=NOW()
          WHERE asin=${escape(p.asin)}`);
      }
      updateCount++;
    } else {
      // New product - INSERT
      const fields =
        'product_id,asin,title,brand,seller_name,standard_price,previous_price,quantity,ship_type,status,delivery_info,delivery_time,product_url,country,stock_info,msrp,region,return_policy,has_cart,is_self_operated,is_available,shipping_fee,rating,image_url,is_parent,remark,catalog_name,created_at,updated_at';
      const values = [
        p.product_id,
        p.asin,
        p.title,
        p.brand,
        p.seller_name,
        p.standard_price,
        0,
        p.quantity,
        p.ship_type,
        p.status,
        p.delivery_info,
        p.delivery_time,
        p.product_url,
        p.country,
        p.stock_info,
        p.msrp,
        p.region,
        p.return_policy,
        p.has_cart,
        p.is_self_operated,
        p.is_available,
        p.shipping_fee,
        p.rating,
        p.image_url,
        p.is_parent,
        p.remark,
        p.catalog_name,
      ]
        .map(escape)
        .join(',');
      query(`INSERT INTO amazon_products (${fields}) VALUES (${values},NOW(),NOW())`);
      newCount++;
    }
  }

  const total = query('SELECT COUNT(*) FROM amazon_products').trim().split('\n')[1];
  console.log(`\n=== Import Complete ===`);
  console.log(`Total rows: ${total.replace('\t', ' ')}`);
  console.log(`New products: ${newCount}`);
  console.log(`Updated: ${updateCount} (${priceChangeCount} price changes)`);
}

main().catch((e) => console.error(e));
