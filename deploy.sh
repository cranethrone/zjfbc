#!/bin/bash

# 彩票网站一键部署脚本（Ubuntu 24.04）
# 适用于将站点压缩文件放置在 /tmp 目录的情况

set -e

echo "===================================="
echo "彩票网站一键部署脚本"
echo "系统要求：Ubuntu 24.04 LTS"
echo "===================================="

# 检查系统版本
echo "\n1. 检查系统环境..."
if ! lsb_release -a | grep -q "Ubuntu 24.04"; then
    echo "错误：此脚本仅支持 Ubuntu 24.04 LTS"
    exit 1
fi

echo "系统检查通过：Ubuntu 24.04 LTS"

# 检查压缩文件
echo "\n2. 检查压缩文件..."
if [ ! -f "/tmp/abc.zip" ]; then
    echo "错误：未找到 /tmp/abc.zip 文件"
    echo "请将站点压缩文件放置在 /tmp 目录下，命名为 abc.zip"
    exit 1
fi

echo "压缩文件检查通过：/tmp/abc.zip"

# 安装必要的依赖
echo "\n3. 安装系统依赖..."
sudo apt update
sudo apt install -y nodejs npm unzip

# 检查 Node.js 版本
echo "\n4. 检查 Node.js 版本..."
node_version=$(node -v)
echo "Node.js 版本：$node_version"
npm_version=$(npm -v)
echo "npm 版本：$npm_version"

# 创建部署目录
echo "\n5. 创建部署目录..."
DEPLOY_DIR="/var/www/macau-lottery"
sudo mkdir -p $DEPLOY_DIR
sudo chown $USER:$USER $DEPLOY_DIR

# 解压文件
echo "\n6. 解压站点文件..."
unzip -o /tmp/abc.zip -d $DEPLOY_DIR

# 进入项目目录
echo "\n7. 进入项目目录..."
cd $DEPLOY_DIR/Users/crane/Documents/trae_projects/bc || cd $DEPLOY_DIR

# 安装项目依赖
echo "\n8. 安装项目依赖..."
npm install

# 配置环境
echo "\n9. 配置环境..."
# 确保数据库目录存在
mkdir -p server

# 创建 systemd 服务文件
echo "\n10. 创建系统服务..."
SERVICE_FILE="/etc/systemd/system/macau-lottery.service"
sudo bash -c "cat > $SERVICE_FILE << 'EOF'
[Unit]
Description=Macau Lottery Website
After=network.target

[Service]
Type=simple
User=$USER
WorkingDirectory=$DEPLOY_DIR/Users/crane/Documents/trae_projects/bc
ExecStart=/usr/bin/node server/index.js
Restart=on-failure

[Install]
WantedBy=multi-user.target
EOF"

# 重新加载 systemd 配置
sudo systemctl daemon-reload

# 启动服务
echo "\n11. 启动服务..."
sudo systemctl start macau-lottery

# 启用开机自启
echo "\n12. 设置开机自启..."
sudo systemctl enable macau-lottery

# 检查服务状态
echo "\n13. 检查服务状态..."
sudo systemctl status macau-lottery --no-pager

# 显示访问信息
echo "\n===================================="
echo "部署完成！"
echo "===================================="
echo "网站访问地址：http://$(hostname -I | awk '{print $1}'):3000"
echo "后台管理地址：http://$(hostname -I | awk '{print $1}'):3000/admin"
echo "默认管理员账号：admin"
echo "默认管理员密码：zjf002196"
echo "===================================="
echo "如果服务未正常启动，请运行：sudo systemctl status macau-lottery"
echo "如需重启服务，请运行：sudo systemctl restart macau-lottery"
echo "===================================="
