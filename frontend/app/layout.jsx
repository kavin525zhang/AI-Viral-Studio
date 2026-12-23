import { AntdRegistry } from "@ant-design/nextjs-registry";
import "./style.css";
export const metadata = { title: "Viral Studio · 爆款复刻" };
export default function Layout({ children }) {
  return (
    <html lang="zh-CN">
      <body>
        <AntdRegistry>{children}</AntdRegistry>
      </body>
    </html>
  );
}
