/**
 * This file is part of the NocoBase (R) project.
 * Copyright (c) 2020-2024 NocoBase Co., Ltd.
 * Authors: NocoBase Team.
 *
 * This project is dual-licensed under AGPL-3.0 and NocoBase Commercial License.
 * For more information, please refer to: https://www.nocobase.com/agreement.
 */

import { Plugin } from '@nocobase/server';
import { Workbook } from 'exceljs';
import { koaMulter, storagePathJoin } from '@nocobase/utils';
import path from 'path';
import fs from 'fs';
import { z } from 'zod';

export class PluginCrossBorderErpServer extends Plugin {
  async afterAdd() {}

  async beforeLoad() {
    this.app.acl.registerSnippet({
      name: 'pm.erp.products',
      actions: [
        'products:*',
        'product_variants:*',
        'product_categories:*',
        'taobao_products:*',
        'erp_product_actions:*',
      ],
    });
    this.app.acl.registerSnippet({
      name: 'pm.erp.suppliers',
      actions: ['suppliers:*'],
    });
    // 为 taobao_products 集合添加显式 ACL 授权（绕过角色策略直接允许登录用户）
    this.app.acl.allow('taobao_products', ['list', 'get', 'create', 'update', 'destroy', 'searchByAsins'], 'loggedIn');
    this.app.acl.allow('erp_product_actions', ['list', 'get', 'create', 'update', 'destroy', 'check'], 'loggedIn');
    // 无条件允许 admin 角色访问（Admin 角色策略严格时需显式放行）
    this.app.acl.allow('erp_product_actions', ['*']);
    this.app.acl.allow('taobao_products', ['*']);
    // 自定义权限查询资源对所有登录用户开放
    this.app.acl.allow('erpPermissions', 'check', 'loggedIn');
  }

  async load() {
    // 批量 ASIN 搜索接口（POST），避免大批量 ASIN 在 GET URL 中导致 431/414 错误
    this.app.resourcer.registerActionHandlers({
      'taobao_products:searchByAsins': async (ctx, next) => {
        const { asins } = ctx.action.params.values || {};
        const page = Number(ctx.action.params.page) || 1;
        const pageSize = Number(ctx.action.params.pageSize) || 50;
        const sort = ctx.action.params.sort || '-id';
        if (!Array.isArray(asins) || asins.length === 0) {
          ctx.body = { rows: [], count: 0, page, pageSize };
          await next();
          return;
        }
        const repo = ctx.db.getRepository('taobao_products');
        const [rows, count] = await repo.findAndCount({
          filter: { asin: { $in: asins } },
          offset: (page - 1) * pageSize,
          limit: pageSize,
          sort: [sort],
        });
        ctx.body = { rows, count, page, pageSize };
        await next();
      },
    });

    // 自定义权限查询资源 - 独立于任何数据库集合，不会与现有资源冲突
    this.app.resourcer.define({
      name: 'erpPermissions',
      actions: {
        async check(ctx, next) {
          ctx.permission = { skip: true };
          const currentUserId = ctx.state?.currentUser?.id;
          if (!currentUserId) {
            ctx.body = { canEdit: false, canDelete: false, canImport: false };
            await next();
            return;
          }
          try {
            const repo = ctx.db.getRepository('erp_product_actions');
            const perm = await repo.findOne({ filter: { userId: currentUserId } });
            ctx.body = {
              canEdit: perm?.canEdit || false,
              canDelete: perm?.canDelete || false,
              canImport: perm?.canImport || false,
            };
          } catch {
            ctx.body = { canEdit: false, canDelete: false, canImport: false };
          }
          await next();
        },
      },
    });

    // taobao_products 编辑/删除操作的服务端权限校验中间件
    this.app.resourcer.use(async (ctx, next) => {
      const { resourceName, actionName } = ctx.action || {};
      if (resourceName !== 'taobao_products' || (actionName !== 'update' && actionName !== 'destroy')) {
        await next();
        return;
      }
      const currentUserId = ctx.state?.currentUser?.id;
      if (!currentUserId) {
        // 未认证请求放行，由标准认证中间件处理
        await next();
        return;
      }
      const roleNames: string[] = ctx.state?.currentRoles || (ctx.state?.currentRole ? [ctx.state.currentRole] : []);
      // 管理员跳过权限检查
      if (roleNames.includes('root') || roleNames.includes('admin')) {
        await next();
        return;
      }
      const permRepo = ctx.db.getRepository('erp_product_actions');
      const perm = await permRepo.findOne({ filter: { userId: currentUserId } });
      if (actionName === 'update' && !perm?.canEdit) {
        ctx.throw(403, '没有编辑权限，请联系管理员');
        return;
      }
      if (actionName === 'destroy' && !perm?.canDelete) {
        ctx.throw(403, '没有删除权限，请联系管理员');
        return;
      }
      await next();
    });

    // Public password reset API (no auth required)
    this.app.resourcer.define({
      name: 'erpPasswordReset',
      actions: {
        async findUser(ctx, next) {
          const { email } = ctx.action.params.values || {};
          const repo = ctx.db.getRepository('users');
          // Allow public access
          ctx.permission = { skip: true };
          try {
            const user = await repo.findOne({
              filter: {
                $or: [{ email }, { username: email }],
              },
            });
            if (user) {
              ctx.body = { id: user.id, email: user.email || user.username, username: user.username };
            } else {
              ctx.throw(404, '未找到该用户');
            }
          } catch (e) {
            ctx.throw(400, '查询失败');
          }
          await next();
        },
        async resetPassword(ctx, next) {
          const { id, password } = ctx.action.params.values || {};
          ctx.permission = { skip: true };
          try {
            const repo = ctx.db.getRepository('users');
            await repo.update({
              filterByTk: id,
              values: { password },
            });
            ctx.body = { success: true };
          } catch (e) {
            ctx.throw(400, '重置失败');
          }
          await next();
        },
      },
    });
    this.app.acl.allow('erpPasswordReset', '*', 'public');

    // 服务端导出含图 Excel（无浏览器内存限制，带进度）
    const exportTasks: Record<string, { progress: number; result?: string; error?: string }> = {};

    this.app.resourcer.define({
      name: 'erpExport',
      actions: {
        async excelWithImages(ctx, next) {
          const idsParam = ctx.request.query?.ids || ctx.action.params.values?.ids;
          const ids = typeof idsParam === 'string' ? idsParam.split(',').map(Number).filter(Boolean) : [];
          const keyword = ctx.request.query?.keyword || ctx.action.params.values?.keyword || '';
          const repo = ctx.db.getRepository('taobao_products');
          const filter: any = {};
          if (ids.length) {
            filter.id = { $in: ids };
          } else if (keyword) {
            const kws = String(keyword)
              .split(/[,，\s\n]+/)
              .map((s: string) => s.trim())
              .filter(Boolean);
            const isAsinToken = (text: string) => /^[A-Z0-9]{10}$/i.test(text);
            if (kws.length > 1 && kws.every(isAsinToken)) {
              filter.asin = { $in: kws };
            } else {
              filter.$or = kws.flatMap((k: string) => [
                { asin: { $includes: k } },
                { title: { $includes: k } },
                { brand: { $includes: k } },
                { seller_name: { $includes: k } },
              ]);
            }
          }
          const rows = await repo.find({ filter });

          const heads = [
            '图片',
            'ASIN',
            'BuyBox价格',
            '运费',
            '状态',
            '库存',
            '发货类型',
            '配送信息',
            '配送时间',
            '可售信息',
            '原价',
            '有无购物车',
            '是否自营',
            '是否可售',
            '品牌',
            '退货政策',
            '分类',
            '卖家',
            '上次采集价',
            '评分',
            '国家',
            '收货地区',
            '型号',
            '备注',
            '产品名称',
            '产品链接',
            '是否缺货',
            '运输方式变更',
            '运费变更',
          ];
          const fields = [
            'image_url',
            'asin',
            'standard_price',
            'shipping_fee',
            'status',
            'quantity',
            'ship_type',
            'delivery_info',
            'delivery_time',
            'stock_info',
            'msrp',
            'has_cart',
            'is_self_operated',
            'is_available',
            'brand',
            'return_policy',
            'catalog_name',
            'seller_name',
            'previous_price',
            'rating',
            'country',
            'region',
            'is_parent',
            'remark',
            'title',
            'product_url',
            'out_of_stock',
            'ship_type_changed',
            'shipping_fee_changed',
          ];

          // 收集所有图片 URL 并下载转 base64
          const imgCache: Record<string, string> = {};
          const allRows = rows.map((r: any) => (typeof r.toJSON === 'function' ? r.toJSON() : r));
          const urls = [...new Set(allRows.map((r) => r.image_url).filter(Boolean))];
          ctx.app.logger.info(`Export: ${allRows.length} rows, ${urls.length} images to download`);

          for (let i = 0; i < urls.length; i++) {
            try {
              const res = await fetch(urls[i], { signal: AbortSignal.timeout(10000) });
              if (res.ok) {
                const buf = Buffer.from(await res.arrayBuffer());
                const ext = (urls[i].split('.').pop()?.split('?')[0] || 'jpg').replace(/[^a-z]/g, '');
                imgCache[urls[i]] = `data:image/${ext || 'jpeg'};base64,${buf.toString('base64')}`;
              }
            } catch (e) {
              /* skip */
            }
          }
          ctx.app.logger.info(`Export: downloaded ${Object.keys(imgCache).length}/${urls.length} images`);

          let html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body><table border="1">`;
          html += `<tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr>`;
          for (const r of allRows) {
            html += '<tr>';
            for (const f of fields) {
              if (f === 'image_url') {
                const b64 = imgCache[r.image_url || ''];
                html += b64 ? `<td><img src="${b64}" width="80" height="80" /></td>` : `<td>${r.image_url || ''}</td>`;
              } else if (f === 'catalog_name') {
                const v = r[f];
                html += `<td>${Array.isArray(v) ? v.join(', ') : v || ''}</td>`;
              } else {
                html += `<td>${r[f] || ''}</td>`;
              }
            }
            html += '</tr>';
          }
          html += '</table></body></html>';

          ctx.set('Content-Type', 'application/vnd.ms-excel');
          ctx.set(
            'Content-Disposition',
            `attachment; filename="${encodeURIComponent(
              'Amazon_images_' + new Date().toISOString().slice(0, 10) + '.xls',
            )}"`,
          );
          ctx.body = html;
          await next();
        },

        // 带进度的导出：先返回 taskId，轮询进度，完成后下载
        async startExport(ctx, next) {
          const idsParam = ctx.request.query?.ids || ctx.action.params.values?.ids;
          const ids = typeof idsParam === 'string' ? idsParam.split(',').map(Number).filter(Boolean) : [];
          const taskId = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
          exportTasks[taskId] = { progress: 0 };

          // 异步执行导出
          (async () => {
            try {
              const repo = ctx.db.getRepository('taobao_products');
              const rows = ids.length ? await repo.find({ filter: { id: { $in: ids } } }) : await repo.find({});

              const heads = [
                '图片',
                'ASIN',
                'BuyBox价格',
                '运费',
                '状态',
                '库存',
                '发货类型',
                '配送信息',
                '配送时间',
                '可售信息',
                '原价',
                '有无购物车',
                '是否自营',
                '是否可售',
                '品牌',
                '退货政策',
                '分类',
                '卖家',
                '上次采集价',
                '评分',
                '国家',
                '收货地区',
                '型号',
                '备注',
                '产品名称',
                '产品链接',
                '是否缺货',
                '运输方式变更',
                '运费变更',
              ];
              const fields = [
                'image_url',
                'asin',
                'standard_price',
                'shipping_fee',
                'status',
                'quantity',
                'ship_type',
                'delivery_info',
                'delivery_time',
                'stock_info',
                'msrp',
                'has_cart',
                'is_self_operated',
                'is_available',
                'brand',
                'return_policy',
                'catalog_name',
                'seller_name',
                'previous_price',
                'rating',
                'country',
                'region',
                'is_parent',
                'remark',
                'title',
                'product_url',
                'out_of_stock',
                'ship_type_changed',
                'shipping_fee_changed',
              ];
              const imgCache: Record<string, string> = {};
              const urls = [
                ...new Set(rows.map((r: any) => r.image_url || r.getDataValue?.('image_url') || '').filter(Boolean)),
              ];
              const total = urls.length + rows.length;
              let done = 0;

              for (let i = 0; i < urls.length; i++) {
                try {
                  const res = await fetch(urls[i], { signal: AbortSignal.timeout(15000) });
                  if (res.ok) {
                    const buf = Buffer.from(await res.arrayBuffer());
                    const ext = urls[i].split('.').pop()?.split('?')[0] || 'jpg';
                    imgCache[urls[i]] = `data:image/${ext};base64,${buf.toString('base64')}`;
                  }
                } catch (e) {
                  /* skip */
                }
                done++;
                exportTasks[taskId]!.progress = Math.round((done / total) * 100);
              }

              let html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body><table border="1">`;
              html += `<tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr>`;
              for (const row of rows) {
                const r = row.getDataValue
                  ? Object.fromEntries(Object.keys(row.rawAttributes || {}).map((k) => [k, row.getDataValue(k)]))
                  : row;
                html += '<tr>';
                for (const f of fields) {
                  if (f === 'image_url') {
                    const b64 = imgCache[r.image_url || ''];
                    html += `<td>${b64 ? `<img src="${b64}" width="80" height="80" />` : r.image_url || ''}</td>`;
                  } else {
                    html += `<td>${r[f] || ''}</td>`;
                  }
                }
                html += '</tr>';
                done++;
                exportTasks[taskId]!.progress = Math.round((done / total) * 100);
              }
              html += '</table></body></html>';
              exportTasks[taskId]!.result = html;
              exportTasks[taskId]!.progress = 100;
            } catch (e: any) {
              exportTasks[taskId]!.error = e.message || '导出失败';
            }
          })();

          ctx.body = { taskId };
          await next();
        },

        async exportProgress(ctx, next) {
          const taskId = ctx.request.query?.taskId || ctx.action.params.values?.taskId;
          const task = exportTasks[taskId];
          if (!task) {
            ctx.body = { error: 'task not found' };
            await next();
            return;
          }
          ctx.body = { progress: task.progress, done: !!task.result || !!task.error, error: task.error };
          if (task.result || task.error) {
            setTimeout(() => delete exportTasks[taskId], 30000);
          }
          await next();
        },

        async downloadExport(ctx, next) {
          const taskId = ctx.request.query?.taskId || ctx.action.params.values?.taskId;
          const task = exportTasks[taskId];
          if (!task || !task.result) {
            ctx.throw(404, '文件已过期，请重新导出');
            return;
          }
          ctx.set('Content-Type', 'application/vnd.ms-excel');
          ctx.set(
            'Content-Disposition',
            `attachment; filename="${encodeURIComponent(
              'Amazon_images_' + new Date().toISOString().slice(0, 10) + '.xls',
            )}"`,
          );
          ctx.body = task.result;
          delete exportTasks[taskId];
          await next();
        },
      },
    });
    this.app.acl.allow('erpExport', '*');

    this.app.use(
      async (ctx, next) => {
        if (ctx.method !== 'GET' && ctx.method !== 'POST') {
          await next();
          return;
        }
        if (!ctx.path.startsWith('/api/erp-cross-border-erp/export-with-images.xlsx')) {
          await next();
          return;
        }

        ctx.withoutDataWrapping = true;
        const idsParam = ctx.method === 'POST' ? ctx.request.body?.ids : ctx.request.query?.ids;
        const ids =
          typeof idsParam === 'string'
            ? idsParam
                .split(',')
                .map((v: string) => Number(v))
                .filter(Boolean)
            : Array.isArray(idsParam)
              ? idsParam.map(Number).filter(Boolean)
              : [];
        const keyword = ctx.method === 'POST' ? ctx.request.body?.keyword || '' : ctx.request.query?.keyword || '';
        const repo = ctx.db.getRepository('taobao_products');
        const filter: any = {};
        if (ids.length) {
          filter.id = { $in: ids };
        } else if (keyword) {
          const kws = String(keyword)
            .split(/[,，\s\n]+/)
            .map((s: string) => s.trim())
            .filter(Boolean);
          const isAsinToken = (text: string) => /^[A-Z0-9]{10}$/i.test(text);
          if (kws.length > 1 && kws.every(isAsinToken)) {
            filter.asin = { $in: kws };
          } else {
            filter.$or = kws.flatMap((k: string) => [
              { asin: { $includes: k } },
              { title: { $includes: k } },
              { brand: { $includes: k } },
              { seller_name: { $includes: k } },
            ]);
          }
        }
        const rows = ids.length || keyword.length ? await repo.find({ filter }) : await repo.find({});
        const allRows = rows.map((r: any) => (typeof r.toJSON === 'function' ? r.toJSON() : r));

        const heads = [
          '图片',
          'ASIN',
          'BuyBox价格',
          '运费',
          '状态',
          '库存',
          '发货类型',
          '配送信息',
          '配送时间',
          '可售信息',
          '原价',
          '有无购物车',
          '是否自营',
          '是否可售',
          '品牌',
          '退货政策',
          '分类',
          '卖家',
          '上次采集价',
          '评分',
          '国家',
          '收货地区',
          '型号',
          '备注',
          '产品名称',
          '产品链接',
          '是否缺货',
          '运输方式变更',
          '运费变更',
        ];
        const fields = [
          'image_url',
          'asin',
          'standard_price',
          'shipping_fee',
          'status',
          'quantity',
          'ship_type',
          'delivery_info',
          'delivery_time',
          'stock_info',
          'msrp',
          'has_cart',
          'is_self_operated',
          'is_available',
          'brand',
          'return_policy',
          'catalog_name',
          'seller_name',
          'previous_price',
          'rating',
          'country',
          'region',
          'is_parent',
          'remark',
          'title',
          'product_url',
          'out_of_stock',
          'ship_type_changed',
          'shipping_fee_changed',
        ];

        const urls = [...new Set(allRows.map((r) => r.image_url).filter(Boolean))];
        const imageMap: Record<string, { buffer: Buffer; ext: string }> = {};
        const downloadImage = async (url: string) => {
          try {
            const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
            if (!res.ok) {
              return null;
            }
            const buffer = Buffer.from(await res.arrayBuffer());
            let ext = (url.split('.').pop()?.split('?')[0] || 'jpg').replace(/[^a-z]/g, '').toLowerCase();
            if (ext === 'jpg') ext = 'jpeg';
            if (!['png', 'jpeg'].includes(ext)) ext = 'jpeg';
            return { url, buffer, ext };
          } catch {
            return null;
          }
        };

        for (let i = 0; i < urls.length; i += 4) {
          const batch = urls.slice(i, i + 4);
          const results = await Promise.all(batch.map(downloadImage));
          for (const item of results) {
            if (item) {
              imageMap[item.url] = item;
            }
          }
        }

        const workbook = new Workbook();
        const worksheet = workbook.addWorksheet('商品数据');
        worksheet.columns = heads.map((head, index) => ({
          header: head,
          key: `col_${index}`,
          width: index === 1 ? 20 : 24,
        }));
        worksheet.getRow(1).height = 24;

        for (const rawRow of allRows) {
          const row = typeof rawRow.toJSON === 'function' ? rawRow.toJSON() : rawRow;
          const rowValues = fields.reduce<Record<string, any>>((acc, field, index) => {
            if (field === 'catalog_name') {
              acc[`col_${index}`] = Array.isArray(row[field]) ? row[field].join(', ') : row[field] || '';
            } else if (field === 'image_url') {
              acc[`col_${index}`] = '';
            } else {
              acc[`col_${index}`] = row[field] || '';
            }
            return acc;
          }, {});

          const excelRow = worksheet.addRow(rowValues);
          excelRow.height = 70;
          if (row.image_url && imageMap[row.image_url]) {
            const imageId = workbook.addImage({
              buffer: imageMap[row.image_url].buffer,
              extension: imageMap[row.image_url].ext,
            });
            worksheet.addImage(imageId, {
              tl: { col: 0, row: excelRow.number - 1 },
              ext: { width: 80, height: 80 },
            });
          }
        }

        const filename = `Amazon商品${ids.length ? '_选中' : ''}_含图_${new Date().toISOString().slice(0, 10)}.xlsx`;
        ctx.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        ctx.set('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
        ctx.body = await workbook.xlsx.writeBuffer();
      },
      {
        tag: 'erp-export-xlsx',
        before: 'dataSource',
      },
    );

    // === JSONL 导入（上传文件，解析，按 ASIN 匹配后更新/插入）===
    this.app.use(
      async (ctx, next) => {
        if (ctx.path !== '/api/erp-cross-border-erp/import-jsonl' || ctx.method !== 'POST') {
          await next();
          return;
        }
        ctx.withoutDataWrapping = true;

        // 权限检查：仅允许有 canImport 权限的用户导入（管理员跳过）
        const currentUserId = ctx.state?.currentUser?.id;
        if (currentUserId) {
          const roleNames = ctx.state?.currentRoles || (ctx.state?.currentRole ? [ctx.state.currentRole] : []);
          if (!roleNames.includes('root') && !roleNames.includes('admin')) {
            const permRepo = ctx.db.getRepository('erp_product_actions');
            const perm = await permRepo.findOne({ filter: { userId: currentUserId } });
            if (!perm?.canImport) {
              ctx.status = 403;
              ctx.body = { error: '没有导入权限，请联系管理员' };
              return;
            }
          }
        }

        // 解析 multipart 上传
        const m = koaMulter({ storage: koaMulter.memoryStorage() });
        await m.single('file')(ctx, () => Promise.resolve());

        if (!ctx.file) {
          ctx.status = 400;
          ctx.body = { error: '请上传JSONL文件' };
          return;
        }

        const content = ctx.file.buffer.toString('utf-8');
        const lines = content.split('\n').filter((l: string) => l.trim());
        const sequelize = ctx.db.sequelize;

        // Phase 1: 解析所有产品
        const allProducts: any[] = [];
        for (const line of lines) {
          try {
            const row = JSON.parse(line);
            if (row.product_data && Array.isArray(row.product_data)) {
              for (const p of row.product_data) {
                if (!p.code || !String(p.code).trim()) continue;
                allProducts.push({
                  asin: String(p.code).trim(),
                  product_id: p.ID || '',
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
            // skip bad lines
          }
        }

        // 同批次内相同 ASIN 去重（首次出现保留）
        const seen = new Set<string>();
        const products = allProducts.filter((p: any) => {
          if (seen.has(p.asin)) return false;
          seen.add(p.asin);
          return true;
        });

        const asins = products.map((p: any) => p.asin);
        let newCount = 0;
        let updateCount = 0;
        let priceChangeCount = 0;
        let shippingChangeCount = 0;

        if (asins.length > 0) {
          // 批量查询已有 ASIN
          const [existingRows] = await sequelize.query(
            'SELECT asin, standard_price, shipping_fee, msrp, ship_type FROM amazon_products WHERE asin IN (:asins)',
            { replacements: { asins } },
          );
          const existingMap = new Map((existingRows as any[]).map((r: any) => [r.asin, r]));

          const esc = (val: any): string => {
            if (val === null || val === undefined) return 'NULL';
            if (typeof val === 'number') return String(val);
            return "'" + String(val).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n') + "'";
          };

          const allFields =
            'product_id,asin,title,brand,seller_name,standard_price,previous_price,quantity,ship_type,status,delivery_info,delivery_time,product_url,country,stock_info,msrp,region,return_policy,has_cart,is_self_operated,is_available,shipping_fee,rating,image_url,is_parent,remark,catalog_name,out_of_stock,ship_type_changed,shipping_fee_changed,created_at,updated_at';

          const updateStatements: string[] = [];
          const insertBatches: string[][] = [];
          let currentInserts: string[] = [];

          for (const p of products) {
            const existing = existingMap.get(p.asin);

            if (existing) {
              const oldPrice = Number(existing.standard_price) || 0;
              const oldShipping = Number(existing.shipping_fee) || 0;
              const oldShipType = existing.ship_type || '';
              const hasPriceChanged = p.standard_price > 0 && Math.abs(oldPrice - p.standard_price) > 0.01;
              const hasShippingChanged = p.shipping_fee > 0 && Math.abs(oldShipping - p.shipping_fee) > 0.01;

              // 计算 3 个新字段
              const outOfStock = p.quantity === 0 ? '缺货' : '';
              const shipTypeChanged = p.ship_type && p.ship_type !== oldShipType ? '由' + oldShipType + '变更' : '';
              let shippingFeeChanged = '';
              if (hasShippingChanged) {
                const diff = p.shipping_fee - oldShipping;
                shippingFeeChanged = (diff > 0 ? '+' : '') + diff.toFixed(2);
              }

              if (hasPriceChanged || hasShippingChanged) {
                const setParts: string[] = [];
                setParts.push(`title=${esc(p.title)}`, `brand=${esc(p.brand)}`, `seller_name=${esc(p.seller_name)}`);
                setParts.push(`quantity=${p.quantity}`, `status=${esc(p.status)}`, `stock_info=${esc(p.stock_info)}`);
                setParts.push(`delivery_info=${esc(p.delivery_info)}`, `delivery_time=${esc(p.delivery_time)}`);
                setParts.push(
                  `product_url=${esc(p.product_url)}`,
                  `country=${esc(p.country)}`,
                  `region=${esc(p.region)}`,
                );
                setParts.push(`return_policy=${esc(p.return_policy)}`, `has_cart=${esc(p.has_cart)}`);
                setParts.push(`is_self_operated=${esc(p.is_self_operated)}`, `is_available=${esc(p.is_available)}`);
                setParts.push(`rating=${esc(p.rating)}`);
                setParts.push(`image_url=${esc(p.image_url)}`);
                setParts.push(`ship_type=${esc(p.ship_type)}`);
                setParts.push(`shipping_fee=${p.shipping_fee}`);
                setParts.push(`updated_at=NOW()`);

                // 3 个新字段
                setParts.push(`out_of_stock=${esc(outOfStock)}`);
                setParts.push(`ship_type_changed=${esc(shipTypeChanged)}`);
                if (hasShippingChanged) {
                  setParts.push(`shipping_fee_changed=${esc(shippingFeeChanged)}`);
                } else {
                  setParts.push(`shipping_fee_changed=''`);
                }

                if (hasPriceChanged) {
                  setParts.push(`previous_price=${oldPrice}`);
                  setParts.push(`standard_price=${p.standard_price}`);
                  // 新的 msrp 若存在则用，否则用旧价格作为原价
                  const newMsrp = p.msrp > 0 ? p.msrp : oldPrice;
                  setParts.push(`msrp=${newMsrp}`);
                  priceChangeCount++;
                }

                if (hasShippingChanged) {
                  setParts.push(`previous_shipping_fee=${oldShipping}`);
                  shippingChangeCount++;
                }

                updateStatements.push(`UPDATE amazon_products SET ${setParts.join(', ')} WHERE asin=${esc(p.asin)};`);
              } else {
                // 价格未变动，只更新基本信息 + 3 个新字段
                const outOfStock = p.quantity === 0 ? '缺货' : '';
                const shipTypeChanged = p.ship_type && p.ship_type !== oldShipType ? '由' + oldShipType + '变更' : '';
                updateStatements.push(
                  `UPDATE amazon_products SET title=${esc(p.title)}, quantity=${p.quantity}, status=${esc(
                    p.status,
                  )}, delivery_info=${esc(p.delivery_info)}, delivery_time=${esc(p.delivery_time)}, ship_type=${esc(
                    p.ship_type,
                  )}, out_of_stock=${esc(outOfStock)}, ship_type_changed=${esc(
                    shipTypeChanged,
                  )}, updated_at=NOW() WHERE asin=${esc(p.asin)};`,
                );
              }
              updateCount++;
            } else {
              // 新产品 - 插入
              const outOfStock = p.quantity === 0 ? '缺货' : '';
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
                outOfStock,
                '',
                '',
              ]
                .map(esc)
                .join(',');
              currentInserts.push(`(${vals},NOW(),NOW())`);
              if (currentInserts.length >= 100) {
                insertBatches.push(currentInserts);
                currentInserts = [];
              }
              newCount++;
            }
          }

          if (currentInserts.length > 0) {
            insertBatches.push(currentInserts);
          }

          // 在事务中执行所有写操作
          await sequelize.transaction(async (t: any) => {
            for (const stmt of updateStatements) {
              await sequelize.query(stmt, { transaction: t });
            }
            for (const batch of insertBatches) {
              await sequelize.query(`INSERT INTO amazon_products (${allFields}) VALUES ${batch.join(',')}`, {
                transaction: t,
              });
            }
          });
        }

        ctx.body = {
          total: products.length,
          new: newCount,
          updated: updateCount,
          priceChanged: priceChangeCount,
          shippingChanged: shippingChangeCount,
          duplicateSkipped: allProducts.length - products.length,
        };
      },
      {
        tag: 'erp-import-jsonl',
        before: 'dataSource',
      },
    );

    // === AI 工具注册（内联） ===
    try {
      const aiPlugin = this.app.pm.get('@nocobase/plugin-ai') as any;
      if (!aiPlugin) {
        console.log('[erp] AI plugin not enabled, skip AI tools');
      } else {
        const tm = this.app.aiManager.toolsManager;
        console.log('[erp] registering AI tools...');

        // 1. queryProducts
        tm.registerTools({
          scope: 'GENERAL',
          from: 'loader',
          defaultPermission: 'ALLOW',
          introduction: { title: '查询商品', about: '按条件查询 Amazon 商品' },
          definition: {
            name: 'erp-queryProducts',
            description: '按价格范围、品牌、关键词等条件查询 Amazon 商品列表，返回摘要信息',
            schema: z.object({
              priceMin: z.number().optional().describe('最低价格过滤'),
              priceMax: z.number().optional().describe('最高价格过滤'),
              brand: z.string().optional().describe('品牌名称'),
              keyword: z.string().optional().describe('搜索关键词'),
              outOfStock: z.boolean().optional().describe('是否只查缺货商品。true=只查缺货的'),
              shipTypeChanged: z.boolean().optional().describe('是否只查运输方式有变更的商品'),
              shippingFeeChanged: z.boolean().optional().describe('是否只查运费有变动的商品'),
              limit: z.number().optional().default(50).describe('返回条数上限，最多100'),
            }),
          },
          invoke: async (ctx: any, args: Record<string, any>, runtime: any) => {
            try {
              const sequelize = ctx.db.sequelize;
              let sql = 'SELECT * FROM amazon_products WHERE 1=1';
              const r: Record<string, any> = {};
              if (args.priceMin !== undefined) {
                sql += ' AND standard_price >= :priceMin';
                r.priceMin = args.priceMin;
              }
              if (args.priceMax !== undefined) {
                sql += ' AND standard_price <= :priceMax';
                r.priceMax = args.priceMax;
              }
              if (args.brand) {
                sql += ' AND brand LIKE :brand';
                r.brand = `%${args.brand}%`;
              }
              if (args.keyword) {
                sql += ' AND (title LIKE :kw OR asin LIKE :kw2)';
                r.kw = `%${args.keyword}%`;
                r.kw2 = `%${args.keyword}%`;
              }
              if (args.outOfStock) {
                sql += " AND out_of_stock = '缺货'";
              }
              if (args.shipTypeChanged) {
                sql += " AND ship_type_changed != '' AND ship_type_changed IS NOT NULL";
              }
              if (args.shippingFeeChanged) {
                sql += " AND shipping_fee_changed != '' AND shipping_fee_changed IS NOT NULL";
              }
              sql += ` ORDER BY standard_price DESC LIMIT ${Math.min(args.limit ?? 50, 100)}`;
              const [rows] = await sequelize.query(sql, { replacements: r });
              const records = (rows as any[]).map((x: any) => ({
                asin: x.asin,
                title: (x.title || '').slice(0, 60),
                price: x.standard_price,
                brand: x.brand,
                stock: x.quantity,
                status: x.status,
              }));
              return { status: 'success', content: JSON.stringify({ total: records.length, records }) };
            } catch (err: any) {
              return { status: 'error', content: `查询失败: ${err.message}` };
            }
          },
        });

        // 2. exportProducts（支持含图/不含图两种模式）
        tm.registerTools({
          scope: 'GENERAL',
          from: 'loader',
          defaultPermission: 'ALLOW',
          introduction: { title: '导出商品 Excel', about: '将 Amazon 商品导出为 XLSX' },
          definition: {
            name: 'erp-exportProducts',
            description: '将符合条件的 Amazon 商品导出为 XLSX 文件（支持含图和不含图两种模式），返回下载链接',
            schema: z.object({
              priceMin: z.number().optional().describe('最低价格过滤'),
              priceMax: z.number().optional().describe('最高价格过滤'),
              brand: z.string().optional().describe('品牌名称'),
              keyword: z.string().optional().describe('搜索关键词'),
              outOfStock: z.boolean().optional().describe('是否只导出缺货的商品。true=只导出缺货的'),
              shipTypeChanged: z.boolean().optional().describe('是否只导出运输方式有变更的商品'),
              shippingFeeChanged: z.boolean().optional().describe('是否只导出运费有变动的商品'),
              includeImages: z
                .boolean()
                .optional()
                .default(false)
                .describe('是否在 Excel 中嵌入商品图片。true=含图导出（较慢，需要下载所有图片）；false=仅图片链接'),
            }),
          },
          invoke: async (ctx: any, args: Record<string, any>, runtime: any) => {
            try {
              const {
                priceMin,
                priceMax,
                brand,
                keyword,
                outOfStock,
                shipTypeChanged,
                shippingFeeChanged,
                includeImages,
              } = args;
              const sequelize = ctx.db.sequelize;
              let sql = 'SELECT * FROM amazon_products WHERE 1=1';
              const bindings: Record<string, any> = {};
              if (priceMin !== undefined) {
                sql += ' AND standard_price >= :priceMin';
                bindings.priceMin = priceMin;
              }
              if (priceMax !== undefined) {
                sql += ' AND standard_price <= :priceMax';
                bindings.priceMax = priceMax;
              }
              if (brand) {
                sql += ' AND brand LIKE :brand';
                bindings.brand = `%${brand}%`;
              }
              if (keyword) {
                sql += ' AND (title LIKE :kw OR asin LIKE :kw2)';
                bindings.kw = `%${keyword}%`;
                bindings.kw2 = `%${keyword}%`;
              }
              if (outOfStock) {
                sql += " AND out_of_stock = '缺货'";
              }
              if (shipTypeChanged) {
                sql += " AND ship_type_changed != '' AND ship_type_changed IS NOT NULL";
              }
              if (shippingFeeChanged) {
                sql += " AND shipping_fee_changed != '' AND shipping_fee_changed IS NOT NULL";
              }
              sql += ' ORDER BY standard_price DESC LIMIT 10000';
              const [rows] = await sequelize.query(sql, { replacements: bindings });

              const uploadDir = storagePathJoin('uploads');
              if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

              // ---- 含图模式 ----
              if (includeImages) {
                const allRows = (rows as any[]).map((x: any) => (typeof x.toJSON === 'function' ? x.toJSON() : x));
                const urls = [...new Set(allRows.map((x: any) => x.image_url).filter(Boolean))];

                // 批量下载图片（每批4个）
                const imageMap: Record<string, { buffer: Buffer; ext: string }> = {};
                const dl = async (url: string) => {
                  try {
                    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
                    if (!res.ok) return null;
                    const buffer = Buffer.from(await res.arrayBuffer());
                    let ext = (url.split('.').pop()?.split('?')[0] || 'jpg').replace(/[^a-z]/g, '').toLowerCase();
                    if (ext === 'jpg') ext = 'jpeg';
                    if (!['png', 'jpeg'].includes(ext)) ext = 'jpeg';
                    return { url, buffer, ext };
                  } catch {
                    return null;
                  }
                };
                for (let i = 0; i < urls.length; i += 4) {
                  const results = await Promise.all(urls.slice(i, i + 4).map(dl));
                  for (const item of results) {
                    if (item) imageMap[item.url] = item;
                  }
                }

                const heads = [
                  '图片',
                  'ASIN',
                  'BuyBox价格',
                  '运费',
                  '状态',
                  '库存',
                  '发货类型',
                  '配送信息',
                  '配送时间',
                  '可售信息',
                  '原价',
                  '有无购物车',
                  '是否自营',
                  '是否可售',
                  '品牌',
                  '退货政策',
                  '分类',
                  '卖家',
                  '上次采集价',
                  '评分',
                  '国家',
                  '收货地区',
                  '型号',
                  '备注',
                  '产品名称',
                  '产品链接',
                  '是否缺货',
                  '运输方式变更',
                  '运费变更',
                ];
                const flds = [
                  'image_url',
                  'asin',
                  'standard_price',
                  'shipping_fee',
                  'status',
                  'quantity',
                  'ship_type',
                  'delivery_info',
                  'delivery_time',
                  'stock_info',
                  'msrp',
                  'has_cart',
                  'is_self_operated',
                  'is_available',
                  'brand',
                  'return_policy',
                  'catalog_name',
                  'seller_name',
                  'previous_price',
                  'rating',
                  'country',
                  'region',
                  'is_parent',
                  'remark',
                  'title',
                  'product_url',
                  'out_of_stock',
                  'ship_type_changed',
                  'shipping_fee_changed',
                ];

                const wb = new Workbook();
                const ws = wb.addWorksheet('商品数据');
                ws.columns = heads.map((h, idx) => ({ header: h, key: `c${idx}`, width: idx === 0 ? 14 : 20 }));
                ws.getRow(1).height = 24;
                for (const row of allRows) {
                  const vals: Record<string, any> = {};
                  flds.forEach((f, idx) => {
                    const v = row[f];
                    // 有嵌入图片时，图片列不显示 URL 文本
                    if (f === 'image_url' && row.image_url && imageMap[row.image_url]) {
                      vals[`c${idx}`] = '';
                    } else {
                      vals[`c${idx}`] = f === 'catalog_name' ? (Array.isArray(v) ? v.join(', ') : v ?? '') : v ?? '';
                    }
                  });
                  const excelRow = ws.addRow(vals);
                  excelRow.height = 70;
                  if (row.image_url && imageMap[row.image_url]) {
                    const img = imageMap[row.image_url];
                    try {
                      const imageId = wb.addImage({ buffer: img.buffer, extension: img.ext as 'jpeg' | 'png' | 'gif' });
                      ws.addImage(imageId, {
                        tl: { col: 0, row: excelRow.number - 1 },
                        ext: { width: 80, height: 80 },
                      });
                    } catch {
                      /* skip */
                    }
                  }
                }
                const filename = `products_images_${Date.now()}.xlsx`;
                await wb.xlsx.writeFile(path.join(uploadDir, filename));
                return {
                  status: 'success',
                  content: `含图导出完成，共 ${allRows.length} 条（嵌入 ${
                    Object.keys(imageMap).length
                  } 张图片）。下载: /api/erp-cross-border-erp/download/${filename}`,
                };
              }

              // ---- 不含图模式（纯文本） ----
              const wb = new Workbook();
              const ws = wb.addWorksheet('商品数据');
              const columns = [
                { header: '图片链接', key: 'image_url', width: 30 },
                { header: 'ASIN', key: 'asin', width: 18 },
                { header: 'BuyBox价格', key: 'standard_price', width: 12 },
                { header: '运费', key: 'shipping_fee', width: 10 },
                { header: '状态', key: 'status', width: 12 },
                { header: '库存', key: 'quantity', width: 10 },
                { header: '发货类型', key: 'ship_type', width: 12 },
                { header: '配送信息', key: 'delivery_info', width: 24 },
                { header: '配送时间', key: 'delivery_time', width: 16 },
                { header: '可售信息', key: 'stock_info', width: 16 },
                { header: '原价', key: 'msrp', width: 10 },
                { header: '有无购物车', key: 'has_cart', width: 10 },
                { header: '是否自营', key: 'is_self_operated', width: 10 },
                { header: '是否可售', key: 'is_available', width: 10 },
                { header: '品牌', key: 'brand', width: 20 },
                { header: '退货政策', key: 'return_policy', width: 16 },
                { header: '分类', key: 'catalog_name', width: 24 },
                { header: '卖家', key: 'seller_name', width: 20 },
                { header: '上次采集价', key: 'previous_price', width: 12 },
                { header: '评分', key: 'rating', width: 10 },
                { header: '国家', key: 'country', width: 10 },
                { header: '收货地区', key: 'region', width: 16 },
                { header: '型号', key: 'is_parent', width: 10 },
                { header: '备注', key: 'remark', width: 16 },
                { header: '产品名称', key: 'title', width: 40 },
                { header: '产品链接', key: 'product_url', width: 24 },
                { header: '是否缺货', key: 'out_of_stock', width: 10 },
                { header: '运输方式变更', key: 'ship_type_changed', width: 16 },
                { header: '运费变更', key: 'shipping_fee_changed', width: 12 },
              ];
              ws.columns = columns;
              for (const x of rows as any[]) {
                const row: Record<string, any> = {};
                for (const col of columns) {
                  const v = x[col.key];
                  if (col.key === 'catalog_name') {
                    row[col.key] = Array.isArray(v) ? v.join(', ') : v ?? '';
                  } else {
                    row[col.key] = v ?? '';
                  }
                }
                ws.addRow(row);
              }
              const filename = `products_export_${Date.now()}.xlsx`;
              await wb.xlsx.writeFile(path.join(uploadDir, filename));
              return {
                status: 'success',
                content: `导出完成，共 ${
                  (rows as any[]).length
                } 条。下载: /api/erp-cross-border-erp/download/${filename}`,
              };
            } catch (err: any) {
              return { status: 'error', content: `导出失败: ${err.message}` };
            }
          },
        });

        console.log('[erp] AI tools registered successfully');
      }
    } catch (e: any) {
      console.error('[erp] AI tool registration error:', e);
    }

    // === AI 工具导出文件下载 ===
    this.app.use(
      async (ctx, next) => {
        const match = ctx.path.match(/^\/api\/erp-cross-border-erp\/download\/(.+)$/);
        if (ctx.method !== 'GET' || !match) {
          await next();
          return;
        }

        const filename = decodeURIComponent(match[1]);

        // 安全校验：防止路径穿越
        if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
          ctx.status = 400;
          ctx.body = { error: 'Invalid filename' };
          return;
        }

        const filepath = path.join(storagePathJoin('uploads'), filename);
        if (!fs.existsSync(filepath)) {
          ctx.status = 404;
          ctx.body = { error: '文件不存在或已过期' };
          return;
        }

        ctx.withoutDataWrapping = true;
        ctx.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        ctx.set('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
        ctx.body = fs.createReadStream(filepath);
      },
      {
        tag: 'erp-ai-download',
        before: 'dataSource',
      },
    );
    // === AI 工具调试诊断接口 ===
    this.app.resourcer.define({
      name: 'erpAiToolsDebug',
      actions: {
        async list(ctx, next) {
          ctx.permission = { skip: true };
          try {
            const toolsManager = ctx.app.aiManager?.toolsManager;
            if (!toolsManager) {
              ctx.body = { error: 'toolsManager not available' };
              await next();
              return;
            }
            const tools = await toolsManager.listTools();
            const aiEmployeeTools = tools.filter((t: any) => t.scope === 'GENERAL' && t.from === 'loader');
            ctx.body = {
              totalTools: tools.length,
              generalLoaderTools: aiEmployeeTools.length,
              allTools: tools.map((t: any) => ({
                name: t.definition.name,
                scope: t.scope,
                from: t.from,
                description: t.definition.description?.slice(0, 100),
              })),
            };
          } catch (e: any) {
            ctx.body = { error: e.message };
          }
          await next();
        },
      },
    });
    this.app.acl.allow('erpAiToolsDebug', '*', 'public');

    // === 确保 AI 制图工作流路由存在（desktop_routes + flowPage 方式） ===
    await this.ensureAiImageRoute();
  }

  async install() {
    // 创建 AI 制图工作流侧边栏菜单
    await this.ensureAiImageRoute();
  }

  async afterEnable() {
    // 每次启用时也确保路由存在（install 只在首次安装时执行）
    await this.ensureAiImageRoute();
  }

  private async ensureAiImageRoute() {
    try {
      const routeRepo = this.db.getRepository('desktopRoutes');
      if (!routeRepo) return;

      // 创建或更新 ui_schema（页面内容应使用 FlowRoute 作为 flowPage 根组件）
      const mkId = () => Math.random().toString(36).slice(2, 14);

      // 查现有路由
      let route = await routeRepo.findOne({
        filter: { 'title.$eq': 'AI 制图工作流' },
      });

      const ensureSchema = async (xuid: string) => {
        const [existingSchemas] = await this.db.sequelize.query(
          'SELECT `schema` FROM ui_schemas WHERE `x-uid` = :xuid',
          { replacements: { xuid } },
        );
        const schemaRow = (existingSchemas as any[])?.[0];
        const desiredSchema = {
          name: mkId(),
          type: 'void',
          'x-uid': xuid,
          'x-component': 'FlowRoute',
        };

        if (!schemaRow || !schemaRow.schema) {
          await this.db.sequelize.query(
            'INSERT INTO ui_schemas (`x-uid`, `name`, `schema`) VALUES (:xuid, :name, :schema)',
            {
              replacements: {
                xuid,
                name: desiredSchema.name,
                schema: JSON.stringify(desiredSchema),
              },
            },
          );
          return;
        }

        let existsSchema;
        try {
          existsSchema = JSON.parse(schemaRow.schema);
        } catch {
          existsSchema = null;
        }

        if (!existsSchema || existsSchema['x-component'] !== 'FlowRoute') {
          await this.db.sequelize.query(
            'UPDATE ui_schemas SET `name` = :name, `schema` = :schema WHERE `x-uid` = :xuid',
            {
              replacements: {
                xuid,
                name: desiredSchema.name,
                schema: JSON.stringify(desiredSchema),
              },
            },
          );
        }
      };

      const ensureTabsRoute = async (parentId: string | number) => {
        const existingTabs = await routeRepo.findOne({
          filter: {
            parentId,
            type: 'tabs',
          },
        });
        if (!existingTabs) {
          await routeRepo.create({
            values: {
              type: 'tabs',
              schemaUid: mkId(),
              parentId,
              sort: 1,
            },
          });
        }
      };

      // 没有则创建
      if (!route) {
        const parentGroup = await routeRepo.findOne({
          filter: { 'title.$eq': '跨境电商 ERP', 'type.$eq': 'group' },
        });

        const routeUid = `erp-ai-workflow-${mkId()}`;
        await ensureSchema(routeUid);

        route = await routeRepo.create({
          values: {
            title: 'AI 制图工作流',
            icon: 'FontSizeOutlined',
            type: 'flowPage',
            schemaUid: routeUid,
            menuSchemaUid: mkId(),
            parentId: parentGroup?.id || null,
            sort: 2,
          },
        });

        await ensureTabsRoute(route.id);

        console.log('[erp] AI 制图工作流 route created');
      } else {
        // 路由已存在，确保其类型和 ui_schema 正确
        let schemaUid = route.schemaUid;
        const updateValues: any = {};

        if (route.type !== 'flowPage') {
          updateValues.type = 'flowPage';
        }
        if (!route.menuSchemaUid) {
          updateValues.menuSchemaUid = mkId();
        }
        if (!schemaUid) {
          schemaUid = `erp-ai-workflow-${mkId()}`;
          updateValues.schemaUid = schemaUid;
        }

        if (Object.keys(updateValues).length) {
          await route.update({ values: updateValues });
        }

        await ensureSchema(schemaUid);
        await ensureTabsRoute(route.id);
      }
    } catch (e: any) {
      console.error('[erp] Failed to create AI 制图工作流 route:', e.message);
    }
  }

  async afterDisable() {}

  async remove() {}
}

export default PluginCrossBorderErpServer;
