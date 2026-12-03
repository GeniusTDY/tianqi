# v3.11.122

## 找到真正的根因：首次打开时 marginLeft 被算成 10

v3.11.121 的绿字给出了决定性数据：

- 第一次：`x=559  ml=10  offL=312 rectL=312 expL=312`
- 第二次：`x=559  ml=0   offL=307 rectL=307 expL=307`

两次 `x` 都是 559，唯一差别是 **`marginLeft`：首次 10，第二次 0**。
按画布比例 0.5 换算，10 正好对应 5px，与 `312-307=5` 完全吻合。

引擎源码：

```js
this.marginLeft = Math.floor(t[1].world.x - t[0].world.x + t[1].lineWidth/2)
...
var i = layerToCanvas(x + marginLeft, y)   // DOM 的 left
```

`marginLeft` 是在实例创建时用“子对象世界坐标差”算出来的。首次打开面板还在
入场动画/未稳定，差值是 10；第二次打开时已稳定，差值是 0。引擎把
`marginLeft` 直接加进 DOM 的 `left`，所以首次光标右偏 10 个单位（5px），
第二次正常——这就是“第一次不顶格、第二次顶格”的真正原因。

## 修复

- 聚焦时把瞬时算出的 `prop.marginLeft / prop.marginTop` 归零，再
  `resize(true)`，让 `left = layerToCanvas(x)`。这样首次与第二次完全一致。
- 数据坐标保持 x=559（第二次已验证为顶格），不再改动。
- 保留绿字与红线诊断一个版本，方便确认修复。

装后第一次聚焦应与第二次完全相同（`ml=0`、`offL` 两次一致）。
确认无误后会移除所有诊断代码。
