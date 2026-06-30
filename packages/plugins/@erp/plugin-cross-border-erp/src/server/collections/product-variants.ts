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
  name: 'product_variants',
  dataCategory: 'business',
  title: '{{t("Product Variants")}}',
  titleField: 'sku',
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
      interface: 'm2o',
      type: 'belongsTo',
      name: 'product',
      target: 'products',
      foreignKey: 'product_id',
      uiSchema: {
        type: 'string',
        title: '{{t("Product")}}',
        'x-component': 'Select',
        required: true,
      },
    },
    {
      interface: 'input',
      type: 'string',
      name: 'sku',
      unique: true,
      uiSchema: {
        type: 'string',
        title: '{{t("Variant SKU")}}',
        'x-component': 'Input',
        required: true,
      },
    },
    {
      interface: 'json',
      type: 'json',
      name: 'attrs',
      uiSchema: {
        type: 'object',
        title: '{{t("Attributes")}}',
        'x-component': 'Input.JSON',
      },
    },
    {
      interface: 'input',
      type: 'string',
      name: 'barcode',
      uiSchema: {
        type: 'string',
        title: '{{t("Barcode")}}',
        'x-component': 'Input',
      },
    },
    {
      interface: 'number',
      type: 'float',
      name: 'purchase_price',
      uiSchema: {
        type: 'number',
        title: '{{t("Purchase Price")}}',
        'x-component': 'InputNumber',
      },
    },
    {
      interface: 'number',
      type: 'float',
      name: 'selling_price',
      uiSchema: {
        type: 'number',
        title: '{{t("Selling Price")}}',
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
      interface: 'm2o',
      type: 'belongsTo',
      name: 'image',
      target: 'attachments',
      foreignKey: 'image_id',
      uiSchema: {
        type: 'string',
        title: '{{t("Variant Image")}}',
        'x-component': 'Upload.Attachment',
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
