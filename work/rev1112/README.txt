v3.11.112 恢复 save.json 单文件存档（并保留星盘蒙版、背包选项收起）

问题原因：
- 3.11.74 的单文件存档改动位于 index.html（app.js 只多了一行 window.__tqLF 导出），
  但之后我们几个补丁的 index.html 是从更早的 autosave0 版本改的，把存档驱动覆盖掉了，
  所以清空目录重进后只会生成 autosave0.dat。

本版修复：
- index.html 以 3.11.74 的 save.json 驱动为底，重新叠加：
  1) 星盘挑战点击后的加载蒙版（52px 金色转圈）；
  2) 背包道具/装备/特性选项点击空白处收起。
- app.js 恢复 window.__tqLF 导出（与 3.11.74 完全相同，其余未改）。

存档行为（与 3.11.74 一致）：
- 主存档：save.json；写入顺序 save.tmp -> save.bak -> save.json；
  读取顺序 save.json -> save.tmp -> save.bak -> 原 IndexedDB（首次迁移兜底）。
- 首次运行本版时若目录里没有 save.json，会自动把当前 IndexedDB 里的进度迁移写入 save.json，进度不丢。
- autosave0.dat 变为旧遗留备份，不再更新，可自行删除。

补丁内容：
- assets/www/index.html
- assets/www/app.js
