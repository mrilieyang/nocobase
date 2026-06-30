/**
 * This file is part of the NocoBase (R) project.
 * Copyright (c) 2020-2024 NocoBase Co., Ltd.
 * Authors: NocoBase Team.
 *
 * This project is dual-licensed under AGPL-3.0 and NocoBase Commercial License.
 * For more information, please refer to: https://www.nocobase.com/agreement.
 */

import { defineCollection } from '@nocobase/database';

export default defineCollection({
  origin: '@erp/plugin-cross-border-erp',
  dumpRules: {
    group: 'erp',
  },
  name: 'products',
  dataCategory: 'business',
  title: '{{t("Products")}}',
  titleField: 'name',
  createdBy: true,
  updatedBy: true,
  logging: true,
  fields: [
    {
      name: 'id',
      type: 'bigInt',
      autoIncrement: true,
      primaryKey: true,
      allowNull: false,
      uiSchema: { type: 'number', title: '{{t("ID")}}', 'x-component': 'InputNumber', 'x-read-pretty': true },
      interface: 'integer',
    },
    {
      interface: 'input',
      type: 'string',
      name: 'name',
      uiSchema: {
        type: 'string',
        title: '{{t("Product Name")}}',
        'x-component': 'Input',
        required: true,
      },
    },
    {
      interface: 'input',
      type: 'string',
      name: 'name_en',
      uiSchema: {
        type: 'string',
        title: '{{t("English Name")}}',
        'x-component': 'Input',
      },
    },
    {
      interface: 'input',
      type: 'uid',
      name: 'sku',
      unique: true,
      prefix: 'SKU-',
      uiSchema: {
        type: 'string',
        title: '{{t("SKU")}}',
        'x-component': 'Input',
        'x-read-pretty': true,
      },
    },
    {
      interface: 'input',
      type: 'string',
      name: 'hs_code',
      uiSchema: {
        type: 'string',
        title: '{{t("HS Code")}}',
        'x-component': 'Input',
      },
    },
    {
      interface: 'input',
      type: 'string',
      name: 'brand',
      uiSchema: {
        type: 'string',
        title: '{{t("Brand")}}',
        'x-component': 'Input',
      },
    },
    {
      interface: 'select',
      type: 'string',
      name: 'unit',
      uiSchema: {
        type: 'string',
        title: '{{t("Unit")}}',
        'x-component': 'Select',
        enum: [
          { value: 'pcs', label: '{{t("Pieces")}}' },
          { value: 'kg', label: '{{t("Kilogram")}}' },
          { value: 'm', label: '{{t("Meter")}}' },
          { value: 'set', label: '{{t("Set")}}' },
          { value: 'pair', label: '{{t("Pair")}}' },
          { value: 'box', label: '{{t("Box")}}' },
        ],
      },
    },
    {
      interface: 'number',
      type: 'float',
      name: 'length',
      uiSchema: {
        type: 'number',
        title: '{{t("Length (cm)")}}',
        'x-component': 'InputNumber',
      },
    },
    {
      interface: 'number',
      type: 'float',
      name: 'width',
      uiSchema: {
        type: 'number',
        title: '{{t("Width (cm)")}}',
        'x-component': 'InputNumber',
      },
    },
    {
      interface: 'number',
      type: 'float',
      name: 'height',
      uiSchema: {
        type: 'number',
        title: '{{t("Height (cm)")}}',
        'x-component': 'InputNumber',
      },
    },
    {
      interface: 'number',
      type: 'float',
      name: 'weight',
      uiSchema: {
        type: 'number',
        title: '{{t("Weight (kg)")}}',
        'x-component': 'InputNumber',
      },
    },
    {
      interface: 'number',
      type: 'float',
      name: 'purchase_price',
      uiSchema: {
        type: 'number',
        title: '{{t("Default Purchase Price")}}',
        'x-component': 'InputNumber',
      },
    },
    {
      interface: 'number',
      type: 'float',
      name: 'selling_price',
      uiSchema: {
        type: 'number',
        title: '{{t("Suggested Selling Price")}}',
        'x-component': 'InputNumber',
      },
    },
    {
      interface: 'radioGroup',
      type: 'string',
      name: 'status',
      uiSchema: {
        type: 'string',
        title: '{{t("Status")}}',
        'x-component': 'Radio.Group',
        enum: [
          { value: 'active', label: '{{t("Active")}}', color: 'green' },
          { value: 'discontinued', label: '{{t("Discontinued")}}', color: 'red' },
          { value: 'developing', label: '{{t("Developing")}}', color: 'orange' },
        ],
        default: 'active',
      },
    },
    {
      interface: 'markdown',
      type: 'text',
      name: 'description',
      uiSchema: {
        type: 'string',
        title: '{{t("Description")}}',
        'x-component': 'MarkdownVditor',
      },
    },
    {
      interface: 'm2m',
      type: 'belongsToMany',
      name: 'images',
      target: 'attachments',
      uiSchema: {
        type: 'array',
        title: '{{t("Images")}}',
        'x-component': 'Upload.Attachment',
      },
    },
    {
      interface: 'm2o',
      type: 'belongsTo',
      name: 'category',
      target: 'product_categories',
      foreignKey: 'category_id',
      uiSchema: {
        type: 'string',
        title: '{{t("Category")}}',
        'x-component': 'Select',
      },
    },
    {
      interface: 'm2o',
      type: 'belongsTo',
      name: 'supplier',
      target: 'suppliers',
      foreignKey: 'supplier_id',
      uiSchema: {
        type: 'string',
        title: '{{t("Default Supplier")}}',
        'x-component': 'Select',
      },
    },
    {
      interface: 'createdAt',
      type: 'date',
      name: 'created_at',
      field: 'created_at',
      uiSchema: {
        type: 'datetime',
        title: '{{t("Created At")}}',
        'x-component': 'DatePicker',
        'x-read-pretty': true,
      },
    },
    {
      interface: 'updatedAt',
      type: 'date',
      name: 'updated_at',
      field: 'updated_at',
      uiSchema: {
        type: 'datetime',
        title: '{{t("Updated At")}}',
        'x-component': 'DatePicker',
        'x-read-pretty': true,
      },
    },
  ],
});
