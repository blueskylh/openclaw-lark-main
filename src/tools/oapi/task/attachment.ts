/**
 * Copyright (c) 2026 ByteDance Ltd. and/or its affiliates
 * SPDX-License-Identifier: MIT
 *
 * feishu_task_attachment tool -- Manage Feishu task attachments.
 *
 * Actions: upload, list, get, delete
 *
 * Uses the Feishu Task v2 API:
 *   - upload: POST   /open-apis/task/v2/attachments/upload (multipart/form-data)
 *   - list:   GET    /open-apis/task/v2/attachments
 *   - get:    GET    /open-apis/task/v2/attachments/:attachment_guid
 *   - delete: DELETE /open-apis/task/v2/attachments/:attachment_guid
 */
/* eslint-disable @typescript-eslint/no-explicit-any */

import * as fs from 'fs/promises';
import * as path from 'path';
import { createReadStream } from 'fs';
import type { OpenClawPluginApi } from 'openclaw/plugin-sdk';
import { Type } from '@sinclair/typebox';
import {
  json,
  createToolContext,
  assertLarkOk,
  handleInvokeErrorWithAutoAuth,
  registerTool,
  StringEnum,
} from '../helpers';
import type { PaginatedData } from '../sdk-types';

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

const FeishuTaskAttachmentSchema = Type.Union([
  // UPLOAD
  Type.Object({
    action: Type.Literal('upload'),
    resource_type: StringEnum(['task'], { description: '资源类型，目前固定为 "task"' }),
    resource_id: Type.String({ description: '资源 ID（任务 GUID）' }),
    file_path: Type.String({
      description: '本地文件路径（绝对路径）。飞书限制：单个附件最大 50MB，支持常见文件类型。',
    }),
    file_name: Type.Optional(
      Type.String({ description: '文件名（含扩展名），不填则使用 file_path 的文件名' }),
    ),
  }),

  // LIST
  Type.Object({
    action: Type.Literal('list'),
    resource_type: StringEnum(['task'], { description: '资源类型，目前固定为 "task"' }),
    resource_id: Type.String({ description: '资源 ID（任务 GUID）' }),
    page_size: Type.Optional(Type.Number({ description: '每页数量，默认 50，最大 50' })),
    page_token: Type.Optional(Type.String({ description: '分页标记' })),
  }),

  // GET
  Type.Object({
    action: Type.Literal('get'),
    attachment_guid: Type.String({ description: '附件 GUID' }),
  }),

  // DELETE
  Type.Object({
    action: Type.Literal('delete'),
    attachment_guid: Type.String({ description: '附件 GUID' }),
  }),
]);

// ---------------------------------------------------------------------------
// Params type
// ---------------------------------------------------------------------------

type FeishuTaskAttachmentParams =
  | {
      action: 'upload';
      resource_type: 'task';
      resource_id: string;
      file_path: string;
      file_name?: string;
    }
  | {
      action: 'list';
      resource_type: 'task';
      resource_id: string;
      page_size?: number;
      page_token?: string;
    }
  | {
      action: 'get';
      attachment_guid: string;
    }
  | {
      action: 'delete';
      attachment_guid: string;
    };

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

export function registerFeishuTaskAttachmentTool(api: OpenClawPluginApi) {
  if (!api.config) return;
  const cfg = api.config;

  const { toolClient, log } = createToolContext(api, 'feishu_task_attachment');

  registerTool(
    api,
    {
      name: 'feishu_task_attachment',
      label: 'Feishu Task Attachments',
      description:
        '【以用户身份】飞书任务附件管理工具。Actions: upload（上传本地文件作为任务附件，最大 50MB）, list（列出任务的所有附件）, get（获取附件详情）, delete（删除附件）。上传时需提供本地文件绝对路径。',
      parameters: FeishuTaskAttachmentSchema,
      async execute(_toolCallId: string, params: unknown) {
        const p = params as FeishuTaskAttachmentParams;

        try {
          const client = toolClient();

          switch (p.action) {
            // -----------------------------------------------------------------
            // UPLOAD
            // -----------------------------------------------------------------
            case 'upload': {
              log.info(`upload: resource_id=${p.resource_id}, file_path=${p.file_path}`);

              let fileBuffer: Buffer;
              let fileName: string;

              try {
                fileBuffer = await fs.readFile(p.file_path);
                fileName = p.file_name || path.basename(p.file_path);
                log.info(`upload: file_name=${fileName}, size=${fileBuffer.length}`);
              } catch (err) {
                return json({
                  error: `failed to read local file: ${err instanceof Error ? err.message : String(err)}`,
                });
              }

              const res: any = await client.invoke(
                'feishu_task_attachment.upload',
                (sdk, opts) =>
                  (sdk.task.v2.attachment as any).upload(
                    {
                      data: {
                        resource_type: p.resource_type,
                        resource_id: p.resource_id,
                        size: fileBuffer.length,
                        file: createReadStream(p.file_path) as any,
                      },
                    },
                    opts,
                  ),
                { as: 'user' },
              );
              assertLarkOk(res);

              log.info(`upload: uploaded attachment, guid=${res.data?.attachment?.guid}`);

              return json({ attachment: res.data?.attachment });
            }

            // -----------------------------------------------------------------
            // LIST
            // -----------------------------------------------------------------
            case 'list': {
              log.info(`list: resource_id=${p.resource_id}, page_size=${p.page_size ?? 50}`);

              const res: any = await client.invoke(
                'feishu_task_attachment.list',
                (sdk, opts) =>
                  (sdk.task.v2.attachment as any).list(
                    {
                      params: {
                        resource_type: p.resource_type,
                        resource_id: p.resource_id,
                        page_size: p.page_size,
                        page_token: p.page_token,
                        user_id_type: 'open_id' as any,
                      },
                    },
                    opts,
                  ),
                { as: 'user' },
              );
              assertLarkOk(res);

              const data = res.data as PaginatedData | undefined;
              log.info(`list: returned ${data?.items?.length ?? 0} attachments`);

              return json({
                attachments: data?.items,
                has_more: data?.has_more ?? false,
                page_token: data?.page_token,
              });
            }

            // -----------------------------------------------------------------
            // GET
            // -----------------------------------------------------------------
            case 'get': {
              log.info(`get: attachment_guid=${p.attachment_guid}`);

              const res: any = await client.invoke(
                'feishu_task_attachment.get',
                (sdk, opts) =>
                  (sdk.task.v2.attachment as any).get(
                    {
                      path: { attachment_guid: p.attachment_guid },
                      params: { user_id_type: 'open_id' as any },
                    },
                    opts,
                  ),
                { as: 'user' },
              );
              assertLarkOk(res);

              log.info(`get: returned attachment ${p.attachment_guid}`);

              return json({ attachment: res.data?.attachment });
            }

            // -----------------------------------------------------------------
            // DELETE
            // -----------------------------------------------------------------
            case 'delete': {
              log.info(`delete: attachment_guid=${p.attachment_guid}`);

              const res: any = await client.invoke(
                'feishu_task_attachment.delete',
                (sdk, opts) =>
                  (sdk.task.v2.attachment as any).delete(
                    { path: { attachment_guid: p.attachment_guid } },
                    opts,
                  ),
                { as: 'user' },
              );
              assertLarkOk(res);

              log.info(`delete: deleted attachment ${p.attachment_guid}`);

              return json({ success: true, attachment_guid: p.attachment_guid });
            }
          }
        } catch (err) {
          return await handleInvokeErrorWithAutoAuth(err, cfg);
        }
      },
    },
    { name: 'feishu_task_attachment' },
  );
}
