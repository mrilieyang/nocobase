/**
 * This file is part of the NocoBase (R) project.
 * Copyright (c) 2020-2024 NocoBase Co., Ltd.
 * Authors: NocoBase Team.
 *
 * This project is dual-licensed under AGPL-3.0 and NocoBase Commercial License.
 * For more information, please refer to: https://www.nocobase.com/agreement.
 */

import { Plugin } from '@nocobase/client-v2';
import ProductsPage from './pages/ProductsPage';
import AiImageWorkflowPage from './pages/AiImageWorkflowPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';

export class PluginCrossBorderErpClientV2 extends Plugin {
  async load() {
    this.app.addComponents({
      ProductsPage,
      ErpProductsPage: ProductsPage,
      AiImageWorkflowPage,
    });

    this.router.add('erp.forgotPassword', {
      path: '/forgot-password',
      skipAuthCheck: true,
      Component: ForgotPasswordPage,
    });
  }
}

export default PluginCrossBorderErpClientV2;
