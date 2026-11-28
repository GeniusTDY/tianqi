TianQi 补丁 v3.8.18（适用于 3.8.14 / 3.8.15 / 3.8.16 / 3.8.17）
==========================================================
方向搞反了：之前一直在把文字往下移，而你的反馈是文字偏下。
这版改为向上移。

默认 assets/www/index.html：文字上移（登录框约 4 像素，视觉中心高于框中心 2 个设计像素）
  variants/index_center.html    几何居中（不偏移）
  variants/index_up_more.html   再往上一些（登录框约 7 像素）

用法：挑一个 index.html 覆盖进包的 assets/www/，重签名安装。
      data.json 不需要替换。

各输入框的实际偏移（默认档）：
  登录框 16 号字 / 36 高   上移 4
  仓库搜索 14 号字 / 22 高 上移 3
  称号 24 号字 / 27 高     上移 1（框太紧，自动收敛）
  星际兑换机 18 号字 / 62 高 上移 4
  Hub 宽框 24 号字 / 62 高  上移 6
多行输入框（天启塔层数）保持顶部对齐。

如果默认档偏高，换 index_center.html；
如果默认档仍偏低，换 index_up_more.html。

校验：
  assets/www/index.html        36216 字节  md5 b2e9d5bd0b1fd8add86a6ac9154c2e97
  variants/index_center.html   36212 字节  md5 da0d92f27b6b8edac2dcab83bef084c7
  variants/index_up_more.html  36216 字节  md5 04af169629c105b1c612651a79d94220
