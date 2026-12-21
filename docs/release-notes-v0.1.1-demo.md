# 战九边 / War of the Nine Marches — Demo v0.1.1

这是一个营名修正版本。

## 本次更新

- 修复开局时同一玩家所有营都叫“第一营”的问题；
- 所有营改用明末实际存在的营号命名，例如五军营、神枢营、神机营、正兵营、奇兵营、标营；
- 同一玩家营名不重复；营名池用完后以驻地作为别部后缀；
- 补充营名考据文档 `docs/battalion-names.md`。

## 文件

压缩包内包含：

- `war-of-the-nine-marches-online.exe` — 联机版（房主）
- `war-of-the-nine-marches-solo.exe` — 单机版
- `war-of-the-nine-marches-local.exe` — 本地热座版
- `README.md`、`LICENSE`、`THIRD_PARTY_NOTICES.md`
- `licenses/` — Node.js 与 ws 的许可证文本
- `SHA256SUMS.txt` — 压缩包内文件校验值

## 使用提示

- Windows x64 可执行文件，不需要安装 Node.js；
- 当前没有代码签名，Windows SmartScreen 可能提示“未知发布者”；
- 联机版由一位房主运行服务端，其他玩家用浏览器打开局域网地址；
- 这是 Demo：暂时没有存档/读档，联机仍是一房一服的实验形态。

## 许可

本 Demo 源码公开但采用**专有许可（All Rights Reserved）**，不是
OSI 开源许可。官方 Demo 允许个人试玩评估；复制、修改、再分发、商用
或制作衍生作品需要版权人赫墨斯.醉梦的书面许可。详见 `LICENSE`。

外部 Pull Request 需要接受 `CLA.md`。
