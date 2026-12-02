v3.11.61 移除「建议横屏」提示 + 强制横屏

【改动 1：不再弹「建议横屏获得更好游戏体验」】
app.js 里的 xf.createLandscapeGuide() 是这张提示卡片的唯一入口，
本版让它直接 return；同时启动时清掉可能已存在的 #unlockPortraitGuide 节点。

【改动 2：强制横屏（两道保险）】
1) AndroidManifest.xml：
   MainActivity 的 android:screenOrientation 由 unspecified(0) 改为
   sensorLandscape(6)——从启动第一帧就是横屏，设备怎么转都不会回竖屏，
   也不再出现游戏画面被旋转 90° 的过程。
   （已确认 configChanges=0xfb4，包含 orientation|screenSize，
     切横屏不会重建 Activity，游戏不会重启。原文件仅改这 1 个字节值。）
2) assets/www/app.js：
   deviceready / resume / 页面可见 / load 时调用
   cordova.plugins.screenorientation.setOrientation('landscape')
   与 screen.orientation.lock('landscape')，作为运行时兜底。

【覆盖方式】
- AndroidManifest.xml 覆盖到 APK 根目录（与 assets 同级）；
- assets/www/app.js 覆盖到 assets/www/app.js。
覆盖后需要重新签名 APK 才能安装。若你只替换 assets/www 下的文件、
不动 AndroidManifest.xml，app.js 的运行时锁定同样会生效
（启动后约 1 秒内转为横屏，提示卡片不会再出现）。

【自检】
竖着拿手机启动：不再出现「建议横屏」白色卡片；画面不会再被旋转 90°，
始终以横屏铺满。
