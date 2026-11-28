3.8.17：输入框垂直居中回调到中间值（补丁，约 17 KB）

上一版（3.8.16）登录框下移 8 像素，反馈偏低；更早的 4 像素反馈偏高。
这次默认取 6 像素（中间值），并额外附两个备选档，避免反复重打包：

- assets/www/index.html        下移 6（默认）
- variants/index_off5.html     下移 5（再高 1 像素）
- variants/index_off7.html     下移 7（再低 1 像素）

用法：挑一个 index.html 覆盖进包的 assets/www/，重签名安装；data.json 不动。

其余输入框同规则按字号换算（搜索 5、称号 1、星际 7、Hub 宽框 9），
多行输入框保持顶部对齐。

校验：
index.html 36183 字节 md5 8c35cdc03d0b1b1e35d5e56d06ef1a0e
off5 36183 md5 ca7235a63444dc955706551a77c93ddc
off7 36182 md5 664821f7535b68d1d3e8f0cbfe6000ec
