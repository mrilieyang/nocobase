/**
 * This file is part of the NocoBase (R) project.
 * Copyright (c) 2020-2024 NocoBase Co., Ltd.
 * Authors: NocoBase Team.
 *
 * This project is dual-licensed under AGPL-3.0 and NocoBase Commercial License.
 * For more information, please refer to: https://www.nocobase.com/agreement.
 */

import React, { useState, useRef, useCallback } from 'react';
import {
  Button,
  Card,
  Input,
  Select,
  Space,
  Table,
  message,
  Image,
  Tag,
  Progress,
  Steps,
  Empty,
  Row,
  Col,
  Typography,
} from 'antd';
import {
  DownloadOutlined,
  DeleteOutlined,
  PlusOutlined,
  LoadingOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  InboxOutlined,
  PictureOutlined,
} from '@ant-design/icons';
import { useAPIClient } from '@nocobase/client';

const { TextArea } = Input;
const { Text, Title } = Typography;

/** 单个 ASIN 的处理状态 */
interface AsinTask {
  asin: string;
  title?: string;
  originalImage?: string;
  status: 'pending' | 'processing' | 'done' | 'error';
  resultImage?: string;
  errorMsg?: string;
}

type TaskType = 'generate' | 'removeBg' | 'replaceBg';

const TASK_TYPE_OPTIONS: { value: TaskType; label: string; desc: string }[] = [
  { value: 'generate', label: 'AI 生成主图', desc: '根据商品标题或描述生成全新的主图' },
  { value: 'removeBg', label: '去除背景', desc: '自动识别并移除商品图片背景' },
  { value: 'replaceBg', label: '替换背景', desc: '去除原背景并替换为指定的新背景' },
];

const AiImageWorkflowPage: React.FC = () => {
  const api = useAPIClient();
  const [taskType, setTaskType] = useState<TaskType>('generate');
  const [prompt, setPrompt] = useState('');
  const [asinInput, setAsinInput] = useState('');
  const [tasks, setTasks] = useState<AsinTask[]>([]);
  const [loading, setLoading] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  /** 添加 ASIN 到任务列表 */
  const handleAddAsins = useCallback(() => {
    const asins = asinInput
      .split(/[,，\s\n]+/)
      .map((s) => s.trim().toUpperCase())
      .filter((s) => /^[A-Z0-9]{10}$/.test(s));

    if (!asins.length) {
      message.warning('请输入有效的 ASIN（10位字母数字）');
      return;
    }

    const existingAsins = new Set(tasks.map((t) => t.asin));
    const newTasks: AsinTask[] = asins
      .filter((a) => !existingAsins.has(a))
      .map((asin) => ({ asin, status: 'pending' as const }));

    if (!newTasks.length) {
      message.info('这些 ASIN 已在列表中');
      return;
    }

    setTasks((prev) => [...prev, ...newTasks]);
    setAsinInput('');
    message.success(`已添加 ${newTasks.length} 个 ASIN`);
  }, [asinInput, tasks]);

  /** 移除单个 ASIN */
  const handleRemoveAsin = useCallback((asin: string) => {
    setTasks((prev) => prev.filter((t) => t.asin !== asin));
  }, []);

  /** 清空任务列表 */
  const handleClearAll = useCallback(() => {
    setTasks([]);
    setCurrentStep(0);
  }, []);

  /** 开始执行任务 */
  const handleStartTask = useCallback(async () => {
    if (!tasks.length) {
      message.warning('请先添加要处理的 ASIN');
      return;
    }

    const pendingTasks = tasks.filter((t) => t.status === 'pending' || t.status === 'error');
    if (!pendingTasks.length) {
      message.info('所有 ASIN 已处理完毕');
      return;
    }

    setLoading(true);
    setCurrentStep(1);

    // 逐个处理 ASIN
    for (let i = 0; i < pendingTasks.length; i++) {
      const task = pendingTasks[i];

      // 标记处理中
      setTasks((prev) => prev.map((t) => (t.asin === task.asin ? { ...t, status: 'processing' as const } : t)));

      try {
        // TODO: 对接 AI 制图 API
        // const res = await api.request({ url: '/api/erp-ai-image/process', method: 'POST', data: { ... } });
        // const resultImage = res.data.data.resultUrl;

        // 模拟处理延迟
        await new Promise((resolve) => setTimeout(resolve, 2000));

        // 模拟结果：保留原图链接占位
        const resultImage = task.originalImage ? task.originalImage.replace(/\.(jpg|jpeg|png)/i, '_processed.$1') : '';

        setTasks((prev) =>
          prev.map((t) =>
            t.asin === task.asin ? { ...t, status: 'done' as const, resultImage: resultImage || undefined } : t,
          ),
        );
      } catch (err: any) {
        setTasks((prev) =>
          prev.map((t) =>
            t.asin === task.asin ? { ...t, status: 'error' as const, errorMsg: err?.message || '处理失败' } : t,
          ),
        );
      }
    }

    setLoading(false);
    setCurrentStep(2);
    message.success('处理完成');
  }, [api, tasks]);

  /** 已完成的结果列表 */
  const doneTasks = tasks.filter((t) => t.status === 'done');
  const [showResults, setShowResults] = useState(false);

  // 当有处理完成的 ASIN 时，自动显示结果
  React.useEffect(() => {
    if (doneTasks.length > 0) {
      setShowResults(true);
    }
  }, [doneTasks.length]);

  /** 下载单张结果图片 */
  const handleDownload = useCallback((task: AsinTask) => {
    if (!task.resultImage) {
      message.warning('暂无处理结果');
      return;
    }
    const a = document.createElement('a');
    a.href = task.resultImage;
    a.download = `${task.asin}_processed.jpg`;
    a.click();
  }, []);

  /** 下载全部结果（ZIP） */
  const handleDownloadAll = useCallback(() => {
    if (!doneTasks.length) {
      message.warning('没有可下载的结果');
      return;
    }
    // TODO: 批量下载打包为 ZIP
    // 目前逐个下载
    doneTasks.forEach((task) => handleDownload(task));
  }, [doneTasks, handleDownload]);

  /** 重新处理失败的 ASIN */
  const handleRetry = useCallback(() => {
    setCurrentStep(0);
  }, []);

  /** 渲染处理状态标签 */
  const renderStatusTag = (status: AsinTask['status']) => {
    const map = {
      pending: { color: 'default', icon: null, text: '等待处理' },
      processing: { color: 'processing', icon: <LoadingOutlined />, text: '处理中' },
      done: { color: 'success', icon: <CheckCircleOutlined />, text: '已完成' },
      error: { color: 'error', icon: <CloseCircleOutlined />, text: '失败' },
    };
    const s = map[status];
    return (
      <Tag icon={s.icon} color={s.color}>
        {s.text}
      </Tag>
    );
  };

  /** 任务列表表格列 */
  const taskColumns = [
    {
      title: 'ASIN',
      dataIndex: 'asin',
      key: 'asin',
      width: 130,
      render: (v: string) => <Text code>{v}</Text>,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 110,
      render: (_: any, r: AsinTask) => renderStatusTag(r.status),
    },
    {
      title: '商品标题',
      dataIndex: 'title',
      key: 'title',
      ellipsis: true,
      render: (v: string) => v || '-',
    },
    {
      title: '原图',
      key: 'original',
      width: 100,
      render: (_: any, r: AsinTask) =>
        r.originalImage ? (
          <Image src={r.originalImage} width={60} height={60} style={{ objectFit: 'cover', borderRadius: 4 }} />
        ) : (
          '-'
        ),
    },
    {
      title: '处理后',
      key: 'result',
      width: 100,
      render: (_: any, r: AsinTask) =>
        r.resultImage ? (
          <Image src={r.resultImage} width={60} height={60} style={{ objectFit: 'cover', borderRadius: 4 }} />
        ) : r.status === 'done' ? (
          <Tag>无图</Tag>
        ) : (
          '-'
        ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 80,
      render: (_: any, r: AsinTask) => (
        <Space>
          {r.status === 'done' && r.resultImage && (
            <Button type="link" size="small" icon={<DownloadOutlined />} onClick={() => handleDownload(r)} />
          )}
          {r.status !== 'processing' && (
            <Button
              type="link"
              size="small"
              danger
              icon={<DeleteOutlined />}
              onClick={() => handleRemoveAsin(r.asin)}
            />
          )}
        </Space>
      ),
    },
  ];

  return (
    <div style={{ padding: 24, maxWidth: 1200, margin: '0 auto' }}>
      <Title level={3} style={{ marginBottom: 4 }}>
        AI 制图工作流
      </Title>
      <Text type="secondary" style={{ display: 'block', marginBottom: 24 }}>
        对 Amazon 商品图片进行 AI 批量处理：生成主图、去除背景、替换背景
      </Text>

      {/* 步骤指示 */}
      <Steps
        current={currentStep}
        size="small"
        style={{ marginBottom: 24, maxWidth: 600 }}
        items={[
          { title: '配置任务', description: '选择 ASIN 和处理类型' },
          { title: '执行处理', description: 'AI 批量处理图片' },
          { title: '完成导出', description: '查看结果并下载' },
        ]}
      />

      <Row gutter={16}>
        <Col span={24} lg={16}>
          {/* 第一步：选择商品 */}
          <Card title="1. 选择商品" style={{ marginBottom: 16 }}>
            <Space direction="vertical" style={{ width: '100%' }}>
              <div style={{ display: 'flex', gap: 8 }}>
                <TextArea
                  placeholder="输入 ASIN，多个用逗号、空格或换行分隔"
                  value={asinInput}
                  onChange={(e) => setAsinInput(e.target.value)}
                  rows={2}
                  style={{ flex: 1 }}
                />
                <Space direction="vertical" size={4}>
                  <Button onClick={handleAddAsins} type="primary" icon={<PlusOutlined />}>
                    添加
                  </Button>
                  <Button onClick={handleClearAll} danger disabled={!tasks.length}>
                    清空
                  </Button>
                </Space>
              </div>

              {/* ASIN 标签列表 */}
              {tasks.length > 0 && (
                <div style={{ marginTop: 8 }}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    已添加 <Tag color="blue">{tasks.length}</Tag> 个 ASIN：
                  </Text>
                  <div style={{ marginTop: 4, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    {tasks.map((t) => (
                      <Tag
                        key={t.asin}
                        closable={t.status !== 'processing'}
                        onClose={() => handleRemoveAsin(t.asin)}
                        color={t.status === 'error' ? 'red' : t.status === 'done' ? 'green' : undefined}
                      >
                        {t.status === 'processing' && <LoadingOutlined style={{ marginRight: 4 }} />}
                        {t.asin}
                      </Tag>
                    ))}
                  </div>
                </div>
              )}
            </Space>
          </Card>

          {/* 第二步：选择处理类型 */}
          <Card title="2. 选择处理类型" style={{ marginBottom: 16 }}>
            <Space direction="vertical" style={{ width: '100%' }}>
              <Select
                value={taskType}
                onChange={setTaskType}
                style={{ width: '100%' }}
                options={TASK_TYPE_OPTIONS.map((opt) => ({
                  value: opt.value,
                  label: `${opt.label} — ${opt.desc}`,
                }))}
              />

              {taskType === 'generate' && (
                <div>
                  <Text type="secondary" style={{ display: 'block', marginBottom: 4 }}>
                    图片描述词（可选，不填则根据商品标题自动生成）
                  </Text>
                  <TextArea
                    placeholder="例如：白色背景、高清、产品正面展示、简洁风格"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    rows={3}
                  />
                </div>
              )}

              {taskType === 'replaceBg' && (
                <div>
                  <Text type="secondary" style={{ display: 'block', marginBottom: 4 }}>
                    描述想要的背景
                  </Text>
                  <TextArea
                    placeholder="例如：白色纯色背景 / 户外自然光 / 室内简约环境 / 海边沙滩"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    rows={2}
                  />
                </div>
              )}
            </Space>
          </Card>

          {/* 第三步：执行 */}
          <Card title="3. 执行处理">
            <Space>
              <Button type="primary" size="large" onClick={handleStartTask} loading={loading} disabled={!tasks.length}>
                {loading
                  ? '处理中...'
                  : `开始处理 (${tasks.filter((t) => t.status === 'pending' || t.status === 'error').length} 个任务)`}
              </Button>
              {tasks.some((t) => t.status === 'error') && <Button onClick={handleRetry}>重试失败的</Button>}
            </Space>
            {loading && (
              <Progress
                percent={Math.round(
                  (tasks.filter((t) => t.status === 'done' || t.status === 'error').length / tasks.length) * 100,
                )}
                style={{ marginTop: 12 }}
                status="active"
              />
            )}
          </Card>
        </Col>

        <Col span={24} lg={8}>
          {/* 右侧：任务队列和统计 */}
          <Card title="任务队列" style={{ marginBottom: 16 }}>
            {tasks.length > 0 ? (
              <Space direction="vertical" style={{ width: '100%' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Text>
                    总计: <Tag>{tasks.length}</Tag>
                  </Text>
                  <Text>
                    已完成: <Tag color="green">{doneTasks.length}</Tag>
                  </Text>
                  <Text>
                    失败: <Tag color="red">{tasks.filter((t) => t.status === 'error').length}</Tag>
                  </Text>
                </div>
                <Progress
                  percent={tasks.length ? Math.round((doneTasks.length / tasks.length) * 100) : 0}
                  size="small"
                />
              </Space>
            ) : (
              <Empty description="暂无任务" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            )}
          </Card>

          {/* 快捷操作 */}
          <Card title="快捷操作">
            <Space direction="vertical" style={{ width: '100%' }}>
              <Button block icon={<PictureOutlined />}>
                从商品管理导入选中 ASIN
              </Button>
              <Button block icon={<InboxOutlined />}>
                上传 ASIN 列表文件
              </Button>
              {doneTasks.length > 0 && (
                <Button block type="primary" icon={<DownloadOutlined />} onClick={handleDownloadAll}>
                  下载全部结果 ({doneTasks.length})
                </Button>
              )}
            </Space>
          </Card>
        </Col>
      </Row>

      {/* 结果列表 */}
      {showResults && tasks.length > 0 && (
        <Card title={`处理结果 (${doneTasks.length}/${tasks.length})`} style={{ marginTop: 16 }}>
          <Table
            dataSource={tasks}
            columns={taskColumns}
            rowKey="asin"
            pagination={false}
            size="small"
            scroll={{ x: 700 }}
          />
        </Card>
      )}

      {/* 隐藏的文件输入 */}
      <input ref={fileInputRef} type="file" accept=".txt,.csv" style={{ display: 'none' }} />
    </div>
  );
};

export default AiImageWorkflowPage;
