/**
 * This file is part of the NocoBase (R) project.
 * Copyright (c) 2020-2024 NocoBase Co., Ltd.
 * Authors: NocoBase Team.
 *
 * This project is dual-licensed under AGPL-3.0 and NocoBase Commercial License.
 * For more information, please refer to: https://www.nocobase.com/agreement.
 */

import React, { useState } from 'react';
import { Form, Input, Button, message, Result } from 'antd';
import { Link } from 'react-router-dom';
import { css } from '@emotion/css';

const BASE = '';

async function api(path: string, body?: any) {
  const res = await fetch(`/api/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  return res.json();
}

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<'find' | 'reset' | 'done'>('find');
  const [userInfo, setUserInfo] = useState<{ id: number; email: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const handleFind = async (values: { email: string }) => {
    setLoading(true);
    try {
      const res = await api('erpPasswordReset:findUser', { email: values.email });
      if (res?.data?.id) {
        setUserInfo({ id: res.data.id, email: res.data.email });
        setStep('reset');
      } else {
        message.error('未找到该用户');
      }
    } catch (e) {
      message.error('查询失败');
    }
    setLoading(false);
  };

  const handleReset = async (values: { password: string; confirm: string }) => {
    if (values.password !== values.confirm) {
      message.error('两次密码不一致');
      return;
    }
    if (values.password.length < 6) {
      message.error('密码至少6位');
      return;
    }
    setLoading(true);
    try {
      const res = await api('erpPasswordReset:resetPassword', { id: userInfo!.id, password: values.password });
      if (res.success) {
        message.success('密码重置成功');
        setStep('done');
      } else {
        message.error('重置失败');
      }
    } catch (e: any) {
      message.error('重置失败');
    }
    setLoading(false);
  };

  const btnStyle = css`
    height: 40px;
    font-size: 14px;
    border-radius: 6px;
    background: linear-gradient(135deg, #333, #555);
    border: none;
    color: #fff;
    font-weight: 500;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
    &:hover {
      background: linear-gradient(135deg, #222, #444) !important;
      color: #fff !important;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25) !important;
    }
    &:active {
      background: linear-gradient(135deg, #111, #333) !important;
    }
  `;

  const inputStyle = css`
    height: 44px;
    font-size: 15px;
    border-radius: 8px;
    padding: 8px 14px;
    border-color: #d0d0d0;
    &:hover {
      border-color: #888;
    }
    &:focus {
      border-color: #555;
      box-shadow: 0 0 0 3px rgba(0, 0, 0, 0.08);
    }
  `;

  if (step === 'done') {
    return (
      <PageWrapper>
        <div className={cardStyle}>
          <Result
            status="success"
            title="密码重置成功"
            subTitle="请使用新密码登录"
            extra={
              <Link to="/signin">
                <Button type="primary" className={btnStyle}>
                  返回登录
                </Button>
              </Link>
            }
          />
        </div>
      </PageWrapper>
    );
  }

  return (
    <PageWrapper>
      <div className={cardStyle}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div style={{ fontSize: 18, fontWeight: 700, color: '#333' }}>跨境电商ERP</div>
        </div>
        {step === 'find' ? (
          <Form layout="vertical" onFinish={handleFind}>
            <Form.Item
              label={<span style={{ fontSize: 13, fontWeight: 500, color: '#333' }}>用户名或邮箱</span>}
              name="email"
              rules={[{ required: true, message: '请输入用户名或邮箱' }]}
            >
              <Input className={inputStyle} placeholder="请输入用户名或邮箱" />
            </Form.Item>
            <Form.Item>
              <Button loading={loading} type="primary" htmlType="submit" block className={btnStyle}>
                下一步
              </Button>
            </Form.Item>
            <div style={{ textAlign: 'center' }}>
              <Link to="/signin" style={{ color: '#555', fontSize: 13 }}>
                返回登录
              </Link>
            </div>
          </Form>
        ) : (
          <Form layout="vertical" onFinish={handleReset}>
            <div style={{ marginBottom: 12, color: '#666', fontSize: 13 }}>
              正在为 <strong>{userInfo?.email}</strong> 重置密码
            </div>
            <Form.Item
              label={<span style={{ fontSize: 13, fontWeight: 500, color: '#333' }}>新密码</span>}
              name="password"
              rules={[
                { required: true, message: '请输入新密码' },
                { min: 6, message: '密码至少6位' },
              ]}
            >
              <Input.Password className={inputStyle} placeholder="至少6位" />
            </Form.Item>
            <Form.Item
              label={<span style={{ fontSize: 13, fontWeight: 500, color: '#333' }}>确认新密码</span>}
              name="confirm"
              rules={[{ required: true, message: '请确认新密码' }]}
            >
              <Input.Password className={inputStyle} placeholder="再次输入新密码" />
            </Form.Item>
            <Form.Item>
              <Button loading={loading} type="primary" htmlType="submit" block className={btnStyle}>
                重置密码
              </Button>
            </Form.Item>
            <div style={{ textAlign: 'center' }}>
              <Link to="/signin" style={{ color: '#555', fontSize: 13 }}>
                返回登录
              </Link>
            </div>
          </Form>
        )}
      </div>
    </PageWrapper>
  );
}

function PageWrapper({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={css`
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        background: linear-gradient(135deg, #f5f5f5 0%, #e8e8e8 50%, #fafafa 100%);
        padding: 24px;
      `}
    >
      {children}
    </div>
  );
}

const cardStyle = css`
  width: 100%;
  max-width: 420px;
  background: #fff;
  border-radius: 16px;
  box-shadow: 0 8px 50px rgba(0, 0, 0, 0.06);
  padding: 40px 36px 32px;
  position: relative;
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
`;
