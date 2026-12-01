FROM node:22-slim AS build
WORKDIR /app
COPY package.json ./
# 在 Windows 生成的 lock 只含 win32 原生 binding；容器内重装以解析 Linux 平台包
RUN npm install
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
