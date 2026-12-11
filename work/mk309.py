import json, copy

SRC = '/workspace/work/dl/b308/assets/www/data.json'
DST = '/workspace/work/dl/b309/assets/www/data.json'

o = json.load(open(SRC))
p = o['project']
dispatcher_root = p[6][118][1][6]


def find_parent(evs, predicate):
    """返回 (parent_list, index) """
    for i, ev in enumerate(evs):
        if isinstance(ev, list) and predicate(ev):
            return evs, i
        if isinstance(ev, list) and len(ev) > 7 and isinstance(ev[7], list):
            r = find_parent(ev[7], predicate)
            if r:
                return r
        if isinstance(ev, list) and len(ev) > 6 and isinstance(ev[6], list):
            r = find_parent(ev[6], predicate)
            if r:
                return r
    return None


def branch_name(ev):
    try:
        c = ev[5][0]
        if c[0] == 33 and c[1] in (188, 100, 53):
            v = c[9][0][1]
            if isinstance(v, list) and v[0] == 2:
                return v[1]
    except Exception:
        return None


def is_named(name):
    def f(ev):
        return branch_name(ev) == name
    return f


r = find_parent([dispatcher_root], is_named('天启之塔普通商店兑换'))
assert r, 'template branch not found'
parent, idx = r
tpl = parent[idx]
print('template found at index', idx, 'len', len(json.dumps(tpl)))

STR_MAP = {
    '天启之塔普通商店兑换': '天启勋章兑换',
    '晨曦碎晶': '天启勋章',
    '天启之塔商店兑换指针': '兑换货架指针',
}

def subst(x, offset=0):
    if isinstance(x, list):
        return [subst(y, offset) for y in x]
    if isinstance(x, str):
        return STR_MAP.get(x, x)
    if isinstance(x, int) and not isinstance(x, bool):
        if x == 1805:
            return 1791
        if x >= 10 ** 12:
            return x + offset
    return x

new = subst(copy.deepcopy(tpl), 0)
assert branch_name(new) == '天启勋章兑换'

# 定位子结构：new[7][0]=货币循环, new[7][1]=道具分支包装
children = new[7]
print('top children', [branch_name(c) or ('wrapper' if len(c) > 5 and c[5] and c[5][0][1] == 51 else 'loop') for c in children])

loop = children[0]
wrapper = loop[7][1][7][0]
assert isinstance(wrapper[5][0], list) and wrapper[5][0][0] == 33 and wrapper[5][0][1] == 51, 'item wrapper not found'
items = wrapper[7]
print('item branches', [branch_name(e) for e in items])

# 去掉随机学习力果实分支
items = [e for e in items if branch_name(e) != '随机学习力果实']

def find_item(name):
    for e in items:
        if branch_name(e) == name:
            return e
    raise AssertionError('item branch not found: ' + name)

# 猎空亚比蛋 -> 双刃电子鼠亚比蛋
egg = find_item('猎空亚比蛋')
egg2 = copy.deepcopy(egg)
egg[5][0][9][0][1][1] = '双刃电子鼠亚比蛋'
def rep_str(x, a, b):
    if isinstance(x, list):
        return [rep_str(y, a, b) for y in x]
    if isinstance(x, str) and x == a:
        return b
    return x
egg[:] = rep_str(egg, '猎空', '双刃电子鼠')

# 克隆蛋分支
def clone_egg(src, egg_name, abi_name, offset):
    e = subst(copy.deepcopy(src), offset)
    e[5][0][9][0][1][1] = egg_name
    e2 = rep_str(e, '双刃电子鼠', abi_name)
    return e2

items.append(clone_egg(egg2, '阿努比斯亚比蛋', '阿努比斯', 100000))
items.append(clone_egg(egg2, '寒冰公主亚比蛋', '寒冰公主', 200000))

# 克隆道具分支（性格改造卡）
card = find_item('性格改造卡')
for nm, off in [('性格改造卡_特攻', 300000), ('高级摇摇果实', 400000), ('超级摇摇果实', 500000)]:
    items.append(clone_egg(card, nm, nm, off))

wrapper[7] = items
print('final items', [branch_name(e) for e in items])

# 追加：购买后刷新天启勋章数量文本（沿用 190 事件的循环写法）
base = 1796000001000000
refresh_loop = [
    0, None, False, None, base,
    [[909, 75, None, 0, True, False, False, base + 1, False, [[3, 1]]],
     [909, 76, None, 0, False, False, False, base + 2, False, [[8, 0], [7, [2, "天启勋章"]]]]],
    [],
    [[0, None, False, None, base + 3, [],
      [[2402, 44, None, base + 4, False,
        [[7, [20, 909, 42, False, None, [[0, 1], [20, 909, 77, False, None]]]]]]]]]
]
new[7].append(refresh_loop)

# 插入到分发链中（模板分支之后）
parent.insert(idx + 1, new)
print('inserted at', idx + 1, 'parent len', len(parent))

json.dump(o, open(DST, 'w'), ensure_ascii=False, separators=(',', ':'))
print('written', DST)
