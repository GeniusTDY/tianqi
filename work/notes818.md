3.8.18：输入框文字改为上移（补丁，约 33 KB）

之前的方向判断错了：你的反馈是文字偏下，我却在把文字一路往下移（4 → 8 像素），
所以每次都更糟。这版改为向上移。

- assets/www/index.html       默认：上移（登录框约 4 像素）
- variants/index_center.html  几何居中，不偏移
- variants/index_up_more.html 再往上一些（登录框约 7 像素）

用法：挑一个 index.html 覆盖进包的 assets/www/，重签名；data.json 不用动。

偏移按字号换算，其它框：搜索上移 3、称号 1（框紧自动收敛）、
星际 4、Hub 宽框 6；多行输入框保持顶部对齐。

校验：
index.html 36216 字节 md5 b2e9d5bd0b1fd8add86a6ac9154c2e97
center 36212 md5 da0d92f27b6b8edac2dcab83bef084c7
up_more 36216 md5 04af169629c105b1c612651a79d94220
