const fs = require('fs');
const path = require('path');
const http = require('http');
const readline = require('readline');

const token =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOjEsInRlbXAiOnRydWUsImlhdCI6MTc4MTU5MDYwNSwic2lnbkluVGltZSI6MTc4MTU5MDYwNTE0OCwiZXhwIjoxNzgxNjc3MDA1LCJqdGkiOiI3MWMyMWM2MC1kNWYxLTQ2ZDQtOWZhYy0zMTYyNmI4MzU2ZTUifQ.N1ULdBdvJLo6QYWC9LmrlNu7exc6cI5U7BKVVyQiR7U';

function api(m, p, b) {
  return new Promise((res, rej) => {
    const s = b ? JSON.stringify(b) : null;
    const o = {
      hostname: 'localhost',
      port: 13000,
      path: p,
      method: m,
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json; charset=utf-8',
        'X-Authenticator': 'basic',
      },
    };
    const r = http.request(o, (rs) => {
      let d = '';
      rs.on('data', (c) => (d += c));
      rs.on('end', () => {
        try {
          res(JSON.parse(d));
        } catch (e) {
          res(d);
        }
      });
    });
    r.on('error', rej);
    if (s) r.write(s);
    r.end();
  });
}

// Field definitions from ys.json - map Chinese name to DB column + type
const fields = [
  {
    name: 'id',
    type: 'bigInt',
    autoIncrement: true,
    primaryKey: true,
    title: 'ID',
    interface: 'integer',
    ui: { 'x-read-pretty': true },
  },
  { name: 'product_id', type: 'string', title: '产品ID', interface: 'input', ui: {} },
  { name: 'asin', type: 'string', title: 'ASIN', interface: 'input', ui: {} },
  { name: 'standard_price', type: 'double', title: 'BuyBox价格', interface: 'number', ui: {} },
  { name: 'quantity', type: 'integer', title: '可售数量', interface: 'integer', ui: {} },
  { name: 'ship_type', type: 'string', title: '发货类型', interface: 'input', ui: {} },
  { name: 'status', type: 'string', title: '状态', interface: 'input', ui: {} },
  { name: 'delivery_info', type: 'string', title: '配送信息', interface: 'textarea', ui: {} },
  { name: 'delivery_time', type: 'string', title: '配送时间', interface: 'input', ui: {} },
  { name: 'product_url', type: 'string', title: '产品网址', interface: 'url', ui: {} },
  { name: 'country', type: 'string', title: '国家', interface: 'input', ui: {} },
  { name: 'stock_info', type: 'string', title: '可售信息', interface: 'input', ui: {} },
  { name: 'msrp', type: 'double', title: '原价', interface: 'number', ui: {} },
  { name: 'region', type: 'string', title: '收货地区', interface: 'input', ui: {} },
  { name: 'brand', type: 'string', title: '品牌', interface: 'input', ui: {} },
  { name: 'return_policy', type: 'string', title: '退货政策', interface: 'textarea', ui: {} },
  { name: 'has_cart', type: 'string', title: '有无购物车', interface: 'input', ui: {} },
  { name: 'is_self_operated', type: 'string', title: '是否自营', interface: 'input', ui: {} },
  { name: 'is_available', type: 'string', title: '是否可售', interface: 'input', ui: {} },
  { name: 'shipping_fee', type: 'double', title: '参考运费', interface: 'number', ui: {} },
  { name: 'rating', type: 'string', title: '评分', interface: 'input', ui: {} },
  { name: 'title', type: 'text', title: '产品名称', interface: 'textarea', ui: {} },
  {
    name: 'image_url',
    type: 'text',
    title: '高清图地址',
    interface: 'attachment',
    ui: { 'x-component': 'Input', 'x-component-props': {} },
  },
  { name: 'seller_name', type: 'string', title: '卖家名称', interface: 'input', ui: {} },
  { name: 'is_parent', type: 'string', title: '型号', interface: 'input', ui: {} },
  { name: 'remark', type: 'text', title: '备注', interface: 'textarea', ui: {} },
  { name: 'catalog_name', type: 'json', title: '分类', interface: 'json', ui: {} },
  { name: 'msrp', type: 'string', key: 'msrp', skipTable: true }, // handled above
];

// Deduplicate fields by name
const seen = new Set();
const uniqueFields = [];
for (const f of fields) {
  if (!seen.has(f.name)) {
    seen.add(f.name);
    uniqueFields.push(f);
  }
}

async function main() {
  // 1. Parse merged_all.jsonl
  console.log('Parsing merged_all.jsonl...');
  const products = [];
  const rl = readline.createInterface({
    input: fs.createReadStream(path.join(__dirname, '..', 'merged_all.jsonl')),
    crlfDelay: Infinity,
  });
  for await (const line of rl) {
    try {
      const row = JSON.parse(line);
      if (row.product_data && Array.isArray(row.product_data)) {
        for (const p of row.product_data) {
          products.push({
            product_id: p.ID,
            asin: p.code,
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
            brand: p.brand || '',
            return_policy: p['退货政策'] || '',
            has_cart: p['有无购物车'] || '',
            is_self_operated: p['是否自营'] || '',
            is_available: p['是否可售'] || '',
            shipping_fee: parseFloat(p['参考运费']) || 0,
            rating: p['评分'] || '',
            title: p.title || '',
            image_url: p.product_image_url1 || '',
            seller_name: p.seller_name || '',
            is_parent: p.is_child || '',
            remark: p.remarker || '',
            catalog_name: JSON.stringify(p.catalog_name || []),
          });
        }
      }
    } catch (e) {}
  }
  console.log(`Parsed ${products.length} products`);

  // 2. Drop old NocoBase collection
  console.log('\nDropping old collection...');
  try {
    await api('POST', '/api/collections:destroy?filterByTk=taobao_products');
  } catch (e) {}
  console.log('Old collection removed');

  // 3. Create new table via SQL
  console.log('Creating new table...');
  const mysql = require('child_process').execSync;
  const columns = uniqueFields
    .filter((f) => f.name !== 'id')
    .map((f) => {
      let colType = 'VARCHAR(500)';
      if (f.type === 'bigInt') colType = 'BIGINT AUTO_INCREMENT';
      else if (f.type === 'double') colType = 'DOUBLE';
      else if (f.type === 'integer') colType = 'INT';
      else if (f.type === 'text') colType = 'TEXT';
      else if (f.type === 'json') colType = 'JSON';
      return `\`${f.name}\` ${colType}`;
    })
    .join(',\n  ');

  const sql = `
DROP TABLE IF EXISTS nocobase.amazon_products;
CREATE TABLE nocobase.amazon_products (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  ${columns}
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
`;

  fs.writeFileSync(path.join(__dirname, 'import-tmp.sql'), sql);
  require('child_process').execSync(
    'D:/phpstudy_pro/Extensions/MySQL8.0.12/bin/mysql.exe -u root -proot --default-character-set=utf8mb4 < ' +
      path.join(__dirname, 'import-tmp.sql'),
    { stdio: 'inherit' },
  );
  console.log('Table created');

  // 4. Insert data
  console.log('Inserting data...');
  const keys = uniqueFields.filter((f) => f.name !== 'id').map((f) => f.name);
  const batchSize = 50;
  for (let i = 0; i < products.length; i += batchSize) {
    const batch = products.slice(i, i + batchSize);
    const values = batch
      .map((p) => {
        const vals = keys.map((k) => {
          const v = p[k];
          if (v === null || v === undefined) return 'NULL';
          const escaped = String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
          return `'${escaped}'`;
        });
        return `(${vals.join(',')})`;
      })
      .join(',\n');
    const insertSQL = `INSERT INTO nocobase.amazon_products (${keys.join(',')}) VALUES ${values};`;
    fs.writeFileSync(path.join(__dirname, 'insert-tmp.sql'), insertSQL);
    require('child_process').execSync(
      'D:/phpstudy_pro/Extensions/MySQL8.0.12/bin/mysql.exe -u root -proot --default-character-set=utf8mb4 nocobase < ' +
        path.join(__dirname, 'insert-tmp.sql'),
      { stdio: 'inherit' },
    );
    console.log(`  Batch ${i / batchSize + 1}: ${batch.length} rows`);
  }

  // 5. Create NocoBase collection pointing to amazon_products
  console.log('\nCreating NocoBase collection...');
  const collectionFields = uniqueFields
    .map((f) => ({
      name: f.name,
      type: f.type,
      interface: f.interface,
      primaryKey: f.name === 'id',
      autoIncrement: f.name === 'id',
      allowNull: f.name !== 'id',
      uiSchema: {
        type: f.type === 'double' || f.type === 'integer' || f.type === 'bigInt' ? 'number' : 'string',
        title: f.title,
        'x-component': f.type === 'number' || f.type === 'double' ? 'InputNumber' : 'Input',
        ...(f.ui || {}),
      },
    }))
    .filter((f) => f.name !== 'id');

  const collection = {
    name: 'taobao_products',
    title: 'Amazon商品',
    tableName: 'amazon_products',
    createdBy: false,
    updatedBy: false,
    logging: true,
    fields: [
      {
        name: 'id',
        type: 'bigInt',
        autoIncrement: true,
        primaryKey: true,
        allowNull: false,
        interface: 'integer',
        uiSchema: { type: 'number', title: 'ID', 'x-component': 'InputNumber', 'x-read-pretty': true },
      },
      ...collectionFields,
    ],
  };

  const result = await api('POST', '/api/collections:create', collection);
  if (result.errors) {
    console.log('Collection create error:', JSON.stringify(result.errors).substring(0, 500));
  } else {
    console.log('Collection created:', result.data?.name);
  }

  // Verify
  const test = await api('POST', '/api/taobao_products:list', { pageSize: 2, sort: '-id' });
  console.log('\nVerification:', test?.data?.length, 'rows');
  if (test?.data?.[0]) {
    const r = test.data[0];
    console.log(
      'Sample:',
      r.title?.substring(0, 60),
      '| price:',
      r.standard_price,
      '| img:',
      (r.image_url || '').substring(0, 40),
    );
  }

  console.log('\nDone!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
