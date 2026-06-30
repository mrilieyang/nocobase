/**
 * This file is part of the NocoBase (R) project.
 * Copyright (c) 2020-2024 NocoBase Co., Ltd.
 * Authors: NocoBase Team.
 *
 * This project is dual-licensed under AGPL-3.0 and NocoBase Commercial License.
 * For more information, please refer to: https://www.nocobase.com/agreement.
 */

import React, { useEffect, useState } from 'react';
import { Table, Checkbox, Button, message, Spin, Card } from 'antd';
import { useAPIClient } from '@nocobase/client';

export default function PermissionManageModal() {
  const api = useAPIClient();
  const [users, setUsers] = useState<any[]>([]);
  const [perms, setPerms] = useState<Record<number, any>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const userRes = await api.resource('users').list({ pageSize: 200, sort: 'id' });
      const userList: any[] = userRes?.data?.data || [];
      const permRes = await api.resource('erp_product_actions').list({ pageSize: 200 });
      const permList: any[] = permRes?.data?.data || [];
      const permMap: Record<number, any> = {};
      permList.forEach((p) => {
        permMap[p.userId] = p;
      });
      setUsers(userList);
      setPerms(permMap);
    } catch (err: any) {
      setError('加载失败: ' + (err?.response?.data?.errors?.[0]?.message || err?.message || '未知错误'));
    }
    setLoading(false);
  };

  const togglePerm = (userId: number, field: string, value: boolean) => {
    setPerms((prev) => ({ ...prev, [userId]: { ...prev[userId], userId, [field]: value } }));
  };

  const savePermissions = async () => {
    setSaving(true);
    try {
      for (const [userIdStr, perm] of Object.entries(perms)) {
        const userId = Number(userIdStr);
        const user = users.find((u) => u.id === userId);
        if (!user) continue;
        if (perm.id) {
          await api.resource('erp_product_actions').update({
            filterByTk: perm.id,
            values: {
              userId,
              username: user.nickname || user.username || '',
              canEdit: perm.canEdit,
              canDelete: perm.canDelete,
              canImport: perm.canImport,
            },
          });
        } else {
          await api.resource('erp_product_actions').create({
            values: {
              userId,
              username: user.nickname || user.username || '',
              canEdit: perm.canEdit || false,
              canDelete: perm.canDelete || false,
              canImport: perm.canImport || false,
            },
          });
        }
      }
      message.success('权限保存成功');
      loadData();
    } catch (err: any) {
      message.error('保存失败: ' + (err?.response?.data?.errors?.[0]?.message || err?.message || ''));
    }
    setSaving(false);
  };

  const columns = [
    { title: '用户', key: 'username', width: 140, render: (_: any, r: any) => r.nickname || r.username },
    { title: '邮箱', dataIndex: 'email', key: 'email', width: 200 },
    {
      title: '编辑',
      key: 'canEdit',
      width: 60,
      render: (_: any, r: any) => (
        <Checkbox
          checked={perms[r.id]?.canEdit || false}
          onChange={(e) => togglePerm(r.id, 'canEdit', e.target.checked)}
        />
      ),
    },
    {
      title: '删除',
      key: 'canDelete',
      width: 60,
      render: (_: any, r: any) => (
        <Checkbox
          checked={perms[r.id]?.canDelete || false}
          onChange={(e) => togglePerm(r.id, 'canDelete', e.target.checked)}
        />
      ),
    },
    {
      title: '导入JSONL',
      key: 'canImport',
      width: 90,
      render: (_: any, r: any) => (
        <Checkbox
          checked={perms[r.id]?.canImport || false}
          onChange={(e) => togglePerm(r.id, 'canImport', e.target.checked)}
        />
      ),
    },
  ];

  if (error) {
    return (
      <Card>
        <div style={{ color: '#999', textAlign: 'center', padding: 40 }}>{error}</div>
      </Card>
    );
  }

  return (
    <Card>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 16 }}>
        <Button type="primary" loading={saving} onClick={savePermissions}>
          保存权限设置
        </Button>
      </div>
      {loading ? (
        <div style={{ textAlign: 'center', padding: 40 }}>
          <Spin />
        </div>
      ) : (
        <Table rowKey="id" columns={columns} dataSource={users} pagination={{ pageSize: 50 }} scroll={{ x: 600 }} />
      )}
      <div style={{ marginTop: 8, fontSize: 12, color: '#999' }}>对应用户勾选后即赋予对应操作权限</div>
    </Card>
  );
}
