---
name: feishu-task
description: |
  飞书任务管理工具,用于创建、查询、更新任务和清单。

  **当以下情况时使用此 Skill**:
  (1) 需要创建、查询、更新、删除任务
  (2) 需要创建、管理任务清单和分组
  (3) 需要查看任务列表或清单内的任务
  (4) 用户提到"任务"、"待办"、"to-do"、"清单"、"task"
  (5) 需要设置任务负责人、关注人、截止时间、提醒、依赖
  (6) 需要管理任务附件、评论、自定义字段
---

# 飞书任务管理

## 🚨 执行前必读

- ✅ **时间格式**：ISO 8601 / RFC 3339（带时区），例如 `2026-02-28T17:00:00+08:00`
- ✅ **current_user_id 强烈建议**：从消息上下文的 SenderId 获取（ou_...），工具会自动添加为 follower（如不在 members 中），确保创建者可以编辑任务
- ✅ **patch/get 必须**：task_guid
- ✅ **tasklist.tasks 必须**：tasklist_guid
- ✅ **完成任务**：completed_at = "2026-02-26 15:00:00"
- ✅ **反完成（恢复未完成）**：completed_at = "0"
- ✅ **附件上传**：file_path 为绝对路径，单文件最大 50MB
- ✅ **自定义字段**：仅适用于绑定了清单的任务，字段需先关联到清单

---

## 📋 快速索引：意图 → 工具 → 必填参数

### 任务操作（feishu_task_task）

| 用户意图 | action | 必填参数 | 强烈建议 | 常用可选 |
|---------|--------|---------|---------|---------|
| 新建待办 | create | summary | current_user_id（SenderId） | members, due, description |
| 查未完成任务 | list | - | - | completed=false, page_size |
| 获取任务详情 | get | task_guid | - | - |
| 更新任务 | patch | task_guid | - | summary, due, description |
| 完成任务 | patch | task_guid, completed_at | - | - |
| 反完成任务 | patch | task_guid, completed_at="0" | - | - |
| 删除任务 | delete | task_guid | - | - |
| 添加任务成员 | add_members | task_guid, members[] | - | user_id_type |
| 移除任务成员 | remove_members | task_guid, members[] | - | - |
| 列出任务所在清单 | tasklists | task_guid | - | - |
| 任务加入清单 | add_tasklist | task_guid, tasklist_guid | - | section_guid |
| 任务移出清单 | remove_tasklist | task_guid, tasklist_guid | - | - |
| 添加任务提醒 | add_reminders | task_guid, reminders[] | - | - |
| 移除任务提醒 | remove_reminders | task_guid, reminder_ids[] | - | - |
| 添加任务依赖 | add_dependencies | task_guid, dependencies[] | - | - |
| 移除任务依赖 | remove_dependencies | task_guid, dependencies[] | - | - |

### 清单操作（feishu_task_tasklist）

| 用户意图 | action | 必填参数 | 常用可选 |
|---------|--------|---------|---------|
| 创建清单 | create | name | members |
| 获取清单详情 | get | tasklist_guid | - |
| 列出所有清单 | list | - | page_size |
| 查看清单任务 | tasks | tasklist_guid | completed |
| 更新清单 | patch | tasklist_guid | name |
| 添加清单成员 | add_members | tasklist_guid, members[] | - |
| 移除清单成员 | remove_members | tasklist_guid, members[] | - |
| 删除清单 | delete | tasklist_guid | - |
| 管理清单订阅 | activity_subscriptions | tasklist_guid, operation | name, subscribers, include_keys |

### 评论操作（feishu_task_comment）

| 用户意图 | action | 必填参数 | 常用可选 |
|---------|--------|---------|---------|
| 添加评论 | create | task_guid, content | reply_to_comment_id |
| 列出评论 | list | resource_id（任务 GUID） | direction, page_size |
| 获取评论 | get | comment_id | - |
| 更新评论 | patch | comment_id, content | - |
| 删除评论 | delete | comment_id | - |

### 子任务操作（feishu_task_subtask）

| 用户意图 | action | 必填参数 | 常用可选 |
|---------|--------|---------|---------|
| 创建子任务 | create | task_guid, summary | members, due |
| 列出子任务 | list | task_guid | page_size |

### 附件操作（feishu_task_attachment）

| 用户意图 | action | 必填参数 | 常用可选 |
|---------|--------|---------|---------|
| 上传附件 | upload | resource_type="task", resource_id, file_path | file_name |
| 列出附件 | list | resource_type="task", resource_id | page_size |
| 获取附件详情 | get | attachment_guid | - |
| 删除附件 | delete | attachment_guid | - |

### 分组操作（feishu_task_section）

| 用户意图 | action | 必填参数 | 常用可选 |
|---------|--------|---------|---------|
| 创建分组 | create | resource_type="tasklist", resource_id（清单 GUID） | name, insert_before_section_guid |
| 获取分组 | get | section_guid | - |
| 更新分组 | patch | section_guid | name, insert_before_section_guid |
| 删除分组 | delete | section_guid | - |
| 列出分组 | list | resource_type="tasklist", resource_id（清单 GUID） | page_size |
| 分组内任务 | tasks | section_guid | completed, page_size |

### 自定义字段（feishu_task_custom_field）

| 用户意图 | action | 必填参数 | 常用可选 |
|---------|--------|---------|---------|
| 创建字段 | create | resource_type="tasklist", resource_id, name, type | number_setting, enum_setting |
| 获取字段 | get | custom_field_guid | - |
| 更新字段 | patch | custom_field_guid | name, enum_setting |
| 列出字段 | list | resource_type="tasklist", resource_id | page_size |
| 关联字段到清单 | add | custom_field_guid, resource_type="tasklist", resource_id | - |
| 从清单移除字段 | remove | custom_field_guid, resource_type="tasklist", resource_id | - |

### 枚举字段选项（feishu_task_custom_field_option）

| 用户意图 | action | 必填参数 | 常用可选 |
|---------|--------|---------|---------|
| 创建选项 | create | custom_field_guid, name | color, insert_before |
| 更新选项 | patch | custom_field_guid, option_guid | name, color, is_hidden |

---

## 🎯 核心约束（Schema 未透露的知识）

### 1. 当前工具使用用户身份（已内置保护）

**工具使用 `user_access_token`（用户身份）**

这意味着：
- ✅ 创建任务时可以指定任意成员（包括只分配给别人）
- ⚠️ 只能查看和编辑**自己是成员的任务**
- ⚠️ **如果创建时没把自己加入成员，后续无法编辑该任务**

**自动保护机制**：
- 传入 `current_user_id` 参数（从 SenderId 获取）
- 如果 `members` 中不包含 `current_user_id`，工具会**自动添加为 follower**
- 确保创建者始终可以编辑任务

### 2. 任务成员的角色说明

- **assignee（负责人）**：负责完成任务，可以编辑任务
- **follower（关注人）**：关注任务进展，接收通知

### 3. 任务清单角色冲突

创建清单（`tasklist.create`）时，创建人自动成为 **owner**，如 `members` 中包含创建人会被移除。**建议不要在 `members` 中包含创建人。**

### 4. completed_at 的三种用法

- **完成任务**：`"completed_at": "2026-02-26 15:30:00"`（时间字符串）
- **反完成**：`"completed_at": "0"`（字符串 "0"）
- **毫秒时间戳**：`"completed_at": "1740545400000"`（不推荐）

### 5. 清单成员的角色

| 角色 | 权限 |
|------|------|
| owner | 所有者，可转让所有权 |
| editor | 可编辑清单和任务 |
| viewer | 只读权限 |

### 6. 附件上传限制

- 单文件最大 **50MB**
- `file_path` 必须是服务器可访问的**绝对路径**
- 支持常见文档、图片、压缩包等文件类型
- `resource_type` 目前固定为 `"task"`

### 7. 提醒的设置方式

`add_reminders` 中的 `relative_fire_minute` 表示提前几分钟提醒：
- `0` = 到期时提醒
- `30` = 提前 30 分钟
- `1440` = 提前 1 天（24×60）

### 8. 任务依赖类型

- **prev**：当前任务依赖于指定任务（指定任务是前置任务）
- **next**：当前任务是指定任务的前置任务（指定任务依赖于当前任务）

### 9. 自定义字段类型

| type | 说明 | 额外配置 |
|------|------|---------|
| text | 文本 | 无 |
| number | 数字 | number_setting（格式、单位等） |
| datetime | 日期/时间 | datetime_setting（格式） |
| member | 人员 | member_setting（is_multiple） |
| enum | 枚举/单选 | enum_setting（options[], is_multiple） |

---

## 📌 使用场景示例

### 场景 1: 创建任务并分配负责人

```json
{
  "action": "create",
  "summary": "准备周会材料",
  "description": "整理本周工作进展和下周计划",
  "current_user_id": "ou_发送者的open_id",
  "due": { "timestamp": "2026-02-28T17:00:00+08:00", "is_all_day": false },
  "members": [{"id": "ou_协作者的open_id", "role": "assignee"}]
}
```

### 场景 2: 查询我负责的未完成任务

```json
{ "action": "list", "completed": false, "page_size": 20 }
```

### 场景 3: 完成 / 反完成任务

```json
{ "action": "patch", "task_guid": "xxx", "completed_at": "2026-02-26 15:30:00" }
{ "action": "patch", "task_guid": "xxx", "completed_at": "0" }
```

### 场景 4: 添加任务提醒（提前 30 分钟）

```json
{
  "action": "add_reminders",
  "task_guid": "xxx",
  "reminders": [{"relative_fire_minute": 30}]
}
```

### 场景 5: 设置任务依赖

```json
{
  "action": "add_dependencies",
  "task_guid": "xxx",
  "dependencies": [{"type": "prev", "task_guid": "yyy"}]
}
```

### 场景 6: 上传任务附件

```json
{
  "action": "upload",
  "resource_type": "task",
  "resource_id": "任务GUID",
  "file_path": "/home/user/documents/report.pdf"
}
```

### 场景 7: 更新评论

```json
{
  "action": "patch",
  "comment_id": "评论ID",
  "content": "更新后的评论内容"
}
```

### 场景 8: 在清单中创建自定义分组

```json
{
  "action": "create",
  "resource_type": "tasklist",
  "resource_id": "清单GUID",
  "name": "第一阶段"
}
```

### 场景 9: 为清单创建枚举自定义字段

```json
{
  "action": "create",
  "resource_type": "tasklist",
  "resource_id": "清单GUID",
  "name": "优先级",
  "type": "enum",
  "enum_setting": {
    "options": [
      {"name": "高", "color": 1},
      {"name": "中", "color": 2},
      {"name": "低", "color": 3}
    ],
    "is_multiple": false
  }
}
```

### 场景 10: 创建清单并管理订阅

```json
{
  "action": "activity_subscriptions",
  "operation": "create",
  "tasklist_guid": "清单GUID",
  "name": "研发群通知",
  "subscribers": [{"id": "oc_群ID", "type": "chat"}],
  "include_keys": [1, 2, 3]
}
```

---

## 🔍 常见错误与排查

| 错误现象 | 根本原因 | 解决方案 |
|---------|---------|---------|
| **创建后无法编辑任务** | 创建时未将自己加入 members | 传 current_user_id，工具会自动添加为 follower |
| **patch 失败提示 task_guid 缺失** | 未传 task_guid 参数 | patch/get/delete 必须传 task_guid |
| **附件上传失败** | 路径不可访问或文件过大 | 确认路径为绝对路径且文件 ≤50MB |
| **自定义字段无法创建** | 权限不足或未绑定清单 | 先确认有清单编辑权限，resource_type="tasklist" |
| **字段选项更新失败** | update_fields 为空 | 至少指定一个更新字段 |
| **提醒添加失败** | 任务无截止时间 | 先设置 due 时间再添加提醒 |
| **时间不对** | 使用了无时区的时间戳 | 使用 ISO 8601 格式：`2024-01-01T00:00:00+08:00` |
| **反完成失败** | completed_at 传了数字 0 | 使用字符串 "0"，不是数字 |

---

## 📚 附录：背景知识

### A. 资源关系

```
任务清单（Tasklist）
  ├─ 自定义分组（Section，可选）
  │   └─ 任务（Task）
  ├─ 自定义字段（CustomField，清单级）
  └─ 活动订阅（ActivitySubscription）

任务（Task）
  ├─ 成员：负责人（assignee）、关注人（follower）
  ├─ 子任务（Subtask）
  ├─ 附件（Attachment）
  ├─ 评论（Comment）
  ├─ 提醒（Reminder）
  └─ 依赖（Dependency：prev/next）
```

### B. 如何获取 GUID

- **task_guid**：创建任务后从 `task.guid` 获取，或通过 `list` 查询
- **tasklist_guid**：创建清单后从 `tasklist.guid` 获取，或通过 `list` 查询
- **section_guid**：创建分组后从 `section.guid` 获取，或通过 `list` 查询
- **custom_field_guid**：创建字段后从 `custom_field.guid` 获取
- **attachment_guid**：上传附件后从 `attachment.guid` 获取
- **comment_id**：创建评论后从 `comment.id` 获取

### C. 如何将任务加入清单

创建任务时指定 `tasklists` 参数，或用 `add_tasklist` action：
```json
{
  "action": "add_tasklist",
  "task_guid": "任务GUID",
  "tasklist_guid": "清单GUID",
  "section_guid": "分组GUID（可选）"
}
```

### D. 重复任务

使用 `repeat_rule` 参数（RRULE 格式），只有设置了截止时间的任务才能设置重复规则：
```json
{ "repeat_rule": "FREQ=WEEKLY;INTERVAL=1;BYDAY=MO" }
```

### E. 数据权限

- 只能操作自己有权限的任务（作为成员的任务）
- 只能操作自己有权限的清单（作为成员的清单）
- 自定义字段需要清单编辑权限（`task:custom_field:write`）
- 附件上传/删除需要任务写权限（`task:task:write`）


# 飞书任务管理

## 🚨 执行前必读

- ✅ **时间格式**：ISO 8601 / RFC 3339（带时区），例如 `2026-02-28T17:00:00+08:00`
- ✅ **current_user_id 强烈建议**：从消息上下文的 SenderId 获取（ou_...），工具会自动添加为 follower（如不在 members 中），确保创建者可以编辑任务
- ✅ **patch/get 必须**：task_guid
- ✅ **tasklist.tasks 必须**：tasklist_guid
- ✅ **完成任务**：completed_at = "2026-02-26 15:00:00"
- ✅ **反完成（恢复未完成）**：completed_at = "0"

---

## 📋 快速索引：意图 → 工具 → 必填参数

| 用户意图 | 工具 | action | 必填参数 | 强烈建议 | 常用可选 |
|---------|------|--------|---------|---------|---------|
| 新建待办 | feishu_task_task | create | summary | current_user_id（SenderId） | members, due, description |
| 查未完成任务 | feishu_task_task | list | - | completed=false | page_size |
| 获取任务详情 | feishu_task_task | get | task_guid | - | - |
| 完成任务 | feishu_task_task | patch | task_guid, completed_at | - | - |
| 反完成任务 | feishu_task_task | patch | task_guid, completed_at="0" | - | - |
| 改截止时间 | feishu_task_task | patch | task_guid, due | - | - |
| 创建清单 | feishu_task_tasklist | create | name | - | members |
| 查看清单任务 | feishu_task_tasklist | tasks | tasklist_guid | - | completed |
| 添加清单成员 | feishu_task_tasklist | add_members | tasklist_guid, members[] | - | - |
| 移除清单成员 | feishu_task_tasklist | remove_members | tasklist_guid, members[] | - | - |
| 删除清单 | feishu_task_tasklist | delete | tasklist_guid | - | - |
| 创建清单订阅 | feishu_task_tasklist | activity_subscriptions | tasklist_guid, operation=create, name, subscribers[], include_keys | - | disabled |
| 查看清单订阅 | feishu_task_tasklist | activity_subscriptions | tasklist_guid, operation=get, activity_subscription_guid | - | - |
| 列出清单订阅 | feishu_task_tasklist | activity_subscriptions | tasklist_guid, operation=list | - | - |
| 更新清单订阅 | feishu_task_tasklist | activity_subscriptions | tasklist_guid, operation=patch, activity_subscription_guid | update_fields | name, include_keys, subscribers, disabled |
| 删除清单订阅 | feishu_task_tasklist | activity_subscriptions | tasklist_guid, operation=delete, activity_subscription_guid | - | - |

---

## 🎯 核心约束（Schema 未透露的知识）

### 1. 当前工具使用用户身份（已内置保护）

**工具使用 `user_access_token`（用户身份）**

这意味着：
- ✅ 创建任务时可以指定任意成员（包括只分配给别人）
- ⚠️ 只能查看和编辑**自己是成员的任务**
- ⚠️ **如果创建时没把自己加入成员，后续无法编辑该任务**

**自动保护机制**：
- 传入 `current_user_id` 参数（从 SenderId 获取）
- 如果 `members` 中不包含 `current_user_id`，工具会**自动添加为 follower**
- 确保创建者始终可以编辑任务

**推荐用法**：创建任务时始终传 `current_user_id`，工具会自动处理成员关系。

### 2. 任务成员的角色说明

- **assignee（负责人）**：负责完成任务，可以编辑任务
- **follower（关注人）**：关注任务进展，接收通知

**添加成员示例**：
```json
{
  "members": [
    {"id": "ou_xxx", "role": "assignee"},  // 负责人
    {"id": "ou_yyy", "role": "follower"}   // 关注人
  ]
}
```

**说明**：`id` 使用用户的 `open_id`（从消息上下文的 SenderId 获取）

### 3. 任务清单角色冲突

**现象**：创建清单（`tasklist.create`）时传了 `members`，但返回的 `tasklist.members` 为空或缺少成员

**原因**：创建人自动成为清单 **owner**（所有者），如果 `members` 中包含创建人，该用户最终成为 owner 并从 `members` 中移除（同一用户只能有一个角色）

**建议**：不要在 `members` 中包含创建人，只添加其他协作成员

### 4. completed_at 的三种用法

**1) 完成任务（设置完成时间）**：
```json
{
  "action": "patch",
  "task_guid": "xxx",
  "completed_at": "2026-02-26 15:30:00"  // 北京时间字符串
}
```

**2) 反完成（恢复未完成状态）**：
```json
{
  "action": "patch",
  "task_guid": "xxx",
  "completed_at": "0"  // 特殊值 "0" 表示反完成
}
```

**3) 毫秒时间戳**（不推荐，除非上层已严格生成）：
```json
{
  "completed_at": "1740545400000"  // 毫秒时间戳字符串
}
```

### 5. 清单成员的角色

| 成员类型 | 角色 | 说明 |
|---------|------|------|
| user（用户） | owner | 所有者，可转让所有权 |
| user（用户） | editor | 可编辑，可修改清单和任务 |
| user（用户） | viewer | 可查看，只读权限 |
| chat（群组） | editor/viewer | 整个群组获得权限 |

**说明**：创建清单时，创建者自动成为 owner，无需在 members 中指定。

---

## 📌 使用场景示例

### 场景 1: 创建任务并分配负责人

```json
{
  "action": "create",
  "summary": "准备周会材料",
  "description": "整理本周工作进展和下周计划",
  "current_user_id": "ou_发送者的open_id",
  "due": {
    "timestamp": "2026-02-28 17:00:00",
    "is_all_day": false
  },
  "members": [
    {"id": "ou_协作者的open_id", "role": "assignee"}
  ]
}
```

**说明**：
- `summary` 是必填字段
- `current_user_id` 强烈建议传入（从 SenderId 获取），工具会自动添加为 follower
- `members` 可以只包含其他协作者，当前用户会被自动添加
- 时间使用北京时间字符串格式

### 场景 2: 查询我负责的未完成任务

```json
{
  "action": "list",
  "completed": false,
  "page_size": 20
}
```

### 场景 3: 完成任务

```json
{
  "action": "patch",
  "task_guid": "任务的guid",
  "completed_at": "2026-02-26 15:30:00"
}
```

### 场景 4: 反完成任务（恢复未完成状态）

```json
{
  "action": "patch",
  "task_guid": "任务的guid",
  "completed_at": "0"
}
```

### 场景 5: 创建清单并添加协作者

```json
{
  "action": "create",
  "name": "产品迭代 v2.0",
  "members": [
    {"id": "ou_xxx", "role": "editor"},
    {"id": "ou_yyy", "role": "viewer"}
  ]
}
```

### 场景 6: 查看清单内的未完成任务

```json
{
  "action": "tasks",
  "tasklist_guid": "清单的guid",
  "completed": false
}
```

### 场景 7: 全天任务

```json
{
  "action": "create",
  "summary": "年度总结",
  "due": {
    "timestamp": "2026-03-01 00:00:00",
    "is_all_day": true
  }
}
```

---

## 🔍 常见错误与排查

| 错误现象 | 根本原因 | 解决方案 |
|---------|---------|---------|
| **创建后无法编辑任务** | 创建时未将自己加入 members | 创建时至少将当前用户（SenderId）加为 assignee 或 follower |
| **patch 失败提示 task_guid 缺失** | 未传 task_guid 参数 | patch/get 必须传 task_guid |
| **tasks 失败提示 tasklist_guid 缺失** | 未传 tasklist_guid 参数 | tasklist.tasks action 必须传 tasklist_guid |
| **移除成员失败** | members 为空或缺少 id | remove_members 需传 members[{id}] |
| **订阅更新失败** | update_fields 为空 | patch 必须传至少一个 update_fields |
| **订阅创建失败** | 缺少 name/subscribers/include_keys | create 必须传 name、subscribers、include_keys |
| **订阅详情失败** | 缺少 activity_subscription_guid | get/delete 必须传 activity_subscription_guid |
| **反完成失败** | completed_at 格式错误 | 使用 "0" 字符串，不是数字 0 |
| **时间不对** | 使用了 Unix 时间戳 | 改用 ISO 8601 格式（带时区）：`2024-01-01T00:00:00+08:00` |

---

## 📚 附录：背景知识

### A. 资源关系

```
任务清单（Tasklist）
  └─ 自定义分组（Section，可选）
      └─ 任务（Task）
          ├─ 成员：负责人（assignee）、关注人（follower）
          ├─ 子任务（Subtask）
          ├─ 截止时间（due）、开始时间（start）
          └─ 附件、评论
```

**核心概念**：
- **任务（Task）**：独立的待办事项，有唯一的 `task_guid`
- **清单（Tasklist）**：组织多个任务的容器，有唯一的 `tasklist_guid`
- **负责人（assignee）**：可以编辑任务并标记完成
- **关注人（follower）**：接收任务更新通知
- **我负责的（MyTasks）**：所有负责人为自己的任务集合

### B. 如何获取 GUID

- **task_guid**：创建任务后从返回值的 `task.guid` 获取，或通过 `list` 查询
- **tasklist_guid**：创建清单后从返回值的 `tasklist.guid` 获取，或通过 `list` 查询

### C. 如何将任务加入清单

创建任务时指定 `tasklists` 参数：
```json
{
  "action": "create",
  "summary": "任务标题",
  "tasklists": [
    {
      "tasklist_guid": "清单的guid",
      "section_guid": "分组的guid（可选）"
    }
  ]
}
```

### D. 重复任务如何创建

使用 `repeat_rule` 参数，采用 RRULE 格式：
```json
{
  "action": "create",
  "summary": "每周例会",
  "due": {"timestamp": "2026-03-03 14:00:00", "is_all_day": false},
  "repeat_rule": "FREQ=WEEKLY;INTERVAL=1;BYDAY=MO"
}
```

**说明**：只有设置了截止时间的任务才能设置重复规则。


### E. 数据权限

- 只能操作自己有权限的任务（作为成员的任务）
- 只能操作自己有权限的清单（作为成员的清单）
- 将任务加入清单需要同时拥有任务和清单的编辑权限
