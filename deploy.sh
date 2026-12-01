#!/usr/bin/env bash
# 数源数学 · GitHub Pages 一键部署
# 用法：
#   1) 先在 GitHub 生成 Personal Access Token（见下方说明），勾选 repo 权限
#   2) export GITHUB_TOKEN="你的token"
#   3) bash deploy.sh <你的GitHub用户名>
#
# 生成 token 的地址：https://github.com/settings/tokens/new
#   Note: shuyuan-pages
#   Expiration: No expiration（永久）
#   勾选：repo （全部子项）

set -e

USERNAME="$1"
TOKEN="$GITHUB_TOKEN"
REPO="shuyuan-math"
BRANCH="main"

if [ -z "$USERNAME" ]; then
  echo "用法: bash deploy.sh <你的GitHub用户名>"; exit 1
fi
if [ -z "$TOKEN" ]; then
  echo "请先设置环境变量 GITHUB_TOKEN"; exit 1
fi

echo "==> 1/4 检查/创建仓库 $USERNAME/$REPO"
HTTP=$(curl -s -o /tmp/repo_check.json -w "%{http_code}" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Accept: application/vnd.github+json" \
  "https://api.github.com/repos/$USERNAME/$REPO")
if [ "$HTTP" = "200" ]; then
  echo "    仓库已存在，复用"
elif [ "$HTTP" = "404" ]; then
  echo "    仓库不存在，创建中"
  curl -s -X POST \
    -H "Authorization: Bearer $TOKEN" \
    -H "Accept: application/vnd.github+json" \
    "https://api.github.com/user/repos" \
    -d "{\"name\":\"$REPO\",\"description\":\"高中数学原理学习工具\",\"homepage\":\"https://$USERNAME.github.io/$REPO/\",\"private\":false}" \
    -o /tmp/repo_create.json
  grep -q '"full_name"' /tmp/repo_create.json || { echo "创建失败:"; cat /tmp/repo_create.json; exit 1; }
  echo "    仓库创建成功"
else
  echo "    检查仓库失败 HTTP $HTTP"; cat /tmp/repo_check.json; exit 1
fi

echo "==> 2/4 初始化本地 git"
rm -rf .git
git init -q
git config user.name "Shuyuan Math"
git config user.email "shuyuan-math@users.noreply.github.com"
git checkout -q -b "$BRANCH"
git add -A
git commit -q -m "数源数学网页版 - GitHub Pages 部署"

echo "==> 3/4 推送到 GitHub"
git remote remove origin 2>/dev/null || true
git remote add origin "https://$TOKEN@github.com/$USERNAME/$REPO.git"
git push -q -f origin "$BRANCH"
git remote set-url origin "https://github.com/$USERNAME/$REPO.git"
echo "    推送完成"

echo "==> 4/4 开启 GitHub Pages"
curl -s -X POST \
  -H "Authorization: Bearer $TOKEN" \
  -H "Accept: application/vnd.github+json" \
  "https://api.github.com/repos/$USERNAME/$REPO/pages" \
  -d "{\"source\":{\"branch\":\"$BRANCH\",\"path\":\"/\"}}" \
  -o /tmp/pages.json || true

echo ""
echo "✅ 部署完成！"
echo "   网站地址: https://$USERNAME.github.io/$REPO/"
echo "   （Pages 首次构建约需 1-2 分钟，稍后刷新即可）"
