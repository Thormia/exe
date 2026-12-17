#!/bin/sh
# Build web tĩnh ReMarket cho Cloudflare Workers: chỉ đưa file của web vào dist.
# Lệnh build trên Cloudflare: sh build.sh
set -e
rm -rf dist
mkdir -p dist
cp -r index.html css js assets robots.txt sitemap.xml llms.txt site.webmanifest dist/
echo "Đã tạo dist/"
