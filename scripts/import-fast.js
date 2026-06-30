const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { execSync } = require('child_process');

const mysqlBin = 'D:/phpstudy_pro/Extensions/MySQL8.0.12/bin/mysql.exe';

function query(sql) {
  return execSync(
    `${mysqlBin} -u root -proot --default-character-set=utf8mb4 nocobase -e "${sql.replace(/"/g, '\\"')}"`,
    { encoding: 'utf8', stdio: 'pipe' },
  );
}

function esc(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return String(val);
  return "'" + String(val).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n') + "'";
}

async function main() {
  const file = process.argv[2] || path.join(__dirname, '..', 'merged_all(1).jsonl');
  console.log('Reading:', file);

  // 1. Parse all products (streaming, no memory issue)
  const products = [];
  const rl = readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity });
  for await (const line of rl) {
    try {
      const row = JSON.parse(line);
      if (row.product_data)
        for (const p of row.product_data) {
          if (!p.code || p.code.trim() === '') continue; // 跳过无 ASIN 的数据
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
    } catch (e) {}
  }
  console.log(`Parsed ${products.length} products`);

  // 2. Load existing ASINs + prices
  const existing = new Map();
  const rows = query('SELECT asin, standard_price, shipping_fee FROM amazon_products').trim().split('\n').slice(1);
  for (const row of rows) {
    const parts = row.split('\t');
    const asin = parts[0];
    if (asin) existing.set(asin, { price: parseFloat(parts[1]) || 0, shipping: parseFloat(parts[2]) || 0 });
  }
  console.log(`Existing in DB: ${existing.size}`);

  // 3. Build all SQL in memory, then write once
  let sql = 'START TRANSACTION;\n';
  const newProducts = [];
  let newCount = 0,
    updateCount = 0,
    priceChangeCount = 0,
    shippingChangeCount = 0;

  // 去重：同一批次内相同 ASIN 只处理第一次
  const seen = new Set();
  let dupCount = 0;
  const dupList = [];
  for (const p of products) {
    if (seen.has(p.asin)) {
      dupCount++;
      dupList.push(p.asin);
      continue;
    }
    seen.add(p.asin);

    if (existing.has(p.asin)) {
      const old = existing.get(p.asin);
      const newPrice = p.standard_price;
      const newShipping = p.shipping_fee;
      let changed = false,
        setParts = [];

      if (newPrice > 0 && Math.abs(old.price - newPrice) > 0.01) {
        const newMsrp = p.msrp > 0 ? p.msrp : old.price;
        setParts.push(`previous_price=${old.price}`, `msrp=${newMsrp}`, `standard_price=${newPrice}`);
        priceChangeCount++;
        changed = true;
      }
      if (newShipping > 0 && Math.abs(old.shipping - newShipping) > 0.01) {
        setParts.push(`previous_shipping_fee=${old.shipping}`, `shipping_fee=${newShipping}`);
        shippingChangeCount++;
        changed = true;
      }
      if (changed) {
        setParts.push(
          `title=${esc(p.title)}`,
          `brand=${esc(p.brand)}`,
          `seller_name=${esc(p.seller_name)}`,
          `quantity=${p.quantity}`,
          `status=${esc(p.status)}`,
          `delivery_info=${esc(p.delivery_info)}`,
          `delivery_time=${esc(p.delivery_time)}`,
          `product_url=${esc(p.product_url)}`,
          `country=${esc(p.country)}`,
          `stock_info=${esc(p.stock_info)}`,
          `region=${esc(p.region)}`,
          `return_policy=${esc(p.return_policy)}`,
          `has_cart=${esc(p.has_cart)}`,
          `is_self_operated=${esc(p.is_self_operated)}`,
          `is_available=${esc(p.is_available)}`,
          `rating=${esc(p.rating)}`,
          `image_url=${esc(p.image_url)}`,
        );
        sql += `UPDATE amazon_products SET ${setParts.join(', ')}, updated_at=NOW() WHERE asin=${esc(p.asin)};\n`;
      } else {
        sql += `UPDATE amazon_products SET title=${esc(p.title)}, quantity=${p.quantity}, status=${esc(
          p.status,
        )}, delivery_info=${esc(p.delivery_info)}, delivery_time=${esc(
          p.delivery_time,
        )}, updated_at=NOW() WHERE asin=${esc(p.asin)};\n`;
      }
      updateCount++;
    } else {
      newProducts.push(p);
      newCount++;
    }
  }

  // Batch INSERTs for new products
  const fields = `product_id,asin,title,brand,seller_name,standard_price,previous_price,quantity,ship_type,status,delivery_info,delivery_time,product_url,country,stock_info,msrp,region,return_policy,has_cart,is_self_operated,is_available,shipping_fee,rating,image_url,is_parent,remark,catalog_name,created_at,updated_at`;
  for (let i = 0; i < newProducts.length; i += 100) {
    const batch = newProducts.slice(i, i + 100);
    const values = batch
      .map((p) => {
        // previous_price 为空时不写 0，保持 NULL
        const vals = [
          p.product_id,
          p.asin,
          p.title,
          p.brand,
          p.seller_name,
          p.standard_price,
          null,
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
          .map(esc)
          .join(',');
        return `(${vals},NOW(),NOW())`;
      })
      .join(',\n');
    sql += `INSERT INTO amazon_products (${fields}) VALUES ${values};\n`;
  }

  sql += 'COMMIT;\n';

  const sqlFile = path.join(__dirname, '..', 'batch-import.sql');
  fs.writeFileSync(sqlFile, sql, 'utf8');
  console.log(`SQL written: ${sqlFile} (${(sql.length / 1024 / 1024).toFixed(1)}MB)`);
  console.log(`Updates: ${updateCount} (${priceChangeCount} price changes), New: ${newCount}, Duplicates: ${dupCount}`);
  if (dupCount > 0) {
    const dupFile = path.join(__dirname, '..', 'duplicates.log');
    fs.writeFileSync(dupFile, dupList.join('\n'), 'utf8');
    console.log(`Duplicates written to: ${dupFile}`);
  }

  // 4. Execute single SQL file
  console.log('Executing...');
  execSync(`${mysqlBin} -u root -proot --default-character-set=utf8mb4 nocobase < "${sqlFile}"`, {
    stdio: 'inherit',
    maxBuffer: 100 * 1024 * 1024,
  });

  const total = query('SELECT COUNT(*) FROM amazon_products').trim().split('\n')[1].replace('\t', ' ');
  console.log(
    `\n=== DONE === Total: ${total} | New: ${newCount} | Updated: ${updateCount} (${priceChangeCount} price changes, ${shippingChangeCount} shipping changes)`,
  );
}

main().catch((e) => console.error(e));
