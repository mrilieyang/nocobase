/**
 * This file is part of the NocoBase (R) project.
 * Copyright (c) 2020-2024 NocoBase Co., Ltd.
 * Authors: NocoBase Team.
 *
 * This project is dual-licensed under AGPL-3.0 and NocoBase Commercial License.
 * For more information, please refer to: https://www.nocobase.com/agreement.
 */

import { Plugin } from '@nocobase/client';
import models from './models';
import ProductsPage from '../client-v2/pages/ProductsPage';
import AiImageWorkflowPage from '../client-v2/pages/AiImageWorkflowPage';
import ForgotPasswordPage from '../client-v2/pages/ForgotPasswordPage';

export class PluginCrossBorderErpClient extends Plugin {
  async load() {
    this.flowEngine.registerModels(models);

    // Register in V1 client so Formily/Schema renderer can resolve the component
    this.app.addComponents({
      ProductsPage,
      ErpProductsPage: ProductsPage,
      AiImageWorkflowPage,
    });

    // Register forgot password route (V1 router)
    this.app.router.add('erp.forgotPassword', {
      path: '/erp-forgot-password',
      skipAuthCheck: true,
      Component: ForgotPasswordPage,
    });
  }
}

export default PluginCrossBorderErpClient;
