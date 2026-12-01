天启 v3.11.35 补丁（学习力战场亚比：移动时动画 1.2 倍速，停下恢复 1 倍）

改动：仅 assets/www/data.json 中 6 张学习力战场地图（风暴沙漠 / 光影森林 / 六芒前殿 /
海枯小镇 / 水上都市 / 晨光大陆）的事件表（project[6][42..47]）。

做法：
- 每只亚比原有的「Every → SlideToPosition」事件里，在移动前先执行 SetAnimSpeed(1.2)，
  移动过程中动画播放速度是默认的 1.2 倍。
- 每只亚比新增一条「OnDestinationReached（到达目标点）→ SetAnimSpeed(1)」事件，
  停下后恢复默认速度，不影响站立时的待机节奏。
- 对象类型、活动带、随机间隔、随机速度与走路逻辑都不变。

数据：19,651,200 → 19,654,962 字节（+3,762）；每张图由 45 个根事件变为 48 个
（3 条移动事件内各 +1 个动作，另 +3 条到达事件）。

验证：
- 6 张图均为 3 条 Every 事件（首动作 SetAnimSpeed 1.2 + SlideToPosition）、
  3 条 OnDestinationReached 事件（SetAnimSpeed 1）。
- 除这 6 张事件表外，data.json 其余内容与 v3.11.34 逐字段一致（已做序列化比对）。
- SetAnimSpeed 使用 refTable 下标 253，运行时实现为：
  cur_anim_speed = |t|，animForwards = (t >= 0)，帧耗时 = 帧 duration / |t|。

安装：覆盖 assets/www/data.json 后重启游戏。若觉得 1.2 倍仍偏慢或偏快，改两个常量即可
（移动用 1.2、停下用 1.0）。
