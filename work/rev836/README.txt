TianQi 补丁 v3.8.36
===================
加载条：独立底图、与加载图同宽、加细描边；血条恢复原样

- 血条：把 471807814.webp 还原成原图，「亚比背包大血条」不再被改动
- 加载条改用独立底图 assets/images/tq_load_slot.webp，不再与血条共用
- 加载条宽度 467 → 500，与上方加载图（500 宽）左右对齐
- 加载条外圈加一圈细银白描边，空槽和满进度都能看清边界
- 填充仍是冷蓝玻璃渐变；贴图尺寸 155x14 不变，不会错位

本补丁含 data.json（只改了加载条的宽度与底图路径）和 3 张贴图：
  assets/www/data.json
  assets/www/assets/images/471807814.webp   （原图，复原血条）
  assets/www/assets/images/tq_load_slot.webp（加载条新底图）
  assets/www/assets/images/2465849629.webp  （加载条填充）
