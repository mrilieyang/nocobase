/**
 * This file is part of the NocoBase (R) project.
 * Copyright (c) 2020-2024 NocoBase Co., Ltd.
 * Authors: NocoBase Team.
 *
 * This project is dual-licensed under AGPL-3.0 and NocoBase Commercial License.
 * For more information, please refer to: https://www.nocobase.com/agreement.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  Image,
  Input,
  Modal,
  Pagination,
  Popconfirm,
  Select,
  Space,
  Table,
  message,
  Empty,
  InputNumber,
  Tag,
} from 'antd';
import {
  PlusOutlined,
  DeleteOutlined,
  EditOutlined,
  ReloadOutlined,
  SearchOutlined,
  DownloadOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import { useAPIClient, useCurrentUserContext } from '@nocobase/client';
import * as XLSX from 'xlsx';
import PermissionManageModal from './PermissionManageModal';
import { Tabs } from 'antd';

const ProductsPage: React.FC = () => {
  const api = useAPIClient();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [keyword, setKeyword] = useState('');
  const [sortField, setSortField] = useState('-id');
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const selectedRowsRef = React.useRef<Map<number, any>>(new Map());
  const [editModal, setEditModal] = useState<{ open: boolean; record: any }>({ open: false, record: null });
  const [xlsxExporting, setXlsxExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tableFilters, setTableFilters] = useState<Record<string, string[] | null>>({});
  const [perms, setPerms] = useState<{ canEdit: boolean; canDelete: boolean; canImport: boolean } | null>(null);
  const [activeTab, setActiveTab] = useState('products');

  const currentUser = useCurrentUserContext();
  const userRoles = currentUser?.data?.data?.roles || [];
  const isAdmin = userRoles.some((r: any) => r.name === 'root' || r.name === 'admin');

  const handleImportJsonl = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await fetch('/api/erp-cross-border-erp/import-jsonl', {
        method: 'POST',
        body: formData,
        credentials: 'same-origin',
      });
      const result = await res.json();
      if (result.error) {
        message.error(result.error);
      } else {
        message.success(
          `导入完成: +${result.new}新 / ${result.updated}更新(其中${result.priceChanged}个价格变动, ${result.shippingChanged}个运费变动)`,
        );
        fetchData();
      }
    } catch (err: any) {
      message.error('导入失败: ' + (err?.message || '未知错误'));
    }
    setImporting(false);
    e.target.value = '';
  };

  const handleTableChange = useCallback((_pagination: any, filters: any, _sorter: any) => {
    setTableFilters(filters);
    setPage(1);
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const filter: any = {};
      let keywords: string[] = [];
      if (keyword) {
        keywords = Array.from(
          new Set(
            keyword
              .split(/[,，\s\n]+/)
              .map((k: string) => k.trim())
              .filter((k: string) => k.length > 0),
          ),
        );
        const isAsinToken = (text: string) => /^[A-Z0-9]{10}$/i.test(text);
        if (keywords.length > 1 && keywords.every(isAsinToken)) {
          filter.asin = { $in: keywords };
        } else if (keywords.length > 0) {
          filter.$or = keywords.flatMap((k: string) => [
            { asin: { $includes: k } },
            { title: { $includes: k } },
            { brand: { $includes: k } },
            { seller_name: { $includes: k } },
          ]);
        }
      }

      // 列筛选条件
      Object.entries(tableFilters).forEach(([key, values]) => {
        if (!values || values.length === 0) return;

        if (key === 'out_of_stock') {
          if (values.includes('缺货')) filter.out_of_stock = { $eq: '缺货' };
          if (values.includes('正常')) filter.out_of_stock = { $ne: '缺货' };
          return;
        }

        if (key === 'ship_type_changed') {
          if (values.includes('__changed__')) {
            filter[key] = { $ne: '' };
          } else if (values.includes('-')) {
            filter[key] = { $eq: '-' };
          }
          return;
        }

        if (key === 'shipping_fee_changed') {
          if (values.includes('__has_value__')) {
            filter[key] = { $ne: '' };
          } else if (values.includes('__no_value__')) {
            filter[key] = { $eq: '' };
          }
          return;
        }

        if (key === 'standard_price') {
          if (values.includes('__has_change__')) {
            // 有变化：有 previous_price 或 msrp 的都算（有↑↓标记就应归为有变化）
            filter.$or = [{ previous_price: { $gt: 0 } }, { msrp: { $gt: 0 } }];
          } else if (values.includes('__no_change__')) {
            // 无变化：previous_price 和 msrp 都无数据（0 或 null）
            filter.previous_price = { $or: [{ $eq: 0 }, { $is: null }] };
            filter.msrp = { $or: [{ $eq: 0 }, { $is: null }] };
          }
          return;
        }
        if (key === 'previous_price') {
          if (values.includes('__has_change__')) {
            filter.previous_price = { $gt: 0 };
          }
          return;
        }
        if (values.length === 1) {
          filter[key] = { $eq: values[0] };
        } else {
          filter[key] = { $in: values };
        }
      });

      const hasFilter = Object.keys(filter).length > 0;
      let res;
      // 关键词超过 50 个时直接用 POST 请求（不管是不是 ASIN），
      // 避免大量关键词拼在 GET URL 中导致 431 错误
      if (hasFilter && Array.isArray(filter.asin?.$in) && filter.asin.$in.length > 50) {
        res = await api.resource('taobao_products').searchByAsins({
          values: { asins: filter.asin.$in },
          page,
          pageSize,
          sort: sortField,
        });
      } else if (keyword && keywords.length > 50) {
        // 大量关键词未通过 ASIN 检验（如格式问题），但用户显然是粘贴 ASIN
        // 直接作为 ASIN 用 POST 搜索
        res = await api.resource('taobao_products').searchByAsins({
          values: { asins: keywords },
          page,
          pageSize,
          sort: sortField,
        });
      } else {
        res = await api
          .resource('taobao_products')
          .list({ page, pageSize, sort: sortField, filter: hasFilter ? filter : undefined });
      }
      setData(res?.data?.data || []);
      setTotal(res?.data?.meta?.count || 0);
    } catch (err: any) {
      console.error(err);
    }
    setLoading(false);
  }, [api, page, pageSize, keyword, sortField, tableFilters]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // 获取当前用户的操作权限（管理员默认全部权限）
  useEffect(() => {
    if (isAdmin) {
      setPerms({ canEdit: true, canDelete: true, canImport: true });
      return;
    }
    api
      .resource('erpPermissions')
      .check()
      .then((res) => {
        setPerms(res?.data?.data || { canEdit: false, canDelete: false, canImport: false });
      })
      .catch(() => {
        setPerms({ canEdit: false, canDelete: false, canImport: false });
      });
  }, [isAdmin, api]);

  const handleDelete = async (id: number) => {
    try {
      await api.resource('taobao_products').destroy({ filterByTk: id });
      message.success('已删除');
      setPage(1);
      fetchData();
    } catch {
      message.error('删除失败');
    }
  };
  const handleBatchDelete = async () => {
    try {
      for (const id of selectedRowKeys) await api.resource('taobao_products').destroy({ filterByTk: id });
      message.success(`已删除 ${selectedRowKeys.length} 条`);
      setSelectedRowKeys([]);
      setPage(1);
      fetchData();
    } catch {
      message.error('批量删除失败');
    }
  };
  const handleSave = async () => {
    if (!editModal.record) return;
    const { id, record } = editModal;
    const values: any = { ...record };
    delete values.id;
    if (id) await api.resource('taobao_products').update({ filterByTk: id, values });
    else await api.resource('taobao_products').create({ values });
    message.success('保存成功');
    setEditModal({ open: false, record: null });
    fetchData();
  };

  // === 普通 Excel 导出 ===
  const doExportXlsx = (rows: any[], filename: string) => {
    const exportData = rows.map((r: any) => ({
      图片: r.image_url || '',
      ASIN: r.asin || '',
      BuyBox价格: r.standard_price || 0,
      运费: r.shipping_fee || 0,
      状态: r.status || '',
      库存: r.quantity || 0,
      发货类型: r.ship_type || '',
      配送信息: r.delivery_info || '',
      配送时间: r.delivery_time || '',
      可售信息: r.stock_info || '',
      原价: r.msrp || 0,
      有无购物车: r.has_cart || '',
      是否自营: r.is_self_operated || '',
      是否可售: r.is_available || '',
      品牌: r.brand || '',
      退货政策: r.return_policy || '',
      分类: Array.isArray(r.catalog_name) ? r.catalog_name.join(', ') : r.catalog_name || '',
      卖家: r.seller_name || '',
      上次采集价: r.previous_price || 0,
      评分: r.rating || '',
      国家: r.country || '',
      收货地区: r.region || '',
      型号: r.is_parent || '',
      备注: r.remark || '',
      产品名称: r.title || '',
      产品链接: r.product_url || '',
      是否缺货: r.out_of_stock || '',
      运输方式变更: r.ship_type_changed || '',
      运费变更: r.shipping_fee_changed || '',
    }));
    const ws = XLSX.utils.json_to_sheet(exportData);
    ws['!cols'] = Object.keys(exportData[0]).map(() => ({ wch: 20 }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '商品数据');
    XLSX.writeFile(wb, filename);
  };

  const handleExportAll = async () => {
    message.loading({ content: '正在导出...', key: 'export' });
    try {
      let res;
      const keywords = keyword
        .split(/[,，\s\n]+/)
        .map((k: string) => k.trim())
        .filter((k: string) => k.length > 0);

      if (keywords.length > 0) {
        // 有关键词时导出搜索数据
        const isAsinToken = (text: string) => /^[A-Z0-9]{10}$/i.test(text);
        if (keywords.length > 1 && keywords.every(isAsinToken)) {
          res = await api.resource('taobao_products').searchByAsins({
            values: { asins: keywords },
            page: 1,
            pageSize: 999999,
            sort: sortField,
          });
        } else {
          const filter: any = {};
          filter.$or = keywords.flatMap((k: string) => [
            { asin: { $includes: k } },
            { title: { $includes: k } },
            { brand: { $includes: k } },
            { seller_name: { $includes: k } },
          ]);
          res = await api.resource('taobao_products').list({
            page: 1,
            pageSize: 999999,
            sort: sortField,
            filter,
          });
        }
      } else {
        // 无关键词时导出全部
        res = await api.resource('taobao_products').list({ page: 1, pageSize: 999999, sort: sortField });
      }
      const rows = res?.data?.data || [];
      if (!rows.length) {
        message.warning('无数据');
        return;
      }
      const suffix = keywords.length > 0 ? `搜索_${keywords.length}个关键词` : '全部';
      doExportXlsx(rows, `Amazon商品_${suffix}_${new Date().toISOString().slice(0, 10)}.xlsx`);
      message.success({ content: `导出 ${rows.length} 条`, key: 'export' });
    } catch (err: any) {
      message.error({ content: '导出失败: ' + (err?.message || ''), key: 'export' });
    }
  };

  const handleExportSelected = () => {
    const rows = Array.from(selectedRowsRef.current.values());
    if (!rows.length) {
      message.warning('请先勾选');
      return;
    }
    doExportXlsx(rows, `Amazon商品_选中_${new Date().toISOString().slice(0, 10)}.xlsx`);
    message.success(`导出 ${rows.length} 条`);
  };

  const dlBlob = (blob: Blob, name: string) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
  };

  const handleExportWithImagesXlsx = async (selectedOnly = false) => {
    if (xlsxExporting) return;
    setXlsxExporting(true);
    const msgKey = 'xlsxExp';
    try {
      let ids = '';
      if (selectedOnly) {
        const rows = Array.from(selectedRowsRef.current.values());
        if (!rows.length) {
          message.warning('请先勾选');
          setXlsxExporting(false);
          return;
        }
        ids = rows
          .map((r: any) => r.id)
          .filter(Boolean)
          .join(',');
      }
      const baseName = `Amazon商品${
        selectedOnly
          ? '_选中'
          : keyword.trim()
            ? `_搜索${
                keyword
                  .trim()
                  .split(/[,，\s\n]+/)
                  .filter(Boolean).length
              }个关键词`
            : ''
      }_含图XLSX_${new Date().toISOString().slice(0, 10)}`;
      message.loading({ content: '正在准备导出...', key: msgKey, duration: 0 });
      const hasKeyword = !selectedOnly && keyword.trim();
      const url = '/api/erp-cross-border-erp/export-with-images.xlsx';
      const fetchOpts: RequestInit = { credentials: 'same-origin' };
      if (hasKeyword || ids) {
        fetchOpts.method = 'POST';
        fetchOpts.headers = { 'Content-Type': 'application/json' };
        const body: any = {};
        if (ids) body.ids = ids;
        if (hasKeyword) body.keyword = keyword.trim();
        fetchOpts.body = JSON.stringify(body);
      }
      const response = await fetch(url, fetchOpts);
      if (!response.ok) {
        throw new Error(`导出失败 ${response.status}`);
      }
      const contentLength = Number(response.headers.get('Content-Length') || '0');
      if (response.body && contentLength > 0) {
        const reader = response.body.getReader();
        const chunks: Uint8Array[] = [];
        let loaded = 0;
        let readResult = await reader.read();
        while (!readResult.done) {
          if (readResult.value) {
            chunks.push(readResult.value);
            loaded += readResult.value.length;
            const percent = Math.min(100, Math.round((loaded / contentLength) * 100));
            message.loading({ content: `下载中 ${percent}%`, key: msgKey, duration: 0 });
          }
          readResult = await reader.read();
        }
        const blob = new Blob(chunks, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        dlBlob(blob, `${baseName}.xlsx`);
      } else {
        const blob = await response.blob();
        dlBlob(blob, `${baseName}.xlsx`);
      }
      message.success({ content: `导出 ${selectedOnly ? ids.split(',').length : '全部'} 条`, key: msgKey });
    } catch (e: any) {
      message.error({ content: `导出失败: ${e?.message || '未知错误'}`, key: msgKey });
    } finally {
      setXlsxExporting(false);
    }
  };

  // === 表格列 ===
  const columns = useMemo(
    () => [
      {
        title: '图片',
        dataIndex: 'image_url',
        key: 'image_url',
        width: 100,
        render: (url: string) =>
          url ? (
            <Image src={url} width={80} height={80} style={{ objectFit: 'cover', borderRadius: 4 }} />
          ) : (
            <Empty description="" image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ width: 80 }} />
          ),
      },
      { title: 'ASIN', dataIndex: 'asin', key: 'asin', width: 120 },
      {
        title: 'BuyBox价',
        dataIndex: 'standard_price',
        key: 'standard_price',
        width: 140,
        filters: [
          { text: '有变化', value: '__has_change__' },
          { text: '无变化', value: '__no_change__' },
        ],
        filteredValue: tableFilters.standard_price || null,
        render: (v: number, record: any) => {
          const price = Number(v) || 0;
          const prev = Number(record.previous_price) || 0;
          const msrp = Number(record.msrp) || 0;
          const base = prev > 0 ? prev : msrp > 0 ? msrp : 0;
          if (price === 0) return <span>-</span>;
          return (
            <div>
              <span style={{ fontWeight: 600 }}>${price.toFixed(2)}</span>
              {base > 0 && price - base !== 0 && (
                <div style={{ fontSize: 11, color: price > base ? '#cf1322' : '#389e0d', lineHeight: 1 }}>
                  {price > base ? '↑' : '↓'}${Math.abs(price - base).toFixed(2)}
                </div>
              )}
            </div>
          );
        },
      },
      {
        title: '运费',
        dataIndex: 'shipping_fee',
        key: 'shipping_fee',
        width: 80,
        render: (v: any, record: any) => {
          const fee = Number(v) || 0;
          const prevFee = Number(record.previous_shipping_fee) || 0;
          if (!fee) return '-';
          const diff = prevFee > 0 ? fee - prevFee : 0;
          return (
            <div>
              <span>${fee.toFixed(2)}</span>
              {prevFee > 0 && diff !== 0 && (
                <div style={{ fontSize: 10, color: diff > 0 ? '#cf1322' : '#389e0d', lineHeight: 1 }}>
                  {diff > 0 ? '↑' : '↓'}${Math.abs(diff).toFixed(2)}
                </div>
              )}
            </div>
          );
        },
      },
      { title: '状态', dataIndex: 'status', key: 'status', width: 80, ellipsis: true },
      { title: '库存', dataIndex: 'quantity', key: 'quantity', width: 60 },
      {
        title: '发货类型',
        dataIndex: 'ship_type',
        key: 'ship_type',
        width: 80,
        render: (v: string) => <Tag color={v === 'FBA' ? 'blue' : 'green'}>{v}</Tag>,
      },
      { title: '配送信息', dataIndex: 'delivery_info', key: 'delivery_info', width: 180, ellipsis: true },
      { title: '配送时间', dataIndex: 'delivery_time', key: 'delivery_time', width: 120, ellipsis: true },
      { title: '可售信息', dataIndex: 'stock_info', key: 'stock_info', width: 120, ellipsis: true },
      {
        title: '原价',
        dataIndex: 'msrp',
        key: 'msrp',
        width: 80,
        render: (v: number) => (v ? `$${Number(v).toFixed(2)}` : '-'),
      },
      {
        title: '有无购物车',
        dataIndex: 'has_cart',
        key: 'has_cart',
        width: 80,
        render: (v: string) => (v === 'Y' ? '有' : '无'),
      },
      {
        title: '是否自营',
        dataIndex: 'is_self_operated',
        key: 'is_self_operated',
        width: 80,
        render: (v: string) => (v === 'Y' ? <Tag color="blue">是</Tag> : <Tag>否</Tag>),
      },
      {
        title: '是否可售',
        dataIndex: 'is_available',
        key: 'is_available',
        width: 80,
        render: (v: string) => (v === 'Y' ? <Tag color="green">是</Tag> : <Tag color="red">否</Tag>),
      },
      { title: '品牌', dataIndex: 'brand', key: 'brand', width: 100, ellipsis: true },
      { title: '退货政策', dataIndex: 'return_policy', key: 'return_policy', width: 120, ellipsis: true },
      {
        title: '分类',
        dataIndex: 'catalog_name',
        key: 'catalog_name',
        width: 120,
        ellipsis: true,
        render: (v: any) => (Array.isArray(v) ? v.join(', ') : typeof v === 'string' ? v : '-'),
      },
      { title: '卖家', dataIndex: 'seller_name', key: 'seller_name', width: 120, ellipsis: true },
      {
        title: '上次采集价',
        dataIndex: 'previous_price',
        key: 'previous_price',
        width: 110,
        filters: [
          { text: '有变动', value: '__has_change__' },
          { text: '无变动', value: '__no_change__' },
        ],
        filteredValue: tableFilters.previous_price || null,
        render: (v: number) => (v ? `$${Number(v).toFixed(2)}` : '-'),
      },
      { title: '评分', dataIndex: 'rating', key: 'rating', width: 60 },
      { title: '国家', dataIndex: 'country', key: 'country', width: 60 },
      { title: '收货地区', dataIndex: 'region', key: 'region', width: 120, ellipsis: true },
      { title: '型号', dataIndex: 'is_parent', key: 'is_parent', width: 70 },
      { title: '备注', dataIndex: 'remark', key: 'remark', width: 100, ellipsis: true },
      {
        title: '产品名称',
        dataIndex: 'title',
        key: 'title',
        width: 280,
        ellipsis: true,
        render: (t: string) => (t?.length > 60 ? t.substring(0, 60) + '...' : t),
      },
      {
        title: '产品链接',
        dataIndex: 'product_url',
        key: 'product_url',
        width: 100,
        render: (url: string) =>
          url ? (
            <a href={url} target="_blank" rel="noopener noreferrer">
              Amazon
            </a>
          ) : (
            '-'
          ),
      },
      {
        title: '是否缺货',
        dataIndex: 'out_of_stock',
        key: 'out_of_stock',
        width: 100,
        filters: [
          { text: '缺货', value: '缺货' },
          { text: '正常', value: '正常' },
        ],
        filteredValue: tableFilters.out_of_stock || null,
        render: (v: string) => (v === '缺货' ? <Tag color="red">缺货</Tag> : <Tag color="green">正常</Tag>),
      },
      {
        title: '运输方式变更',
        dataIndex: 'ship_type_changed',
        key: 'ship_type_changed',
        width: 130,
        filters: [
          { text: '有变更', value: '__changed__' },
          { text: '无变更', value: '-' },
        ],
        filteredValue: tableFilters.ship_type_changed || null,
        render: (v: string) => {
          if (!v || v === '-') return '-';
          return <Tag color="orange">{v}</Tag>;
        },
      },
      {
        title: '运费变更',
        dataIndex: 'shipping_fee_changed',
        key: 'shipping_fee_changed',
        width: 110,
        filters: [
          { text: '有变动', value: '__has_value__' },
          { text: '无变动', value: '__no_value__' },
        ],
        filteredValue: tableFilters.shipping_fee_changed || null,
        render: (v: string) => {
          if (!v) return '-';
          const num = parseFloat(v);
          return (
            <span style={{ color: num > 0 ? '#cf1322' : '#389e0d', fontWeight: 500 }}>
              {v.startsWith('+') ? '↑' : '↓'}${Math.abs(num).toFixed(2)}
            </span>
          );
        },
      },
      {
        title: '操作',
        key: 'actions',
        width: 120,
        fixed: 'right' as const,
        render: (_: any, record: any) => (
          <Space>
            {perms?.canEdit && (
              <Button
                type="link"
                size="small"
                icon={<EditOutlined />}
                onClick={() => setEditModal({ open: true, record: { ...record } })}
              >
                编辑
              </Button>
            )}
            {perms?.canDelete && (
              <Popconfirm title="确定删除?" onConfirm={() => handleDelete(record.id)}>
                <Button type="link" size="small" danger icon={<DeleteOutlined />}>
                  删除
                </Button>
              </Popconfirm>
            )}
          </Space>
        ),
      },
    ],
    [perms, tableFilters],
  );

  const tabItems = [
    {
      key: 'products',
      label: '商品管理',
      children: (
        <div>
          <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <h2 style={{ margin: 0 }}>
              Amazon 商品管理 <span style={{ color: '#999', fontSize: 14 }}>({total} 条)</span>
            </h2>
            <Space wrap>
              <Select
                value={sortField}
                onChange={setSortField}
                style={{ width: 140 }}
                options={[
                  { value: '-id', label: '最近添加' },
                  { value: 'id', label: '最早添加' },
                  { value: 'standard_price', label: '价格低到高' },
                  { value: '-standard_price', label: '价格高到低' },
                  { value: '-quantity', label: '库存从高到低' },
                  { value: 'quantity', label: '库存从低到高' },
                  { value: '-rating', label: '评分由高到低' },
                  { value: 'rating', label: '评分由低到高' },
                ]}
              />
              <Input
                prefix={<SearchOutlined />}
                placeholder="搜索(多ASIN用逗号分隔)..."
                value={keyword}
                onChange={(e) => {
                  setKeyword(e.target.value);
                  setPage(1);
                }}
                style={{ width: 220 }}
                allowClear
              />
              <Button icon={<ReloadOutlined />} onClick={fetchData}>
                刷新
              </Button>
              <Button
                onClick={() => {
                  setTableFilters({});
                  setPage(1);
                }}
              >
                清除筛选
              </Button>
              <Button icon={<DownloadOutlined />} onClick={handleExportAll}>
                全部导出
              </Button>
              <Button
                icon={<DownloadOutlined />}
                onClick={handleExportSelected}
                disabled={selectedRowKeys.length === 0}
              >
                导出所选({selectedRowKeys.length})
              </Button>
              <Button
                icon={<DownloadOutlined />}
                onClick={() => handleExportWithImagesXlsx(false)}
                loading={xlsxExporting}
              >
                全部导出含图XLSX
              </Button>
              <Button
                icon={<DownloadOutlined />}
                onClick={() => handleExportWithImagesXlsx(true)}
                loading={xlsxExporting}
                disabled={selectedRowKeys.length === 0}
              >
                导出所选含图XLSX({selectedRowKeys.length})
              </Button>
              {perms?.canImport && (
                <Button icon={<UploadOutlined />} loading={importing} onClick={() => fileInputRef.current?.click()}>
                  导入JSONL
                </Button>
              )}
              <input
                type="file"
                accept=".jsonl,.json"
                ref={fileInputRef}
                onChange={handleImportJsonl}
                style={{ display: 'none' }}
              />
              {perms?.canEdit && (
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={() =>
                    setEditModal({
                      open: true,
                      record: {
                        id: 0,
                        title: '',
                        standard_price: 0,
                        msrp: 0,
                        asin: '',
                        brand: '',
                        seller_name: '',
                        rating: '',
                        country: '',
                        ship_type: '',
                        quantity: 0,
                        status: '',
                        stock_info: '',
                        is_self_operated: '',
                        is_available: '',
                        has_cart: '',
                        shipping_fee: 0,
                        delivery_info: '',
                        delivery_time: '',
                        region: '',
                        return_policy: '',
                        is_parent: '',
                        remark: '',
                        catalog_name: '',
                        product_url: '',
                        image_url: '',
                      },
                    })
                  }
                >
                  添加商品
                </Button>
              )}
            </Space>
          </div>
          {selectedRowKeys.length > 0 && (
            <Space style={{ marginBottom: 16 }}>
              {perms?.canDelete && (
                <Popconfirm title={`确定删除 ${selectedRowKeys.length} 条?`} onConfirm={handleBatchDelete}>
                  <Button danger>批量删除 ({selectedRowKeys.length})</Button>
                </Popconfirm>
              )}
              <Button
                onClick={() => {
                  setSelectedRowKeys([]);
                  selectedRowsRef.current.clear();
                }}
              >
                取消勾选
              </Button>
            </Space>
          )}
          <div style={{ overflow: 'auto', border: '1px solid #f0f0f0', borderRadius: 6 }}>
            <Table
              rowKey="id"
              columns={columns}
              dataSource={data}
              loading={loading}
              rowSelection={{
                selectedRowKeys,
                preserveSelectedRowKeys: true,
                onChange: (keys, rows) => {
                  setSelectedRowKeys(keys);
                  rows.forEach((r: any) => selectedRowsRef.current.set(r.id, r));
                  [...selectedRowsRef.current.keys()].forEach((k) => {
                    if (!keys.includes(k)) selectedRowsRef.current.delete(k);
                  });
                },
              }}
              pagination={false}
              onChange={handleTableChange}
              scroll={{ x: 3000, y: 700 }}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
            <span style={{ color: '#999' }}>共 {total} 条</span>
            <Pagination
              current={page}
              pageSize={pageSize}
              total={total}
              showSizeChanger
              showQuickJumper
              pageSizeOptions={['20', '50', '100', '200']}
              onChange={(p, ps) => {
                setPage(p);
                setPageSize(ps);
              }}
            />
          </div>
          <Modal
            title={editModal.record?.id ? '编辑商品' : '添加商品'}
            open={editModal.open}
            onOk={handleSave}
            onCancel={() => setEditModal({ open: false, record: null })}
            width={700}
          >
            {editModal.record && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <label>产品名称</label>
                  <Input.TextArea
                    rows={2}
                    value={editModal.record.title}
                    onChange={(e) =>
                      setEditModal((p) => (p.record ? { ...p, record: { ...p.record!, title: e.target.value } } : p))
                    }
                  />
                </div>
                <div>
                  <label>BuyBox价格</label>
                  <InputNumber
                    style={{ width: '100%' }}
                    value={editModal.record.standard_price}
                    onChange={(v) =>
                      setEditModal((p) => (p.record ? { ...p, record: { ...p.record!, standard_price: v || 0 } } : p))
                    }
                  />
                </div>
                <div>
                  <label>原价</label>
                  <InputNumber
                    style={{ width: '100%' }}
                    value={editModal.record.msrp}
                    onChange={(v) =>
                      setEditModal((p) => (p.record ? { ...p, record: { ...p.record!, msrp: v || 0 } } : p))
                    }
                  />
                </div>
                <div>
                  <label>图片地址</label>
                  <Input
                    value={editModal.record.image_url}
                    onChange={(e) =>
                      setEditModal((p) =>
                        p.record ? { ...p, record: { ...p.record!, image_url: e.target.value } } : p,
                      )
                    }
                  />
                  {editModal.record.image_url && (
                    <Image src={editModal.record.image_url} width={120} style={{ marginTop: 6, borderRadius: 4 }} />
                  )}
                </div>
                <div>
                  <label>产品网址</label>
                  <Input
                    value={editModal.record.product_url}
                    onChange={(e) =>
                      setEditModal((p) =>
                        p.record ? { ...p, record: { ...p.record!, product_url: e.target.value } } : p,
                      )
                    }
                  />
                </div>
              </div>
            )}
          </Modal>
        </div>
      ),
    },
    ...(isAdmin
      ? [
          {
            key: 'permissions',
            label: '权限管理',
            children: <PermissionManageModal />,
          },
        ]
      : []),
  ];

  return (
    <div style={{ padding: 24 }}>
      <Tabs activeKey={activeTab} onChange={setActiveTab} items={tabItems} />
    </div>
  );
};

export default ProductsPage;
