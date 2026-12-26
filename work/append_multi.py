
# ================= multi-turn skills =================
def container_of(target):
    for si in range(len(P[6])):
        def rec(obj):
            if isinstance(obj, list):
                for y in obj:
                    if y is target:
                        return obj
                    if isinstance(y, list):
                        r = rec(y)
                        if r is not None:
                            return r
            return None
        r = rec(P[6][si][1])
        if r is not None:
            return r
    raise Exception('container not found')

def append_sibling(target, clone):
    cont = container_of(target)
    cont.append(clone)
    return clone

# ---------- 石轮回旋击 (clone 召唤雪崩 full mechanics) ----------
# setup
snow_setup = find_one_sid(1792241510529964)
c = fresh(snow_setup)
replace_exact(c, '召唤雪崩', '石轮回旋击')
mp = {141:148, 118:122, 78:84, 79:85}
cnts = replace_via_mapping(c, mp)
print('石轮 setup replace', cnts)
append_sibling(snow_setup, c)
print('added 石轮 setup', c[4])

# player auto-cast
snow_p = find_one_sid(1792241510529975)
c = fresh(snow_p)
replace_exact(c, '召唤雪崩', '石轮回旋击')
cnts = replace_via_mapping(c, {141:148, 118:122, 79:85})
print('石轮 player auto replace', cnts)
assert all(k in cnts for k in (148,122,85))
append_sibling(snow_p, c)
print('added 石轮 auto player', c[4])

# boss auto-cast
snow_b = find_one_sid(1792241510529980)
c = fresh(snow_b)
replace_exact(c, '召唤雪崩', '石轮回旋击')
cnts = replace_via_mapping(c, {141:148, 118:122, 79:85})
print('石轮 boss auto replace', cnts)
append_sibling(snow_b, c)
print('added 石轮 auto boss', c[4])

# damage power formula
snow_pow = find_one_sid(1792241510529951)
c = fresh(snow_pow)
replace_exact(c, '召唤雪崩', '石轮回旋击')
cnts = replace_via_mapping(c, {78:84})
print('石轮 power replace', cnts)
append_sibling(snow_pow, c)
print('added 石轮 power', c[4])

# ---------- 狂乱 setup (player-only, placed in 战斗流程_准备行动记录) ----------
tian_setup = find_one_sid(1790683333932139)
c = fresh(tian_setup)
# rebuild condition 0: arg0=="玩家" and 我方使用技能名=="狂乱"
arg0_expr = [20,30,52,False,None,[[0,0]]]
c[5][0] = [-1,41,None,0,False,False,False,new_sid(),False,[
    [7,[11,[12,arg0_expr,[2,'玩家']],[12,[23,'我方使用技能名'],[2,'狂乱']]]],
    [8,0],[7,[0,1]]]]
# condition 1: 488.At(1,147) <= 0
c[5][1] = [-1,41,None,0,False,False,False,new_sid(),False,[
    [7,[20,488,42,False,None,[[0,1],[0,147]]]],[8,3],[7,[0,0]]]]
# actions: rebuild cleanly
random_expr = [19,96,[[19,66,[[0,2],[0,4]]]]]
acts = [
    [488,78,None,new_sid(),False,[[0,[0,1]],[0,[0,147]],[7,random_expr]]],
    [483,78,None,new_sid(),False,[[0,[0,1]],[0,[0,86]],[7,[23,'我方本回合技能序号']]]],
    [483,78,None,new_sid(),False,[[0,[0,1]],[0,[0,87]],[7,[20,482,42,False,None,[[0,3],[23,'玩家出战列表指针']]]]]],
    [483,78,None,new_sid(),False,[[0,[0,1]],[0,[0,88]],[7,[0,0]]]],
    [483,78,None,new_sid(),False,[[0,[0,1]],[0,[0,89]],[7,[23,'游戏回合数']]]],
]
c[6] = acts
c[7] = []
append_sibling(find_one_sid(1792241510529964), c)  # same container 战斗流程_准备行动记录
print('added 狂乱 setup', c[4])

# ---------- 狂乱 auto-cast (clone player snow auto-cast) ----------
c = fresh(snow_p)
replace_exact(c, '召唤雪崩', '狂乱')
cnts = replace_via_mapping(c, {141:147, 79:86})
print('狂乱 auto replace', cnts)
assert all(k in cnts for k in (147,86))
# condition 1 now references 1540.At(483 row86, 玩家出战列表指针) == '狂乱'
# add pointer guard: 483.At(1,87) == 482.At(3, 玩家出战列表指针)
guard = [-1,41,None,0,False,False,False,new_sid(),False,[
    [7,[20,483,42,False,None,[[0,1],[0,87]]]],
    [8,0],
    [7,[20,482,42,False,None,[[0,3],[23,'玩家出战列表指针']]]]]]
c[5].append(guard)
append_sibling(snow_p, c)
print('added 狂乱 auto', c[4])

# ---------- extend PP exemption OR terms (3 events) ----------
def is_snow_term(x):
    if not isinstance(x,list) or len(x)!=3 or x[0]!=6: return False
    # [6, [6, [12, 我方使用技能名, '召唤雪崩'], [16, durExpr, 0]], [14, 483.At(row78), 游戏回合数]]
    try:
        mid = x[1]
        if not (isinstance(mid,list) and len(mid)==3 and mid[0]==6): return False
        eq = mid[1]
        if not (isinstance(eq,list) and len(eq)==3 and eq[0]==12 and eq[1]==[23,'我方使用技能名'] and eq[2]==[2,'召唤雪崩']): return False
        end = x[2]
        if not (isinstance(end,list) and len(end)==3 and end[0]==14): return False
        return True
    except Exception:
        return False

def clone_term(new_name, mapping):
    t = copy.deepcopy(SNOW_TERM_REF)
    replace_exact(t, '召唤雪崩', new_name)
    replace_via_mapping(t, mapping)
    return t

def transform_terms(x, snow_ref):
    if isinstance(x, list):
        if is_snow_term(x):
            snow_ref[0] = copy.deepcopy(x)
            stone = copy.deepcopy(x)
            replace_exact(stone, '召唤雪崩', '石轮回旋击')
            replace_via_mapping(stone, {141:148, 118:122, 78:84})
            rage = copy.deepcopy(x)
            replace_exact(rage, '召唤雪崩', '狂乱')
            replace_via_mapping(rage, {141:147, 78:89})
            return [11, x, [11, stone, rage]]
        return [transform_terms(y, snow_ref) for y in x]
    return x

for sid in [1790341283901910, 1790341283901918, 1790341283908790]:
    e = find_one_sid(sid)
    snow_ref = [None]
    new_conds = [transform_terms(c, snow_ref) for c in e[5]]
    assert snow_ref[0] is not None, ('no snow term in', sid)
    before = json.dumps(e[5], ensure_ascii=False)
    e[5] = new_conds
    after = json.dumps(e[5], ensure_ascii=False)
    assert '石轮回旋击' in after and '狂乱' in after
    assert after.count('石轮回旋击') == before.count('召唤雪崩') and after.count('狂乱') == before.count('召唤雪崩')
    print('extended PP OR in', sid, 'snowTerms', before.count('召唤雪崩'))

# tidy BOSS healing group name
for g in parent[7]:
    if len(g) in (7,8) and isinstance(g[1], list) and g[1] and g[1][-1] == '剑芒之歌_1':
        g[2] = g[2]
        # change display label
        # group name stored in g[1] maybe [True, '剑芒之歌_1']
        if g[1][1] == '剑芒之歌_1': g[1][1] = '天启之力_1'
        print('renamed BOSS group label ->', g[1])
