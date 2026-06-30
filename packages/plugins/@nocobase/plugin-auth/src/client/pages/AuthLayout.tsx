/**
 * This file is part of the NocoBase (R) project.
 * Copyright (c) 2020-2024 NocoBase Co., Ltd.
 * Authors: NocoBase Team.
 *
 * This project is dual-licensed under AGPL-3.0 and NocoBase Commercial License.
 * For more information, please refer to: https://www.nocobase.com/agreement.
 */

import { css } from '@emotion/css';
import { SwitchLanguage, useAPIClient, useRequest, useSystemSettings } from '@nocobase/client';
import { Spin } from 'antd';
import React, { FC } from 'react';
import { Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AuthenticatorsContext } from '../authenticator';

export const AuthenticatorsContextProvider: FC<{ children: React.ReactNode }> = ({ children }) => {
  const api = useAPIClient();
  const {
    data: authenticators = [],
    error,
    loading,
  } = useRequest(() =>
    api
      .resource('authenticators')
      .publicList()
      .then((res) => {
        return res?.data?.data || [];
      }),
  );

  if (loading) {
    return (
      <div style={{ textAlign: 'center', marginTop: 20 }}>
        <Spin />
      </div>
    );
  }

  if (error) {
    throw error;
  }

  return <AuthenticatorsContext.Provider value={authenticators as any}>{children}</AuthenticatorsContext.Provider>;
};

export function AuthLayout() {
  const { t } = useTranslation('lm-collections');
  return (
    <div
      className={css`
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        background: linear-gradient(135deg, #f5f5f5 0%, #e8e8e8 50%, #fafafa 100%);
        position: relative;
        padding: 24px;
        overflow: hidden;
        &::before {
          content: '';
          position: absolute;
          top: -120px;
          left: -120px;
          width: 300px;
          height: 300px;
          border-radius: 50%;
          background: radial-gradient(circle, rgba(0, 0, 0, 0.03) 0%, transparent 70%);
        }
        &::after {
          content: '';
          position: absolute;
          bottom: -160px;
          right: -120px;
          width: 400px;
          height: 400px;
          border-radius: 50%;
          background: radial-gradient(circle, rgba(0, 0, 0, 0.02) 0%, transparent 70%);
        }
      `}
    >
      <div style={{ position: 'fixed', top: '1.5em', right: '2em', zIndex: 10 }}>
        <SwitchLanguage />
      </div>

      {/* 登录卡片 */}
      <div
        className={css`
          width: 100%;
          max-width: 440px;
          background: #fff;
          border-radius: 16px;
          box-shadow: 0 8px 50px rgba(0, 0, 0, 0.06);
          padding: 48px 40px 36px;
          position: relative;
          z-index: 1;
          &::before {
            content: '';
            position: absolute;
            top: 0;
            left: 50%;
            transform: translateX(-50%);
            width: 64px;
            height: 4px;
            background: linear-gradient(90deg, #888, #333);
            border-radius: 0 0 4px 4px;
          }
          h1 {
            font-size: 22px;
            font-weight: 600;
            color: #222;
            margin-bottom: 2px;
            text-align: center;
          }
          .auth-subtitle {
            font-size: 14px;
            color: #999;
            text-align: center;
            margin-bottom: 32px;
            margin-top: 4px;
          }
        `}
      >
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div
            className={css`
              font-size: 22px;
              font-weight: 800;
              letter-spacing: 2px;
              background: linear-gradient(135deg, #333, #666);
              -webkit-background-clip: text;
              -webkit-text-fill-color: transparent;
              background-clip: text;
              display: inline-block;
            `}
          >
            跨境电商ERP
          </div>
        </div>
        <p className="auth-subtitle">欢迎登录</p>
        <AuthenticatorsContextProvider>
          <Outlet />
        </AuthenticatorsContextProvider>
      </div>
    </div>
  );
}
