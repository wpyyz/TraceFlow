const samples=[
['Python · 循环求和','python',`# 统计每一天的累计步数
def total_steps(steps):
    total = 0

    for day, count in enumerate(steps, 1):
        total += count
        print(f"Day {day}  →  {total}")

    return total


daily = [3200, 4500, 2800, 5100, 3600]
result = total_steps(daily)
print("总步数:", result)`],
['Python · 实例与 self','python',`class Wallet:
    def __init__(self, balance):
        self.balance = balance

    def deposit(self, amount):
        self.balance += amount
        return self.balance

alice = Wallet(100)
print(alice.deposit(30))
print(alice.balance)`],
['Python · 两个工作线程','python',`from threading import Thread
from time import sleep

def work(tag):
    for i in range(3):
        print(tag, i)
        sleep(0.04)

a = Thread(target=work, args=("A",), name="Worker A")
b = Thread(target=work, args=("B",), name="Worker B")
a.start()
b.start()
a.join()
b.join()
print("完成")`],
['Python · 定位错误','python',`prices = [25, 39, 42]
for i in range(4):
    price = prices[i]
    print(price)`],
['Java · 斐波那契数列','java',`public class Main {
    public static void main(String[] args) {
        int a = 0, b = 1;
        for (int i = 0; i < 7; i++) {
            System.out.println(a);
            int next = a + b;
            a = b;
            b = next;
        }
    }
}`],
['C++ · 阶乘','cpp',`#include <iostream>
using namespace std;

int factorial(int n) {
    if (n <= 1) {
        return 1;
    }
    return n * factorial(n - 1);
}

int main() {
    int result = factorial(5);
    cout << result << endl;
    return 0;
}`]
]
if(typeof module!=='undefined')module.exports=samples


samples.push(
['Python · 字典更新与集合','python',`user = {"name": "小林", "age": 18}
print(user["name"])
user["age"] += 1
scores = [76, 85, 91]
scores.append(85)
unique = set(scores)
unique.add(98)
print(user, sorted(unique))`],
['Python · JSON 配置读写','python',`import json
from pathlib import Path

path = Path("config.json")
config = {"theme": "dark", "visits": 0}
if path.exists():
    config = json.loads(path.read_text(encoding="utf-8"))

config["visits"] += 1
text = json.dumps(config, indent=2)
path.write_text(text, encoding="utf-8")
print("访问次数", config["visits"])`],
['Java · 写入与读取文件','java',`import java.nio.file.*;
import java.util.*;

public class Main {
    public static void main(String[] args) throws Exception {
        var scores = new ArrayList<Integer>();
        scores.add(82);
        scores.add(95);
        Path file = Path.of("scores.txt");
        Files.writeString(file, scores.toString());
        String text = Files.readString(file);
        System.out.println(text);
    }
}`],
['C++ · 写入与读取文件','cpp',`#include <iostream>
#include <fstream>
int main() {
    int scores[] = {82, 95, 78};
    std::ofstream file("scores.csv");
    file << scores[0] << "," << scores[1] << "," << scores[2];
    file.close();
    std::ifstream input("scores.csv");
    std::string row;
    getline(input, row);
    std::cout << row << std::endl;
}`])
samples.push(['Python · 排序后为什么取不到第一名？','python',`class Scoreboard:
    def winner(self, ranked):
        return ranked[0]

board = Scoreboard()
scores = [82, 95, 76]
ranking = scores.sort(reverse=True)

bonus = 5
print("原列表", scores)
best = board.winner(ranking)
print("最终得分", best + bonus)`])

samples.push(['Python · 订单结算（分线程演示）','python',[
'from threading import Thread',
 'from time import sleep',
 '',
 'def calculate():',
 '    price = 120',
 '    discount = 20',
 '    sleep(0.06)',
 '    total = price - discount',
 '    print("实付金额", total)',
 '',
 'worker = Thread(target=calculate, name="结算")',
 'worker.start()',
 'order = "A102"',
 'print("订单编号", order)',
 'worker.join()',
 'print("支付完成")'
].join('\n')])
samples.push(['Python · 钱包与文件','python',`from pathlib import Path
import json

class Wallet:
    def __init__(self, cash):
        self.cash = cash

    def add(self, amount):
        self.cash += amount

def save():
    data = {"cash": wallet.cash}
    file.write_text(json.dumps(data))

file = Path("wallet.json")
wallet = Wallet(80)
save()
wallet.add(20)
save()
print(file.read_text())`])
samples.push(['Python · 逐行修改 JSON','python',`import json
from pathlib import Path

class Profile:
    def __init__(self, name):
        self.name = name
        self.scores = [82, 95]

user = Profile("Ada")
path = Path("profile-demo.json")

with path.open("w+", encoding="utf8") as file:
    file.write('{\\n')
    file.write('  "name": "Ada",\\n')
    file.write('  "scores": [82, 95]\\n}')
    user.scores.append(100)
    file.seek(0)
    file.truncate()
    json.dump(vars(user), file, indent=2)

print("保存完成", user.scores)`])
