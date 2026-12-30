"""Local topic outlines and parameterized exercises. Chapter names are suggestions."""

from random import Random

paths = {
    "计算机组成原理": {
        "数据的表示和运算": ["补码", "定点运算"],
        "存储系统": ["Cache 地址映射", "Cache 命中率", "虚拟存储器"],
        "中央处理器": ["流水线冒险", "指令周期"],
    },
    "数据库原理": {
        "关系模型": ["主键与外键", "关系代数"],
        "SQL 查询": ["聚合与分组", "连接查询"],
        "事务管理": ["并发控制", "事务隔离"],
    },
    "计算机网络": {
        "网络体系结构": ["协议分层"],
        "数据链路层": ["交换机与 VLAN"],
        "网络层": ["IPv4 子网划分", "路由选择"],
        "传输层": ["TCP 可靠传输"],
    },
    "人工智能基础与应用": {
        "图像分类": ["数据增强", "混淆矩阵"],
        "目标检测": ["精确率与召回率", "IoU"],
        "中文文本分析": ["TF-IDF", "宏平均 F1"],
        "检索增强生成": ["文本切分", "MRR"],
    },
    "视觉计算基础与应用": {
        "图像处理": ["卷积", "滤波"],
        "目标检测": ["精确率与召回率", "IoU"],
    },
    "人工智能的数学基础": {
        "线性代数": ["矩阵乘法", "特征值"],
        "概率统计": ["条件概率", "贝叶斯公式"],
        "优化": ["梯度下降"],
    },
    "数字逻辑与数字系统": {
        "组合逻辑": ["译码器", "多路选择器"],
        "时序逻辑": ["触发器", "计数器"],
    },
    "数据结构": {
        "线性表": ["栈与队列"],
        "树": ["二叉树遍历"],
        "图": ["最短路径"],
        "排序": ["时间复杂度"],
    },
}


def outline(title):
    return next((v for k, v in paths.items() if k in title), {})


def local(topic, seed):
    r = Random(seed)
    questions = []

    def number(q, a, ex):
        wrong = r.sample([i for i in range(max(0, a - 6), a + 7) if i != a], 3)
        choices = [str(n) for n in [a] + wrong]
        r.shuffle(choices)
        questions.append(
            dict(
                question=q,
                options=choices,
                correct=choices.index(str(a)),
                explanation=ex,
            )
        )

    for j in range(10):
        b = 4 + j // 4
        s = 5 + j // 4
        k = r.randint(1, 3)
        bits = r.choice([24, 32, 36])
        block = 2**b
        sets = 2**s
        if topic == "Cache 地址映射":
            if j % 4 == 0:
                number(
                    f"按字节编址，Cache 块大小为 {block} B，块内偏移需要几位？",
                    b,
                    f"每块有 {block} 个字节，2 的 {b} 次方等于 {block}。",
                )
            elif j % 4 == 1:
                number(
                    f"直接映射 Cache 有 {sets} 行。主存块号为 {sets * 3 + j}，映射到第几行？行号从 0 开始。",
                    j,
                    f"块号对行数取余，{sets * 3 + j} mod {sets} = {j}。",
                )
            elif j % 4 == 2:
                number(
                    f"{2**k} 路组相联 Cache 共 {sets * 2**k} 行，组索引需要几位？",
                    s,
                    f"行数除以路数得到 {sets} 组，索引需要 {s} 位。",
                )
            else:
                number(
                    f"{bits} 位字节地址，块长 {block} B，共 {sets} 组，标记位有几位？",
                    bits - b - s,
                    f"地址分为标记、组索引和偏移，{bits} − {s} − {b} = {bits - b - s}。",
                )
        elif topic == "Cache 命中率":
            miss = 2 + j + 10 * r.randrange(2)
            if j % 2:
                number(
                    f"命中耗时 2 ns，未命中额外耗时 100 ns，命中率 {100 - miss}%。平均访问时间是多少 ns？",
                    2 + miss,
                    f"2 + {miss}% × 100 = {miss + 2} ns。",
                )
            else:
                number(
                    f"共访问 1000 次，未命中 {miss * 10} 次，命中率为百分之几？",
                    100 - miss,
                    f"命中率 = 1 − {miss * 10}/1000。",
                )
        elif topic == "IPv4 子网划分":
            h = j + 2
            number(
                f"普通 IPv4 广播子网 /{32 - h}，扣除网络地址和广播地址，可用主机地址数为多少？",
                2**h - 2,
                f"主机位有 {h} 位，可用数为 2^{h} − 2。",
            )
        elif topic == "补码":
            n = 10 + j * 9 + r.randrange(8)
            number(
                f"8 位补码 {256 - n:08b} 表示负数，其绝对值是多少？",
                n,
                f"无符号值为 {256 - n}，减 256 得到 −{n}。",
            )
        elif topic == "精确率与召回率":
            n = 40 + j * 5 + r.randrange(4)
            if j % 2:
                number(
                    f"检测中 TP={n}，FP={100 - n}，FN=10，精确率为百分之几？",
                    n,
                    "精确率 = TP / (TP + FP)，分母是预测为正的总数。",
                )
            else:
                number(
                    f"检测中 TP={n}，FP=10，FN={100 - n}，召回率为百分之几？",
                    n,
                    "召回率 = TP / (TP + FN)，分母是真实正例总数。",
                )
        elif topic == "聚合与分组":
            n = j + 2
            if j % 2:
                number(
                    f"表 T 的列 x 含 {n} 个非空值、3 个 NULL。SELECT COUNT(x) FROM T 返回多少？",
                    n,
                    "COUNT(x) 忽略 NULL，COUNT(*) 才统计全部行。",
                )
            else:
                number(
                    f"表 T 有 {n} 个不同非空部门，另有 2 行部门为 NULL。按部门 GROUP BY 后有几组？",
                    n + 1,
                    "分组时多个 NULL 被分到同一组。",
                )
    return questions
