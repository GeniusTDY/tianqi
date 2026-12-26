import json, hashlib, copy

d = json.load(open('data.json', encoding='utf-8'))

# 1) 采集食材后的等待时长 62 -> 60 秒
e134 = d['project'][6][134][1][0]
act = e134[7][0][6][0]
assert act[1] == 31 and act[3] == 1781534901000000, act
val = act[5][2]
assert val == [7, [0, 62]], val
val[1][1] = 60
assert act[5][2] == [7, [0, 60]]

# 2) 倒计时刷新表达式：剩余时间钳到 >= 0，避免到期小数秒向下取整成 -1:-1
e144 = d['project'][6][144][1]
e22 = e144[22]
a22 = e22[6][0]
assert a22[0] == 2459 and a22[1] == 44, a22[:2]
D = [22, 2459, "定时器", 250, False, None, [[2, "端午活动倒计时"]]]
T = [22, 2459, "定时器", 251, False, None, [[2, "端午活动倒计时"]]]
R = [5, D, T]
clamped = [18, [16, copy.deepcopy(R), [0, 0]], copy.deepcopy(R), [0, 0]]
str_min = [19, 48, [[19, 113, [[7, copy.deepcopy(clamped), [0, 60]]]]]]
str_sec = [19, 48, [[8, [19, 113, [copy.deepcopy(clamped)]], [0, 60]]]]
new_expr = [10, [10, str_min, [2, ":"]], str_sec]
assert a22[5][0][0] == 7
a22[5][0][1] = new_expr

# 3) 定时器到期（OnTimer）事件：除了把 活动倒计时 置 0，同时把倒计时文字置为 0:0
e23 = e144[23]
assert e23[4] == 1781536886113000
assert len(e23[6]) == 1 and e23[6][0][1] == 31
e23[6].append([2459, 44, None, 1781537000000001, False, [[7, [2, "0:0"]]]])

# 4) 布局里倒计时文字的初始占位 2:59 -> 0:0（无倒计时时显示 0:0）
inst = d['project'][5][11][6][20][14][13]
assert inst[1] == 2459 and inst[5][0] == "2:59", inst[5]
inst[5][0] = "0:0"

out = json.dumps(d, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
open('data.json', 'wb').write(out)
print('written', len(out), hashlib.md5(out).hexdigest())
