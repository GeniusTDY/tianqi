#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.790：清理 EV2 重复的弹窗创建分支，让「描述+按钮」只由悬停事件单一维护。"""
import json, copy

SRC = '/workspace/work/new789_data.json'
OUT = '/workspace/work/new790_data.json'

d = json.load(open(SRC, encoding='utf-8'))
p = d['project']
sheet106 = p[6][106][1]
EV2 = sheet106[2]
assert len(EV2[6]) == 7 and len(EV2[7]) == 4
# 取 EV3 末尾的 SetVar 装备悬停UID=-1 动作作为模板
uid_reset = copy.deepcopy(sheet106[3][6][-1])
assert uid_reset[0] == -1 and uid_reset[1] == 31 and uid_reset[5][1][1] == '装备悬停UID'
EV2[6] = EV2[6][:2] + [uid_reset]
EV2[7] = []
with open(OUT, 'w', encoding='utf-8') as f:
    json.dump(d, f, ensure_ascii=False, separators=(',', ':'))
print('written', OUT)
