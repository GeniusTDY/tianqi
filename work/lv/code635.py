import sys

path = '/workspace/work/p635/autoRuntime.js'
s = open(path, encoding='utf-8').read()

# 1) 删除 wrapXY 访问器：它只服务商城/秘境两块运行时坐标修正
a = s.find('/* 直接拦截实例的 x/y 赋值')
b = s.find('/* 统一的“运行时就绪')
if a < 0 or b < 0 or b < a:
    print('ABORT 找不到 wrapXY 块', a, b); sys.exit(1)
s = s[:a] + s[b:]

# 2) 删除商城 + 秘境的运行时坐标修正块
c = s.find('/* 装备秘境兑换商店的坐标微调')
d = s.find('/* 天启挑战之路')
if c < 0 or d < 0 or d < c:
    print('ABORT 找不到坐标块', c, d); sys.exit(1)
print('删除区块字符数', d - c)
s = s[:c] + s[d:]

open(path, 'w', encoding='utf-8').write(s)
for k in ('__TQ_WRAPXY__', '商城背景框', '装备秘境兑换按钮', '紫星结晶价格', '__tqMallHooked', '__tqPYHooked'):
    print(k, s.count(k))
print('大小', len(s))
