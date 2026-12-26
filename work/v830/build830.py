import json, hashlib, copy

d = json.load(open('data.json', encoding='utf-8'))
sh = d['project'][6][121]
assert sh[0] == '亚比蛋孵化器系统'
e9, e10 = sh[1][9], sh[1][10]

# 1) 孵蛋倒计时刷新表达式：剩余时间钳到 >= 0
a9 = e9[6][0]
assert a9[0] == 1720 and a9[1] == 44 and a9[3] == 1776962702520000, a9[:4]
D = [22, 1715, "定时器", 250, False, None, [[2, "孵蛋倒计时"]]]
T = [22, 1715, "定时器", 251, False, None, [[2, "孵蛋倒计时"]]]
R = [5, D, T]
clamped = [18, [16, copy.deepcopy(R), [0, 0]], copy.deepcopy(R), [0, 0]]
str_min = [19, 48, [[19, 113, [[7, copy.deepcopy(clamped), [0, 60]]]]]]
str_sec = [19, 48, [[8, [19, 113, [copy.deepcopy(clamped)]], [0, 60]]]]
new_expr = [10, [10, str_min, [2, ":"]], str_sec]
assert a9[5][0][0] == 7
a9[5][0][1] = new_expr

# 2) 孵蛋倒计时到期事件：新增把倒计时文字置为 0:0
assert e10[4] == 1777022897687000 and e10[6] == [], (e10[4], e10[6])
e10[6].append([1720, 44, None, 1777029000000001, False, [[7, [2, "0:0"]]]])

out = json.dumps(d, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
open('data.json', 'wb').write(out)
print('written', len(out), hashlib.md5(out).hexdigest())
