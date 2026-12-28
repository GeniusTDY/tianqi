# -*- coding: utf-8 -*-
"""v3.11.914：修复 4 只龙魂亚比在仓库/背包没有立绘（展示对象创建返回 null）。

根因：
  v3.11.891 新增了 4 只龙魂亚比（龙·冰罗皇/龙·帝卡/龙·圣羽凌风/龙·炎王）的 12 个
  展示类对象（<宠>_1、<宠>背包展示、<宠>亚比球展示），只把它们 append 到了
  project[3]（对象类型定义表），但没有在「对象库布局」objectBankLayout
  (project[40].layers[0].instances) 里登记默认实例（object bank default instance）。
  C2 runtime 的 createInstance(type,...) 在 type.default_instance 缺失时调用
  getObjectBankDefaultInstance(type)=objectBankInstancMap[type.name]，查不到直接 return null，
  因此：
    - 仓库左/右大立绘 CreateNamed("<宠>背包展示") 创建失败 → 空白；
    - 仓库格子小图 CreateNamed("<宠>亚比球展示") 创建失败 → 空白；
    - 宣言/形态等使用 "<宠>_1" 的地方同样创建失败。
  另外 4 个新「背包展示」未加入对象族 2343（背包亚比大图类）、4 个新「亚比球展示」
  未加入对象族 2344（背包亚比小图类），导致 PickAll/Destroy/SetScale 等按族操作
  （PickLastCreated 2343、SetScale 0.7、切宠销毁旧立绘）命中不到新对象。

修复：
  1. 在 objectBankLayout 层实例表为 12 个新对象各补一条默认实例（克隆既有同类对象
     的默认实例：_1/背包展示克隆对应 <宠>_2 的默认实例并补上模板的实例变量与动画名；
     亚比球展示克隆 1446 极武兔皇亚比球展示的默认实例并按帧尺寸 69x69 设宽高）；
  2. 把 4 个新「背包展示」加入对象族 2343，4 个新「亚比球展示」加入对象族 2344。
"""
import json, copy

SRC = 'data_913.json'
DST = 'data_914.json'

PETS = ['龙·冰罗皇', '龙·帝卡', '龙·圣羽凌风', '龙·炎王']


def main():
    root = json.load(open(SRC, encoding='utf-8'))
    p = root['project']

    def max_int(x, m=0):
        if isinstance(x, bool):
            return m
        if isinstance(x, int):
            return max(m, x)
        if isinstance(x, list):
            for y in x:
                m = max_int(y, m)
        return m

    nid = max_int(p) + 1000

    def fresh():
        nonlocal nid
        nid += 1
        return nid

    name2id = {}
    for i, o in enumerate(p[3]):
        if isinstance(o, list) and o and isinstance(o[0], str):
            name2id[o[0]] = i

    obj_bank = p[40]
    assert obj_bank[0] == 'objectBankLayout', obj_bank[0]
    assert len(obj_bank[6]) == 1 and obj_bank[6][0][0] == '图层组_1'
    bank_insts = obj_bank[6][0][14]

    bytype = {}
    for idx, inst in enumerate(bank_insts):
        try:
            bytype.setdefault(inst[1], []).append(idx)
        except Exception:
            pass

    # 模板默认实例
    tpl_ball = copy.deepcopy(bank_insts[bytype[name2id['极武兔皇亚比球展示']][0]])
    assert tpl_ball[3] == [["", "亚比名"], [0, "序号"], [0, "唯一序号"], [0, "类型"]], tpl_ball[3]
    assert tpl_ball[5][1] == '动画_1'
    tpl_bag_vars = copy.deepcopy(bank_insts[bytype[name2id['龙·斗罗明王背包展示']][0]][3])
    assert tpl_bag_vars == [["", "亚比名"], [0, "唯一序号"]], tpl_bag_vars
    tpl_bag_anim = copy.deepcopy(bank_insts[bytype[name2id['龙·斗罗明王背包展示']][0]][5])
    assert tpl_bag_anim[1] == '站立'

    added = []
    for pet in PETS:
        # 对应原始 _2 对象（已在对象库中）作为 _1 / 背包展示 的默认实例来源
        id2 = name2id[pet + '_2']
        assert bytype.get(id2), (pet, id2)
        base = copy.deepcopy(bank_insts[bytype[id2][0]])

        # 1) <宠>_1
        o1 = copy.deepcopy(base)
        id1 = name2id[pet + '_1']
        assert not bytype.get(id1)
        o1[1] = id1
        o1[2] = fresh()
        bank_insts.append(o1)
        added.append((pet + '_1', id1, o1[0][3], o1[0][4], o1[5][1]))

        # 2) <宠>背包展示
        o2 = copy.deepcopy(base)
        idbag = name2id[pet + '背包展示']
        assert not bytype.get(idbag)
        o2[1] = idbag
        o2[2] = fresh()
        o2[3] = copy.deepcopy(tpl_bag_vars)
        o2[5] = copy.deepcopy(tpl_bag_anim)
        bank_insts.append(o2)
        added.append((pet + '背包展示', idbag, o2[0][3], o2[0][4], o2[5][1]))

        # 3) <宠>亚比球展示
        ob = copy.deepcopy(tpl_ball)
        idball = name2id[pet + '亚比球展示']
        assert not bytype.get(idball)
        fr = p[3][idball][7][0][7][0]
        ob[1] = idball
        ob[2] = fresh()
        ob[0][3] = fr[4]  # 帧宽
        ob[0][4] = fr[5]  # 帧高
        bank_insts.append(ob)
        added.append((pet + '亚比球展示', idball, ob[0][3], ob[0][4], ob[5][1]))

    # 对象族 2343 / 2344 补成员
    fams = {f[0]: f for f in p[4] if isinstance(f, list) and f and isinstance(f[0], int)}
    fam_bag = fams[2343]
    fam_ball = fams[2344]
    for pet in PETS:
        idbag = name2id[pet + '背包展示']
        if idbag not in fam_bag[1:]:
            fam_bag.append(idbag)
        idball = name2id[pet + '亚比球展示']
        if idball not in fam_ball[1:]:
            fam_ball.append(idball)

    print('bank insts:', len(bank_insts), 'added', len(added))
    for a in added:
        print('  ', a)
    print('family 2343 size', len(fam_bag), 'family 2344 size', len(fam_ball))

    json.dump(root, open(DST, 'w', encoding='utf-8'), ensure_ascii=False)
    print('saved', DST)


if __name__ == '__main__':
    main()
