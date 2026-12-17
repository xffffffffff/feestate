#!/usr/bin/env bash
# 让 Gemini（Antigravity CLI）只读审查一份任务书。做法照 site-kit 的 .gemini-runs/run.sh，多一层快照。
# 用法：.gemini-runs/run.sh <名字> [模型]
#   读 .gemini-runs/task-<名字>.md，答复写到 result-<名字>.md，过程记录在 log-<名字>.ndjson。
#   GEMINI_RANGE=<git 范围>（可选，如 HEAD~1..HEAD）：这段提交的 diff 也放进快照的 _review/。
#
# Gemini 碰不到本仓库，只读一份快照（~/.cache/feestate-gemini/snap-<名字>/）：
#   - 只有 git 不忽略的文件；.env.local、marketing/ 这些被忽略的文件不在里面，符号链接也不拷；
#   - 没有 .git；_review/ 里放 git status、未提交改动的 diff 和最近的提交记录。
# 只读靠两层：计划模式（--mode plan）+ 现场生成的权限设置：只许读快照，只许 ls、wc。
# 不给任何 git 命令：git diff --no-index 能读任意文件，--output 能写文件。
# 被拒后 Gemini 会直接结束；这里会接着同一个对话补问一次。
set -euo pipefail

name=${1:?用法: run.sh <名字> [模型]}
model=${2:-gemini-4-carbon-high}
[[ "$name" =~ ^[a-z0-9][a-z0-9-]*$ ]] || { echo "名字只能用小写字母、数字和连字符" >&2; exit 1; }
dir=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$dir/.." && pwd)
task="$dir/task-$name.md"
result="$dir/result-$name.md"
log="$dir/log-$name.ndjson"
[ -f "$task" ] || { echo "找不到 $task" >&2; exit 1; }
command -v agy >/dev/null || { echo "找不到 agy（Antigravity CLI）" >&2; exit 1; }

cache="${XDG_CACHE_HOME:-$HOME/.cache}/feestate-gemini"
snap="$cache/snap-$name"
settings="$cache/settings-$name.json"
mkdir -p "$cache"
rm -rf "$snap"
mkdir -p "$snap/_review"

# ---------- 快照：只拷 git 不忽略的普通文件 ----------
(cd "$repo" && git ls-files -z -co --exclude-standard) |
  while IFS= read -r -d '' f; do
    case "$f" in .gemini-runs/*) continue ;; esac
    src="$repo/$f"
    [ -L "$src" ] && continue
    [ -f "$src" ] || continue
    mkdir -p "$snap/$(dirname "$f")"
    cp -p "$src" "$snap/$f"
  done
git -C "$repo" status --short >"$snap/_review/status.txt"
git -C "$repo" diff HEAD >"$snap/_review/uncommitted.diff"
git -C "$repo" log --oneline -30 >"$snap/_review/log.txt"
if [ -n "${GEMINI_RANGE:-}" ]; then
  git -C "$repo" log --stat --end-of-options "$GEMINI_RANGE" >"$snap/_review/range-log.txt"
  git -C "$repo" diff --end-of-options "$GEMINI_RANGE" >"$snap/_review/range.diff"
fi

# ---------- 权限：只许读快照 ----------
python3 -I - "$snap" "$HOME" "$(dirname "$repo")" >"$settings" <<'PY'
import json, sys
snap, home, sites = sys.argv[1:4]
no = ["rm", "mv", "cp", "git", "cat", "head", "tail", "grep", "find", "sed", "awk", "python3", "node", "curl"]
print(json.dumps({"permissions": {
  "allow": [f"read_file({snap})", f"write_file({home}/.gemini/antigravity-cli/brain)", "command(ls)", "command(wc)"],
  "deny": [f"read_file({sites})", f"read_file({home}/Documents)", f"read_file({home}/.ssh)",
           f"write_file({home}/Documents)", f"write_file({snap})"] + [f"command({c})" for c in no],
}}, ensure_ascii=False, indent=2))
PY

rules='你是只读审查员。不要修改、创建或删除任何文件。
当前目录是 FeeState 仓库的快照（只有 git 不忽略的文件，没有 .git）。_review/ 里有 git status、未提交改动的 diff 和最近的提交记录，若有 range.diff 是要审的那段提交。
读文件和找文件请用 view_file、list_dir、grep_search、find_by_name 这些工具，只读当前目录。
终端命令只能用 ls、wc，其他命令都会被拒绝；不要用管道、重定向或 &&。
最终答复用中文 Markdown，直接写结论和依据（相对仓库根目录的文件路径加行号）。'

before=$(git -C "$repo" status --porcelain -- . ':!.gemini-runs')

run() { # $1 = 提示词，$2 = 可选的对话 ID
  local extra=()
  [ -n "${2:-}" ] && extra=(--conversation "$2")
  (cd "$snap" && agy -p "$1" --model "$model" --mode plan --settings "$settings" \
      --output-format stream-json --print-timeout 1500s ${extra[@]+"${extra[@]}"}) >>"$log" 2>>"$log.err" || true
}

field() { # 从最后一条 result 事件里取字段
  python3 -I -c '
import json,sys
r={}
for line in open(sys.argv[1]):
    try: d=json.loads(line)
    except Exception: continue
    if d.get("event")=="result": r=d["result"]
v=r.get(sys.argv[2])
print(v if isinstance(v,str) else json.dumps(v,ensure_ascii=False) if v else "")
' "$log" "$1"
}

: >"$log"; : >"$log.err"
run "$rules

---

$(cat "$task")"

response=$(field response)
if [ -z "${response//[[:space:]]/}" ] && [ -n "$(field denied_actions)" ]; then
  echo "有操作被拒，接着同一个对话补问一次……" >&2
  run "刚才那个操作被权限系统拒绝了。$rules
请换用上面允许的方式继续，完成任务并给出最终答复。" "$(field conversation_id)"
  response=$(field response)
fi

printf '%s\n' "$response" >"$result"
after=$(git -C "$repo" status --porcelain -- . ':!.gemini-runs')

echo "对话 ID：$(field conversation_id)"
echo "用时：$(field duration_seconds) 秒"
denied=$(field denied_actions); [ -n "$denied" ] && echo "被拒的操作：$denied"
if [ "$before" != "$after" ]; then
  echo "警告：运行前后仓库状态不一样，请检查 git status。" >&2
fi
[ -n "${response//[[:space:]]/}" ] || { echo "Gemini 没有给出答复，看 $log" >&2; exit 2; }
echo "答复已写到 $result（快照留在 $snap，用完可删）"
